// Iris: rename a project, a topic or a conversation from anywhere (right click / long press menus, ⋯ menu of a project,
// Projet / Sessions, the conversation switcher). One window, mounted once in the shell (`RenameHost`), opened by
// `openRename(...)`: a menu item can open it even though the menu closes (and unmounts) at once.
// A project or a topic is a folder: its name becomes a slug ("Course à pied" -> course-a-pied, shown "Course a pied");
// the server moves the folder and remaps its conversations (refused while one of them is running). A conversation's
// title is free text.
import { renameInLayout } from './rangement'
import * as React from 'react'
import { useLocation, useNavigate } from 'react-router'
import { usePatchProject, usePatchSession, usePatchTopic } from '@/lib/queries'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Input, toast } from '@/components/ui'
import { errorMessage, isApiError } from '@/lib/api'
import { slugify, SLUG_RE } from '@/lib/utils'
import { projectLabel } from '@/components/shell/IrisSidebar'
import type { Session } from '@/lib/types'

export type RenameTarget = { kind: 'project'; project: string } | { kind: 'topic'; project: string; topic: string } | { kind: 'session'; s: Session }

let current: RenameTarget | null = null
const subs = new Set<() => void>()
const set = (t: RenameTarget | null) => {
  current = t
  subs.forEach((f) => f())
}
/** Open the rename window (call it from a menu's onSelect). */
export const openRename = (t: RenameTarget) => window.setTimeout(() => set(t), 0) // after the menu has closed and given the focus back
const useTarget = () =>
  React.useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => current,
  )

/** The unfolded projects of the bar are kept by name: a renamed project stays unfolded. */
function keepUnfolded(old: string, now: string) {
  const K = 'iris-unfolded-projects'
  try {
    const l: string[] = JSON.parse(localStorage.getItem(K) || '[]')
    if (l.includes(old)) localStorage.setItem(K, JSON.stringify(l.map((n) => (n === old ? now : n))))
  } catch {
    /* private mode */
  }
}

export function RenameHost() {
  const t = useTarget()
  if (!t) return null
  return <RenameDialog key={t.kind === 'session' ? t.s.id : t.kind === 'topic' ? `${t.project}/${t.topic}` : t.project} t={t} onClose={() => set(null)} />
}

function RenameDialog({ t, onClose }: { t: RenameTarget; onClose: () => void }) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const patchProject = usePatchProject()
  const patchTopic = usePatchTopic()
  const patchSession = usePatchSession()
  const isSlug = t.kind !== 'session'
  const initial = t.kind === 'session' ? t.s.title || '' : projectLabel(t.kind === 'project' ? t.project : t.topic)
  const oldName = t.kind === 'project' ? t.project : t.kind === 'topic' ? t.topic : ''
  const [v, setV] = React.useState(initial)
  const [err, setErr] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  // the menu that opened this window gives the focus back to its button a moment later: take it back during the first
  // half second (old name selected), then leave it alone
  const input = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    const end = Date.now() + 500
    let raf = 0
    let first = true
    const grab = () => {
      const el = input.current
      if (el && (first || document.activeElement !== el)) {
        el.focus()
        if (first || el.value === initial) el.select()
        first = false
      }
      if (Date.now() < end) raf = requestAnimationFrame(grab)
    }
    raf = requestAnimationFrame(grab)
    return () => cancelAnimationFrame(raf)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const slug = slugify(v)
  const what = t.kind === 'project' ? 'le projet' : t.kind === 'topic' ? 'le sujet' : 'la conversation'

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const value = isSlug ? slug : v.trim()
    if (isSlug ? !SLUG_RE.test(value) : !value) return setErr('Nom vide ou invalide.')
    if (isSlug ? value === oldName : value === initial) return onClose()
    setBusy(true)
    setErr(null)
    try {
      if (t.kind === 'session') await patchSession.mutateAsync({ id: t.s.id, title: value })
      else if (t.kind === 'topic') await patchTopic.mutateAsync({ project: t.project, topic: t.topic, name: value })
      else {
        await patchProject.mutateAsync({ project: t.project, name: value })
        keepUnfolded(t.project, value)
        void renameInLayout(t.project, value).catch(() => undefined)
        const here = `/p/${encodeURIComponent(t.project)}`
        if (pathname === here) navigate(`/p/${encodeURIComponent(value)}${search}`, { replace: true })
      }
      toast.success(t.kind === 'session' ? 'Conversation renommée.' : `${t.kind === 'project' ? 'Projet' : 'Sujet'} renommé : « ${projectLabel(value)} ».`)
      onClose()
    } catch (x) {
      setErr(
        isApiError(x, 'exists')
          ? 'Ce nom est déjà pris.'
          : isApiError(x, 'has_running_sessions')
            ? 'Une conversation tourne encore ici : attends qu\'elle finisse (ou arrête-la), puis renomme.'
            : errorMessage(x),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md" data-iris-rename>
        <form onSubmit={submit} className="grid gap-3" noValidate>
          <DialogTitle>Renommer {what}</DialogTitle>
          {isSlug && <DialogDescription>Son dossier change de nom ; ses conversations suivent.</DialogDescription>}
          <Input
            ref={input}
            autoFocus
            value={v}
            onChange={(e) => setV(e.target.value)}
            maxLength={isSlug ? 48 : 120}
            autoComplete="off"
            aria-label="Nouveau nom"
          />
          {isSlug && v.trim() && slug && projectLabel(slug) !== v.trim() && <p className="-mt-1 text-xs text-muted-foreground">Affiché « {projectLabel(slug)} »</p>}
          {err && <p className="-mt-1 text-xs text-destructive">{err}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit" loading={busy}>
              Renommer
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
