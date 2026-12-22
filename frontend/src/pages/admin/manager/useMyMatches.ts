import { useAuth } from '../../../auth/auth-context'
import { useConsole } from '../console'
import { type AdminMatch, managerForEmail, useAdminMatches } from '../matches/store'

const byStart = (a: AdminMatch, b: AdminMatch) => a.startsAt.localeCompare(b.startsAt)

/**
 * The matches this person works with. In /admin that's every match;
 * in /manager it's only the ones assigned to the signed-in manager.
 */
export function useMyMatches() {
  const { user } = useAuth()
  const { area } = useConsole()
  const all = useAdminMatches()
  const oversight = area === 'admin'
  const me = managerForEmail(user?.email)
  const mine = oversight ? all : all.filter((m) => me && m.managerId === me.id)
  return {
    me,
    oversight,
    mine,
    live: mine.filter((m) => m.status === 'live').sort(byStart),
    upcoming: mine.filter((m) => m.status === 'scheduled').sort(byStart),
    done: mine.filter((m) => m.status === 'completed').sort((a, b) => byStart(b, a)),
    /** Whether this user may run `m` (their own match, or any match for admins). */
    canRun: (m: AdminMatch) => oversight || (!!me && m.managerId === me.id),
  }
}
