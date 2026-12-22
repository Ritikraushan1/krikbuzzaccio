import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import { Button, FieldLegend, RequiredNote, TextField } from '../../../components/ui'
import { cx } from '../../../lib/cx'
import { localDateTimeInputValue } from '../../../lib/format'
import { Icon } from '../../../components/Icon'
import { Crest, PersonAvatar } from '../ui'
import { type AdminMatch, addMatch, type MatchFormat, MANAGERS, OVERS, useAdminMatches } from './store'

const TEAMS = [
  'India', 'Australia', 'England', 'South Africa', 'New Zealand', 'Pakistan', 'Sri Lanka', 'Bangladesh', 'Afghanistan', 'West Indies',
  'Mumbai Indians', 'Chennai Super Kings', 'Royal Challengers Bengaluru', 'Kolkata Knight Riders', 'Delhi Capitals', 'Rajasthan Royals', 'Sunrisers Hyderabad', 'Gujarat Titans', 'Punjab Kings', 'Lucknow Super Giants',
]

type Errors = Partial<Record<'teamA' | 'teamB' | 'venue' | 'startsAt', string>>

/** Slide-over form. Native <dialog> gives focus trapping, Escape to close and a backdrop. */
/** `assignTo` set (match manager adding their own fixture): skip the manager picker and assign it to them. */
export function AddMatchDialog({ open, onClose, onAdded, assignTo }: { open: boolean; onClose: () => void; onAdded: (m: AdminMatch) => void; assignTo?: number | null }) {
  const ref = useRef<HTMLDialogElement>(null)
  const matches = useAdminMatches()
  const listId = useId()
  const [teamA, setTeamA] = useState('')
  const [teamB, setTeamB] = useState('')
  const [format, setFormat] = useState<MatchFormat>('T20')
  const [venue, setVenue] = useState('')
  const defaultStart = () => localDateTimeInputValue(new Date(Date.now() + 3 * 3_600_000))
  const [startsAt, setStartsAt] = useState(defaultStart)
  const [managerId, setManagerId] = useState<number | null>(null)
  const [errors, setErrors] = useState<Errors>({})

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      // Fresh validation each time it opens; typed values are kept in case it was closed by accident.
      setErrors({})
      d.showModal()
    }
    if (!open && d.open) d.close()
  }, [open])

  const reset = () => {
    setTeamA('')
    setTeamB('')
    setFormat('T20')
    setVenue('')
    setStartsAt(defaultStart())
    setManagerId(null)
    setErrors({})
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const next: Errors = {}
    if (!teamA.trim()) next.teamA = 'Enter the home team'
    if (!teamB.trim()) next.teamB = 'Enter the away team'
    else if (teamA.trim().toLowerCase() === teamB.trim().toLowerCase()) next.teamB = 'Pick two different teams'
    if (!venue.trim()) next.venue = 'Enter the venue'
    if (!startsAt) next.startsAt = 'Pick a start time'
    // noValidate turns off the browser's `min` check, so enforce it here (a minute of slack for slow typing).
    else if (new Date(startsAt).getTime() < Date.now() - 60_000) next.startsAt = 'Pick a time in the future'
    setErrors(next)
    if (Object.keys(next).length) {
      ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    const match = addMatch({ teamA: teamA.trim(), teamB: teamB.trim(), format, venue: venue.trim(), startsAt: new Date(startsAt).toISOString(), managerId: assignTo !== undefined ? assignTo : managerId })
    reset()
    onAdded(match)
  }

  const load = (id: number) => matches.filter((m) => m.managerId === id && m.status !== 'completed').length

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby={`${listId}-title`}
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-lg bg-surface p-0 text-text shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm open:animate-rise"
    >
      <form onSubmit={submit} noValidate className="flex h-full flex-col">
        <div className="stadium-panel flex items-start justify-between gap-3 px-5 py-5 text-white sm:px-6">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-white/60 uppercase">New fixture</p>
            <h2 id={`${listId}-title`} className="font-display text-3xl font-bold tracking-wide uppercase">
              Add match
            </h2>
            <div className="mt-3 flex items-center gap-2 text-sm">
              <Crest name={teamA || '?'} className="size-8 text-[10px]" />
              <span className="font-medium">{teamA || 'Home'}</span>
              <span className="text-white/50">vs</span>
              <span className="font-medium">{teamB || 'Away'}</span>
              <Crest name={teamB || '??'} className="size-8 text-[10px]" />
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid size-10 place-items-center rounded-lg text-white/70 hover:bg-white/10">
            <Icon name="close" />
            <span className="sr-only">Close</span>
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5 sm:px-6">
          <RequiredNote />
          <datalist id={listId}>
            {TEAMS.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Home team" list={listId} value={teamA} onChange={(e) => setTeamA(e.target.value)} error={errors.teamA} maxLength={40} required />
            <TextField label="Away team" list={listId} value={teamB} onChange={(e) => setTeamB(e.target.value)} error={errors.teamB} maxLength={40} required />
          </div>

          <fieldset aria-required="true">
            <FieldLegend required>Format</FieldLegend>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(OVERS) as MatchFormat[]).map((f) => (
                <label
                  key={f}
                  className={cx(
                    'flex cursor-pointer flex-col items-center rounded-xl border-2 py-2.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary',
                    format === f ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:border-primary/50',
                  )}
                >
                  <input type="radio" name="format" value={f} checked={format === f} onChange={() => setFormat(f)} className="sr-only" />
                  <span className="font-display text-xl font-bold">{f}</span>
                  <span className="text-xs text-muted">{OVERS[f]} overs</span>
                </label>
              ))}
            </div>
          </fieldset>

          <TextField label="Venue" value={venue} onChange={(e) => setVenue(e.target.value)} error={errors.venue} placeholder="Wankhede Stadium, Mumbai" maxLength={80} required />
          <TextField label="Starts at" type="datetime-local" value={startsAt} min={localDateTimeInputValue()} onChange={(e) => setStartsAt(e.target.value)} error={errors.startsAt} required />

          {assignTo === undefined && (
          <fieldset>
            <FieldLegend optional>Match manager</FieldLegend>
            <p className="-mt-1 mb-2 text-xs text-muted">You can assign one later from the matches list.</p>
            <div className="flex flex-col gap-2">
              {[null, ...MANAGERS].map((m) => {
                const checked = managerId === (m?.id ?? null)
                return (
                  <label
                    key={m?.id ?? 'none'}
                    className={cx(
                      'flex cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary',
                      checked ? 'border-primary bg-primary-soft' : 'border-border hover:border-primary/50',
                    )}
                  >
                    <input type="radio" name="manager" checked={checked} onChange={() => setManagerId(m?.id ?? null)} className="sr-only" />
                    {m ? <PersonAvatar name={m.name} /> : <span className="grid size-8 place-items-center rounded-full border-2 border-dashed border-border text-muted">–</span>}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{m ? m.name : 'Assign later'}</span>
                      <span className="block text-xs text-muted">{m ? `${load(m.id)} active match${load(m.id) === 1 ? '' : 'es'}` : 'The match stays unassigned'}</span>
                    </span>
                    {checked && <Icon name="check" className="size-5 text-primary" />}
                  </label>
                )
              })}
            </div>
          </fieldset>
          )}
        </div>

        <div className="flex gap-2 border-t border-border bg-surface px-5 py-4 sm:px-6">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button type="submit" className="flex-1">
            <Icon name="plus" className="size-4" /> Add match
          </Button>
        </div>
      </form>
    </dialog>
  )
}
