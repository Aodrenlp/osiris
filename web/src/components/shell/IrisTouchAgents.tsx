// Iris - touch layout: the sheet of the Agents tab (IrisTabSheet.tsx), built like Projets: every agent, a tap unfolds
// its conversations in place (its latest runs), with a + for a new one; a long press opens the agent's menu. Its own
// module: the characters' drawings are only loaded once the tab is opened.
import * as React from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Plus } from 'lucide-react'
import { agentRoute, agentRunRoute, groupRoute, sessionsQuery, useAgentGroups, useAgents, useNewAgentChat } from '@/lib/queries'
import { cn } from '@/lib/utils'
import type { Agent, AgentGroup, Session } from '@/lib/types'
import { CountBadge, Skeleton, StatusDot, type DotTone } from '@/components/ui'
import { AgentAvatarIcon } from '@/features/agents/Avatar'
import { useAgentMenu } from '@/features/agents/AgentMenu'
import { agentState, type AgentState } from '@/features/agents/agentState'
import { useAgentsOn } from '@/features/agents/parts'
import { SessionRow, touchRow } from './IrisSidebar'
import { useTouchNav } from './TouchNav'

const SHOWN = 6
const DOT: Record<AgentState, { tone: DotTone; pulse?: boolean; label: string }> = {
  waiting: { tone: 'warn', pulse: true, label: 'Attend ta réponse' },
  unread: { tone: 'unread', label: 'À lire' },
  running: { tone: 'running', pulse: true, label: 'Au travail' },
  failed: { tone: 'error', label: 'En erreur' },
  active: { tone: 'ok', label: 'Actif' },
  off: { tone: 'idle', label: 'Éteint' },
}
const line = 'flex w-full items-center gap-2 rounded-md px-2 py-2.5 pl-6 text-left active:bg-accent'

/** Go there and close the sheet (a navigation to the page already open would not close it by itself). */
function useGo() {
  const navigate = useNavigate()
  const setPanel = useTouchNav((s) => s.setPanel)
  return (to: string) => {
    setPanel(null)
    navigate(to)
  }
}

export function IrisTouchAgents() {
  const go = useGo()
  const { pathname } = useLocation()
  const on = useAgentsOn()
  const { data, isLoading } = useAgents(on !== false)
  const { data: groups } = useAgentGroups(on !== false)
  // the raw list: useSessions leaves the runs of the agents out
  const { data: sessions } = useQuery({ ...sessionsQuery(null), enabled: on !== false })
  const agents = [...(data?.agents || [])].sort((a, b) => a.display_name.localeCompare(b.display_name))
  const isHere = (a: Agent) => pathname === agentRoute(a) || pathname.startsWith(`${agentRoute(a)}/`)
  const [unfolded, setUnfolded] = React.useState<string | null>(null)
  // opened from an agent's page: that agent is unfolded, once the list is there
  const here = agents.find(isHere)?.path
  React.useEffect(() => {
    if (here) setUnfolded(here)
  }, [here])
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="iris-touch-agents">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="px-4 pt-1 pb-2 text-[22px] font-bold tracking-tight">Agents</div>
        <div className="px-2 pb-4">
          {on === false ? (
            <button type="button" onClick={() => go('/agents')} className={cn(touchRow, 'text-muted-foreground')}>
              Les agents sont désactivés : les activer
            </button>
          ) : (
            <>
              {isLoading && <Skeleton className="mx-2.5 my-2 h-8" />}
              {data && !agents.length && <p className="px-2.5 pb-2 text-[15px] text-muted-foreground">Aucun agent pour l’instant. Un agent garde un rôle et travaille seul, à heure fixe ou quand tu lui écris.</p>}
              {agents.map((a) => (
                <TouchAgentRow
                  key={a.path}
                  a={a}
                  current={isHere(a)}
                  runs={(sessions || []).filter((s) => s.path === a.path && !s.archived).sort((x, y) => y.updated - x.updated)}
                  open={unfolded === a.path}
                  setOpen={(o) => setUnfolded(o ? a.path : null)}
                />
              ))}
              {(groups || []).map((g) => (
                <TouchGroupRow key={g.path} g={g} />
              ))}
              <button type="button" data-testid="touch-new-agent" onClick={() => go('/agents?new=1')} className={cn(touchRow, 'text-muted-foreground')}>
                <Plus className="size-[26px] shrink-0 p-0.5" strokeWidth={1.7} />
                <span className="truncate">Nouvel agent</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function TouchAgentRow({ a, runs, current, open, setOpen }: { a: Agent; runs: Session[]; current: boolean; open: boolean; setOpen: (o: boolean) => void }) {
  const go = useGo()
  const ctx = useAgentMenu(a)
  const fresh = useNewAgentChat()
  const state = agentState(a)
  const dot = DOT[state]
  const news = (a.thread_unread || 0) + (a.waiting || 0)
  const page = agentRoute(a)
  return (
    <div data-agent={a.path} className={cn('rounded-xl', open && 'mb-1 bg-fill-1 pb-1')}>
      <div className="relative" {...ctx.props}>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={cn(touchRow, current && 'font-semibold')}>
          <span className={cn('relative shrink-0', state === 'off' && 'opacity-60')}>
            <AgentAvatarIcon avatar={a.avatar} size={26} mood={state === 'off' ? 'sleep' : 'idle'} />
            <span className="absolute -right-0.5 -bottom-0.5 grid size-3 place-items-center rounded-full bg-background">
              <StatusDot tone={dot.tone} pulse={dot.pulse} className="size-2" label={dot.label} />
            </span>
          </span>
          <span className="flex-1 truncate">{a.display_name}</span>
          {news > 0 && <CountBadge count={news} tone="unread" />}
          <ChevronRight className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
        </button>
        {ctx.menu}
      </div>
      {open && (
        <div className="px-1">
          <button type="button" onClick={() => go(page)} className={cn(line, 'text-[15px] font-medium text-primary')}>
            Ouvrir l’agent
          </button>
          {runs.slice(0, SHOWN).map((s) => (
            // the conversation going on is the agent's page itself; the others open one by one
            <SessionRow key={s.id} s={s} className={cn(line, 'text-[15px]')} onOpen={() => go(s.id === a.chat_session ? page : agentRunRoute(a.path, s.id))} />
          ))}
          {runs.length > SHOWN && (
            <button type="button" onClick={() => go(page)} className={cn(line, 'text-xs text-muted-foreground')}>
              + {runs.length - SHOWN} autres
            </button>
          )}
          <button
            type="button"
            disabled={fresh.isPending}
            onClick={() => (a.chat_session ? fresh.mutate({ path: a.path }, { onSuccess: () => go(page) }) : go(page))}
            className={cn(line, 'text-xs text-muted-foreground')}
          >
            <Plus className="size-3.5" /> Nouvelle conversation
          </button>
        </div>
      )}
    </div>
  )
}

/** A group (several agents in one conversation): one conversation, so it opens at once. */
function TouchGroupRow({ g }: { g: AgentGroup }) {
  const go = useGo()
  return (
    <button type="button" onClick={() => go(groupRoute(g))} className={touchRow}>
      <span aria-hidden className="grid size-[26px] shrink-0 place-items-center rounded-lg bg-muted text-sm">
        {g.emoji || '👥'}
      </span>
      <span className="flex-1 truncate">{g.display_name}</span>
      {g.unread > 0 && <CountBadge count={g.unread} tone="unread" />}
    </button>
  )
}
