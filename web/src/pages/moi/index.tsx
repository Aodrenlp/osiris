// Iris: the app « Moi » (/x/contexte): the conversations about the user's life, beside the psychographie (the
// extension page `contexte`). The conversations are the sessions of projects/moi, a project the Projets list hides.
import * as React from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowUp, ChevronLeft, Lock, MoreHorizontal } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useDocumentTitle } from '@/components/shell/Page'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, toast } from '@/components/ui'
import { SessionMenuItems } from '@/features/iris/structure'
import { SessionColumn } from '@/pages/sessions/Column'
import type { Col } from '@/pages/sessions/store'
import type { Session } from '@/lib/types'
import { useProjectSessions } from '../projet'
import { PreviewProvider } from '@/pages/sessions/FilePreview'

const day = (sec: number) => {
  const d = new Date(sec * 1000)
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('fr', { day: 'numeric', month: 'short' })
}

export function MoiTabs({ psy }: { psy: boolean }) {
  const navigate = useNavigate()
  useDocumentTitle('Moi')
  return (
    <div className="flex shrink-0 justify-center px-4 pt-6 pb-2 max-md:pt-[calc(0.75rem+var(--safe-top))]">
      <div role="tablist" className="flex items-center gap-0.5 rounded-lg bg-fill-1 p-0.5 text-[13px] max-md:w-full max-md:rounded-[10px] max-md:text-[14px]">
        {[false, true].map((p) => (
          <button
            key={String(p)}
            type="button"
            role="tab"
            aria-selected={psy === p}
            onClick={() => navigate(p ? '/x/contexte?p=1' : '/x/contexte')}
            className={cn('rounded-md px-4 py-1 transition-colors max-md:flex-1 max-md:py-2', psy === p ? 'bg-background font-semibold shadow-sm' : 'text-muted-foreground hover:text-foreground')}
          >
            {p ? 'Psychographie' : 'Conversations'}
          </button>
        ))}
      </div>
    </div>
  )
}

export function MoiConversations() {
  const [sp, setSp] = useSearchParams()
  const sessions = useProjectSessions('moi')
  const asked = sp.get('s')
  const sid = asked && asked !== 'new' ? asked : null
  const col = React.useMemo<Col | null>(() => (sid ? { key: `moi:${sid}`, kind: 'session', id: sid } : null), [sid])
  const prives = useQuery({ queryKey: ['moi-prives', sessions.length], queryFn: () => api.get<{ ids: string[] }>('/api/ext/contexte/prives') }).data?.ids || []

  if (!col || !sid) return <Home sessions={sessions} prives={prives} open={(id) => setSp({ s: id })} />
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-[680px] shrink-0 items-center gap-2 px-2">
        <button type="button" onClick={() => setSp({})} className="flex h-9 items-center gap-0.5 rounded-lg pr-2 pl-1 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground">
          <ChevronLeft className="size-[18px]" /> Toutes les conversations
        </button>
        {prives.includes(sid) && (
          <span className="ml-auto flex items-center gap-1 pr-2 text-xs text-muted-foreground">
            <Lock className="size-3.5" /> Non retenue
          </span>
        )}
      </div>
      <div className="iris-conv relative mx-auto flex min-h-0 w-full max-w-[680px] flex-1 flex-col">
        <PreviewProvider>
          <SessionColumn key={col.key} col={col} sid={sid} index={0} count={1} variant="solo" />
        </PreviewProvider>
      </div>
    </div>
  )
}

function RowMenu({ s }: { s: Session }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="Actions" className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground">
          <MoreHorizontal className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <SessionMenuItems s={s} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Home({ sessions, prives, open }: { sessions: Session[]; prives: string[]; open: (id: string) => void }) {
  const [texte, setTexte] = React.useState('')
  const [prive, setPrive] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const send = async () => {
    if (!texte.trim() || busy) return
    setBusy(true)
    try {
      const r = await api.post<{ id?: string; message?: string }>('/api/ext/contexte/conversation', { texte, prive })
      if (!r.id) throw new Error(r.message || 'La conversation ne s’est pas ouverte.')
      open(r.id)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[560px] px-5 pt-[9vh] pb-10">
        <h1 className="iris-display text-center text-[24px] leading-tight">De quoi tu veux parler ?</h1>
        <div className="mt-5 flex items-end gap-2 rounded-2xl border border-border bg-card p-2 pl-4 focus-within:border-primary/50">
          <textarea
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
                e.preventDefault()
                void send()
              }
            }}
            rows={2}
            placeholder="Une décision, une situation, ce qui te travaille…"
            aria-label="De quoi tu veux parler"
            className="max-h-48 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-[15px] outline-none [field-sizing:content] max-md:text-[16px]"
          />
          <button type="button" onClick={send} disabled={!texte.trim() || busy} aria-label="Envoyer" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-30">
            <ArrowUp className="size-[18px]" />
          </button>
        </div>
        <button type="button" onClick={() => setPrive(!prive)} aria-pressed={prive} className={cn('mt-2 ml-2 flex items-center gap-1.5 py-1 text-xs', prive ? 'font-semibold text-primary' : 'text-muted-foreground hover:text-foreground')}>
          <Lock className="size-3.5" /> {prive ? 'Cette conversation ne sera pas retenue' : 'Ne pas retenir'}
        </button>
        {sessions.length > 0 && (
          <>
            <h2 className="mt-10 border-b border-border pb-1.5 text-[13px] font-semibold text-muted-foreground">Récentes</h2>
            <ul>
              {sessions.slice(0, 30).map((s) => (
                <li key={s.id} className="flex items-center gap-1">
                  <button type="button" onClick={() => open(s.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 text-left text-[14px] hover:bg-accent">
                    <span className={cn('size-1.5 shrink-0 rounded-full', s.state === 'running' ? 'animate-pulse bg-primary' : s.unread ? 'bg-primary' : 'bg-muted-foreground/30')} />
                    <span className={cn('min-w-0 flex-1 truncate', s.unread && 'font-semibold')}>{s.title || 'Conversation'}</span>
                    {prives.includes(s.id) && <Lock className="size-3 shrink-0 text-muted-foreground" />}
                    <span className="shrink-0 text-xs text-muted-foreground">{day(s.updated)}</span>
                  </button>
                  <RowMenu s={s} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
