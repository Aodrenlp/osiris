// Iris: what a project has consumed since its first conversation - CO2, value, answers, then conversation by
// conversation. Opened from the project's ⋯ menu only (features/iris/projectActions): nothing added on screen.
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { qk } from '@/lib/queries/keys'
import type { TokenStats } from '@/lib/types'
import { Dialog, DialogContent, DialogDescription, DialogTitle, Skeleton } from '@/components/ui'
import { EUR_PER_USD, METHOD, fmtEuros, fmtGrams } from './estimate'

export function ProjectFootprint({ name, label, onClose }: { name: string; label: string; onClose: () => void }) {
  // no from/to: the whole history (qk.stats.tokens as a prefix, so the end of a turn refreshes it)
  const q = useQuery({ queryKey: [...qk.stats.tokens, 'project', name], queryFn: () => api.get<TokenStats>('/api/stats/tokens') })
  const total = q.data?.projects.find((p) => p.name === name)
  const talks = (q.data?.sessions || [])
    .filter((s) => s.path === `projects/${name}` || s.path.startsWith(`projects/${name}/`))
    .sort((a, b) => (b.co2_g ?? 0) - (a.co2_g ?? 0))
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md" data-iris-footprint>
        <DialogTitle>Consommation de « {label} »</DialogTitle>
        <DialogDescription title={METHOD}>Depuis la première conversation. Estimation.</DialogDescription>
        {q.isPending ? (
          <Skeleton className="h-24" />
        ) : q.isError ? (
          <p className="text-sm text-destructive">La consommation n'a pas pu être lue.</p>
        ) : !total ? (
          <p className="text-sm text-muted-foreground">Rien pour l'instant.</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              {[
                ['CO₂', `≈ ${fmtGrams(total.co2_g ?? 0)}`],
                ['Coût', `≈ ${fmtEuros(total.cost_usd * EUR_PER_USD)}`],
                ['Réponses', total.turns.toLocaleString('fr-FR')],
              ].map(([k, v]) => (
                <div key={k} className="grid gap-0.5 rounded-lg border bg-fill-1 px-3 py-2.5">
                  <span className="text-xs text-muted-foreground">{k}</span>
                  <span className="text-base font-semibold tabular-nums">{v}</span>
                </div>
              ))}
            </div>
            <ul className="max-h-[40vh] divide-y overflow-y-auto text-sm">
              {talks.map((s) => (
                <li key={s.id} className="flex items-baseline gap-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate">{s.title}</span>
                  <span className="shrink-0 tabular-nums">{fmtGrams(s.co2_g ?? 0)}</span>
                  <span className="w-16 shrink-0 text-right text-muted-foreground tabular-nums">{fmtEuros(s.cost_usd * EUR_PER_USD)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
