// Iris: a task handed to Osiris is worked on inside the task, not in a conversation. A session does the work
// underneath; what shows here is its plan (a checklist it keeps up to date), its steps and what it says, the
// result, and a line to answer. The row of the list carries the mascot and the step under way.
import * as React from 'react'
import { Check, Square } from 'lucide-react'
import { useT } from '@/i18n'
import { useMarkAllRead, useSendMessage, useSession, useStopSession } from '@/lib/queries'
import type { Session, Task, ToolKind } from '@/lib/types'
import { cn } from '@/lib/utils'
import { toast } from '@/components/ui'
import { Markdown } from '@/components/ui/markdown'
import { useSessionLog, useSessionStream, type Item } from '@/pages/sessions/log'
import { ApprovalCards } from '@/pages/sessions/Approvals'
import { toolLabel } from '@/pages/sessions/toolLabel'
import { kindOf } from '@/pages/sessions/util'
import { MascotWorking } from './MascotWorking'
import { useMascotOn } from './useMascotOn'

/** The first words of the messages the task buttons send: they are orders to Osiris, not something to read back. */
const ORDERS = ['Travaille sur cette tâche', 'Précise cette tâche']

/** What Osiris is told about where its words go: the plan format below is what `readWork` reads. */
export const taskBrief = [
  "Ta réponse ne s'affiche pas dans une conversation mais dans la fiche de la tâche, où je suis ton avancement. Écris court, en mots simples.",
  '1. Commence par ton plan : 3 à 6 étapes en cases à cocher (`- [ ] étape`).',
  '2. Dès qu\'une étape est finie, avant de commencer la suivante, réécris la liste entière avec les cases cochées (`- [x]`), puis une phrase : ce que tu as fait ou trouvé, et ce que tu fais maintenant.',
  '3. À la fin, écris deux ou trois phrases : ce qui est fait et ce qu\'il me reste à regarder.',
].join('\n')

type Entry =
  | { kind: 'say'; key: string; text: string }
  | { kind: 'me'; key: string; text: string }
  | { kind: 'step'; key: string; label: string; detail: string; pending: boolean; failed: boolean }

export type Plan = { done: boolean; text: string }[]

const BOX = /^\s*(?:[-*+]|\d+[.)])\s*\[([ xX])\]\s+(.+?)\s*$/
/** The calls whose target says something (a file, a search, a page); a command line is noise here. */
const NAMED: ToolKind[] = ['read', 'write', 'edit', 'search', 'fetch', 'web_search']
const PLAN_TITLE = /^\s*(?:#+\s*)?\**\s*(?:mon )?plan(?: à jour)?\s*\**\s*:?\s*\**\s*$/i

function readWork(items: Item[], t: ReturnType<typeof useT>): { plan: Plan; entries: Entry[] } {
  let plan: Plan = []
  const entries: Entry[] = []
  const short = (p: string) => p.split('/').filter(Boolean).slice(-2).join('/')
  for (const it of items) {
    if (it.kind === 'assistant') {
      const boxes: Plan = []
      const rest: string[] = []
      for (const line of it.ev.text.split('\n')) {
        const m = BOX.exec(line)
        if (m) boxes.push({ done: m[1] !== ' ', text: m[2]! })
        else if (!PLAN_TITLE.test(line)) rest.push(line)
      }
      if (boxes.length) plan = boxes
      const text = rest.join('\n').trim()
      if (text) entries.push({ kind: 'say', key: it.key, text })
    } else if (it.kind === 'user') {
      const text = it.ev.text.trim()
      if (text && !ORDERS.some((o) => text.startsWith(o))) entries.push({ kind: 'me', key: it.key, text })
    } else if (it.kind === 'tool') {
      const use = it.use
      const kind: ToolKind = kindOf(use)
      if (kind === 'todo' || use.name === 'ToolSearch') continue
      const input = (use.input && typeof use.input === 'object' ? use.input : {}) as Record<string, unknown>
      const label = toolLabel(use.name, kind, input, t, short)
      entries.push({
        kind: 'step',
        key: it.key,
        label: label.title || use.name.replace(/^mcp__/, '').replace(/__/g, ' · '),
        detail: !label.title ? use.summary.replace(use.name, '').replace(/^[:\s]+/, '') : NAMED.includes(kind) ? label.detail : '',
        pending: !it.result,
        failed: !!it.result?.is_error,
      })
    }
  }
  return { plan, entries }
}

type State = 'running' | 'waiting' | 'done' | 'error' | 'paused'

function stateOf(t: Task, s: Session): State {
  if (s.approvals || s.device_asks || s.browser_asks || s.plan_ready) return 'waiting'
  if (s.state === 'running' || s.queue > 0) return 'running'
  if (t.labels.includes('valider') || t.status === 'done') return 'done'
  return s.state === 'error' ? 'error' : 'paused'
}

const SAYS: Record<State, string> = {
  running: 'Réfléchit…',
  waiting: "T'attend : ouvre la tâche",
  done: 'Terminé, à toi de regarder',
  error: 'Arrêté sur une erreur',
  paused: 'A répondu, à toi',
}

/** Three dots where the mascot is off (Settings → Appearance, or less motion asked). */
function Dots() {
  return (
    <span aria-hidden className="inline-flex w-[21px] shrink-0 items-center justify-center gap-[3px]">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1 animate-pulse rounded-full bg-primary motion-reduce:animate-none" style={{ animationDelay: `${i * 160}ms` }} />
      ))}
    </span>
  )
}

/** The task's session and its work, followed live while it runs or while the card is open. */
function useWork(t: Task, open: boolean) {
  const tr = useT()
  const { data: session } = useSession(t.session)
  const live = open || session?.state === 'running'
  const sid = session && live ? session.id : null
  useSessionStream(sid)
  const log = useSessionLog(sid)
  const work = React.useMemo(() => readWork(log.items, tr), [log.items, tr])
  return { session, log, ...work }
}

/** Under the title in the list: the mascot and the step under way, with the progress of the plan. */
export function TaskWorkLine({ t, onOpen }: { t: Task; onOpen: () => void }) {
  const { session, log, plan, entries } = useWork(t, false)
  const mascot = useMascotOn()
  const last = entries[entries.length - 1]
  if (!session) return null
  const state = stateOf(t, session)
  const current = plan.find((p) => !p.done)?.text
  const doing = state !== 'running' ? SAYS[state] : current || (last?.kind === 'step' ? last.label : SAYS.running)
  const tool = [...log.items].reverse().find((i) => i.kind === 'tool' && !i.result)
  return (
    <button type="button" onClick={onOpen} data-task-work={state} className="flex w-full min-w-0 items-center gap-2 text-left text-[12.5px] text-muted-foreground">
      {state === 'running' && (mascot ? <MascotWorking small kind={tool?.kind === 'tool' ? kindOf(tool.use) : undefined} /> : <Dots />)}
      <span className={cn('min-w-0 truncate', state === 'waiting' && 'font-medium text-primary', state === 'error' && 'text-destructive')}>{doing}</span>
      {plan.length > 0 && state === 'running' && (
        <span className="shrink-0 tabular-nums opacity-70">
          {plan.filter((p) => p.done).length}/{plan.length}
        </span>
      )}
    </button>
  )
}

const SHOWN = 6

function Say({ text, strong }: { text: string; strong?: boolean }) {
  return (
    <div className={cn('min-w-0 overflow-x-auto text-[13px] leading-relaxed [&_p]:my-1', !strong && 'text-muted-foreground')}>
      <Markdown>{text}</Markdown>
    </div>
  )
}

/** Inside the open task: plan, progress, result, and a line to answer. */
export function TaskWork({ t, onResume }: { t: Task; /** The task goes back to Osiris (it is no longer « à valider »). */ onResume: () => void }) {
  const { session, log, plan, entries } = useWork(t, true)
  const mascot = useMascotOn()
  const [all, setAll] = React.useState(false)
  const [reply, setReply] = React.useState('')
  const send = useSendMessage()
  const stop = useStopSession()
  const seen = useMarkAllRead()
  // open in front of them: what Osiris wrote here is read
  const unread = session?.unread ? session : null
  React.useEffect(() => {
    if (unread) seen.mutate([unread])
  }, [unread?.id, unread?.updated]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!session) return null
  const state = stateOf(t, session)
  const running = state === 'running' || state === 'waiting'
  // Once it stops, what it said last is the result: it stands apart from the journal.
  const lastSay = !running ? [...entries].reverse().find((e) => e.kind === 'say') : undefined
  const journal = entries.filter((e) => e !== lastSay)
  const shown = all ? journal : journal.slice(-SHOWN)
  const tool = [...log.items].reverse().find((i) => i.kind === 'tool' && !i.result)
  const current = plan.findIndex((p) => !p.done)

  const submit = async () => {
    const text = reply.trim()
    if (!text) return
    setReply('')
    try {
      await send.mutateAsync({ id: session.id, text })
      onResume()
    } catch (e) {
      setReply(text)
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div data-task-panel={state} className="grid min-w-0 grid-cols-1 gap-2.5 rounded-lg bg-accent/40 px-3 py-2.5">
      <div className="flex items-center gap-2 text-[12.5px] font-medium">
        {state === 'running' && (mascot ? <MascotWorking small kind={tool?.kind === 'tool' ? kindOf(tool.use) : undefined} /> : <Dots />)}
        <span className={cn(state === 'error' ? 'text-destructive' : 'text-primary')}>
          {state === 'running' ? 'Osiris travaille' : state === 'waiting' ? "Osiris t'attend" : state === 'done' ? 'Osiris a terminé' : state === 'error' ? 'Osiris s’est arrêté' : 'Osiris a répondu'}
        </span>
        <span className="flex-1" />
        {running && (
          <button type="button" onClick={() => stop.mutate(session.id)} className="flex items-center gap-1 text-xs font-normal text-muted-foreground hover:text-foreground">
            <Square className="size-3" /> Arrêter
          </button>
        )}
      </div>
      {session.error && state === 'error' && <p className="text-[12.5px] text-destructive">{session.error}</p>}

      {plan.length > 0 && (
        <ol className="grid grid-cols-1 gap-1" aria-label="Plan">
          {plan.map((p, i) => (
            <li key={i} className={cn('flex items-start gap-2 text-[13px]', p.done && 'text-muted-foreground', !p.done && i === current && running && 'font-medium')}>
              <span className={cn('mt-[3px] flex size-3.5 shrink-0 items-center justify-center rounded-full border-[1.5px]', p.done ? 'border-primary bg-primary text-primary-foreground' : i === current && running ? 'border-primary' : 'border-muted-foreground/35')}>
                {p.done && <Check className="size-2.5" strokeWidth={3.5} />}
              </span>
              <span className="min-w-0 break-words">{p.text}</span>
            </li>
          ))}
        </ol>
      )}

      {log.status === 'loading' && <p className="text-[12.5px] text-muted-foreground">Chargement…</p>}
      {journal.length > 0 && (
        <div className={cn('grid min-w-0 grid-cols-1 gap-1', plan.length > 0 && 'border-t border-border/60 pt-2')}>
          {journal.length > SHOWN && (
            <button type="button" onClick={() => setAll(!all)} className="w-fit text-xs text-muted-foreground hover:text-foreground">
              {all ? 'Réduire' : `Tout voir (${journal.length - SHOWN} de plus)`}
            </button>
          )}
          {shown.map((e) =>
            e.kind === 'step' ? (
              <div key={e.key} className="flex min-w-0 items-center gap-2 text-[12.5px] text-muted-foreground">
                <span aria-hidden className={cn('size-1 shrink-0 rounded-full', e.failed ? 'bg-destructive' : e.pending && running ? 'animate-pulse bg-primary' : 'bg-muted-foreground/50')} />
                <span className="min-w-0 truncate">{[e.label, e.detail].filter(Boolean).join(' · ')}</span>
              </div>
            ) : e.kind === 'me' ? (
              <p key={e.key} className="justify-self-end rounded-lg bg-background px-2.5 py-1 text-[13px] break-words whitespace-pre-wrap">{e.text}</p>
            ) : (
              <Say key={e.key} text={e.text} />
            ),
          )}
        </div>
      )}

      {lastSay?.kind === 'say' && (
        <div className="rounded-md border border-border bg-background px-3 py-2">
          <Say text={lastSay.text} strong />
        </div>
      )}

      <ApprovalCards session={session} />
      {session.plan_ready && <p className="text-[12.5px] text-muted-foreground">Un plan attend ta validation : réponds « vas-y » ou dis ce qu'il faut changer.</p>}

      <input
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && submit()}
        placeholder={running ? 'Ajouter une précision…' : 'Répondre ou demander une suite…'}
        aria-label="Répondre à Osiris sur cette tâche"
        className="h-8 min-w-0 rounded-md border border-border bg-background px-2.5 text-[13px] outline-none placeholder:text-muted-foreground/70 focus:border-primary max-md:h-10"
      />
    </div>
  )
}
