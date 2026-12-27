// Iris: the mascot inside the conversation while Claude works. One shape per kind of step: it wonders, reads, searches,
// writes, runs a command, goes out on the web, or calls a second one.
import * as React from 'react'
import { cn } from '@/lib/utils'
import type { ToolKind } from '@/lib/types'
import { Mascot, type MascotPose } from './Mascot'
import { Props, type Fx } from './props'

type Frame = MascotPose & { fx?: Fx }
type Form = 'think' | 'read' | 'search' | 'write' | 'shell' | 'web' | 'team' | 'other'

const FORMS: Record<Form, Frame[]> = {
  think: [
    { fx: 'think', look: [1, -1], armR: [-3, -1] },
    { fx: 'think', look: [1, -1], armR: [-3, -1] },
    { fx: 'think', look: [-1, -1], armR: [-3, -1] },
    { fx: 'think', eyes: 'blink', armR: [-3, -1] },
    { fx: 'question', look: [0, -1], armL: [0, -3] },
  ],
  read: [
    { fx: 'page', look: [1, 1], armR: [0, -1] },
    { fx: 'page', look: [2, 1], armR: [0, -1] },
    { fx: 'page', look: [1, 1], armR: [0, -1] },
    { fx: 'page', eyes: 'blink', armR: [0, -2] },
  ],
  search: [
    { fx: 'glass', look: [2, 0], armR: [0, -2] },
    { fx: 'glass', look: [1, -1], armR: [0, -3] },
    { fx: 'glass', eyes: 'wide', armR: [0, -2] },
  ],
  write: [
    { fx: 'pen', look: [1, 1], armR: [0, -1] },
    { fx: 'pen', look: [1, 1], armR: [-1, 1] },
  ],
  shell: [
    { fx: 'screen', look: [2, 0], armL: [0, 0], armR: [0, -2] },
    { fx: 'screen', look: [2, 0], armL: [0, -2], armR: [0, 0] },
  ],
  web: [
    { fx: 'globe', look: [1, -1], armR: [0, -3] },
    { fx: 'globe', look: [2, 0], armR: [0, -2], walking: true },
  ],
  team: [
    { eyes: 'happy', armR: [0, -4] },
    { eyes: 'happy', armR: [0, -2] },
  ],
  other: [
    { fx: 'juggle', look: [-1, -1], armL: [0, -3], armR: [0, -1] },
    { fx: 'juggle', look: [1, -1], armL: [0, -1], armR: [0, -3] },
  ],
}

const OF_KIND: Partial<Record<ToolKind, Form>> = {
  read: 'read', search: 'search', write: 'write', edit: 'write', shell: 'shell', fetch: 'web', web_search: 'web', subagent: 'team',
}

export function MascotWorking({ kind, big, small }: { /** the step in progress; none while it is still thinking */ kind?: ToolKind; big?: boolean; /** in a line of a list */ small?: boolean }) {
  const form: Form = kind ? (OF_KIND[kind] ?? 'other') : 'think'
  const [tick, setTick] = React.useState(0)
  React.useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 420)
    return () => clearInterval(id)
  }, [])
  const { fx = null, ...pose } = FORMS[form][tick % FORMS[form].length]!
  return (
    <span aria-hidden data-capture-skip data-mascot-form={form} className={cn('relative inline-block shrink-0', big ? 'mr-3 h-[50px] w-12' : small ? 'mr-1 h-[22px] w-[21px]' : 'mr-3 h-[36px] w-[34px]')}>
      <Mascot {...pose} className="size-full" />
      <Props fx={fx} />
      {form === 'team' && (
        <span className="absolute -right-2 bottom-0 h-1/2 w-1/2">
          <Mascot eyes="open" walking className="size-full" />
        </span>
      )}
    </span>
  )
}
