// Iris: Archives - what was put away without being deleted: the archived projects (a list kept by the extension
// connexions, GET /api/ext/connexions/archives) and the archived conversations of Général (sessions of projects/general with
// `archived`). Each can come back (Restaurer) or go to the Trash (Supprimer, still restorable from Settings -> Corbeille).
import { useNavigate } from 'react-router'
import { Archive, ArchiveRestore, MessageCircle, Trash2 } from 'lucide-react'
import { useDeleteProject, useDeleteSession, usePatchSession, useSessions, useWorkspace } from '@/lib/queries'
import { confirm, toast } from '@/components/ui'
import { useDocumentTitle } from '@/components/shell/Page'
import { GENERAL, ProjectIcon, projectLabel, useArchiveProject, useArchivedProjects } from '@/components/shell/IrisSidebar'
import type { Session } from '@/lib/types'

const day = (sec: number) => new Date(sec * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const act = 'flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'

export default function ArchivesPage({ embedded }: { embedded?: boolean }) {
  useDocumentTitle(embedded ? undefined : 'Archives')
  const navigate = useNavigate()
  const { data: ws } = useWorkspace()
  const { data: all } = useSessions(null)
  const names = useArchivedProjects()
  const archive = useArchiveProject()
  const delProject = useDeleteProject()
  const patch = usePatchSession()
  const delSession = useDeleteSession()
  const projects = (ws?.projects || []).filter((p) => names.includes(p.name))
  const discussions = (all || [])
    .filter((s: Session) => s.archived && (s.path === `projects/${GENERAL}` || s.path.startsWith(`projects/${GENERAL}/`)))
    .sort((a, b) => b.updated - a.updated)

  const restoreProject = (name: string) =>
    archive.mutate({ project: name, archived: false }, { onSuccess: () => toast.success(`« ${projectLabel(name)} » est de retour dans Projets.`) })
  const deleteProject = async (name: string) => {
    const ok = await confirm({
      title: `Supprimer « ${projectLabel(name)} » ?`,
      description: 'Le projet et ses conversations partent dans la Corbeille (Réglages → Corbeille), d\'où tu peux encore le restaurer.',
      destructive: true,
      confirmText: 'Supprimer',
    })
    if (ok) delProject.mutate(name, { onSuccess: () => archive.mutate({ project: name, archived: false }) })
  }
  const deleteDiscussion = async (s: Session) => {
    const ok = await confirm({ title: `Supprimer « ${s.title || 'Sans titre'} » ?`, description: 'Elle part dans la Corbeille (Réglages → Corbeille).', destructive: true, confirmText: 'Supprimer' })
    if (ok) delSession.mutate(s.id)
  }

  const empty = !projects.length && !discussions.length
  return (
    <div className={embedded ? undefined : 'h-full min-h-0 overflow-y-auto'} data-iris-archives>
      <div className={embedded ? undefined : 'mx-auto w-full max-w-[680px] px-6 pt-10 pb-16 max-md:px-5 max-md:pt-5'}>
        {!embedded && (
        <header className="flex items-center gap-2.5 pb-4">
          <Archive className="size-[22px] text-muted-foreground" strokeWidth={1.8} />
          <h1 className="iris-display min-w-0 flex-1 truncate text-[24px] leading-tight">Archives</h1>
        </header>
        )}
        {empty && <p className="py-16 text-center text-sm text-muted-foreground">Rien d'archivé pour l'instant.</p>}

        {projects.length > 0 && (
          <section className="pb-6">
            <h2 className="px-2 pb-1 text-xs font-medium text-muted-foreground">Projets</h2>
            {projects.map((p) => (
              <div key={p.name} data-archived-project={p.name} className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-accent/60">
                <ProjectIcon p={p} size={18} />
                <button type="button" onClick={() => navigate(`/p/${encodeURIComponent(p.name)}`)} className="min-w-0 flex-1 truncate text-left text-[14px]">
                  {projectLabel(p.name)}
                </button>
                <button type="button" title="Restaurer" aria-label="Restaurer" onClick={() => restoreProject(p.name)} className={act}>
                  <ArchiveRestore className="size-4" />
                </button>
                <button type="button" title="Supprimer" aria-label="Supprimer" onClick={() => deleteProject(p.name)} className={`${act} hover:text-destructive`}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </section>
        )}

        {discussions.length > 0 && (
          <section>
            <h2 className="px-2 pb-1 text-xs font-medium text-muted-foreground">Conversations de Général</h2>
            {discussions.map((s) => (
              <div key={s.id} data-archived-session={s.id} className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-accent/60">
                <MessageCircle className="size-[18px] shrink-0 text-muted-foreground" strokeWidth={1.7} />
                <span className="min-w-0 flex-1 truncate text-[14px]">{s.title || 'Sans titre'}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{day(s.updated)}</span>
                <button
                  type="button"
                  title="Restaurer"
                  aria-label="Restaurer"
                  onClick={() => patch.mutate({ id: s.id, archived: false }, { onSuccess: () => navigate(`/d?s=${s.id}`) })}
                  className={act}
                >
                  <ArchiveRestore className="size-4" />
                </button>
                <button type="button" title="Supprimer" aria-label="Supprimer" onClick={() => deleteDiscussion(s)} className={`${act} hover:text-destructive`}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  )
}
