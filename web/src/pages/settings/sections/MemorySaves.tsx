// Osiris: Réglages -> Mémoire. The numbered backups (what each one holds), the brain itself (the files), the vault.
// Data: GET /api/ext/memoire/sauvegardes, GET /api/ext/connexions/cerveau.
import * as React from 'react'
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { BookOpen, Brain, ChevronRight, MessagesSquare, Save, Send } from 'lucide-react'
import { api } from '@/lib/api'
import { Button, Sensitive, Skeleton, Switch } from '@/components/ui'
import { openFileViewer } from '@/features/files/viewerStore'
import { draftUrl } from '@/features/agents/EditWithClaude'
import { useHarnessTopic } from './harnessTopic'
import { SettingsCard, SectionStack } from './ui'

type Backup = {
  n: number
  folder: string
  review: string
  date: string
  time: string
  milestones: string[]
  projects: string[]
  files: number | null
  conversations: number | null
  first: boolean
}
type Saves = { saves: Backup[]; root: string; rule: string; memory: string; projects: string }
type Vault = { device: string | null; online: boolean | null; on: boolean; reported: number | null; reported_folder: string }

const SHOWN = 5
const count = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

/** What a backup holds, in one line: its milestones first, else what moved. */
function holds(b: Backup): string {
  if (b.milestones.length) return b.milestones.join(' · ')
  const parts = []
  if (b.first) parts.push('Tout le contexte de départ')
  else if (b.files) parts.push(`${count(b.files, 'fichier')} modifié${b.files > 1 ? 's' : ''}`)
  if (b.conversations) parts.push(count(b.conversations, 'conversation'))
  if (!b.first && b.projects.length) parts.push(b.projects.slice(0, 3).join(', ') + (b.projects.length > 3 ? '…' : ''))
  return parts.join(' · ') || 'Voir le détail'
}

export function MemorySaves() {
  const navigate = useNavigate()
  const harness = useHarnessTopic()
  const cache = useQueryClient()
  const [all, setAll] = React.useState(false)
  const { data, isError } = useQuery({ queryKey: ['osiris', 'sauvegardes'], queryFn: () => api.get<Saves>('/api/ext/memoire/sauvegardes') })
  const vault = useQuery({ queryKey: ['osiris', 'cerveau'], queryFn: () => api.get<Vault>('/api/ext/connexions/cerveau'), refetchInterval: 30_000 }).data
  const toggle = useMutation({
    mutationFn: (on: boolean) => api.post('/api/ext/connexions/toggle', { id: 'obsidian', on }),
    onSettled: () => cache.invalidateQueries({ queryKey: ['osiris', 'cerveau'] }),
  })
  const save = useMutation({
    mutationFn: () => api.post<{ snapshot: string; github: boolean; error?: string }>('/api/ext/memoire/sauver', {}),
    onSettled: () => cache.invalidateQueries({ queryKey: ['osiris'] }),
  })
  if (isError || (data && !data.saves)) return null // the extension Mémoire is off
  if (!data) return <Skeleton className="h-48" />
  const last = data.saves[0]
  const open = (folder: string) => navigate(`/files?path=${encodeURIComponent(folder)}`)
  return (
    <SectionStack>
      <SettingsCard
        title="Sauvegardes"
        description={last ? `La dernière : n° ${last.n}, le ${last.date} à ${last.time}.` : 'Aucune pour le moment.'}
        actions={
          <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
            <Save /> {save.isPending ? 'Sauvegarde…' : 'Sauvegarder'}
          </Button>
        }
      >
        {save.data && (
          <p className="pb-2 text-[13px] text-muted-foreground">
            {save.data.snapshot ? 'Nouvelle sauvegarde faite.' : 'Rien de neuf depuis la dernière.'}{' '}
            {save.data.github ? 'Envoyée sur GitHub.' : 'Pas envoyée sur GitHub.'}
          </p>
        )}
        {!!data.saves.length && (
          <ul className="divide-y" data-testid="memory-saves">
            {(all ? data.saves : data.saves.slice(0, SHOWN)).map((b) => (
              <li key={b.n}>
                <button type="button" onClick={() => openFileViewer(b.review)} className="flex w-full items-center gap-3 rounded-md py-2.5 text-left outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="w-9 shrink-0 text-right text-sm font-semibold tabular-nums">{b.n}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{b.first ? 'Première sauvegarde' : `Sauvegarde du ${b.date} à ${b.time}`}</span>
                    <span className="block truncate text-[12.5px] text-muted-foreground">
                      {b.first && `${b.date} à ${b.time} · `}
                      <Sensitive>{holds(b)}</Sensitive>
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {data.saves.length > SHOWN && (
          <Button variant="ghost" size="sm" onClick={() => setAll(!all)}>
            {all ? 'Réduire' : `Voir les ${data.saves.length}`}
          </Button>
        )}
      </SettingsCard>
      <SettingsCard title="Ton cerveau" description="Les fichiers qu’Osiris lit : projets, mémoire, jalons.">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => open(data.projects)}>
            <Brain /> Ouvrir
          </Button>
          {last && (
            <Button variant="outline" size="sm" onClick={() => open(last.folder)}>
              Dernière sauvegarde
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => navigate('/x/memoire')}>
            <MessagesSquare /> Conversations
          </Button>
          <Button variant="outline" size="sm" onClick={() => openFileViewer(data.rule)}>
            <BookOpen /> Règle du checkpoint
          </Button>
        </div>
        {vault?.device && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <label className="flex items-center gap-2 text-[13px]">
              <Switch checked={vault.on} onCheckedChange={(v) => toggle.mutate(v)} aria-label="Osiris peut lire le coffre Obsidian" />
              Osiris peut lire ton coffre Obsidian
            </label>
            {vault.online && last ? (
              <Button variant="outline" size="sm" onClick={() => navigate(draftUrl(harness, 'Reporte la dernière sauvegarde dans mon second cerveau (memoire/compactage.md).'))}>
                <Send /> Copier dans le coffre
              </Button>
            ) : (
              <span className="text-[12.5px] text-muted-foreground">Pour y copier : ouvre Harness Link sur {vault.device}.</span>
            )}
          </div>
        )}
      </SettingsCard>
    </SectionStack>
  )
}
