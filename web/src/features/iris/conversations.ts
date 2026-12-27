// Iris: conversations handled by hand. In the bar, drag one up or down in its topic (the order is saved in the topic,
// the same on every device), or onto a topic or a project to move it there. Two conversations picked (⌘ / Ctrl click,
// or « Fusionner avec… » in their menu) merge: one stays and takes in the other, which is archived. The dialogs are in
// ConversationDialogs.tsx; a phone has no drag, it uses « Déplacer… » and « Fusionner avec… » (long press).
import * as React from 'react'
import { create } from 'zustand'
import { toast } from '@/components/ui'
import type { Session } from '@/lib/types'

/* ------------------------------------------------------------------ the order chosen by hand */

/** By date, unless the topic was ordered by hand (the order Harness keeps in the topic): then that order, the
 *  conversations it does not know yet (new ones) on top. */
export function sortSessions(list: Session[], saved?: string[]): Session[] {
  const byDate = [...list].sort((a, b) => b.updated - a.updated)
  if (!saved?.length) return byDate
  const at = new Map(saved.map((id, i) => [id, i]))
  return [...byDate.filter((s) => !at.has(s.id)), ...byDate.filter((s) => at.has(s.id)).sort((a, b) => at.get(a.id)! - at.get(b.id)!)]
}

/* ------------------------------------------------------------------ drag */

const TYPE = 'application/x-iris-conversation'
let dragged: Session | null = null

const mark = (el: HTMLElement | null) => {
  document.querySelectorAll('[data-drop]').forEach((x) => x !== el && x.removeAttribute('data-drop'))
}
const below = (e: React.DragEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect()
  return e.clientY > r.top + r.height / 2
}

export const dragConversation = (s: Session) => ({
  draggable: true,
  onDragStart: (e: React.DragEvent) => {
    e.stopPropagation()
    dragged = s
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData(TYPE, s.id)
  },
  onDragEnd: () => {
    dragged = null
    mark(null)
  },
})

/** A place where a conversation can be dropped. `line`: a row (before / after it), else a whole zone. `takes` says no
 *  to leave the drop to the zone around. */
export function conversationDrop(onDrop: (s: Session, after: boolean) => void, { line = false, takes }: { line?: boolean; takes?: (s: Session) => boolean } = {}) {
  const mine = (e: React.DragEvent) => dragged && e.dataTransfer.types.includes(TYPE) && (!takes || takes(dragged))
  return {
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      if (!mine(e)) return
      e.preventDefault()
      e.stopPropagation()
      mark(e.currentTarget)
      e.currentTarget.setAttribute('data-drop', line ? (below(e) ? 'after' : 'before') : 'into')
    },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) e.currentTarget.removeAttribute('data-drop')
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      if (!mine(e)) return
      e.preventDefault()
      e.stopPropagation()
      const s = dragged!
      const after = below(e)
      dragged = null
      mark(null)
      onDrop(s, after)
    },
  }
}

/** Two sets of drop handlers on one element (a project's row takes projects and conversations). */
export function bothDrops<A extends object, B extends object>(a: A, b: B): A & B {
  const out = { ...a, ...b } as Record<string, unknown>
  for (const k of ['onDragOver', 'onDragLeave', 'onDrop']) {
    const x = (a as Record<string, unknown>)[k] as ((e: React.DragEvent) => void) | undefined
    const y = (b as Record<string, unknown>)[k] as ((e: React.DragEvent) => void) | undefined
    if (x && y)
      out[k] = (e: React.DragEvent) => {
        x(e)
        y(e)
      }
  }
  return out as A & B
}

/* ------------------------------------------------------------------ picked, being moved, being merged */

type State = { picked: Session | null; moving: Session | null; merging: { a: Session; b: Session | null } | null }
export const useConversations = create<State>(() => ({ picked: null, moving: null, merging: null }))

// after the menu has closed and given the focus back
export const openMove = (s: Session) => window.setTimeout(() => useConversations.setState({ moving: s, picked: null }), 0)
export const openMerge = (a: Session, b: Session | null = null) => window.setTimeout(() => {
  toast.dismiss(hint)
  useConversations.setState({ merging: { a, b }, picked: null })
}, 0)

let hint: string | number | undefined

/** ⌘ / Ctrl click: the first one is marked, the second one opens the merge. */
export function pick(s: Session) {
  const first = useConversations.getState().picked
  if (first?.id === s.id) useConversations.setState({ picked: null })
  else if (first) openMerge(first, s)
  else {
    useConversations.setState({ picked: s })
    hint = toast.info('⌘ + clic sur une deuxième conversation pour les fusionner.')
  }
}
