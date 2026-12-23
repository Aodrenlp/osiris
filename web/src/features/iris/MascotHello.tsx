// Iris: the mascot at the start of a conversation. It is simply there: it fades in, then only blinks and breathes.
import { cn } from '@/lib/utils'
import { Mascot } from './Mascot'

export function MascotHello({ big, className }: { big?: boolean; className?: string }) {
  return (
    <div data-mascot-hello={big ? 'big' : 'small'} data-capture-skip aria-hidden className={cn('pointer-events-none flex shrink-0 items-end justify-center', big ? 'h-44' : 'h-24', className)}>
      <div className={cn('mx-hello-actor', big ? 'h-[84px] w-20' : 'h-[50px] w-12')}>
        <Mascot className="size-full" />
      </div>
    </div>
  )
}
