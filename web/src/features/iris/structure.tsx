// Iris: tidy a project. Right click (long press on a phone) on a conversation: archive or delete it; on a topic: a new
// conversation in it, or delete it. "Projet / Sessions" (right click on a project, its ⋯ menu): the whole structure of
// the project - its topics and their conversations - where a conversation is dragged to another topic (or sent there
// by its "Déplacer" menu on a phone), a topic is created or deleted, an archived conversation restored or deleted.
import * as React from 'react'
import { useNavigate } from 'react-router'
import { Archive, ArchiveRestore, FolderInput, FolderPlus, GripVertical, Hash, Merge, MessageSquarePlus, Pencil, Trash2 } from 'lucide-react'
import { useDeleteSession, useDeleteTopic, usePatchSession, useSessions } from '@/lib/queries'
import { cn } from '@/lib/utils'
import type { Project, Session } from '@/lib/types'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  confirm,
  toast,
} from '@/components/ui'
import { projectLabel } from '@/components/shell/IrisSidebar'
import { openRename } from './rename'
import { openMerge, openMove } from './conversations'

const NewTopicDialog = React.lazy(() => import('@/pages/sessions/Tree').then((m) => ({ default: m.NewTopicDialog })))
type Topic = Project['topics'][number]

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Archive / restore / delete one conversation (delete asks first: it goes to the Trash). */
export function useSessionTools() {
  const patch = usePatchSession()
  const del = useDeleteSession()
  const archive = (s: Session, archived = true) =>
    patch.mutate({ id: s.id, archived }, { onSuccess: () => toast.success(archived ? 'Conversation archivée.' : 'Conversation restaurée.'), onError: (e) => toast.error(errText(e)) })
  const remove = async (s: Session) => {
    const ok = await confirm({
      title: `Supprimer « ${s.title || 'Sans titre'} » ?`,
      description: 'La conversation part dans la Corbeille (Réglages → Corbeille), d\'où tu peux encore la restaurer.',
      destructive: true,
      confirmText: 'Supprimer',
    })
    if (ok) del.mutate(s.id, { onSuccess: () => toast.success('Conversation supprimée.'), onError: (e) => toast.error(errText(e)) })
  }
  const move = (s: Session, to: Topic | { path: string; name: string }, then?: () => void) => {
    if (s.path === to.path) return
    if (s.state === 'running') return void toast.error('Cette conversation travaille encore : déplace-la quand elle a fini.')
    patch.mutate(
      { id: s.id, path: to.path },
      {
        onSuccess: () => {
          toast.success(`Rangée dans « ${projectLabel(to.name) || 'le projet'} ».`)
          then?.()
        },
        onError: (e) => toast.error(errText(e)),
      },
    )
  }
  return { archive, remove, move }
}

/** The right click menu of a conversation. */
export function SessionMenuItems({ s }: { s: Session }) {
  const { archive, remove } = useSessionTools()
  return (
    <>
      <DropdownMenuItem onSelect={() => openRename({ kind: 'session', s })}>
        <Pencil /> Renommer…
      </DropdownMenuItem>
      {/* an agent's runs stay in its own folder */}
      {!s.archived && s.path.startsWith('projects/') && !s.path.includes('/agents/') && (
        <>
          <DropdownMenuItem onSelect={() => openMove(s)}>
            <FolderInput /> Déplacer…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openMerge(s)}>
            <Merge /> Fusionner avec…
          </DropdownMenuItem>
        </>
      )}
      <DropdownMenuItem onSelect={() => archive(s, !s.archived)}>
        {s.archived ? <ArchiveRestore /> : <Archive />} {s.archived ? 'Restaurer' : 'Archiver'}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => remove(s)} className="text-destructive focus:text-destructive">
        <Trash2 /> Supprimer
      </DropdownMenuItem>
    </>
  )
}

/** Delete a topic (its folder and conversations go to the Trash): the name is typed to confirm. */
export function useRemoveTopic() {
  const del = useDeleteTopic()
  return async (project: string, tp: Topic) => {
    const ok = await confirm({
      title: `Supprimer le sujet « ${projectLabel(tp.name)} » ?`,
      description: 'Le sujet et ses conversations partent dans la Corbeille. Saisis son nom pour confirmer.',
      destructive: true,
      confirmText: 'Supprimer',
      typeToConfirm: tp.name,
    })
    if (ok) del.mutate({ project, topic: tp.name }, { onSuccess: () => toast.success('Sujet supprimé.'), onError: (e) => toast.error(errText(e)) })
  }
}

/** The right click menu of a topic. */
export function TopicMenuItems({ p, tp, onNew }: { p: Project; tp: Topic; onNew: () => void }) {
  const removeTopic = useRemoveTopic()
  return (
    <>
      <DropdownMenuItem onSelect={onNew}>
        <MessageSquarePlus /> Nouvelle conversation
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => openRename({ kind: 'topic', project: p.name, topic: tp.name })}>
        <Pencil /> Renommer le sujet…
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => removeTopic(p.name, tp)} className="text-destructive focus:text-destructive">
        <Trash2 /> Supprimer le sujet
      </DropdownMenuItem>
    </>
  )
}

const ago = (sec: number) => {
  const d = new Date(sec * 1000)
  const days = (Date.now() - d.getTime()) / 86_400_000
  return days < 1 ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

/** Projet / Sessions: the structure of a project, to tidy it. */
export function StructureDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const navigate = useNavigate()
  const { data: all } = useSessions(null)
  const { data: archivedAll } = useSessions(null, true)
  const tools = useSessionTools()
  const removeTopic = useRemoveTopic()
  const [adding, setAdding] = React.useState(false)
  const [over, setOver] = React.useState<string | null>(null)
  const [showArchived, setShowArchived] = React.useState(false)
  const inProject = (s: Session) => s.path === project.path || s.path.startsWith(`${project.path}/`)
  const mine = (all || []).filter((s) => !s.archived && inProject(s))
  const archived = (archivedAll || []).filter((s) => s.archived && inProject(s)).sort((a, b) => b.updated - a.updated)
  const zones: { tp: Topic | null; path: string; name: string }[] = [
    ...(mine.some((s) => s.path === project.path) || !project.topics.length ? [{ tp: null, path: project.path, name: '' }] : []),
    ...project.topics.map((tp) => ({ tp, path: tp.path, name: tp.name })),
  ]
  const of = (path: string) => mine.filter((s) => s.path === path).sort((a, b) => b.updated - a.updated)
  const byId = (id: string) => mine.find((s) => s.id === id)
  const proj = `/p/${encodeURIComponent(project.name)}`
  const openSession = (s: Session) => {
    onClose()
    navigate(`${proj}?s=${s.id}`)
  }

  const row = (s: Session) => (
    <li
      key={s.id}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/x-iris-session', s.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      className="group flex min-w-0 items-center gap-1.5 rounded-md py-1 pr-1 pl-0.5 hover:bg-accent/60 max-md:py-1.5"
    >
      <GripVertical className="size-3.5 shrink-0 cursor-grab text-muted-foreground/50 max-md:hidden" />
      <button type="button" onClick={() => openSession(s)} className="min-w-0 flex-1 truncate text-left text-[13.5px] max-md:pl-1.5 max-md:text-[15px]">
        {s.title || 'Sans titre'}
      </button>
      <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{ago(s.updated)}</span>
      <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 max-md:opacity-100">
        <button type="button" aria-label="Renommer" title="Renommer" onClick={() => openRename({ kind: 'session', s })} className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground max-md:size-9">
          <Pencil className="size-3.5 max-md:size-4" />
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label="Déplacer vers un sujet" title="Déplacer vers…" className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground max-md:size-9">
              <FolderInput className="size-3.5 max-md:size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            <DropdownMenuLabel>Déplacer vers</DropdownMenuLabel>
            {zones.map((z) => (
              <DropdownMenuItem key={z.path} disabled={z.path === s.path} onSelect={() => tools.move(s, { path: z.path, name: z.name })}>
                <Hash /> {z.name ? projectLabel(z.name) : 'Sans sujet'}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <button type="button" aria-label="Archiver" title="Archiver" onClick={() => tools.archive(s)} className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground max-md:size-9">
          <Archive className="size-3.5 max-md:size-4" />
        </button>
        <button type="button" aria-label="Supprimer" title="Supprimer" onClick={() => tools.remove(s)} className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-destructive max-md:size-9">
          <Trash2 className="size-3.5 max-md:size-4" />
        </button>
      </div>
    </li>
  )

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="flex flex-col gap-0 p-0 md:h-[min(84dvh,760px)] md:max-w-xl md:p-0" data-testid="iris-structure">
          <div className="shrink-0 border-b px-5 pt-5 pb-3">
            <DialogTitle className="text-[17px]">Projet / Sessions · {projectLabel(project.name)}</DialogTitle>
            <DialogDescription className="mt-1 text-[13px]">
              Glisse une conversation vers un autre sujet pour la ranger (sur téléphone : son bouton Déplacer).
            </DialogDescription>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
            {zones.map((z) => {
              const list = of(z.path)
              return (
                <section
                  key={z.path}
                  onDragOver={(e) => {
                    if (!e.dataTransfer.types.includes('text/x-iris-session')) return
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                    if (over !== z.path) setOver(z.path)
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    setOver(null)
                    const s = byId(e.dataTransfer.getData('text/x-iris-session'))
                    if (s) tools.move(s, { path: z.path, name: z.name })
                  }}
                  className={cn('mb-2 rounded-lg border border-transparent p-1.5 transition-colors', over === z.path && 'border-primary/50 bg-primary/5')}
                >
                  <div className="group/tp flex items-center gap-1.5 px-1.5 pb-1 text-[13px] font-semibold">
                    <Hash className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{z.name ? projectLabel(z.name) : 'Sans sujet'}</span>
                    <span className="text-[11px] font-normal text-muted-foreground tabular-nums">{list.length}</span>
                    <button
                      type="button"
                      aria-label="Nouvelle conversation dans ce sujet"
                      title="Nouvelle conversation"
                      onClick={() => {
                        onClose()
                        navigate(`${proj}?s=new&in=${encodeURIComponent(z.path)}`)
                      }}
                      className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground max-md:size-9"
                    >
                      <MessageSquarePlus className="size-3.5 max-md:size-4" />
                    </button>
                    {z.tp && (
                      <button type="button" aria-label="Renommer le sujet" title="Renommer le sujet" onClick={() => openRename({ kind: 'topic', project: project.name, topic: z.tp!.name })} className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground max-md:size-9">
                        <Pencil className="size-3.5 max-md:size-4" />
                      </button>
                    )}
                    {z.tp && (
                      <button type="button" aria-label="Supprimer le sujet" title="Supprimer le sujet" onClick={() => removeTopic(project.name, z.tp!)} className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-destructive max-md:size-9">
                        <Trash2 className="size-3.5 max-md:size-4" />
                      </button>
                    )}
                  </div>
                  <ul className="grid grid-cols-1 gap-px">{list.map(row)}</ul>
                  {!list.length && <p className="px-2 py-2 text-[12px] text-muted-foreground">Aucune conversation : dépose-en une ici.</p>}
                </section>
              )
            })}
            <button type="button" onClick={() => setAdding(true)} className="mt-1 flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground">
              <FolderPlus className="size-4" /> Nouveau sujet
            </button>
            {archived.length > 0 && (
              <div className="mt-3 border-t pt-3">
                <button type="button" onClick={() => setShowArchived(!showArchived)} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] text-muted-foreground hover:text-foreground">
                  <Archive className="size-4" /> Conversations archivées <span className="tabular-nums">{archived.length}</span>
                  <span className="ml-auto text-xs">{showArchived ? 'Masquer' : 'Afficher'}</span>
                </button>
                {showArchived && (
                  <ul className="mt-1 grid grid-cols-1 gap-px">
                    {archived.map((s) => (
                      <li key={s.id} className="flex min-w-0 items-center gap-1.5 rounded-md py-1 pr-1 pl-2.5 hover:bg-accent/60">
                        <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">{s.title || 'Sans titre'}</span>
                        <button type="button" onClick={() => tools.archive(s, false)} className="flex items-center gap-1 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-background hover:text-foreground">
                          <ArchiveRestore className="size-3.5" /> Restaurer
                        </button>
                        <button type="button" aria-label="Supprimer" onClick={() => tools.remove(s)} className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-destructive">
                          <Trash2 className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
      {adding && (
        <React.Suspense fallback={null}>
          <NewTopicDialog project={project.name} onClose={() => setAdding(false)} />
        </React.Suspense>
      )}
    </>
  )
}
