// Iris: the "Projets" section of the sidebar (like the lists of Daylist): the projects of the workspace, each with its
// emoji (or a folder in its colour) and a grey counter; a click opens the project's sessions. Also the small section
// title shared by the sidebar's sections, and the "+ New project" button of its last line.
import * as React from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ChevronRight, Folder, Plus } from 'lucide-react'
import { useWorkspace } from '@/lib/queries'
import { cn } from '@/lib/utils'
import { useT } from '@/i18n'
import { CountBadge } from '@/components/ui'
import { parse } from '@/features/pcolor/colors'
import { navRow } from './nav'

/** A section folded or not, kept in this browser. */
export function useFold(key: string, initial = true): [boolean, (o: boolean) => void] {
  const k = `iris-fold-${key}`
  const [open, set] = React.useState(() => {
    try {
      const v = localStorage.getItem(k)
      return v === null ? initial : v === '1'
    } catch {
      return initial
    }
  })
  return [
    open,
    (o: boolean) => {
      set(o)
      try {
        localStorage.setItem(k, o ? '1' : '0')
      } catch {
        /* private mode */
      }
    },
  ]
}

/** A small grey section title; a click folds / unfolds the section (its chevron shows on hover). */
export function SectionTitle({ label, open, onToggle, testid }: { label: string; open: boolean; onToggle: () => void; testid?: string }) {
  return (
    <button
      type="button"
      data-nav-group
      data-testid={testid}
      aria-expanded={open}
      onClick={onToggle}
      className="group/sec mx-boot-item flex w-full items-center gap-1 rounded-md px-3 pt-4 pb-1 text-left text-xs font-medium text-muted-foreground/80 transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex-1 truncate">{label}</span>
      <ChevronRight className={cn('size-3.5 shrink-0 opacity-0 transition-[transform,opacity] group-hover/sec:opacity-70 group-focus-visible/sec:opacity-70', open && 'rotate-90')} />
    </button>
  )
}

/** The project a Sessions address is about (`/sessions?path=projects/<name>/…`), else null. */
function useOpenProject(): string | null {
  const { pathname, search } = useLocation()
  if (!pathname.toLowerCase().startsWith('/sessions')) return null
  const p = new URLSearchParams(search).get('path') || ''
  return /^projects\/([^/]+)/.exec(p)?.[1] ?? null
}

export function ProjectsSection({ idx }: { idx: number }) {
  const t = useT()
  const navigate = useNavigate()
  const { data } = useWorkspace()
  const [open, setOpen] = useFold('projects')
  const current = useOpenProject()
  const projects = data?.projects || []
  if (!projects.length) return null
  const label = t('shell.projects')
  return (
    <div style={{ '--i': idx } as React.CSSProperties}>
      <SectionTitle label={label} open={open} onToggle={() => setOpen(!open)} testid="projects-section" />
      {open && (
        <div className="grid gap-0.5" data-testid="projects-list">
          {projects.map((p) => {
            const active = current === p.name
            const c = parse(p.color || '')
            const unread = p.topics.reduce((n, x) => n + x.unread, 0)
            const to = p.topics[0] ? `/sessions?path=${encodeURIComponent(p.topics[0].path)}` : '/sessions'
            return (
              <button key={p.name} type="button" data-project={p.name} onClick={() => navigate(to)} className={cn(navRow(false), 'text-left', active && 'font-semibold text-foreground')} aria-current={active ? 'page' : undefined}>
                <span className="flex size-[18px] shrink-0 items-center justify-center text-[15px] leading-none">
                  {p.emoji ? p.emoji : <Folder className="size-[18px]" style={{ color: c ? `oklch(0.7 ${Math.max(0.1, c.c)} ${c.h})` : undefined }} />}
                </span>
                <span className="flex-1 truncate">{p.name}</span>
                {unread > 0 ? (
                  <CountBadge count={unread} tone="unread" />
                ) : p.session_count > 0 ? (
                  <span className="shrink-0 text-xs font-normal text-muted-foreground/70 tabular-nums">{p.session_count}</span>
                ) : null}
              </button>
            )
          })}
          <NewProjectButton />
        </div>
      )}
    </div>
  )
}

const NewProjectDialog = React.lazy(() => import('@/pages/sessions/Tree').then((m) => ({ default: m.NewProjectDialog })))

/** "+ New project", last row of the Projects section (like Daylist's "+ New list"); opens the same dialog as the Sessions tree. */
export function NewProjectButton() {
  const t = useT()
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <button
        type="button"
        data-testid="new-project"
        onClick={() => setOpen(true)}
        className={cn(navRow(false), 'text-left text-muted-foreground hover:text-foreground')}
      >
        <Plus className="size-[18px] shrink-0" strokeWidth={1.7} />
        <span className="truncate">{t('sessions.tree.newProject')}</span>
      </button>
      {open && (
        <React.Suspense fallback={null}>
          <NewProjectDialog onClose={() => setOpen(false)} />
        </React.Suspense>
      )}
    </>
  )
}
