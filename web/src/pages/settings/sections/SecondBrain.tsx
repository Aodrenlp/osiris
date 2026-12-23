// Osiris: Réglages -> Second cerveau. Like Appareils, but for the context: is the Obsidian vault reachable, what was
// saved last, and the rule of the checkpoints. Data: GET /api/ext/connexions/cerveau.
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { BookOpen, FileText, MonitorSmartphone, Save, Send } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button, Skeleton, Switch } from '@/components/ui'
import { openFileViewer } from '@/features/files/viewerStore'
import { draftUrl } from '@/features/agents/EditWithClaude'
import { useHarnessTopic } from './harnessTopic'
import { SettingsCard, SectionStack } from './ui'

type Brain = {
  device: string | null
  online: boolean | null
  on: boolean
  vault: string
  saves: number
  last: string
  last_file: string
  reported: number | null
  reported_folder: string
  rule: string
}

/** "999 - 23-12-2026 21h32" -> "23-12-2026 à 21h32" */
const when = (folder: string) => folder.replace(/^\d+ - /, '').replace(' ', ' à ')

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

export function SecondBrainSection() {
  const navigate = useNavigate()
  const harness = useHarnessTopic()
  const cache = useQueryClient()
  const key = ['osiris', 'cerveau']
  const { data } = useQuery({ queryKey: key, queryFn: () => api.get<Brain>('/api/ext/connexions/cerveau'), refetchInterval: 20_000 })
  const toggle = useMutation({
    mutationFn: (on: boolean) => api.post('/api/ext/connexions/toggle', { id: 'obsidian', on }),
    onSettled: () => cache.invalidateQueries({ queryKey: key }),
  })
  const save = useMutation({
    mutationFn: () => api.post<{ snapshot: string; github: boolean; error?: string }>('/api/ext/memoire/sauver', {}),
    onSettled: () => cache.invalidateQueries({ queryKey: key }),
  })
  if (!data) return <Skeleton className="h-48" />
  const state = !data.device ? 'Pas relié' : data.online ? 'Connecté' : 'Hors ligne'
  const folder = data.vault.split('/').pop() || data.vault
  return (
    <SectionStack>
      <SettingsCard
        title="Ton coffre Obsidian"
        description="Lu en direct sur ton ordinateur par Harness Link, sans copie. Jamais le dossier Coffre/."
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate('/settings/devices')}>
            <MonitorSmartphone /> Appareils
          </Button>
        }
      >
        <dl className="divide-y">
          <Line label="État">
            <span className="inline-flex items-center gap-2" data-testid="brain-state">
              <i className={cn('size-2 rounded-full', data.online ? 'bg-success' : data.device ? 'bg-warning' : 'bg-muted-foreground/40')} />
              {state}
            </span>
          </Line>
          <Line label="Ordinateur">{data.device || 'Ouvre Harness Link sur ton ordinateur'}</Line>
          <Line label="Coffre">{folder}</Line>
          <Line label="Osiris peut le lire">
            <Switch checked={data.on} onCheckedChange={(v) => toggle.mutate(v)} aria-label="Osiris peut lire le coffre" />
          </Line>
        </dl>
      </SettingsCard>
      <SettingsCard
        title="Dernier contexte"
        description="Ce qu’Osiris sait de tes projets, à la dernière sauvegarde datée."
        actions={
          <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
            <Save /> {save.isPending ? 'Sauvegarde…' : 'Sauvegarder'}
          </Button>
        }
      >
        <dl className="divide-y">
          <Line label="Dernière sauvegarde">{data.last ? when(data.last) : 'Aucune pour le moment'}</Line>
          <Line label="Versions gardées">{data.saves}</Line>
          <Line label="Copiée dans le coffre">{data.reported ? (data.reported_folder === data.last ? 'Oui, à jour' : `Version du ${when(data.reported_folder)}`) : 'Jamais'}</Line>
        </dl>
        {save.data && <p className="mt-2 text-[13px] text-muted-foreground">{save.data.github ? 'Envoyée sur GitHub.' : `Pas envoyée sur GitHub : ${save.data.error}`}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {data.last_file && (
            <Button variant="outline" size="sm" onClick={() => openFileViewer(data.last_file)}>
              <FileText /> Voir ce qui a changé
            </Button>
          )}
          {data.last && (
            <Button variant="outline" size="sm" onClick={() => navigate(draftUrl(harness, 'Reporte la dernière sauvegarde dans mon second cerveau (memoire/compactage.md).'))}>
              <Send /> Mettre dans mon coffre
            </Button>
          )}
        </div>
      </SettingsCard>
      <SettingsCard title="Comment le contexte se construit" description="Avant de compacter, ou quand tu dis « jalon », Osiris propose ce qu’il garde. Tu réponds oui, non ou tu corriges.">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => openFileViewer(data.rule)}>
            <BookOpen /> La règle
          </Button>
          <Button variant="outline" size="sm" onClick={() => navigate('/x/memoire')}>
            Conversations et mémoire
          </Button>
        </div>
      </SettingsCard>
    </SectionStack>
  )
}
