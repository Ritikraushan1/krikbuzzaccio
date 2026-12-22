# Krikbuzz Live

Real-time cricket match centre with AI. Requirements: [actualrequirements.md](actualrequirements.md).

## Layout

```
backend/    Node + TypeScript (Fastify, ws, Postgres, Redis) — API, WebSocket hub, ball simulator, AI
frontend/   React + Vite + TypeScript — mobile-first web client
docker-compose.yml   EC2 stack: nginx+SPA, 2 backends, Postgres, Redis
```

## Local development

Needs Node 22, Postgres and Redis (`brew install postgresql@17 redis && brew services start postgresql@17 && brew services start redis`).

```bash
psql -d postgres -c "CREATE ROLE krikbuzz LOGIN PASSWORD 'krikbuzz' CREATEDB"
createdb -O krikbuzz krikbuzz
cd backend && cp .env.example .env && npm install && npm run dev   # :4000 (migrates on start)
cd frontend && npm install && npm run dev                                             # :5173, proxies /api and /ws
```

## Deploy on AWS EC2

1. Launch Ubuntu (t3.small or larger), open ports 22, 80, 443 in the security group.
2. Install Docker: `curl -fsSL https://get.docker.com | sh && sudo usermod -aG docker $USER`
3. Clone the repo, `cp backend/.env.example backend/.env`, fill in `JWT_SECRET` and the LLM key.
4. `docker compose up -d --build` — app is served on port 80.
5. HTTPS (recommended for PWA/push): point a domain at the instance and add certbot/Caddy in front.

## Auth, roles and permissions

Bearer JWT auth. Each request loads the user's roles and permissions **fresh from Postgres**, so a revoked role, a deny override or a disabled account takes effect on the next request (no waiting for token expiry).

**Roles** (seeded, `is_system`): `super_admin` > `admin` > `match_manager` > `commentator` > `fan`. Every sign-up is a `fan`; roles in the signup body are ignored. The API's `user.role` is the most senior active role.

| Permission | super_admin | admin | match_manager | commentator | fan |
|---|---|---|---|---|---|
| `match.create` / `match.update` / `match.simulate` | ✓ | ✓ | ✓ | | |
| `match.delete` | ✓ | ✓ | | | |
| `commentary.write` / `commentary.edit` | ✓ | ✓ | | ✓ | |
| `chat.moderate` | ✓ | ✓ | | | |
| `prediction.create` / `chat.post` / `ask.use` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `user.read` / `user.manage` / `role.read` / `audit.read` | ✓ | ✓ | | | |
| `role.manage` | ✓ | | | | |

**Tables:** `users`, `roles`, `permissions`, `role_permissions`, `user_roles` (optional `expires_at`), `user_permissions` (per-user `allow`/`deny` override with a required reason and optional expiry), `audit_logs`.
Effective permissions = (role permissions ∪ allow overrides) − deny overrides.

**Escalation guards** (everyone except super admin): you can't change your own access, can't touch a super admin, and can only grant, revoke or deny permissions you hold yourself.

**Audit log:** every signup, login (success and failure), logout-all, role/permission/status change and role edit writes a row with actor, target, `before`/`after` JSON, IP, user agent and request id. Each row is written in the same transaction as the change, and a trigger makes the table append-only.

**Bootstrap:** on startup, `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` is created (or promoted) as super admin.

| Endpoint | Permission |
|---|---|
| `POST /api/auth/signup`, `POST /api/auth/login` | public (rate-limited) |
| `GET /api/auth/me`, `POST /api/auth/logout-all` | any signed-in user |
| `GET /api/admin/permissions`, `GET /api/admin/roles` | `role.read` |
| `POST /api/admin/roles`, `PATCH /api/admin/roles/:code`, `PUT /api/admin/roles/:code/permissions`, `DELETE /api/admin/roles/:code` | `role.manage` |
| `GET /api/admin/users?search=&role=`, `GET /api/admin/users/:id` | `user.read` |
| `POST /api/admin/users/:id/roles {role, expiresAt?}`, `DELETE /api/admin/users/:id/roles/:role` | `user.manage` |
| `PUT /api/admin/users/:id/permissions/:perm {effect, reason, expiresAt?}`, `DELETE …` | `user.manage` |
| `PATCH /api/admin/users/:id/status {status}` | `user.manage` |
| `GET /api/admin/audit-logs?action=&actorUserId=&entityType=&entityId=&before=&limit=` | `audit.read` |

## Tests

```bash
createdb -O krikbuzz krikbuzz_test   # once
cd backend && npm test               # resets krikbuzz_test, runs against real Postgres
```
