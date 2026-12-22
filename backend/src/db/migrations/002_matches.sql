-- Matches, ball-by-ball feed, commentary, predictions and fan chat.
--
-- Every delivery gets a per-match sequence number (balls.seq) handed out by
-- matches.last_seq, so seq is strictly increasing with no gaps. A reconnecting
-- client sends its last seq and replays `WHERE match_id = $1 AND seq > $2 ORDER BY seq`.
--
-- The demo match loops forever: innings keeps counting up (1, 2, 3, ...) instead of
-- resetting, so seq, (innings, over) keys and predictions never collide across loops.

CREATE TABLE matches (
  id                 TEXT        PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  title              TEXT        NOT NULL,
  team_a             TEXT        NOT NULL,
  team_b             TEXT        NOT NULL,
  venue              TEXT        NOT NULL DEFAULT '',
  overs_per_innings  INT         NOT NULL DEFAULT 20 CHECK (overs_per_innings BETWEEN 1 AND 50),
  status             TEXT        NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'completed')),
  current_innings    INT         NOT NULL DEFAULT 1 CHECK (current_innings >= 1),
  -- Last seq handed out; bump with UPDATE ... SET last_seq = last_seq + 1 RETURNING last_seq.
  last_seq           BIGINT      NOT NULL DEFAULT 0,
  created_by         BIGINT      REFERENCES users(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE players (
  id        BIGSERIAL PRIMARY KEY,
  match_id  TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  team      TEXT NOT NULL,
  name      TEXT NOT NULL,
  -- Batting order, 1-11.
  position  INT  NOT NULL CHECK (position BETWEEN 1 AND 11),
  UNIQUE (match_id, team, position)
);

CREATE TABLE balls (
  match_id            TEXT        NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seq                 BIGINT      NOT NULL CHECK (seq >= 1),
  innings             INT         NOT NULL CHECK (innings >= 1),
  batting_team        TEXT        NOT NULL,
  -- 0-based over number and 1-based legal ball within it; a wide/no-ball repeats the position.
  over_no             INT         NOT NULL CHECK (over_no >= 0),
  ball_in_over        INT         NOT NULL CHECK (ball_in_over BETWEEN 1 AND 6),
  batter_id           BIGINT      NOT NULL REFERENCES players(id),
  non_striker_id      BIGINT      NOT NULL REFERENCES players(id),
  bowler_id           BIGINT      NOT NULL REFERENCES players(id),
  runs_bat            INT         NOT NULL DEFAULT 0 CHECK (runs_bat BETWEEN 0 AND 7),
  extras              INT         NOT NULL DEFAULT 0 CHECK (extras BETWEEN 0 AND 7),
  extra_type          TEXT        CHECK (extra_type IN ('wide', 'no_ball', 'bye', 'leg_bye')),
  wicket_type         TEXT        CHECK (wicket_type IN ('bowled', 'caught', 'lbw', 'run_out', 'stumped', 'hit_wicket')),
  dismissed_player_id BIGINT      REFERENCES players(id),
  -- Overs and run rate count legal balls only.
  is_legal            BOOLEAN     GENERATED ALWAYS AS (extra_type IS NULL OR extra_type IN ('bye', 'leg_bye')) STORED,
  total_runs          INT         GENERATED ALWAYS AS (runs_bat + extras) STORED,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, seq),
  CHECK ((wicket_type IS NULL) = (dismissed_player_id IS NULL)),
  CHECK (extra_type IS NOT NULL OR extras = 0)
);
-- Scorecard and "Ask the match" aggregations.
CREATE INDEX balls_innings_idx ON balls (match_id, innings, over_no);
CREATE INDEX balls_batter_idx  ON balls (match_id, batter_id);
CREATE INDEX balls_bowler_idx  ON balls (match_id, bowler_id);

-- One line per ball, written after the ball so the LLM never blocks the live feed.
CREATE TABLE ball_commentary (
  match_id    TEXT        NOT NULL,
  seq         BIGINT      NOT NULL,
  text        TEXT        NOT NULL CHECK (length(text) BETWEEN 1 AND 500),
  -- 'template' = deterministic fallback when the LLM is slow or down.
  source      TEXT        NOT NULL CHECK (source IN ('ai', 'template', 'manual')),
  author_id   BIGINT      REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, seq),
  FOREIGN KEY (match_id, seq) REFERENCES balls(match_id, seq) ON DELETE CASCADE
);

-- Prediction window per over: 'open' until its first ball, then 'locked', then 'scored'.
-- Inserting a prediction takes FOR SHARE on the open row, and the simulator takes FOR UPDATE
-- to lock it, so no prediction can slip in after the over starts.
CREATE TABLE overs (
  match_id   TEXT        NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  innings    INT         NOT NULL CHECK (innings >= 1),
  over_no    INT         NOT NULL CHECK (over_no >= 0),
  status     TEXT        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'locked', 'scored')),
  runs       INT         CHECK (runs >= 0),   -- set when scored
  opened_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_at  TIMESTAMPTZ,
  scored_at  TIMESTAMPTZ,
  PRIMARY KEY (match_id, innings, over_no)
);

CREATE TABLE predictions (
  id          BIGSERIAL   PRIMARY KEY,
  match_id    TEXT        NOT NULL,
  innings     INT         NOT NULL,
  over_no     INT         NOT NULL,
  user_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bucket      TEXT        NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  -- NULL until the over is scored: 10 for the right bucket, 3 for an adjacent one, else 0.
  points      INT         CHECK (points IN (0, 3, 10)),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  scored_at   TIMESTAMPTZ,
  FOREIGN KEY (match_id, innings, over_no) REFERENCES overs(match_id, innings, over_no) ON DELETE CASCADE,
  -- One prediction per fan per over.
  UNIQUE (match_id, innings, over_no, user_id)
);
CREATE INDEX predictions_leaderboard_idx ON predictions (match_id, user_id) INCLUDE (points);

CREATE TABLE chat_messages (
  id                 BIGSERIAL   PRIMARY KEY,
  match_id           TEXT        NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id            BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text               TEXT        NOT NULL CHECK (length(text) BETWEEN 1 AND 500),
  -- 'blocked' rows are kept (never broadcast) so moderation decisions can be reviewed.
  status             TEXT        NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'blocked', 'deleted')),
  moderation_reason  TEXT,
  deleted_by         BIGINT      REFERENCES users(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX chat_messages_match_idx ON chat_messages (match_id, id DESC) WHERE status = 'visible';
-- Rate limit check: messages by this user in this match in the last 10 seconds.
CREATE INDEX chat_messages_user_idx  ON chat_messages (match_id, user_id, created_at DESC);

-- Seed: the always-live demo match driven by the simulator ------------------

INSERT INTO matches (id, title, team_a, team_b, venue, overs_per_innings, status) VALUES
  ('demo', 'India vs Australia (demo)', 'India', 'Australia', 'Wankhede Stadium, Mumbai', 20, 'live');

INSERT INTO players (match_id, team, name, position)
SELECT 'demo', 'India', name, ord FROM unnest(ARRAY[
  'Rohit Sharma', 'Shubman Gill', 'Virat Kohli', 'Suryakumar Yadav', 'Rishabh Pant', 'Hardik Pandya',
  'Ravindra Jadeja', 'Axar Patel', 'Kuldeep Yadav', 'Jasprit Bumrah', 'Mohammed Siraj'
]) WITH ORDINALITY AS t(name, ord);

INSERT INTO players (match_id, team, name, position)
SELECT 'demo', 'Australia', name, ord FROM unnest(ARRAY[
  'Travis Head', 'David Warner', 'Mitchell Marsh', 'Steve Smith', 'Glenn Maxwell', 'Marcus Stoinis',
  'Matthew Wade', 'Pat Cummins', 'Mitchell Starc', 'Adam Zampa', 'Josh Hazlewood'
]) WITH ORDINALITY AS t(name, ord);
