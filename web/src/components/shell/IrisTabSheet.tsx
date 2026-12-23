// Iris - touch layout: the Projets, Agents and Apps tabs (TouchTabBar) open a sheet that rises from the bottom, just above
// the tab bar, which stays on screen and usable (tap the same tab to close it, another one to switch). Mounted by
// AppShell in the column of the page, under the tab bar: the sheet slides out from behind it. Closed by a tap on the
// dimmed page, Escape, a swipe down, or any navigation (TouchDrawers).
import * as React from 'react'
import { cn } from '@/lib/utils'
import { useTouchNav } from './TouchNav'

const IrisTouchProjects = React.lazy(() => import('./IrisSidebar').then((m) => ({ default: m.IrisTouchProjects })))
const IrisTouchMenu = React.lazy(() => import('./IrisSidebar').then((m) => ({ default: m.IrisTouchMenu })))
const IrisTouchAgents = React.lazy(() => import('./IrisTouchAgents').then((m) => ({ default: m.IrisTouchAgents })))

type Kind = 'projects' | 'agents' | 'menu'
const NAMES: Record<Kind, string> = { projects: 'Sessions', agents: 'Agents', menu: 'Apps' }
const OUT_MS = 190

export function IrisTabSheet() {
  const sheet = React.useRef<HTMLDivElement>(null)
  const panel = useTouchNav((s) => s.panel)
  const setPanel = useTouchNav((s) => s.setPanel)
  const want: Kind | null = panel === 'projects' || panel === 'agents' || panel === 'menu' ? panel : null
  // the sheet stays mounted while it slides away: `shown` keeps the last one open
  const [shown, setShown] = React.useState<Kind | null>(want)
  const kind = want ?? shown
  const leaving = !want && !!shown
  React.useEffect(() => {
    if (want) {
      setShown(want)
      const n = sheet.current // back from a swipe that closed it
      if (n) n.style.transition = n.style.transform = ''
      return
    }
    const id = window.setTimeout(() => setShown(null), OUT_MS)
    return () => window.clearTimeout(id)
  }, [want])
  const close = React.useCallback(() => setPanel(null), [setPanel])

  React.useEffect(() => {
    if (!want) return
    const onKey = (e: KeyboardEvent) => {
      // a dialog opened from the sheet (new project, logo) handles its own Escape
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"], [role="alertdialog"]')) close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [want, close])

  useSwipeDown(sheet, close, !!want)

  if (!kind) return null
  return (
    <>
      <div
        aria-hidden
        onClick={close}
        data-state={leaving ? 'closed' : 'open'}
        className="absolute inset-x-0 top-0 bottom-[var(--mx-tabbar-h,0px)] z-40 bg-overlay data-[state=closed]:animate-overlay-out data-[state=open]:animate-overlay-in"
      />
      <div
        ref={sheet}
        role="dialog"
        aria-modal="false"
        aria-label={NAMES[kind]}
        data-testid="iris-tab-sheet"
        data-level={kind}
        data-state={leaving ? 'closed' : 'open'}
        data-touch-layer=""
        style={{ '--safe-bottom': '0px' } as React.CSSProperties}
        className={cn(
          'absolute inset-x-0 bottom-[var(--mx-tabbar-h,0px)] z-40 flex flex-col overflow-hidden rounded-t-[22px] border-t border-border bg-sidebar mx-wall text-foreground',
          'max-h-[calc(100%-var(--mx-tabbar-h,0px)-var(--safe-top)-1.25rem)] shadow-[0_-12px_40px_-12px_rgb(0_0_0/0.35)]',
          'pr-[var(--safe-right)] pl-[var(--safe-left)] will-change-transform',
          'data-[state=closed]:animate-sheet-down data-[state=open]:animate-sheet-up',
          'h-[min(78%,680px)]',
        )}
      >
        {/* the grab handle */}
        <div aria-hidden className="flex shrink-0 justify-center pt-2 pb-1">
          <span className="h-[5px] w-9 rounded-full bg-muted-foreground/30" />
        </div>
        <React.Suspense fallback={null}>{kind === 'projects' ? <IrisTouchProjects sheet /> : kind === 'agents' ? <IrisTouchAgents /> : <IrisTouchMenu sheet />}</React.Suspense>
      </div>
    </>
  )
}

/** Drag the sheet down from its handle, a header, or a list already scrolled to its top: past 90 px (or a flick) it
 *  closes, otherwise it springs back. */
function useSwipeDown(ref: React.RefObject<HTMLDivElement | null>, onClose: () => void, on: boolean) {
  React.useEffect(() => {
    const node = ref.current
    if (!on || !node) return
    let y0 = 0
    let t0 = 0
    let dy = 0
    let dragging = false
    let armed = false
    const scroller = (el: EventTarget | null): HTMLElement | null => {
      for (let n = el instanceof HTMLElement ? el : null; n && n !== node; n = n.parentElement) {
        const o = getComputedStyle(n).overflowY
        if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n
      }
      return null
    }
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      const s = scroller(e.target)
      armed = !s || s.scrollTop <= 0
      dragging = false
      dy = 0
      y0 = e.touches[0].clientY
      t0 = performance.now()
    }
    const move = (e: TouchEvent) => {
      if (!armed) return
      const d = e.touches[0].clientY - y0
      if (!dragging) {
        if (d < 6) {
          if (d < -2) armed = false // going up: the list scrolls
          return
        }
        dragging = true
        node.style.transition = 'none'
      }
      dy = Math.max(0, d)
      node.style.transform = `translateY(${dy}px)`
      if (e.cancelable) e.preventDefault()
    }
    const end = () => {
      if (!dragging) return
      dragging = false
      armed = false
      const fast = dy / Math.max(1, performance.now() - t0) > 0.6
      if (dy > 90 || (fast && dy > 30)) {
        node.style.transition = `transform ${OUT_MS}ms cubic-bezier(0.32,0.72,0,1)`
        node.style.transform = 'translateY(100%)'
        onClose() // the sheet keeps its place off screen; the styles are cleared when it opens again
      } else {
        node.style.transition = 'transform 220ms cubic-bezier(0.16,1,0.3,1)'
        node.style.transform = ''
      }
    }
    node.addEventListener('touchstart', start, { passive: true })
    node.addEventListener('touchmove', move, { passive: false })
    node.addEventListener('touchend', end)
    node.addEventListener('touchcancel', end)
    return () => {
      node.removeEventListener('touchstart', start)
      node.removeEventListener('touchmove', move)
      node.removeEventListener('touchend', end)
      node.removeEventListener('touchcancel', end)
    }
  }, [ref, onClose, on])
}
