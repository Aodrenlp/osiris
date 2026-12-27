// « Checkpoint et compactage », above the message box: what the AI proposes to keep, line by line, the discussion
// about it, Oui / Non / Corriger, then writing and compaction. The state lives in the session (server
// sessions/checkpoint.py); nothing is written before « Oui ».
import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Flag, X } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { qk } from '@/lib/queries/keys'
import type { Checkpoint, Session } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Button, Spinner, toast } from '@/components/ui'
import { Markdown } from '@/components/ui/markdown'

const STEPS = ['Proposer', 'Valider', 'Écrire', 'Compacter']
const STEP: Record<Checkpoint['state'], number> = { preparing: 0, ready: 1, writing: 2, compacting: 3, done: 4 }

type Answer = { action: 'yes' | 'no' | 'correct' | 'cancel' | 'close'; text?: string; keep?: number[]; change?: number[]; restore?: number[] }

export function CheckpointPanel({ session }: { session: Session }) {
  const cp = session.checkpoint
  // a new proposal starts with its boxes as proposed
  return cp ? <Panel key={`${session.id}:${JSON.stringify(cp.proposal)}`} sid={session.id} cp={cp} running={session.state === 'running'} /> : null
}

function Panel({ sid, cp, running }: { sid: string; cp: Checkpoint; running: boolean }) {
  const qc = useQueryClient()
  const p = cp.proposal
  const [off, setOff] = React.useState<Set<string>>(new Set())
  const [back, setBack] = React.useState<Set<number>>(new Set())
  const [text, setText] = React.useState('')
  const [fixing, setFixing] = React.useState(false)
  const send = useMutation({
    mutationFn: (a: Answer) => api.post(`/api/sessions/${encodeURIComponent(sid)}/checkpoint/answer`, a),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.sessions.all }),
  })
  const ready = cp.state === 'ready' && !send.isPending
  const ticked = (key: 'keep' | 'change') => (p?.[key] || []).map((_, i) => i).filter((i) => !off.has(`${key}:${i}`))
  const yes = () => send.mutate({ action: 'yes', keep: ticked('keep'), change: ticked('change'), restore: [...back] })
  const correct = () => {
    if (!text.trim()) return
    send.mutate({ action: 'correct', text: text.trim() }, { onSuccess: () => setText('') })
  }
  const flip = <T,>(set: Set<T>, v: T) => {
    const next = new Set(set)
    if (!next.delete(v)) next.add(v)
    return next
  }

  const line = (id: string, on: boolean, toggle: () => void, file: string, what: string) => (
    <li key={id}>
      <label className={cn('flex cursor-pointer items-start gap-2.5 rounded-md px-1.5 py-1 hover:bg-accent/60', !on && 'text-muted-foreground')}>
        <input type="checkbox" checked={on} disabled={!ready} onChange={toggle} className="mt-[3px] size-3.5 shrink-0 accent-(--color-primary)" />
        <span className="min-w-0 break-words">
          {file && <span className="mr-1.5 rounded bg-fill-1 px-1 py-px text-[11px] text-muted-foreground">{file}</span>}
          {what}
        </span>
      </label>
    </li>
  )
  const rows = (key: 'keep' | 'change', title: string) =>
    !!p?.[key].length && (
      <div>
        <h4 className="px-1.5 pb-0.5 text-[11px] font-semibold text-muted-foreground uppercase">{title}</h4>
        <ul>{p[key].map((r, i) => line(`${key}:${i}`, !off.has(`${key}:${i}`), () => setOff(flip(off, `${key}:${i}`)), r.file, r.what))}</ul>
      </div>
    )
  const wait = (label: string) => (
    <p className="flex items-center gap-2 px-1.5 py-1 text-muted-foreground">
      <Spinner className="size-3.5" /> {label}
    </p>
  )

  return (
    <div className="mx-auto w-full max-w-(--mx-read,860px) shrink-0 px-4 pb-2 max-md:px-2" data-testid="checkpoint-panel">
      <section aria-label="Checkpoint et compactage" className="overflow-hidden rounded-2xl border border-primary/40 bg-popover text-[13px] text-popover-foreground shadow-md">
        <header className="flex items-center gap-2 border-b border-border px-3 py-2">
          <Flag className="size-4 shrink-0 text-primary" />
          <h3 className="min-w-0 truncate font-semibold">Checkpoint et compactage</h3>
          <ol className="ml-auto flex items-center gap-1.5 text-[11.5px] text-muted-foreground max-md:hidden">
            {STEPS.map((s, i) => (
              <React.Fragment key={s}>
                {i > 0 && <li aria-hidden className="h-px w-3 bg-border" />}
                <li aria-current={STEP[cp.state] === i ? 'step' : undefined} className={cn(STEP[cp.state] === i && 'font-semibold text-primary', STEP[cp.state] > i && 'text-foreground')}>
                  {s}
                </li>
              </React.Fragment>
            ))}
          </ol>
          <button
            type="button"
            aria-label={cp.state === 'done' ? 'Fermer' : 'Annuler le checkpoint'}
            title={cp.state === 'done' ? 'Fermer' : 'Annuler : rien n’est écrit, rien n’est compacté'}
            onClick={() => send.mutate({ action: cp.state === 'done' ? 'close' : 'cancel' })}
            className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground max-md:ml-auto"
          >
            <X className="size-3.5" />
          </button>
        </header>

        {cp.state === 'done' ? (
          <p className="flex items-center gap-2 px-3 py-2.5 font-medium text-primary">
            <Check className="size-4 shrink-0" />
            {cp.written ? 'Écrit, et sauvegardé.' : 'Rien d’écrit.'} La conversation est compactée : on peut continuer.
          </p>
        ) : (
          <div className="grid max-h-[42vh] gap-2 overflow-y-auto overscroll-contain px-2 py-2">
            {cp.state === 'writing' && wait('J’écris ce que tu as validé…')}
            {cp.state === 'compacting' && wait('Je compacte la conversation…')}
            {cp.state === 'preparing' && wait(p || cp.text ? 'Je revois la proposition…' : 'Je relis la conversation et les fichiers du projet…')}
            {(cp.state === 'ready' || cp.state === 'preparing') && (
              <>
                {p ? (
                  <>
                    {rows('keep', 'Je garde')}
                    {rows('change', 'Je change dans les fichiers')}
                    {!!p.drop.length && (
                      <div>
                        <h4 className="px-1.5 pb-0.5 text-[11px] font-semibold text-muted-foreground uppercase">J’écarte (coche pour garder)</h4>
                        <ul>{p.drop.map((d, i) => line(`drop:${i}`, back.has(i), () => setBack(flip(back, i)), '', d))}</ul>
                      </div>
                    )}
                    {!p.keep.length && !p.change.length && <p className="px-1.5 text-muted-foreground">Rien de nouveau à écrire.</p>}
                    {p.question && <p className="px-1.5 font-medium">{p.question}</p>}
                  </>
                ) : (
                  cp.text && (
                    <div className="px-1.5">
                      <Markdown>{cp.text}</Markdown>
                    </div>
                  )
                )}
                {cp.talk.map((m, i) => (
                  <p key={i} className={cn('w-fit max-w-[85%] rounded-xl px-2.5 py-1.5 break-words', m.who === 'you' ? 'ml-auto bg-fill-1' : 'border border-border')}>
                    {m.text}
                  </p>
                ))}
              </>
            )}
          </div>
        )}

        {(cp.state === 'ready' || (cp.state === 'preparing' && !!(p || cp.text))) && (
          <footer className="grid gap-2 border-t border-border px-3 py-2">
            {(fixing || cp.talk.length > 0) && (
              <div className="flex items-end gap-2">
                <textarea
                  autoFocus={fixing}
                  rows={1}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
                    e.preventDefault()
                    if (ready && !running) correct()
                  }}
                  placeholder="Corriger ou discuter la proposition…"
                  className="min-h-8 min-w-0 flex-1 resize-none rounded-lg border border-border bg-background px-2.5 py-1.5 outline-none focus:border-primary max-md:text-[16px]"
                />
                <Button size="sm" variant="secondary" disabled={!ready || running || !text.trim()} onClick={correct}>
                  Envoyer
                </Button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={!ready || running} onClick={yes}>
                Oui
              </Button>
              <Button size="sm" variant="secondary" disabled={!ready || running} onClick={() => send.mutate({ action: 'no' })}>
                Non
              </Button>
              <Button size="sm" variant="ghost" disabled={!ready} onClick={() => setFixing(true)}>
                Corriger
              </Button>
              <span className="ml-auto text-[11.5px] text-muted-foreground max-md:hidden">Oui : j’écris puis je compacte. Non : je compacte sans rien écrire.</span>
            </div>
          </footer>
        )}
      </section>
    </div>
  )
}
