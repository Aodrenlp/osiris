// Iris: the mascot that lives on the message box. It stands still on its top edge, a bit to the right, in a lane of its
// own (so it never covers a line of text) and moves with the box because it is part of it. It only blinks and breathes.
// It never takes a click, stays away with « reduce motion », and Settings -> Appearance turns it off.
import { Mascot } from './Mascot'
import { useMascotOn } from './useMascotOn'

/** Put by the message box above itself: nothing when it is turned off or when the device asks for less motion. */
export function Companion() {
  if (!useMascotOn()) return null
  return (
    <div aria-hidden data-capture-skip className="mx-lane pointer-events-none relative h-8">
      <div data-testid="iris-companion" className="absolute right-4 bottom-0 h-8 w-[30px]">
        <Mascot className="size-full" />
      </div>
    </div>
  )
}
