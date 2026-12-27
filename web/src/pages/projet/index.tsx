// Iris: a project, like a QISPI project. Its favicon and name at the top, three tabs:
// - Conversation: the project's conversation with Iris (its latest session, or a new one), the others in a menu;
// - Tâches: what Iris works on, what it proposes or needs you to validate, what is in progress, to do, done;
// - Fichiers: the project's folder (its Iris folder and the same project in Harness Maxxing, as one), to browse.
import * as React from 'react'
import { useParams, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ListTree, CalendarDays as CalendarIcon, Check, ChevronDown, Pencil, MoreHorizontal, Play, Plus, Sparkles, StickyNote, Trash2, User as UserIcon, X } from 'lucide-react'
import { useCreateSession, useCreateTask, useDeleteTask, usePatchTask, usePatchSession, useSendMessage, useSessions, useTasks, useWorkspace } from '@/lib/queries'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { Project, Session, Task } from '@/lib/types'
import { openRename } from '@/features/iris/rename'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, toast } from '@/components/ui'
import { useDocumentTitle } from '@/components/shell/Page'
import { ProjectIcon, projectLabel, useArchiveProject, useArchivedProjects } from '@/components/shell/IrisSidebar'
import { NewSessionColumn, SessionColumn } from '@/pages/sessions/Column'
import { PreviewProvider } from '@/pages/sessions/FilePreview'
import type { Col } from '@/pages/sessions/store'
import { useProjectActions } from '@/features/iris/projectActions'
import { ProjectFiles } from '@/features/iris/ProjectFiles'
import { NoteEditor } from '@/features/iris/NoteEditor'
import { TaskWork, TaskWorkLine, taskBrief } from '@/features/iris/TaskWork'

type Tab = 'conversation' | 'taches' | 'notes'

/** Where a new conversation of the project starts: its first topic, else the project itself. */
const homePath = (p: Project) => p.topics[0]?.path || p.path

export default function ProjetPage() {
  const { name = '' } = useParams()
  const [sp, setSp] = useSearchParams()
  const { data: ws, isLoading } = useWorkspace()
  const project = ws?.projects.find((p) => p.name === name)
  const tab = (sp.get('tab') as Tab) || (sp.get('s') ? 'conversation' : 'taches')
  useDocumentTitle(project ? projectLabel(project.name) : name)
  const setTab = (t: Tab, extra: Record<string, string> = {}) => setSp({ tab: t, ...extra }, { replace: true })

  const sessions = useProjectSessions(name)
  const tasks = useProjectTasks(name)
  const notes = useProjectNotes(name)
  const openTasks = tasks.list.filter((x) => x.status !== 'done').length
  const archived = useArchivedProjects().includes(name)
  const unarchive = useArchiveProject()

  if (!project) return <div className="p-10 text-center text-sm text-muted-foreground">{isLoading ? '' : 'Projet introuvable.'}</div>

  return (
    <div className="flex h-full min-h-0 flex-col" data-iris-project={project.name}>
      {/* Things 3: the project's name big and on the left, the views as quiet words under it */}
      <header className="mx-auto w-full max-w-[680px] shrink-0 px-6 pt-10 pb-3 max-md:px-4 max-md:pt-[calc(0.75rem+var(--safe-top))] max-md:pb-2.5">
        <div className="flex items-center gap-2.5">
          <ProjectIcon p={project} size={22} />
          <h1 className="iris-display min-w-0 flex-1 truncate text-[24px] leading-tight max-md:text-[22px]">{projectLabel(project.name)}</h1>
          <ProjectMenu project={project} onNew={() => setTab('conversation', { s: 'new' })} />
        </div>
        {archived && (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-fill-1 px-3 py-2 text-[13px] text-muted-foreground">
            <span className="flex-1">Ce projet est archivé.</span>
            <button type="button" onClick={() => unarchive.mutate({ project: project.name, archived: false })} className="font-medium text-primary hover:underline">
              Restaurer
            </button>
          </div>
        )}
      </header>
      {/* the three views, centred over the thread (a segmented control) */}
      <div className="flex shrink-0 justify-center px-4 pb-4 max-md:pb-2">
        <div role="tablist" className="flex items-center gap-0.5 rounded-lg bg-fill-1 p-0.5 text-[13px] max-md:w-full max-md:rounded-[10px] max-md:text-[14px]">
          {(
            [
              ['taches', 'Tâches', openTasks],
              ['conversation', 'Conversation', 0],
              ['notes', 'Fichiers', notes.data ? notes.data.total + notes.data.pinned.length : 0],
            ] as [Tab, string, number][]
          ).map(([id, label, n]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                'flex items-center gap-1 rounded-md px-3.5 py-1 font-medium text-muted-foreground transition-colors hover:text-foreground max-md:flex-1 max-md:justify-center max-md:rounded-lg max-md:px-2 max-md:py-1.5',
                tab === id && 'bg-background text-foreground shadow-xs hover:text-foreground',
              )}
            >
              {label}
              {n > 0 && <span className="text-[11px] font-normal tabular-nums opacity-60">{n}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1">
        {tab === 'conversation' && <Conversation project={project} sessions={sessions} />}
        {tab === 'taches' && <Taches project={project} tasks={tasks} />}
        {tab === 'notes' && <ProjectFiles notes={notes} project={project.name} />}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ data */

export function useProjectSessions(name: string): Session[] {
  const { data } = useSessions(null)
  return React.useMemo(
    () => (data || []).filter((s) => !s.archived && (s.path === `projects/${name}` || s.path.startsWith(`projects/${name}/`))).sort((a, b) => b.updated - a.updated),
    [data, name],
  )
}

function useProjectTasks(name: string) {
  const { data } = useTasks()
  return React.useMemo(() => {
    const tp = data?.projects.find((p) => p.workspace === name || p.name === name)
    const list = (data?.tasks || []).filter((t) => (tp && t.project_id === tp.id) || (t.topic_path || '').startsWith(`projects/${name}/`) || t.topic_path === `projects/${name}`)
    return { projectId: tp?.id ?? null, list }
  }, [data, name])
}

type Note = { path: string; name: string; ext?: string; folder?: string; origin?: string; mtime: number }
type NotesPayload = { pinned: Note[]; items: Note[]; total: number }
function useProjectNotes(name: string) {
  return useQuery({
    queryKey: ['iris-notes', name],
    queryFn: () => api.get<NotesPayload>('/api/ext/connexions/notes', { project: name }),
    staleTime: 30_000,
  })
}

/* ------------------------------------------------------------------ header menu */

function ProjectMenu({ project }: { project: Project; onNew?: () => void }) {
  // the same items as the right click on the project in the sidebar (features/iris/projectActions)
  const { items, dialogs } = useProjectActions(project)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="Options du projet" className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground max-md:-mr-2 max-md:size-10 max-md:rounded-xl">
            <MoreHorizontal className="size-4 max-md:size-5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="min-w-56">
          {items}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialogs}
    </>
  )
}

/* ------------------------------------------------------------------ Conversation */

export function Conversation({ project, sessions, listLabel = 'Conversations du projet', newLabel = 'Nouvelle conversation' }: { project: Project; sessions: Session[]; listLabel?: string; newLabel?: string }) {
  const [sp, setSp] = useSearchParams()
  const asked = sp.get('s')
  // a new conversation in one topic (the sidebar's flyout: + beside a topic)
  const inTopic = asked === 'new' ? sp.get('in') : null
  // a new conversation: the first session that appears after it was asked for takes its place
  const newSince = React.useRef<number | null>(null)
  if (asked === 'new' && newSince.current == null) newSince.current = Date.now() / 1000 - 5
  if (asked !== 'new') newSince.current = null
  const fresh = newSince.current != null ? sessions.find((s) => s.created >= newSince.current!) : undefined
  React.useEffect(() => {
    if (fresh) setSp({ s: fresh.id }, { replace: true })
  }, [fresh, setSp])
  const current = asked === 'new' ? null : (sessions.find((s) => s.id === asked) ?? sessions[0] ?? null)
  const col = React.useMemo<Col>(
    () => (current ? { key: `proj:${current.id}`, kind: 'session', id: current.id } : { key: `proj-new:${project.name}:${asked === 'new' ? 'n' : 'e'}:${inTopic || ''}`, kind: 'new', path: inTopic || homePath(project) }),
    [current, project, asked, inTopic],
  )
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {sessions.length > 0 && (
        <div className="iris-conv-switch flex shrink-0 justify-center pb-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="flex max-w-[60vw] items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground max-md:h-10 max-md:max-w-full max-md:px-2 max-md:text-[14px] max-md:font-semibold max-md:text-foreground">
                <span className="truncate">{current ? current.title || 'Conversation' : newLabel}</span>
                <ChevronDown className="size-3.5 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="max-h-[60vh] min-w-72 overflow-y-auto">
              <DropdownMenuItem onSelect={() => setSp({ s: 'new' }, { replace: true })}>
                <Plus /> {newLabel}
              </DropdownMenuItem>
              {current && (
                <DropdownMenuItem onSelect={() => openRename({ kind: 'session', s: current })}>
                  <Pencil /> Renommer cette conversation…
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{listLabel}</DropdownMenuLabel>
              {sessions.slice(0, 40).map((s) => (
                <DropdownMenuItem key={s.id} onSelect={() => setSp({ s: s.id }, { replace: true })} className={cn(s.id === current?.id && 'font-semibold')}>
                  <span className="flex-1 truncate">{s.title || 'Sans titre'}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{shortDate(s.updated)}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <div className={cn('iris-conv relative mx-auto flex min-h-0 w-full max-w-[680px] flex-1 flex-col', sessions.length > 0 && 'iris-conv-has-switch')}>
        {/* opens the images, pages and files of the conversation (as on the Sessions page) */}
        <PreviewProvider>
          {col.kind === 'session' ? <SessionColumn key={col.key} col={col} sid={col.id} index={0} count={1} variant="solo" /> : <NewSessionColumn key={col.key} col={col} index={0} count={1} variant="solo" />}
        </PreviewProvider>
      </div>
    </div>
  )
}

function shortDate(sec: number): string {
  const d = new Date(sec * 1000)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

/* ------------------------------------------------------------------ Tâches */

const has = (t: Task, l: string) => t.labels.includes(l)

function Taches({ project, tasks }: { project: Project; tasks: { projectId: string | null; list: Task[] } }) {
  const [showDone, setShowDone] = React.useState(false)
  const [draft, setDraft] = React.useState('')
  const [openId, setOpenId] = React.useState<string | null>(null)
  const createTask = useCreateTask()
  const patch = usePatchTask()
  const del = useDeleteTask()
  const createSession = useCreateSession()
  const send = useSendMessage()
  const patchSession = usePatchSession()
  const list = tasks.list
  const sorted = (xs: Task[]) => [...xs].sort((a, b) => a.order - b.order || a.created - b.created)
  const working = sorted(list.filter((t) => t.status !== 'done' && has(t, 'iris') && !has(t, 'valider')))
  const toValidate = sorted(list.filter((t) => t.status !== 'done' && has(t, 'valider')))
  const proposed = sorted(list.filter((t) => t.status !== 'done' && has(t, 'propose') && !has(t, 'valider')))
  const taken = new Set([...working, ...toValidate, ...proposed].map((t) => t.id))
  const doing = sorted(list.filter((t) => t.status === 'doing' && !taken.has(t.id)))
  const todo = sorted(list.filter((t) => t.status === 'todo' && !taken.has(t.id)))
  const done = list.filter((t) => t.status === 'done').sort((a, b) => (b.done_at || 0) - (a.done_at || 0))

  const add = async () => {
    const title = draft.trim()
    if (!title) return
    setDraft('')
    await createTask.mutateAsync({ title, status: 'todo', project_id: tasks.projectId, topic_path: homePath(project) }).catch((e) => toast.error(String(e?.message || e)))
  }
  const without = (t: Task, ...ls: string[]) => t.labels.filter((l) => !ls.includes(l))
  const toggleDone = (t: Task) => patch.mutate({ id: t.id, status: t.status === 'done' ? 'todo' : 'done', labels: t.status === 'done' ? t.labels : without(t, 'propose', 'valider') })
  const accept = (t: Task) => patch.mutate({ id: t.id, labels: without(t, 'propose') })
  const validate = (t: Task) => patch.mutate({ id: t.id, status: 'done', labels: without(t, 'valider') })
  const work = async (t: Task, title: string, message: string) => {
    if (t.session && (await send.mutateAsync({ id: t.session, text: message }).then(() => true, () => false))) return
    const s = await createSession.mutateAsync({ path: homePath(project), title, message })
    await api.post(`/api/tasks/${encodeURIComponent(t.id)}/session`, { session: s.id })
  }
  /** Back in Osiris's hands: it is no longer waiting to be checked. */
  const resume = (t: Task) => patch.mutate({ id: t.id, status: 'doing', labels: [...without(t, 'valider', 'propose', 'iris'), 'iris'] })
  const handOver = async (t: Task) => {
    const message = [
      `Travaille sur cette tâche du projet « ${projectLabel(project.name)} » : ${t.title}`,
      t.notes ? `Notes : ${t.notes}` : '',
      taskBrief,
      `Quand c'est fait, ou si tu as besoin de moi pour avancer, ajoute l'étiquette « valider » à la tâche ${t.id} du tableau des tâches (skill maxxing-tasks).`,
    ]
      .filter(Boolean)
      .join('\n')
    try {
      await work(t, t.title.slice(0, 60), message)
      resume(t)
      setOpenId(t.id)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }
  const askIdeas = async () => {
    const message = [
      `Propose les prochaines tâches du projet « ${projectLabel(project.name)} ».`,
      `Lis ce qui le décrit (CLAUDE.md, mémoire, notes, et /root/maxxing/projects/${project.name} s'il existe) et les tâches déjà au tableau.`,
      `Ajoute 3 à 5 tâches concrètes et utiles au tableau des tâches (skill maxxing-tasks), dans le projet de tâches qui suit le projet « ${project.name} », statut todo, étiquette « propose », sans doublon. Puis résume-les en une ligne chacune.`,
    ].join('\n')
    try {
      await createSession.mutateAsync({ path: homePath(project), title: `Propositions · ${projectLabel(project.name)}`, message })
      toast.success('Osiris réfléchit à la suite : ses propositions arrivent ici.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  const precise = async (t: Task) => {
    const message = [
      `Précise cette tâche du projet « ${projectLabel(project.name)} » (id ${t.id}) : ${t.title}`,
      t.notes ? `Notes actuelles : ${t.notes}` : '',
      "Ne la fais pas. Lis ce qui décrit le projet et ce qui s'y rattache (notes, conversations, mémoire), puis mets la tâche à jour dans le tableau des tâches (skill maxxing-tasks) :",
      '- titre = une action claire qui commence par un verbe ;',
      '- notes = 2 à 4 lignes : le contexte (qui, quoi, d\'où ça vient), ce qui veut dire « fini », et les étapes s\'il y en a ;',
      '- une échéance seulement si elle ressort clairement de ce que tu as lu.',
      'Réponds ensuite en une phrase : ce que tu as changé.',
    ]
      .filter(Boolean)
      .join('\n')
    try {
      await work(t, `Préciser · ${t.title.slice(0, 50)}`, message)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  /* subtasks sit under their task while it is in the main list; one that Osiris holds or proposes keeps its own place */
  const main = sorted([...doing, ...todo])
  const mainIds = new Set(main.map((t) => t.id))
  const byId = new Map(list.map((t) => [t.id, t]))
  const nested = (t: Task) => !!t.parent && mainIds.has(t.parent) && !mainIds.has(byId.get(t.parent)?.parent || '') && mainIds.has(t.id)
  const childrenOf = (id: string) => sorted(list.filter((c) => c.parent === id))
  const addSubtask = (t: Task, title: string) =>
    createTask
      .mutateAsync({ title, status: 'todo', project_id: tasks.projectId, topic_path: t.topic_path || homePath(project), parent: t.id })
      .catch((e) => toast.error(String(e?.message || e)))

  const row = (t: Task, actions?: React.ReactNode, tone?: string) =>
    openId === t.id ? (
      <TaskCard
        key={t.id}
        t={t}
        project={project}
        tone={tone}
        onClose={() => setOpenId(null)}
        onToggle={() => toggleDone(t)}
        onSave={(b) => patch.mutate({ id: t.id, ...b })}
        onPrecise={() => precise(t)}
        onHandOver={() => handOver(t)}
        onDelete={() => {
          setOpenId(null)
          // its work session does not come back among the conversations
          if (t.session) patchSession.mutate({ id: t.session, archived: true })
          del.mutate(t.id)
        }}
        onResume={() => resume(t)}
        actions={actions}
        parent={(t.parent && byId.get(t.parent)) || null}
        subtasks={childrenOf(t.id)}
        parents={list.filter((p) => p.id !== t.id && p.status !== 'done' && !byId.has(p.parent || ''))}
        onAddSubtask={(title) => addSubtask(t, title)}
        onToggleTask={toggleDone}
        onOpenTask={setOpenId}
      />
    ) : (
    <li key={t.id} className="group flex min-w-0 items-center gap-3 rounded-lg px-2 py-[7px] transition-colors hover:bg-accent/70 max-md:py-2.5" data-task={t.id}>
      <button
        type="button"
        aria-label={t.status === 'done' ? 'Rouvrir' : 'Terminer'}
        onClick={() => toggleDone(t)}
        className={cn('flex size-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] border-muted-foreground/35 transition-colors hover:border-primary max-md:size-5 max-md:rounded-[5px]', t.status === 'done' && 'border-primary bg-primary text-primary-foreground')}
      >
        {t.status === 'done' && <Check className="size-2.5" strokeWidth={3.5} />}
      </button>
      <div className="grid min-w-0 flex-1 gap-0.5">
      <button type="button" onClick={() => setOpenId(t.id)} className={cn('min-w-0 truncate text-left text-[14px] max-md:text-[15px]', t.status === 'done' && 'text-muted-foreground line-through')}>
        {t.title}
        {childrenOf(t.id).length > 0 && (
          <span className="ml-2 text-[12px] text-muted-foreground tabular-nums">
            {childrenOf(t.id).filter((c) => c.status === 'done').length}/{childrenOf(t.id).length}
          </span>
        )}
        {t.notes && <StickyNote className="ml-1.5 inline size-3 -translate-y-px text-muted-foreground/50" />}
      </button>
      {t.session && t.status !== 'done' && has(t, 'iris') && <TaskWorkLine t={t} onOpen={() => setOpenId(t.id)} />}
      </div>
      {tone && <span className="size-1.5 shrink-0 rounded-full" style={{ background: tone }} />}
      {t.due && <span className="shrink-0 text-[12px] text-muted-foreground tabular-nums">{new Date(t.due).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>}
      {actions}
    </li>
    )
  const btn = (label: string, onClick: () => void, primary?: boolean, icon?: React.ReactNode) => (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium', primary ? 'bg-primary text-primary-foreground hover:brightness-110' : 'text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-background hover:text-foreground max-md:hidden')}
    >
      {icon}
      {label}
    </button>
  )
  const section = (title: string | null, xs: Task[], render: (t: Task) => React.ReactNode, color?: string) =>
    xs.length > 0 && (
      <section className="mt-7 first:mt-0">
        {title && (
          <h3 className="mb-1.5 flex items-center gap-2 border-b border-border px-2 pb-1.5 text-[13px] font-semibold" style={{ color }}>
            {title}
            <span className="text-[12px] font-normal text-muted-foreground tabular-nums">{xs.length}</span>
          </h3>
        )}
        <ul className="grid grid-cols-1 gap-px">{xs.map(render)}</ul>
      </section>
    )
  const empty = !working.length && !toValidate.length && !proposed.length && !doing.length && !todo.length

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[680px] px-4 pt-2 pb-20 max-md:px-3">
        <div className="mb-3 flex items-center gap-3 rounded-lg px-2 py-[7px] text-muted-foreground focus-within:bg-accent/70">
          <Plus className="size-4 shrink-0" strokeWidth={1.8} />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            placeholder="Nouvelle tâche"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
        {section('Osiris y travaille', working, (t) => row(t, null), 'var(--primary)')}
        {section('À valider', toValidate, (t) => row(t, btn('Valider', () => validate(t), true, <Check className="size-3" />)), 'var(--iris-green)')}
        {section(working.length || toValidate.length ? 'À faire' : null, main.filter((t) => !nested(t)), (t) => (
          <React.Fragment key={t.id}>
            {row(t, btn('Confier à Osiris', () => handOver(t), false, <Sparkles className="size-3" />))}
            {/* the open card of the task already lists them */}
            {openId !== t.id && main.filter((c) => c.parent === t.id && nested(c)).length > 0 && (
              <li>
                <ul className="ml-7 grid grid-cols-1 gap-px border-l border-border pl-1.5">
                  {main.filter((c) => c.parent === t.id && nested(c)).map((c) => row(c, btn('Confier à Osiris', () => handOver(c), false, <Sparkles className="size-3" />)))}
                </ul>
              </li>
            )}
          </React.Fragment>
        ))}
        {section('Osiris propose', proposed, (t) => row(t, <>{btn('Écarter', () => del.mutate(t.id), false, <X className="size-3" />)}{btn('Garder', () => accept(t), true)}</>), 'oklch(0.62 0.13 70)')}
        {empty && <p className="px-2 py-10 text-center text-[13px] text-muted-foreground">Rien à faire pour l'instant.</p>}
        <div className="mt-8 flex items-center gap-4 px-2 text-[12.5px]">
          <button type="button" onClick={askIdeas} className="flex items-center gap-1.5 font-medium text-primary hover:opacity-80">
            <Sparkles className="size-3.5" /> Demander des idées à Osiris
          </button>
          <span className="flex-1" />
          {done.length > 0 && (
            <button type="button" onClick={() => setShowDone(!showDone)} className="font-medium text-muted-foreground hover:text-foreground">
              {showDone ? 'Masquer les terminées' : `${done.length} terminée${done.length > 1 ? 's' : ''}`}
            </button>
          )}
        </div>
        {showDone && done.length > 0 && <ul className="mt-3 grid grid-cols-1 gap-px opacity-80">{done.slice(0, 100).map((t) => row(t))}</ul>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ one task, open (like QISPI: the detail in place) */

const dayLabel = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`)
  const t0 = new Date()
  t0.setHours(12, 0, 0, 0)
  const n = Math.round((d.getTime() - t0.getTime()) / 86400000)
  const date = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
  return n === 0 ? "Aujourd'hui" : n === 1 ? `${date} · demain` : n < 0 ? `${date} · en retard` : `${date} · dans ${n} j`
}
const isoToday = (plus = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + plus)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function TaskCard({
  t,
  project,
  tone,
  onClose,
  onToggle,
  onSave,
  onPrecise,
  onHandOver,
  onDelete,
  onResume,
  actions,
  parent,
  subtasks,
  parents,
  onAddSubtask,
  onToggleTask,
  onOpenTask,
}: {
  parent: Task | null
  subtasks: Task[]
  /** The tasks this one could be put under. */
  parents: Task[]
  onAddSubtask: (title: string) => void
  onToggleTask: (t: Task) => void
  onOpenTask: (id: string) => void
  t: Task
  project: Project
  tone?: string
  onClose: () => void
  onToggle: () => void
  onSave: (b: Partial<Task>) => void
  onPrecise: () => void
  onHandOver: () => void
  onDelete: () => void
  onResume: () => void
  actions?: React.ReactNode
}) {
  const [title, setTitle] = React.useState(t.title)
  const [sub, setSub] = React.useState('')
  React.useEffect(() => setTitle(t.title), [t.title])
  const ref = React.useRef<HTMLLIElement>(null)
  const subInput = React.useRef<HTMLInputElement>(null)
  // a click outside the card closes it (Esc too), like Things
  React.useEffect(() => {
    const down = (e: MouseEvent) => {
      const el = e.target as HTMLElement
      if (ref.current && !ref.current.contains(el) && !el.closest('[role="menu"],[data-radix-popper-content-wrapper]')) onClose()
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onClose()
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [onClose])
  const iris = t.labels.includes('iris')
  const line = 'flex items-center gap-2.5 text-[13px]'
  const icon = 'size-3.5 shrink-0 text-muted-foreground'
  return (
    <li ref={ref} data-task={t.id} data-open className="group my-2 grid min-w-0 grid-cols-1 gap-2.5 rounded-xl border border-border bg-background px-3.5 py-3 shadow-md">
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          aria-label={t.status === 'done' ? 'Rouvrir' : 'Terminer'}
          onClick={onToggle}
          className={cn('mt-0.5 flex size-[17px] shrink-0 items-center justify-center rounded-[5px] border border-muted-foreground/40 hover:border-primary', t.status === 'done' && 'border-primary bg-primary text-primary-foreground')}
        >
          {t.status === 'done' && <Check className="size-3" strokeWidth={3} />}
        </button>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title.trim() && title !== t.title && onSave({ title: title.trim() })}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none"
        />
        {tone && <span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ background: tone }} />}
      </div>
      {t.session && (
        <div className="ml-[27px] min-w-0">
          <TaskWork t={t} onResume={onResume} />
        </div>
      )}
      <div className="ml-[27px]">
        <NoteEditor value={t.notes || ''} onSave={(notes) => onSave({ notes })} onSubtask={parent ? undefined : () => subInput.current?.focus()} />
      </div>
      {!parent && (
        <ul className="ml-[27px] grid gap-0.5" aria-label="Sous-tâches">
          {subtasks.map((c) => (
            <li key={c.id} className="flex items-center gap-2.5 py-0.5">
              <button
                type="button"
                aria-label={c.status === 'done' ? 'Rouvrir' : 'Terminer'}
                onClick={() => onToggleTask(c)}
                className={cn('flex size-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] border-muted-foreground/35 hover:border-primary', c.status === 'done' && 'border-primary bg-primary text-primary-foreground')}
              >
                {c.status === 'done' && <Check className="size-2.5" strokeWidth={3.5} />}
              </button>
              <button type="button" onClick={() => onOpenTask(c.id)} className={cn('min-w-0 flex-1 truncate text-left text-[13px]', c.status === 'done' && 'text-muted-foreground line-through')}>
                {c.title}
              </button>
            </li>
          ))}
          <li className="flex items-center gap-2.5 py-0.5 text-muted-foreground">
            <Plus className="size-4 shrink-0" strokeWidth={1.8} />
            <input
              ref={subInput}
              value={sub}
              onChange={(e) => setSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !sub.trim()) return
                onAddSubtask(sub.trim())
                setSub('')
              }}
              placeholder="Sous-tâche"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground/60"
            />
          </li>
        </ul>
      )}
      <button type="button" onClick={onPrecise} className="ml-[27px] flex w-fit items-center gap-1.5 text-xs text-muted-foreground hover:text-primary">
        <Sparkles className="size-3.5" /> Préciser la tâche
      </button>
      <div className="ml-[27px] grid gap-1.5 border-t border-border/60 pt-2.5">
        <div className={line}>
          <CalendarIcon className={icon} />
          {t.due ? <span className={cn(t.due < isoToday() && 'text-destructive')}>{dayLabel(t.due)}</span> : <span className="text-muted-foreground">Pas de date</span>}
          <span className="flex-1" />
          {t.due !== isoToday() && (
            <button type="button" onClick={() => onSave({ due: isoToday() })} className="text-xs text-muted-foreground hover:text-foreground">
              Aujourd'hui
            </button>
          )}
          <label className="relative cursor-pointer text-xs text-muted-foreground hover:text-foreground">
            Choisir
            <input type="date" value={t.due || ''} onChange={(e) => onSave({ due: e.target.value || null })} className="absolute inset-0 cursor-pointer opacity-0" />
          </label>
          {t.due && (
            <button type="button" aria-label="Retirer la date" onClick={() => onSave({ due: null })} className="text-muted-foreground hover:text-foreground">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <div className={line}>
          <UserIcon className={icon} />
          <span>{iris ? 'Osiris' : 'Moi'}</span>
        </div>
        {parent ? (
          <div className={line}>
            <ListTree className={icon} />
            <button type="button" onClick={() => onOpenTask(parent.id)} className="min-w-0 truncate text-left hover:text-primary">
              Sous-tâche de « {parent.title} »
            </button>
            <span className="flex-1" />
            <button type="button" onClick={() => onSave({ parent: null })} className="shrink-0 text-xs text-muted-foreground hover:text-foreground">
              Détacher
            </button>
          </div>
        ) : (
          subtasks.length === 0 &&
          parents.length > 0 && (
            <div className={line}>
              <ListTree className={icon} />
              <select
                aria-label="Tâche parente"
                value=""
                onChange={(e) => e.target.value && onSave({ parent: e.target.value })}
                className="min-w-0 max-w-full cursor-pointer appearance-none truncate bg-transparent text-muted-foreground outline-none hover:text-foreground"
              >
                <option value="">Pas de tâche parente</option>
                {parents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          )
        )}
        <div className={line}>
          <ProjectIcon p={project} size={14} />
          <span>{projectLabel(project.name)}</span>
        </div>
      </div>
      <div className="ml-[27px] flex items-center gap-1.5 [&_button]:opacity-100">
        {actions ??
          (!iris && t.status !== 'done' && (
            <button type="button" onClick={onHandOver} className="flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground">
              <Play className="size-3" /> Confier à Osiris
            </button>
          ))}
        <span className="flex-1" />
        <button type="button" onClick={onDelete} aria-label="Supprimer" title="Supprimer" className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-destructive">
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </li>
  )
}
