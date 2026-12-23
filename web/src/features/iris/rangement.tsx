// Iris: the order of the projects and their folders (like the list folders of Daylist). One saved layout for every
// device (GET / POST /api/ext/connexions/rangement): `top` = the rows of the bar ("p:<project>" | "f:<folder>"),
// each folder holding its own projects. Drag with the mouse: before / after a row, or into a folder. On a phone
// (no drag) the same moves are in the project's and the folder's menu.
import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Button, Dialog, DialogContent, DialogTitle, Input, toast } from '@/components/ui'

export type Folder = { id: string; name: string; projects: string[] }
export type Layout = { folders: Folder[]; top: string[] }
export type Pos = 'before' | 'after' | 'into'

const URL = '/api/ext/connexions/rangement'
const KEY = ['iris-rangement'] as const
const EMPTY: Layout = { folders: [], top: [] }

/** The saved layout completed with what it does not know yet: a new project at the end (« general » first). Names
 *  that are not visible (archived) keep their place, the rows are filtered when drawn. */
export function complete(saved: Layout, names: string[]): Layout {
  const ids = new Set(saved.folders.map((f) => f.id))
  const filed = new Set(saved.folders.flatMap((f) => f.projects))
  const top = [...new Set(saved.top)].filter((k) => (k.startsWith('f:') ? ids.has(k.slice(2)) : !filed.has(k.slice(2))))
  const known = new Set(top)
  for (const f of saved.folders) if (!known.has(`f:${f.id}`)) top.push(`f:${f.id}`)
  for (const n of names) {
    if (filed.has(n) || known.has(`p:${n}`)) continue
    if (n === 'general') top.unshift(`p:${n}`)
    else top.push(`p:${n}`)
  }
  return { folders: saved.folders, top }
}

/** `drag` ("p:x" | "f:id") moved next to `target` (or into it; target "root" = the end of the bar). A folder never
 *  goes inside a folder. */
export function move(l: Layout, drag: string, target: string, pos: Pos): Layout {
  if (drag === target) return l
  const isFolder = drag.startsWith('f:')
  const name = drag.slice(2)
  const folders = l.folders.map((f) => ({ ...f, projects: isFolder ? [...f.projects] : f.projects.filter((p) => p !== name) }))
  const top = l.top.filter((k) => k !== drag)
  const insert = (list: string[], at: number, v: string) => list.splice(at < 0 ? list.length : at + (pos === 'after' ? 1 : 0), 0, v)
  if (target === 'root') top.push(drag)
  else if (pos === 'into' && target.startsWith('f:') && !isFolder) folders.find((f) => f.id === target.slice(2))?.projects.push(name)
  else if (top.includes(target)) insert(top, top.indexOf(target), drag)
  else {
    const holder = folders.find((f) => f.projects.includes(target.slice(2)))
    if (!holder) return l
    if (isFolder) insert(top, top.indexOf(`f:${holder.id}`), drag)
    else insert(holder.projects, holder.projects.indexOf(target.slice(2)), name)
  }
  return { folders, top }
}

/** One step up or down among its neighbours (phones, keyboard). */
export function step(l: Layout, key: string, dir: -1 | 1, visible: (key: string) => boolean): Layout {
  const name = key.slice(2)
  const holder = key.startsWith('p:') ? l.folders.find((f) => f.projects.includes(name)) : undefined
  const list = (holder ? holder.projects.map((p) => `p:${p}`) : l.top).filter(visible)
  const other = list[list.indexOf(key) + dir]
  return other ? move(l, key, other, dir < 0 ? 'before' : 'after') : l
}

export function useLayout(names: string[]) {
  const qc = useQueryClient()
  const { data, isSuccess } = useQuery({ queryKey: KEY, queryFn: () => api.get<Layout>(URL), staleTime: 30_000, retry: false })
  const save = useMutation({
    // one write at a time, in order: two quick drags never overwrite each other the wrong way round
    scope: { id: 'iris-rangement' },
    mutationFn: (l: Layout) => api.post<Layout>(URL, l),
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : String(e))
      void qc.invalidateQueries({ queryKey: KEY })
    },
  })
  const layout = complete(data || EMPTY, names)
  const change = (fn: (l: Layout) => Layout) => {
    if (!isSuccess) return // never write over a layout not read yet
    const next = fn(complete(qc.getQueryData<Layout>(KEY) || EMPTY, names))
    qc.setQueryData(KEY, next)
    save.mutate(next)
  }
  return { layout, change }
}

/** A renamed project keeps its place and its folder. */
export async function renameInLayout(from: string, to: string) {
  const l = await api.get<Layout>(URL)
  await api.post(URL, {
    folders: l.folders.map((f) => ({ ...f, projects: f.projects.map((p) => (p === from ? to : p)) })),
    top: l.top.map((k) => (k === `p:${from}` ? `p:${to}` : k)),
  })
}

export const newFolderId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

/* ------------------------------------------------------------------ drag */

const TYPE = 'application/x-iris-row'
let dragged: string | null = null

const mark = (el: HTMLElement | null) => {
  document.querySelectorAll('[data-drop]').forEach((x) => x !== el && x.removeAttribute('data-drop'))
}
function where(e: React.DragEvent<HTMLElement>, key: string, open: boolean): Pos {
  const r = e.currentTarget.getBoundingClientRect()
  const y = (e.clientY - r.top) / r.height
  if (key.startsWith('f:') && dragged?.startsWith('p:')) return y < 0.25 ? 'before' : y > 0.75 && !open ? 'after' : 'into'
  return y > 0.5 ? 'after' : 'before'
}

/** The drag props of a row. `open`: an unfolded folder (dropping on its lower edge goes inside it). */
export function dragRow(key: string, onDrop: (drag: string, target: string, pos: Pos) => void, open = false) {
  return {
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.stopPropagation()
      dragged = key
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData(TYPE, key)
    },
    ...dropTarget(key, onDrop, open),
    onDragEnd: () => {
      dragged = null
      mark(null)
    },
  }
}
export function dropTarget(key: string, onDrop: (drag: string, target: string, pos: Pos) => void, open = false) {
  return {
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      if (!dragged || !e.dataTransfer.types.includes(TYPE)) return
      e.preventDefault()
      e.stopPropagation()
      if (dragged === key) return mark(null)
      const el = e.currentTarget
      mark(el)
      el.setAttribute('data-drop', key === 'root' ? 'before' : where(e, key, open))
    },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) e.currentTarget.removeAttribute('data-drop')
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      if (!dragged || !e.dataTransfer.types.includes(TYPE)) return
      e.preventDefault()
      e.stopPropagation()
      const from = dragged
      const pos = where(e, key, open)
      dragged = null
      mark(null)
      onDrop(from, key, pos)
    },
  }
}

/* ------------------------------------------------------------------ the folder's name */

export function FolderDialog({ initial, onClose, onSave }: { initial: string; onClose: () => void; onSave: (name: string) => void }) {
  const [v, setV] = React.useState(initial)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogTitle>{initial ? 'Renommer le dossier' : 'Nouveau dossier'}</DialogTitle>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!v.trim()) return
            onSave(v.trim())
            onClose()
          }}
        >
          <Input autoFocus value={v} onChange={(e) => setV(e.target.value)} placeholder="Pro, Perso, Clients…" maxLength={80} />
          <Button type="submit" disabled={!v.trim()}>
            {initial ? 'Renommer' : 'Créer'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
