import { useSyncExternalStore } from 'react'

const listen = (changed: () => void) => {
  window.addEventListener('online', changed)
  window.addEventListener('offline', changed)
  return () => {
    window.removeEventListener('online', changed)
    window.removeEventListener('offline', changed)
  }
}

/** True while the browser has a network. A network without internet still counts as one. */
export const useOnline = () => useSyncExternalStore(listen, () => navigator.onLine)
