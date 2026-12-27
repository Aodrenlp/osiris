// Iris: the sidebar, as bare as Things 3. No logo. At the top the search, then one constant entry (
// Archives), the apps (Agents among them), then the projects - ordered and filed in folders (features/iris/rangement) -
// each with its favicon (a click opens the project: Conversation · Tâches · Notes, pages/projet). At the foot: the Claude quota
// and Apps (every other page lives there).
import * as React from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, ArrowDown, ArrowUp, Folder as FolderIcon, CalendarArrowDown, FolderInput, FolderPlus, Hash, Pencil, Trash2, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, type LucideIcon } from 'lucide-react'
import { SECOND_W, SIDEBAR_W, useUI } from '@/stores/ui'
import { sideMax } from './barWidths'
import { useViewportWidth } from './useViewportWidth'
import { useIsTablet } from '@/stores/media'
import { useReorderSessions, useSessions, useWorkspace } from '@/lib/queries'
import { api, withQuery } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useT } from '@/i18n'
import { openPalette } from '@/commands/registry'
import { searchNow as searchFromMenu } from './TouchNav'
import { CountBadge, Kbd, KeepTooltipShape, MOD, Tooltip } from '@/components/ui'
import { AgentsNavExtra } from './Sidebar'
import { SectionTitle, useFold } from './ProjectsSection'
import { SecondBar } from './PageList'
import { ResizeEdge } from './ResizeEdge'
import { ActiveMark } from './ActiveMark'
import { StatusBlock } from './HealthIndicator'
import { HelpMenu } from './HelpMenu'
import { iconBtn, navRow, useAllApps, useNavEntries } from './nav'
import { UpdateIndicator } from './UpdateIndicator'
import { parse } from '@/features/pcolor/colors'
import type { Project, Session } from '@/lib/types'
import { IRIS_ORIGIN } from '@/features/iris/origin'
import { useProjectActions } from '@/features/iris/projectActions'
import { useContextMenu } from '@/components/ui/context-menu'
import { DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, confirm } from '@/components/ui'
import { SessionMenuItems, TopicMenuItems, useSessionTools } from '@/features/iris/structure'
import { bothDrops, conversationDrop, dragConversation, pick, sortSessions, useConversations } from '@/features/iris/conversations'
import { dragRow, dropTarget, FolderDialog, move, newFolderId, step, useLayout, type Folder, type Layout, type Pos } from '@/features/iris/rangement'

const FOLDED_W = 64
const Origin = ({ className }: { className?: string }) => (
  <a href="https://harness-maxxing.com" target="_blank" rel="noreferrer" className={cn('block truncate text-center text-[10.5px] text-muted-foreground/60 transition-colors hover:text-muted-foreground', className)}>
    {IRIS_ORIGIN}
  </a>
)
const activeMark = (collapsed: boolean) => cn('hidden absolute top-2 bottom-2 w-[3px] rounded-r-full bg-primary', collapsed ? '-left-2.5 top-2.5 bottom-2.5' : '-left-3')

/** Iris's own small status (GET /api/ext/connexions/status): is Daylist connected? */
export function useIrisStatus() {
  return useQuery({
    queryKey: ['iris-status'],
    queryFn: () => api.get<{ daylist: boolean; daylist_url?: string }>('/api/ext/connexions/status'),
    staleTime: 60_000,
    retry: false,
  })
}

/** The view of the Listes page (`?v=`): the page says when it changes (event `iris:view`). */
export function useBoardView(): string {
  const { pathname, search } = useLocation()
  const [, bump] = React.useReducer((n: number) => n + 1, 0)
  React.useEffect(() => {
    window.addEventListener('iris:view', bump)
    return () => window.removeEventListener('iris:view', bump)
  }, [])
  if (!pathname.toLowerCase().startsWith('/x/board')) return ''
  return new URLSearchParams(window.location.search || search).get('v') || localStorage.getItem('iris.listes.view') || 'lists'
}

type Entry = { key: string; to: string; label: string; icon: LucideIcon; color: string; daylist?: boolean }
const ENTRIES: Entry[] = [
]

/** The archived projects (GET /api/ext/connexions/archives): hidden from Projets, listed in Archives. */
export function useArchivedProjects(): string[] {
  const { data } = useQuery({
    queryKey: ['iris-archives'],
    queryFn: () => api.get<{ projects: string[] }>('/api/ext/connexions/archives'),
    staleTime: 60_000,
    retry: false,
  })
  return data?.projects || []
}
export function useArchiveProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ project, archived }: { project: string; archived: boolean }) => api.post<{ projects: string[] }>('/api/ext/connexions/archive', { project, archived }),
    onSuccess: (r) => qc.setQueryData(['iris-archives'], r),
  })
}

/** Iris: no Sessions app - a project IS its sessions (the bar unfolds them, the project page shows them). Every link
 *  to the Sessions page (a session, a topic, a new conversation) opens the project instead: /p/<name>. Paths outside the projects (Jarvis, agents...) keep the Sessions page. */
export function useSessionsToProjects() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const { data } = useSessions(null)
  React.useEffect(() => {
    if (!/^\/sessions(\/|$)/i.test(pathname)) return
    const q = new URLSearchParams(search)
    const id = /^\/sessions\/([^/]+)/i.exec(pathname)?.[1] || q.get('session') || ''
    let path = q.get('path') || ''
    if (id) {
      if (!data) return // wait for the list to know where the session lives
      path = data.find((x) => x.id === id)?.path || ''
    }
    const name = /^projects\/([^/]+)/.exec(path)?.[1]
    if (!path && !id) return void navigate(`/p/${GENERAL}?tab=conversation`, { replace: true })
    if (!name) return
    const base = name === MOI ? '/x/contexte' : `/p/${encodeURIComponent(name)}`
    const sp = new URLSearchParams()
    if (id) sp.set('s', id)
    else if (q.get('new')) {
      sp.set('s', 'new')
      sp.set('in', path)
    } else if (name !== MOI) sp.set('tab', 'conversation')
    const qs = sp.toString()
    navigate(qs ? `${base}?${qs}` : base, { replace: true })
  }, [pathname, search, data, navigate])
}

/** The projects of the sidebar: neither Harness's own (system) nor the archived ones. general comes first, as
 *  « Général ». */
export function useVisibleProjects(): Project[] {
  const { data } = useWorkspace()
  const archived = useArchivedProjects()
  return (data?.projects || [])
    .filter((p) => p.name !== 'system' && p.name !== MOI && !archived.includes(p.name))
    .sort((a, b) => Number(b.name === GENERAL) - Number(a.name === GENERAL))
}

/** A project's favicon: its logo (logo.svg / logo.png in its folder), else its emoji, else a rounded square in its
 *  colour with its initial (like the projects of QISPI). */
export function ProjectIcon({ p, size = 18, className }: { p: Pick<Project, 'name' | 'emoji' | 'color' | 'logo'>; size?: number; className?: string }) {
  const box = { width: size, height: size }
  if (p.logo) {
    const [path, v] = p.logo.split('?v=')
    return <img src={withQuery('/api/files/raw', { path, v })} alt="" style={box} className={cn('shrink-0 rounded-[5px] object-cover', className)} />
  }
  if (p.emoji) return <span style={{ ...box, fontSize: size * 0.85 }} className={cn('flex shrink-0 items-center justify-center leading-none', className)}>{p.emoji}</span>
  const c = parse(p.color || '')
  // no colour chosen: a hue from the name, so two projects rarely look the same
  const hue = c ? c.h : [...p.name].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 360, 7)
  const chroma = c ? Math.max(0.1, c.c) : 0.13
  return (
    <span
      style={{ ...box, background: `oklch(0.62 ${chroma} ${hue})`, fontSize: size * 0.58 }}
      className={cn('flex shrink-0 items-center justify-center rounded-[5px] font-semibold text-white uppercase leading-none', className)}
    >
      {p.name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 1) || '·'}
    </span>
  )
}

/** "alternative-a-strava" -> "Alternative a strava": the folder name, readable. */
export const projectLabel = (name: string) => {
  if (name === 'general') return 'Général'
  const s = name.replace(/[-_]+/g, ' ').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

const ago = (sec: number) => {
  const m = Math.max(0, Math.round((Date.now() / 1000 - sec) / 60))
  return m < 1 ? 'maint.' : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} j`
}
const PER_TOPIC = 6

/** A project's sessions: its topics (# name) and their latest conversations, each with a + for a new one. Shown by the
 *  list unfolded under the project, on a computer (chevron) as on a phone (IrisTouchProjects). */
function ProjectSessions({ p, onDone, touch, onNewTopic }: { p: Project; onDone: () => void; touch?: boolean; onNewTopic?: () => void }) {
  const navigate = useNavigate()
  const { data } = useSessions(null)
  const mine = (data || []).filter((s) => !s.archived && (s.path === p.path || s.path.startsWith(`${p.path}/`)))
  const reorder = useReorderSessions()
  const of = (path: string) => sortSessions(mine.filter((s) => s.path === path), p.topics.find((t) => t.path === path)?.session_order)
  const { move: moveTo } = useSessionTools()
  /** A conversation dropped in a topic: before / after a row (`at`), or anywhere in the topic. */
  const drop = (s: Session, tp: { path: string; name: string }, at?: { id: string; after: boolean }) => {
    if (at?.id === s.id) return
    const place = () => {
      if (!at || !tp.name) return
      const ids = of(tp.path).map((x) => x.id).filter((id) => id !== s.id)
      ids.splice(ids.indexOf(at.id) + (at.after ? 1 : 0), 0, s.id)
      reorder.mutate({ project: p.name, topic: tp.name, ids })
    }
    if (s.path === tp.path) place()
    else moveTo(s, { path: tp.path, name: tp.name || p.name }, place) // the order only takes the topic's own conversations
  }
  const go = (to: string) => {
    onDone()
    navigate(to)
  }
  const proj = `/p/${encodeURIComponent(p.name)}`
  const open = (s: Session) => go(`${proj}?s=${s.id}`)
  const fresh = (path: string) => go(`${proj}?s=new&in=${encodeURIComponent(path)}`)
  const row = cn('flex w-full items-center gap-2 rounded-md px-2 text-left hover:bg-accent active:bg-accent', touch ? 'py-2.5 text-[15px]' : 'py-1.5 text-[13px]')
  const topics = p.topics.length ? p.topics : [{ name: '', path: p.path } as Project['topics'][number]]
  return (
    <>
      {topics.map((tp) => {
        const list = of(tp.path)
        return (
          <div key={tp.path} className="mt-1" data-iris-topic={tp.path} {...(touch ? {} : conversationDrop((s) => drop(s, tp), { takes: (s) => s.path !== tp.path }))}>
            {tp.name && <TopicHead p={p} tp={tp} touch={touch} onNew={() => fresh(tp.path)} onSortByDate={tp.session_order?.length ? () => reorder.mutate({ project: p.name, topic: tp.name, ids: [] }) : undefined} />}
            {list.slice(0, PER_TOPIC).map((s) => (
              // a row takes a place in the order: in its own topic, or in a topic already ordered by hand
              <div key={s.id} {...(touch ? {} : conversationDrop((from, after) => drop(from, tp, { id: s.id, after }), { line: true, takes: (from) => !!tp.name && (from.path === tp.path || !!tp.session_order?.length) }))}>
                <SessionRow s={s} drag={!touch} className={cn(row, 'pl-6')} onOpen={() => open(s)} />
              </div>
            ))}
            {list.length > PER_TOPIC && (
              <button type="button" onClick={() => go(`${proj}?tab=conversation`)} className={cn(row, 'pl-6 text-xs text-muted-foreground')}>
                + {list.length - PER_TOPIC} autres
              </button>
            )}
            {!list.length && (
              <button type="button" onClick={() => fresh(tp.path)} className={cn(row, 'pl-6 text-xs text-muted-foreground')}>
                <Plus className="size-3.5" /> Nouvelle conversation
              </button>
            )}
          </div>
        )
      })}
      {onNewTopic && (
        <button type="button" onClick={onNewTopic} className={cn(row, 'mt-1 text-xs text-muted-foreground')}>
          <Plus className="size-3.5" /> Nouveau sujet
        </button>
      )}
    </>
  )
}

/** A topic of the unfolded list: + a new conversation; right click (long press): new conversation, delete the topic. */
function TopicHead({ p, tp, touch, onNew, onSortByDate }: { p: Project; tp: Project['topics'][number]; touch?: boolean; onNew: () => void; onSortByDate?: () => void }) {
  const ctx = useContextMenu()
  return (
    <div {...ctx.props} className={cn('group flex items-center gap-1.5 px-2 pt-1.5 pb-0.5 font-medium text-muted-foreground', touch ? 'text-[13px]' : 'text-xs')}>
      <Hash className="size-3.5 shrink-0" />
      <span className="flex-1 truncate">{projectLabel(tp.name)}</span>
      <button type="button" onClick={onNew} aria-label="Nouvelle conversation" title="Nouvelle conversation" className={cn('flex items-center justify-center rounded opacity-60 hover:bg-accent hover:opacity-100', touch ? 'size-8' : 'size-5')}>
        <Plus className={touch ? 'size-4' : 'size-3.5'} />
      </button>
      {ctx.menu(
        <>
          <TopicMenuItems p={p} tp={tp} onNew={onNew} />
          {onSortByDate && (
            <DropdownMenuItem onSelect={onSortByDate}>
              <CalendarArrowDown /> Trier par date
            </DropdownMenuItem>
          )}
        </>,
        { className: 'min-w-52' },
      )}
    </div>
  )
}

/** A conversation of the unfolded list: right click (long press): archive, delete. */
export function SessionRow({ s, className, onOpen, drag }: { s: Session; className: string; onOpen: () => void; drag?: boolean }) {
  const ctx = useContextMenu()
  const picked = useConversations((c) => c.picked?.id === s.id)
  const click = (e: React.MouseEvent) => {
    if (drag && (e.metaKey || e.ctrlKey)) return pick(s)
    useConversations.setState({ picked: null })
    onOpen()
  }
  return (
    <div {...(drag ? dragConversation(s) : {})} data-conversation={s.id}>
      <button type="button" onClick={click} className={cn(className, picked && 'bg-primary/15 ring-1 ring-primary/50 ring-inset')} aria-pressed={picked || undefined} {...ctx.props}>
        <span className={cn('size-1.5 shrink-0 rounded-full', s.state === 'running' ? 'animate-pulse bg-primary' : s.state === 'error' ? 'bg-destructive' : s.unread ? 'bg-primary' : 'bg-muted-foreground/30')} />
        <span className={cn('flex-1 truncate', s.unread && 'font-semibold')}>{s.title || 'Sans titre'}</span>
        <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{ago(s.updated)}</span>
      </button>
      {ctx.menu(<SessionMenuItems s={s} />, { className: 'min-w-48' })}
    </div>
  )
}

/** The projects unfolded in the bar (kept across reloads, like Harness's own tree). */
function useUnfolded(): [Set<string>, (name: string, open: boolean) => void] {
  const K = 'iris-unfolded-projects'
  const [set, setSet] = React.useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(K) || '[]'))
    } catch {
      return new Set()
    }
  })
  const toggle = (name: string, open: boolean) =>
    setSet((prev) => {
      const next = new Set(prev)
      if (open) next.add(name)
      else next.delete(name)
      try {
        localStorage.setItem(K, JSON.stringify([...next]))
      } catch {
        /* private mode */
      }
      return next
    })
  return [set, toggle]
}

/** The general project: where the conversations about anything and everything live. */
export const GENERAL = 'general'
/** The project of the app « Moi »: its conversations are shown there, never in the Projets list. */
const MOI = 'moi'

const NewProjectDialog = React.lazy(() => import('@/pages/sessions/Tree').then((m) => ({ default: m.NewProjectDialog })))

/** Every other app of this install (pages switched on, page extensions), under the constant entries: Iris has no
 *  Apps panel (no Grip in the foot). */
function useOtherApps() {
  const taken = new Set([...ENTRIES.map((e) => e.to), '/x/connexions', '/sessions', '/x/board', '/x/tableau', '/x/contexte', '/x/memoire', '/archives']) // « Moi » is withdrawn, Mémoire and Archives live in Réglages
  return useAllApps().filter((a) => !taken.has(a.to))
}
function Apps({ collapsed }: { collapsed: boolean }) {
  const t = useT()
  const [open, setOpen] = useFold('apps')
  const apps = useOtherApps()
  if (!apps.length) return null
  return (
    <div>
      {collapsed ? <div aria-hidden className="mx-auto my-2 h-px w-5 bg-sidebar-border" /> : <SectionTitle label="Apps" open={open} onToggle={() => setOpen(!open)} testid="apps-section" />}
      {(open || collapsed) && (
        <div className="grid gap-0.5" data-testid="apps-list">
          {apps.map((a) => {
            const label = a.ext ? a.label : t(a.label as Parameters<typeof t>[0])
            return (
              <Tooltip key={a.to} content={collapsed ? label : null} side="right">
                <NavLink to={a.to} end={a.to === '/'} data-app={a.to} aria-label={collapsed ? label : undefined} className={({ isActive }) => navRow(collapsed, isActive)}>
                  {({ isActive }) => (
                    <>
                      {isActive && <ActiveMark className={activeMark(collapsed)} collapsed={collapsed} />}
                      <a.icon className="size-[18px] shrink-0" strokeWidth={1.7} />
                      {!collapsed && <span className="flex-1 truncate">{label}</span>}
                      {a.to === '/agents' && <AgentsNavExtra collapsed={collapsed} />}
                    </>
                  )}
                </NavLink>
              </Tooltip>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** A project of the sidebar. A click opens it and unfolds its list; a click on the project already open folds the list
 *  back (the chevron does the same without opening the page). Right click (long press on a phone): its menu - new
 *  conversation, new topic, logo, folder, archive, delete (features/iris/projectActions). */
function ProjectRow({ p, collapsed, active, open, setOpen, onOpenPage, place }: { p: Project; collapsed: boolean; active: boolean; open: boolean; setOpen: (o: boolean) => void; onOpenPage: () => void; place: Place }) {
  const ctx = useContextMenu()
  const { items, dialogs, newTopic } = useProjectActions(p)
  const unread = p.topics.reduce((n, x) => n + x.unread, 0)
  const { move: moveTo } = useSessionTools()
  // a conversation held over a folded project unfolds it, to choose the topic
  const hover = React.useRef<number | undefined>(undefined)
  const unhover = () => {
    window.clearTimeout(hover.current)
    hover.current = undefined
  }
  React.useEffect(() => unhover, [])
  const home = p.topics[0]
  const taking = conversationDrop((s) => moveTo(s, { path: home?.path || p.path, name: home?.name || p.name }))
  const conversations = {
    ...taking,
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      taking.onDragOver(e)
      if (e.defaultPrevented && e.dataTransfer.types.includes('application/x-iris-conversation') && !open && !hover.current) hover.current = window.setTimeout(() => setOpen(true), 600)
    },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => {
      taking.onDragLeave(e)
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) unhover()
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      unhover()
      taking.onDrop(e)
    },
  }
  return (
    <div data-project={p.name} className="min-w-0">
      <div className="group/prow relative" {...ctx.props} {...(collapsed ? {} : bothDrops(dragRow(`p:${p.name}`, place.drop), conversations))}>
        <button
          type="button"
          onClick={() => {
            if (collapsed) return onOpenPage()
            if (active && open) return setOpen(false)
            onOpenPage()
            setOpen(true)
          }}
          aria-current={active ? 'page' : undefined}
          aria-expanded={collapsed ? undefined : open}
          aria-label={collapsed ? projectLabel(p.name) : undefined}
          className={cn(navRow(collapsed, active), 'text-left', !collapsed && 'pr-8')}
        >
          {active && <ActiveMark className={activeMark(collapsed)} collapsed={collapsed} />}
          <ProjectIcon p={p} size={collapsed ? 20 : 18} />
          {!collapsed && <span className="flex-1 truncate">{projectLabel(p.name)}</span>}
          {!collapsed && unread > 0 && <CountBadge count={unread} tone="unread" />}
        </button>
        {!collapsed && (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label={open ? 'Replier' : 'Déplier'}
            className={cn('absolute top-1/2 right-1 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-opacity hover:bg-accent hover:text-foreground', open ? 'opacity-70' : 'opacity-0 group-hover/prow:opacity-70 focus-visible:opacity-100')}
          >
            <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
          </button>
        )}
      </div>
      {open && (
        <div className="mb-1 ml-[18px] min-w-0 overflow-hidden border-l border-sidebar-border pl-1.5" data-iris-unfolded={p.name}>
          <ProjectSessions p={p} onDone={() => undefined} onNewTopic={newTopic} />
        </div>
      )}
      {ctx.menu(
        <>
          {items}
          <PlaceItems p={p} place={place} />
        </>,
        { className: 'min-w-56' },
      )}
      {dialogs}
    </div>
  )
}

/* ---- Order and folders */

type Place = { layout: Layout; drop: (drag: string, target: string, pos: Pos) => void; change: (fn: (l: Layout) => Layout) => void; visible: (key: string) => boolean; newFolder: (withProject?: string) => void }

/** The layout of the bar and what moves it, shared by the computer and the phone. */
function useProjectTree() {
  const projects = useVisibleProjects()
  const { layout, change } = useLayout(projects.map((p) => p.name))
  const byName = new Map(projects.map((p) => [p.name, p]))
  const [naming, setNaming] = React.useState<{ folder?: Folder; withProject?: string } | null>(null)
  const place: Place = {
    layout,
    change,
    drop: (drag, target, pos) => change((l) => move(l, drag, target, pos)),
    visible: (k) => k.startsWith('f:') || byName.has(k.slice(2)),
    newFolder: (withProject) => setNaming({ withProject }),
  }
  const rows = layout.top.flatMap((k): ({ project: Project } | { folder: Folder; projects: Project[] })[] => {
    if (k.startsWith('p:')) {
      const project = byName.get(k.slice(2))
      return project ? [{ project }] : []
    }
    const folder = layout.folders.find((f) => f.id === k.slice(2))
    return folder ? [{ folder, projects: folder.projects.flatMap((n) => byName.get(n) || []) }] : []
  })
  const save = (name: string) =>
    change((l) => {
      if (naming?.folder) return { ...l, folders: l.folders.map((f) => (f.id === naming.folder!.id ? { ...f, name } : f)) }
      const id = newFolderId()
      const next = { folders: [...l.folders, { id, name, projects: [] }], top: [...l.top, `f:${id}`] }
      return naming?.withProject ? move(next, `p:${naming.withProject}`, `f:${id}`, 'into') : next
    })
  const dialog = naming && <FolderDialog initial={naming.folder?.name || ''} onClose={() => setNaming(null)} onSave={save} />
  return { rows, place, dialog, rename: (folder: Folder) => setNaming({ folder }) }
}

/** « Déplacer » in a project's menu (right click; on a phone, a long press). */
function PlaceItems({ p, place }: { p: Project; place: Place }) {
  const key = `p:${p.name}`
  const holder = place.layout.folders.find((f) => f.projects.includes(p.name))
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <FolderInput /> Ranger dans…
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="min-w-48">
          {place.layout.folders.map((f) => (
            <DropdownMenuItem key={f.id} disabled={f.id === holder?.id} onSelect={() => place.drop(key, `f:${f.id}`, 'into')}>
              <FolderIcon /> {f.name}
            </DropdownMenuItem>
          ))}
          {holder && <DropdownMenuItem onSelect={() => place.drop(key, `f:${holder.id}`, 'after')}>Sortir du dossier</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => place.newFolder(p.name)}>
            <FolderPlus /> Nouveau dossier…
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuItem onSelect={() => place.change((l) => step(l, key, -1, place.visible))}>
        <ArrowUp /> Monter
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => place.change((l) => step(l, key, 1, place.visible))}>
        <ArrowDown /> Descendre
      </DropdownMenuItem>
    </>
  )
}

/** A folder of projects: a title that folds; a project dropped on it goes inside. */
function FolderRow({ folder, place, onRename, open, onToggle, unread, touch, children }: { folder: Folder; place: Place; onRename: () => void; open: boolean; onToggle: () => void; unread: number; touch?: boolean; children: React.ReactNode }) {
  const ctx = useContextMenu()
  const key = `f:${folder.id}`
  const remove = async () => {
    const ok = await confirm({ title: `Retirer le dossier « ${folder.name} » ?`, description: 'Ses projets ne sont pas supprimés : ils reviennent dans la liste.', confirmText: 'Retirer' })
    if (!ok) return
    place.change((l) => {
      const inside = l.folders.find((f) => f.id === folder.id)?.projects || []
      return { folders: l.folders.filter((f) => f.id !== folder.id), top: l.top.flatMap((k) => (k === key ? inside.map((n) => `p:${n}`) : [k])) }
    })
  }
  return (
    <div data-folder={folder.id} className="min-w-0">
      <button type="button" {...ctx.props} {...(touch ? {} : dragRow(key, place.drop, open))} onClick={onToggle} aria-expanded={open} className={cn(touch ? touchRow : navRow(false), 'text-left')}>
        <FolderIcon className={cn('shrink-0 text-muted-foreground', touch ? 'size-[22px]' : 'size-[18px]')} strokeWidth={1.7} />
        <span className="flex-1 truncate">{folder.name}</span>
        {!open && unread > 0 && <CountBadge count={unread} tone="unread" />}
        <ChevronRight className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform', open ? 'rotate-90 opacity-70' : touch ? 'opacity-70' : 'opacity-0 group-hover:opacity-70')} />
      </button>
      {open && <div className={cn('grid gap-0.5', touch ? 'pl-4' : 'pl-3.5')}>{children}</div>}
      {ctx.menu(
        <>
          <DropdownMenuItem onSelect={onRename}>
            <Pencil /> Renommer le dossier…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => place.change((l) => step(l, key, -1, place.visible))}>
            <ArrowUp /> Monter
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => place.change((l) => step(l, key, 1, place.visible))}>
            <ArrowDown /> Descendre
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={remove}>
            <Trash2 /> Retirer le dossier
          </DropdownMenuItem>
        </>,
        { className: 'min-w-52' },
      )}
    </div>
  )
}

const unreadOf = (projects: Project[]) => projects.reduce((n, p) => n + p.topics.reduce((m, x) => m + x.unread, 0), 0)

function Projects({ collapsed }: { collapsed: boolean }) {
  const t = useT()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useFold('projects')
  const [adding, setAdding] = React.useState(false)
  const current = /^\/p\/([^/]+)/i.exec(pathname)?.[1]
  const { rows, place, dialog, rename } = useProjectTree()
  const [unfolded, setUnfolded] = useUnfolded()
  const row = (p: Project) => (
    <ProjectRow
      key={p.name}
      p={p}
      place={place}
      collapsed={collapsed}
      active={!!current && decodeURIComponent(current) === p.name}
      open={!collapsed && unfolded.has(p.name)}
      setOpen={(o) => setUnfolded(p.name, o)}
      onOpenPage={() => navigate(`/p/${encodeURIComponent(p.name)}`)}
    />
  )
  return (
    <div>
      {collapsed ? <div aria-hidden className="mx-auto my-2 h-px w-5 bg-sidebar-border" /> : <SectionTitle label="Sessions" open={open} onToggle={() => setOpen(!open)} testid="projects-section" />}
      {(open || collapsed) && (
        <div className="grid gap-0.5" data-testid="projects-list">
          {rows.map((r) =>
            'project' in r ? (
              row(r.project)
            ) : collapsed ? (
              r.projects.map(row)
            ) : (
              // a folder is open until folded (its own key among the unfolded names)
              <FolderRow key={r.folder.id} folder={r.folder} place={place} onRename={() => rename(r.folder)} open={!unfolded.has(`closed:${r.folder.id}`)} onToggle={() => setUnfolded(`closed:${r.folder.id}`, !unfolded.has(`closed:${r.folder.id}`))} unread={unreadOf(r.projects)}>
                {r.projects.map(row)}
              </FolderRow>
            ),
          )}
          {!collapsed && (
            // the two « add » rows are also the drop zone for « at the end, out of every folder »
            <div className="grid gap-0.5" {...dropTarget('root', place.drop)}>
              <button type="button" data-testid="new-project" onClick={() => setAdding(true)} className={cn(navRow(false), 'text-left text-muted-foreground/80 hover:text-foreground')}>
                <Plus className="size-[18px] shrink-0" strokeWidth={1.7} />
                <span className="truncate">{t('sessions.tree.newProject')}</span>
              </button>
              <button type="button" data-testid="new-folder" onClick={() => place.newFolder()} className={cn(navRow(false), 'text-left text-muted-foreground/80 hover:text-foreground')}>
                <FolderPlus className="size-[18px] shrink-0" strokeWidth={1.7} />
                <span className="truncate">Nouveau dossier</span>
              </button>
            </div>
          )}
        </div>
      )}
      {dialog}
      {adding && (
        <React.Suspense fallback={null}>
          <NewProjectDialog onClose={() => setAdding(false)} />
        </React.Suspense>
      )}
    </div>
  )
}

export const IrisSidebar = React.memo(function IrisSidebar() {
  const t = useT()
  const { pathname } = useLocation()
  const view = useBoardView()
  const { data: st } = useIrisStatus()
  const daylist = !!st?.daylist
  const userCollapsed = useUI((s) => s.sidebarCollapsed)
  const toggle = useUI((s) => s.toggleSidebar)
  const tablet = useIsTablet()
  const pinned = !tablet && !userCollapsed
  const collapsed = !pinned
  const maxW = sideMax(useViewportWidth(), SIDEBAR_W, SECOND_W)
  const width = Math.min(useUI((s) => s.sidebarWidth) ?? SIDEBAR_W.default, maxW)
  const setWidth = useUI((s) => s.setSidebarWidth)
  const barW = pinned ? width : FOLDED_W
  const slot = React.useRef<HTMLDivElement>(null)
  const pinLabel = pinned ? t('shell.collapse') : t('shell.pin')
  const { end } = useNavEntries()

  const isActive = (e: Entry) => {
    const base = e.to.split('?')[0].toLowerCase()
    if (!pathname.toLowerCase().startsWith(base)) return false
    const agenda = ['today', 'agenda', 'tomorrow', 'next7', 'upcoming'].includes(view)
    if (e.key === 'agenda') return agenda
    if (e.key === 'listes') return !agenda
    return true
  }
  const entry = (e: Entry) => {
    const active = isActive(e)
    const off = e.daylist && !daylist
    const tip = off ? `${e.label} · connecte Daylist dans Listes` : collapsed ? e.label : null
    return (
      <Tooltip key={e.key} content={tip} side="right">
        <NavLink
          to={off ? '/x/board' : e.to}
          onClick={() => window.setTimeout(() => window.dispatchEvent(new Event('iris:view')), 0)}
          data-nav={e.key}
          aria-label={collapsed ? e.label : undefined}
          className={cn(navRow(collapsed, active), off && 'opacity-45')}
        >
          {active && <ActiveMark className={activeMark(collapsed)} collapsed={collapsed} />}
          <e.icon className="size-[18px] shrink-0" style={{ color: off ? undefined : e.color }} strokeWidth={active ? 2 : 1.7} />
          {!collapsed && <span className="flex-1 truncate">{e.label}</span>}
        </NavLink>
      </Tooltip>
    )
  }

  return (
    <div className="mx-boot-side relative z-30 flex shrink-0">
      <div ref={slot} className="relative flex shrink-0" style={{ width: barW }}>
        <aside
          data-testid="sidebar"
          data-iris-side
          data-unfold={pinned ? 'pinned' : 'folded'}
          data-side-expanded={collapsed ? 'false' : 'true'}
          className="mx-side relative flex min-h-0 w-full flex-col overflow-x-clip mx-frame pt-[var(--safe-top)] pl-[var(--safe-left)]"
          aria-label={t('shell.navigation')}
        >
          <KeepTooltipShape.Provider value>
            {/* the search (Ctrl K) and the fold button: no logo */}
            <div className={cn('flex shrink-0 items-center gap-1 px-3 pt-3', collapsed && 'flex-col px-2.5')}>
              {collapsed ? (
                <Tooltip content={<>{t('palette.search')} <Kbd className="border-background/20 bg-background/15 text-background">{MOD} K</Kbd></>} side="right">
                  <button type="button" onClick={openPalette} data-tour="palette" aria-label={t('palette.open')} className={navRow(true)}>
                    <Search className="size-[18px] shrink-0" strokeWidth={1.7} />
                  </button>
                </Tooltip>
              ) : (
                <button
                  type="button"
                  onClick={openPalette}
                  data-tour="palette"
                  className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md bg-fill-1 px-2.5 text-sm text-muted-foreground transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  aria-label={t('palette.open')}
                >
                  <Search className="size-3.5 shrink-0" strokeWidth={1.8} />
                  <span className="flex-1 truncate text-left">{t('palette.search')}</span>
                  <Kbd>{MOD} K</Kbd>
                </button>
              )}
              {!tablet && (
                <Tooltip content={<>{pinLabel} <Kbd className="border-background/20 bg-background/15 text-background">{MOD} \</Kbd></>} side="right">
                  <button type="button" data-testid="sidebar-pin" aria-pressed={pinned} onClick={toggle} aria-label={pinLabel} className={cn(navRow(collapsed), !collapsed && 'size-8 w-8 justify-center px-0')}>
                    {pinned ? <PanelLeftClose className="size-[17px]" strokeWidth={1.7} /> : <PanelLeftOpen className="size-[18px]" strokeWidth={1.7} />}
                  </button>
                </Tooltip>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none]">
              <nav aria-label={t('shell.navigation')} className={cn('grid gap-0.5 px-3 pt-3 pb-3', collapsed && 'px-2.5')}>
                {ENTRIES.map(entry)}
                <Apps collapsed={collapsed} />
                <Projects collapsed={collapsed} />
              </nav>
            </div>

            {/* the foot, as in Harness: an update when there is one, the server (health, CPU, memory, disk), the Claude
                quota, then the icons (Apps, theme, presentation, Help, Settings) */}
            <div className={cn('grid gap-0.5 border-t border-sidebar-border px-3 py-2 has-[>div:only-child:empty]:hidden', collapsed && 'px-2.5')}>
              <div className={cn('empty:hidden', collapsed && '[&>*]:h-11 [&_svg]:size-[18px]')}>
                <UpdateIndicator collapsed={collapsed} />
              </div>
              {collapsed && (
                <>
                  <HelpMenu collapsed />
                  {end.map((item) => (
                    <Tooltip key={item.to} content={t(item.label)} side="right">
                      <NavLink to={item.to} aria-label={t(item.label)} className={({ isActive }) => navRow(true, isActive)}>
                        <item.icon className="size-[18px] shrink-0" />
                      </NavLink>
                    </Tooltip>
                  ))}
                </>
              )}
            </div>
            <StatusBlock
              collapsed={collapsed}
              tail={
                !collapsed && (
                  <>
                    <HelpMenu collapsed={false} compact />
                    {end.map((item) => (
                      <Tooltip key={item.to} content={t(item.label)} side="top">
                        <NavLink to={item.to} aria-label={t(item.label)} className={({ isActive }) => iconBtn(isActive)}>
                          <item.icon />
                        </NavLink>
                      </Tooltip>
                    ))}
                  </>
                )
              }
            />
            {!collapsed && <Origin className="-mt-2 px-3 pb-2" />}
          </KeepTooltipShape.Provider>
        </aside>
        {pinned && <ResizeEdge side={slot} min={SIDEBAR_W.min} max={maxW} onWidth={setWidth} />}
      </div>
      <SecondBar left={barW} />
    </div>
  )
})

/* ---- Touch layout (phones): no sidebar. The tab bar (TouchTabBar) holds Projets · Agents · Apps, each a sheet
   (IrisTabSheet); the one of Agents is IrisTouchAgents.tsx. No hover on a phone: a tap on a project unfolds its topics
   and conversations in place (ProjectSessions, as on a computer). */

export const touchRow = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 text-left text-[15px] outline-none transition-colors hover:bg-accent active:bg-accent focus-visible:ring-2 focus-visible:ring-ring'

/** A project of the Projets panel on a phone: a tap unfolds it, a long press opens its menu (as the right click). */
function TouchProjectRow({ p, current, open, setOpen, place }: { p: Project; current: boolean; open: boolean; setOpen: (o: boolean) => void; place: Place }) {
  const navigate = useNavigate()
  const ctx = useContextMenu()
  const { items, dialogs, newTopic } = useProjectActions(p)
  const unread = p.topics.reduce((n, x) => n + x.unread, 0)
  return (
    <div data-project={p.name} className={cn('rounded-xl', open && 'mb-1 bg-fill-1 pb-1')}>
      <button type="button" {...ctx.props} onClick={() => setOpen(!open)} aria-expanded={open} className={cn(touchRow, current && 'font-semibold')}>
        <ProjectIcon p={p} size={22} />
        <span className="flex-1 truncate">{projectLabel(p.name)}</span>
        {unread > 0 && <CountBadge count={unread} tone="unread" />}
        <ChevronRight className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
      </button>
      {open && (
        <div className="px-1">
          <button type="button" onClick={() => navigate(`/p/${encodeURIComponent(p.name)}`)} className="flex w-full items-center gap-2 rounded-md px-2 py-2.5 pl-6 text-left text-[15px] font-medium text-primary active:bg-accent">
            Ouvrir le projet
          </button>
          <ProjectSessions p={p} onDone={() => undefined} touch onNewTopic={newTopic} />
        </div>
      )}
      {ctx.menu(
        <>
          {items}
          <PlaceItems p={p} place={place} />
        </>,
        { className: 'min-w-56' },
      )}
      {dialogs}
    </div>
  )
}

/** The projects, each unfolding its sessions on a tap. */
export function IrisTouchProjects({ sheet }: { sheet?: boolean } = {}) {
  const t = useT()
  const { pathname } = useLocation()
  const current = decodeURIComponent(/^\/p\/([^/]+)/i.exec(pathname)?.[1] || '')
  const [unfolded, setUnfolded] = React.useState<string | null>(current || null)
  const [adding, setAdding] = React.useState(false)
  const { rows, place, dialog, rename } = useProjectTree()
  const [folds, setFold] = useUnfolded()
  const row = (p: Project) => <TouchProjectRow key={p.name} p={p} place={place} current={current === p.name} open={unfolded === p.name} setOpen={(o) => setUnfolded(o ? p.name : null)} />
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', !sheet && 'pt-[var(--safe-top)]')} data-testid="iris-touch-projects">
      <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain', !sheet && 'pb-[var(--safe-bottom)]')}>
      <div className="px-4 pt-4 pb-2 text-[22px] font-bold tracking-tight">Sessions</div>
      <div className="px-2 pb-4">
        {rows.map((r) =>
          'project' in r ? (
            row(r.project)
          ) : (
            <FolderRow touch key={r.folder.id} folder={r.folder} place={place} onRename={() => rename(r.folder)} open={!folds.has(`closed:${r.folder.id}`)} onToggle={() => setFold(`closed:${r.folder.id}`, !folds.has(`closed:${r.folder.id}`))} unread={unreadOf(r.projects)}>
              {r.projects.map(row)}
            </FolderRow>
          ),
        )}
        <button type="button" data-testid="new-project" onClick={() => setAdding(true)} className={cn(touchRow, 'text-muted-foreground')}>
          <Plus className="size-[22px] shrink-0" strokeWidth={1.7} />
          <span className="truncate">{t('sessions.tree.newProject')}</span>
        </button>
        <button type="button" onClick={() => place.newFolder()} className={cn(touchRow, 'text-muted-foreground')}>
          <FolderPlus className="size-[22px] shrink-0" strokeWidth={1.7} />
          <span className="truncate">Nouveau dossier</span>
        </button>
      </div>
      </div>
      {dialog}
      {adding && (
        <React.Suspense fallback={null}>
          <NewProjectDialog onClose={() => setAdding(false)} />
        </React.Suspense>
      )}
    </div>
  )
}

/** The Apps sheet: the search, Connexions · Contexte · Archives · Réglages (Agents has its tab), the other apps, then
 *  the foot of the sidebar: update, server, Claude quota, Help. Always in view on a tall screen; on a short one (Safari
 *  with its bars) it would leave no room for the apps: the whole sheet scrolls, the foot at its end. */
export function IrisTouchMenu({ sheet }: { sheet?: boolean } = {}) {
  const t = useT()
  const { pathname } = useLocation()
  const entries: Entry[] = [...ENTRIES.filter((e) => !e.daylist && e.key !== 'agents'), { key: 'reglages', to: '/settings', label: 'Réglages', icon: Settings, color: '#64748b' }]
  const apps = useOtherApps()
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col [@media(max-height:760px)]:overflow-y-auto [@media(max-height:760px)]:overscroll-contain', !sheet && 'pt-[var(--safe-top)]')} data-testid="iris-touch-menu">
      <div className={cn('px-4 pt-4 pb-1 text-[22px] font-bold tracking-tight', sheet && 'pt-1')}>Apps</div>
      <div className="px-3 pt-1 pb-1">
        <button
          type="button"
          onClick={searchFromMenu}
          className="flex h-11 w-full items-center gap-2.5 rounded-xl bg-fill-1 px-3 text-[15px] text-muted-foreground active:text-foreground"
          aria-label={t('palette.open')}
        >
          <Search className="size-[18px] shrink-0" strokeWidth={1.8} />
          <span className="flex-1 truncate text-left">{t('palette.search')}</span>
        </button>
      </div>
      <nav aria-label={t('shell.navigation')} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-2 [@media(max-height:760px)]:min-h-fit [@media(max-height:760px)]:flex-none [@media(max-height:760px)]:overflow-visible">
        {entries.map((e) => {
          const active = pathname.toLowerCase().startsWith(e.to.split('?')[0])
          return (
            <NavLink key={e.key} to={e.to} data-nav={e.key} className={cn(touchRow, active && 'bg-accent font-semibold')}>
              <e.icon className="size-[22px] shrink-0" style={{ color: e.color }} strokeWidth={1.7} />
              <span className="flex-1 truncate">{e.label}</span>
            </NavLink>
          )
        })}
        {apps.length > 0 && <div aria-hidden className="mx-2.5 my-2 h-px bg-sidebar-border" />}
        {apps.map((a) => {
          const label = a.ext ? a.label : t(a.label as Parameters<typeof t>[0])
          const active = a.to === '/' ? pathname === '/' : pathname.toLowerCase().startsWith(a.to.toLowerCase())
          return (
            <NavLink key={a.to} to={a.to} end={a.to === '/'} data-app={a.to} className={cn(touchRow, active && 'bg-accent font-semibold')}>
              <a.icon className="size-[22px] shrink-0 text-muted-foreground" strokeWidth={1.7} />
              <span className="flex-1 truncate">{label}</span>
            </NavLink>
          )
        })}
      </nav>
      <div className="border-t border-sidebar-border px-2 pt-2 empty:hidden">
        <UpdateIndicator collapsed={false} />
      </div>
      <div className="shrink-0 [&>[data-testid=sidebar-status]]:pb-1">
        <StatusBlock tail={<HelpMenu collapsed={false} compact />} />
        <Origin className={cn('px-3 text-[12px]', sheet ? 'pb-2' : 'pb-[calc(0.5rem+var(--safe-bottom))]')} />
      </div>
    </div>
  )
}
