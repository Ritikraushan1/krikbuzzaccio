import { useSyncExternalStore } from 'react'
import { demoFeed } from './demoFeed'

/** Live match state. Backed by the in-browser demo feed until the /ws endpoint exists. */
export function useLiveMatch() {
  return useSyncExternalStore(demoFeed.subscribe, demoFeed.getSnapshot)
}
