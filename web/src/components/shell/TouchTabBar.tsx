// Iris - touch layout (phones, tablets - html[data-compact]): the tab bar at the bottom of every screen, in place of the
// sidebar, three tabs, each a sheet from the bottom (IrisTabSheet.tsx) that leaves the bar on screen: Projets (the
// discussions, the projects - a tap unfolds their sessions), Agents (the same, IrisTouchAgents.tsx) and Apps (search,
// Connexions, Contexte, Archives, Réglages, every other app, then the server and the Claude quota at the foot). Each
// entry lives in one place only. Hidden while the on-screen keyboard is up (globals.css .mx-tabbar, lib/mobile-viewport.ts).
import * as React from 'react'
import { useLocation } from 'react-router'
import { Bot, FolderClosed, LayoutGrid } from 'lucide-react'
import { useAgentsAttention, useWorkspace } from '@/lib/queries'
import { cn } from '@/lib/utils'
import { useT } from '@/i18n'
import { CountBadge } from '@/components/ui'
import { useBadgeOn } from './nav'
import { useAppsPanel } from './dialog-stores'
import { useHealthState } from './healthState'
import { usePendingUpdate } from './UpdateIndicator'
import { useTouchNav } from './TouchNav'

const tabClass =
  'relative flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 pt-2 pb-0.5 text-[11px] font-medium text-muted-foreground outline-none transition-colors active:text-foreground focus-visible:text-foreground [&>svg]:size-[22px] [&>svg]:[stroke-width:1.7]'

function Tab({ label, icon: Icon, active, onClick, badge, testid, off }: { label: string; off?: boolean; icon: React.ElementType; active?: boolean; onClick: () => void; badge?: React.ReactNode; testid: string }) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? 'page' : undefined} data-testid={testid} data-tour={testid} className={cn(tabClass, active && 'text-foreground [&>svg]:text-primary [&>svg]:[stroke-width:2]', off && 'opacity-45')}>
      <Icon />
      <span className="max-w-full truncate">{label}</span>
      {badge && <span className="absolute top-0.5 left-1/2 ml-2">{badge}</span>}
    </button>
  )
}

export function TouchTabBar({ shell }: { shell?: boolean }) {
  const t = useT()
  const { pathname } = useLocation()
  const panel = useTouchNav((x) => x.panel)
  const setPanel = useTouchNav((x) => x.setPanel)
  const appsOpen = useAppsPanel((x) => x.open)
  const setApps = useAppsPanel((x) => x.setOpen)
  const { data: ws } = useWorkspace()
  const unread = (ws?.projects || []).filter((p) => p.name !== 'system' && p.name !== 'general' && p.name !== 'moi' && p.name !== 'connexions').reduce((n, p) => n + p.topics.reduce((m, x) => m + x.unread, 0), 0)
  const attention = useAgentsAttention()
  const agentsBadge = useBadgeOn('/agents') ? attention : 0
  const pending = usePendingUpdate()
  const { tone } = useHealthState()
  // the server's health and the update both sit at the foot of Apps: one dot, the health first
  const health = tone === 'error' ? 'bg-destructive' : tone === 'warn' ? 'bg-warning' : null
  const dot = (c: string) => <span aria-hidden className={cn('block size-2 rounded-full ring-2 ring-background', c)} />
  const drawer = panel === 'projects' || panel === 'agents' || panel === 'menu' ? panel : null
  const toggle = (p: 'projects' | 'agents' | 'menu') => () => {
    setApps(false)
    setPanel(panel === p ? null : p)
  }
  return (
    <nav aria-label={t('shell.navigation')} data-testid="touch-tabbar" data-tour="touch-tabbar" data-shell={shell || undefined} className="mx-tabbar relative z-[41] flex shrink-0 items-stretch border-t border-border bg-background pr-[var(--safe-right)] pb-[var(--mx-tabbar-pb)] pl-[var(--safe-left)]">
      <Tab
        testid="tab-projets"
        label="Projets"
        icon={FolderClosed}
        active={drawer === 'projects' || (!drawer && !appsOpen && (pathname.startsWith('/p/') || pathname === '/d'))}
        onClick={toggle('projects')}
        badge={unread > 0 ? <CountBadge count={unread} tone="unread" className="ring-2 ring-background" /> : null}
      />
      <Tab
        testid="tab-agents"
        label="Agents"
        icon={Bot}
        active={drawer === 'agents' || (!drawer && !appsOpen && pathname.startsWith('/agents'))}
        onClick={toggle('agents')}
        badge={agentsBadge > 0 ? <CountBadge count={agentsBadge} tone="unread" className="ring-2 ring-background" /> : null}
      />
      <Tab
        testid="tab-menu"
        label="Apps"
        icon={LayoutGrid}
        active={drawer === 'menu' || appsOpen || (!drawer && /^\/(settings|x|archives)(\/|$)/.test(pathname))}
        onClick={toggle('menu')}
        badge={health ? dot(health) : pending ? dot('bg-primary') : null}
      />
    </nav>
  )
}
