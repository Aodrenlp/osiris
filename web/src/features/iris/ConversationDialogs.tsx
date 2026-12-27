// Iris: the two windows of a conversation, mounted once in the shell (`ConversationHost`): move it to a topic or a
// project, and merge two of them (see conversations.ts).
import * as React from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Hash, Merge } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Input, toast } from '@/components/ui'
import { projectLabel, ProjectIcon, useVisibleProjects } from '@/components/shell/IrisSidebar'
import { useSessions } from '@/lib/queries'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { Session } from '@/lib/types'
import { useSessionTools } from './structure'
import { useConversations } from './conversations'

const title = (s: Session) => s.title || 'Sans titre'
const projectOf = (path: string) => /^projects\/([^/]+)/.exec(path)?.[1] || ''
const placeOf = (path: string) => {
  const [, p, t] = /^projects\/([^/]+)(?:\/topics\/([^/]+))?/.exec(path) || []
  return p ? `${projectLabel(p)}${t ? ` · ${projectLabel(t)}` : ''}` : ''
}
const row = 'flex w-full min-w-0 items-center gap-2 rounded-md px-2.5 py-2 text-left text-[14px] hover:bg-accent disabled:opacity-50 disabled:hover:bg-transparent max-md:py-2.5 max-md:text-[15px]'

export function ConversationHost() {
  const { picked, moving, merging } = useConversations()
  React.useEffect(() => {
    if (!picked) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && useConversations.setState({ picked: null })
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [picked])
  return (
    <>
      {moving && <MoveDialog s={moving} onClose={() => useConversations.setState({ moving: null })} />}
      {merging && <MergeDialog key={merging.a.id} a={merging.a} first={merging.b} onClose={() => useConversations.setState({ merging: null })} />}
    </>
  )
}

function MoveDialog({ s, onClose }: { s: Session; onClose: () => void }) {
  const projects = useVisibleProjects()
  const { move } = useSessionTools()
  const go = (path: string, name: string) => {
    move(s, { path, name })
    onClose()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[80dvh] flex-col gap-3 md:max-w-sm">
        <DialogTitle className="text-[16px]">Déplacer « {title(s)} »</DialogTitle>
        <DialogDescription className="sr-only">Choisis le sujet où ranger cette conversation.</DialogDescription>
        <div className="-mx-2 min-h-0 flex-1 overflow-y-auto">
          {projects.map((p) => (
            <div key={p.name} className="mb-1">
              {p.topics.length ? (
                <>
                  <div className="flex items-center gap-2 px-2.5 py-1 text-[13px] font-semibold">
                    <ProjectIcon p={p} size={16} /> <span className="truncate">{projectLabel(p.name)}</span>
                  </div>
                  {p.topics.map((t) => (
                    <button key={t.path} type="button" disabled={t.path === s.path} onClick={() => go(t.path, t.name)} className={cn(row, 'pl-7')}>
                      <Hash className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="flex-1 truncate">{projectLabel(t.name)}</span>
                      {t.path === s.path && <span className="text-xs text-muted-foreground">ici</span>}
                    </button>
                  ))}
                </>
              ) : (
                <button type="button" disabled={p.path === s.path} onClick={() => go(p.path, p.name)} className={cn(row, 'font-semibold')}>
                  <ProjectIcon p={p} size={16} /> <span className="truncate">{projectLabel(p.name)}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** First the second conversation (unless both were picked), then which one stays. */
function MergeDialog({ a, first, onClose }: { a: Session; first: Session | null; onClose: () => void }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { data } = useSessions(null)
  const [b, setB] = React.useState(first)
  const [keep, setKeep] = React.useState(first?.id ?? '')
  const [q, setQ] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const near = (s: Session) => Number(projectOf(s.path) === projectOf(a.path))
  const others = (data || [])
    .filter((s) => !s.archived && s.id !== a.id && s.path.startsWith('projects/') && !s.path.includes('/agents/'))
    .filter((s) => title(s).toLowerCase().includes(q.trim().toLowerCase()))
    .sort((x, y) => near(y) - near(x) || y.updated - x.updated)
    .slice(0, 40)

  const merge = async () => {
    if (!b) return
    const into = keep === a.id ? a : b
    const from = into === a ? b : a
    setBusy(true)
    try {
      await api.post('/api/ext/memoire/absorber', { from: from.id, into: into.id })
      await qc.invalidateQueries({ queryKey: ['sessions'] })
      toast.success('Conversations fusionnées.')
      onClose()
      navigate(`/p/${encodeURIComponent(projectOf(into.path))}?s=${into.id}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="flex max-h-[80dvh] flex-col gap-3 md:max-w-md" data-testid="iris-merge">
        {!b ? (
          <>
            <DialogTitle className="text-[16px]">Fusionner « {title(a)} » avec…</DialogTitle>
            <DialogDescription className="sr-only">Choisis la deuxième conversation.</DialogDescription>
            <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher une conversation" />
            <div className="-mx-2 min-h-0 flex-1 overflow-y-auto">
              {others.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setB(s)
                    setKeep(s.id)
                  }}
                  className={row}
                >
                  <span className="flex-1 truncate">{title(s)}</span>
                  <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">{placeOf(s.path)}</span>
                </button>
              ))}
              {!others.length && <p className="px-2.5 py-3 text-sm text-muted-foreground">Aucune autre conversation.</p>}
            </div>
          </>
        ) : (
          <>
            <DialogTitle className="text-[16px]">Laquelle reste ?</DialogTitle>
            <div role="radiogroup" className="grid grid-cols-1 gap-2">
              {[a, b].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={keep === s.id}
                  onClick={() => setKeep(s.id)}
                  className={cn('flex min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5 text-left', keep === s.id ? 'border-primary bg-primary/5' : 'hover:bg-accent')}
                >
                  <span className={cn('size-3.5 shrink-0 rounded-full border', keep === s.id && 'border-4 border-primary')} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{title(s)}</span>
                    <span className="block truncate text-xs text-muted-foreground">{placeOf(s.path)}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{keep === s.id ? 'reste' : 'archivée'}</span>
                </button>
              ))}
            </div>
            <DialogDescription className="text-[13px]">
              L'IA lit l'autre en entier et fait le point dans celle qui reste (cela compte comme un message). L'autre est ensuite archivée : rien n'est effacé, tu peux la restaurer.
            </DialogDescription>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose} disabled={busy}>
                Annuler
              </Button>
              <Button onClick={merge} disabled={busy}>
                <Merge /> {busy ? 'Fusion…' : 'Fusionner'}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
