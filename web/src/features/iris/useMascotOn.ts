// Iris: whether the mascot moves here (Settings -> Appearance, and the device not asking for less motion).
import * as React from 'react'
import { useUI } from '@/stores/ui'

const query = () => matchMedia('(prefers-reduced-motion: reduce)')
const subscribe = (change: () => void) => {
  const mq = query()
  mq.addEventListener('change', change)
  return () => mq.removeEventListener('change', change)
}

export function useMascotOn() {
  const on = useUI((s) => s.mascot !== false)
  const still = React.useSyncExternalStore(subscribe, () => query().matches)
  return on && !still
}
