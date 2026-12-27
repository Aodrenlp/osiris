// Osiris: the project copied into a folder of the user's own computer (api/maccopy).
import * as React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy } from 'lucide-react'
import { api } from '@/lib/api'
import { Switch, toast } from '@/components/ui'

interface Device { id: string; name: string; online: boolean; ready: boolean }
interface Conf {
  device: string
  device_name?: string
  folder: string
  auto?: boolean
  pending?: boolean
  last?: number
  total?: number
  kept?: number
  left?: number
  error?: string
  path?: string
}
interface Status { devices: Device[]; copy: Conf | null; busy: boolean }

const action = 'rounded-md border border-border px-2.5 py-1.5 text-[13px] font-medium transition-colors hover:bg-accent disabled:opacity-50'
const link = 'text-[13px] font-medium text-muted-foreground hover:text-foreground'
const field = 'h-9 rounded-md border border-border bg-background px-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring'

function when(ts: number) {
  return new Date(ts * 1000).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function MacCopy({ project }: { project: string }) {
  const qc = useQueryClient()
  const key = ['mac-copy', project]
  const url = `/api/mac-copy/${encodeURIComponent(project)}`
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<Status>(url),
    refetchInterval: (query) => (query.state.data?.busy ? 2000 : 20000),
    retry: false,
  })
  const [edit, setEdit] = React.useState(false)
  const [folder, setFolder] = React.useState('')
  const [device, setDevice] = React.useState('')
  const [sending, setSending] = React.useState(false)

  if (!q.data) return null
  const { devices, copy, busy } = q.data
  const target = devices.find((d) => d.id === (device || copy?.device)) ?? devices[0]

  const run = async (call: () => Promise<Status>) => {
    setSending(true)
    try {
      qc.setQueryData(key, await call())
      return true
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Impossible pour le moment.')
      return false
    } finally {
      setSending(false)
      void qc.invalidateQueries({ queryKey: key })
    }
  }
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (await run(() => api.put<Status>(url, { device: target?.id ?? '', folder, auto: copy?.auto ?? true }))) setEdit(false)
  }

  const form = !copy || edit
  const offline = !!copy && !devices.find((d) => d.id === copy.device)?.online

  return (
    <div className="mt-3 rounded-lg border border-border p-3">
      <h3 className="flex items-center gap-1.5 font-semibold">
        <Copy className="size-4 text-muted-foreground" /> Copie sur ton Mac
      </h3>
      {!devices.length ? (
        <p className="mt-1 text-muted-foreground">
          Aucun ordinateur prêt. Ajoute-le ou active sa fonction Terminal dans Réglages → Appareils.
        </p>
      ) : form ? (
        <form onSubmit={save} className="mt-1">
          <p className="text-muted-foreground">
            Colle le chemin d’un dossier de ton Mac. Tout le projet (contexte et fichiers) y sera copié, tout de suite ou dès que le Mac se connecte.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              aria-label="Dossier sur le Mac"
              placeholder={`~/Documents/${project}`}
              className={`${field} min-w-0 flex-1 basis-56`}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
            {devices.length > 1 && (
              <select value={target?.id} onChange={(e) => setDevice(e.target.value)} aria-label="Ordinateur" className={field}>
                {devices.map((d) => <option key={d.id} value={d.id}>{d.name}{d.online ? '' : ' (hors ligne)'}</option>)}
              </select>
            )}
            <button type="submit" disabled={!folder.trim() || sending} className={`${action} h-9`}>Copier le projet</button>
            {edit && <button type="button" onClick={() => setEdit(false)} className={link}>Annuler</button>}
          </div>
        </form>
      ) : (
        <div className="mt-1">
          <p className="break-all">
            <span className="font-medium">{copy.folder}</span>
            <span className="text-muted-foreground"> · {copy.device_name}</span>
          </p>
          <p role="status" className={copy.error && !busy ? 'mt-1 text-destructive' : 'mt-1 text-muted-foreground'}>
            {busy
              ? 'Copie en cours…'
              : copy.error
                ? copy.error
                : copy.pending
                  ? offline ? 'En attente : la copie partira quand le Mac se connectera.' : 'En attente de copie.'
                  : copy.last
                    ? `Dernière copie le ${when(copy.last)} · ${copy.total} fichiers`
                    : 'Pas encore copié.'}
          </p>
          {!busy && !!copy.kept && (
            <p className="text-muted-foreground">{copy.kept} fichier(s) du Mac avaient changé : leur version est gardée dans _avant/.</p>
          )}
          {!busy && !!copy.left && <p className="text-muted-foreground">{copy.left} fichier(s) trop lourds sont restés sur le serveur.</p>}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" disabled={busy || sending} onClick={() => void run(() => api.post<Status>(`${url}/now`))} className={action}>
              Copier maintenant
            </button>
            <label className="flex items-center gap-2">
              <Switch checked={!!copy.auto} onCheckedChange={(auto) => void run(() => api.put<Status>(url, { device: copy.device, folder: copy.folder, auto }))} />
              Tenir à jour tout seul
            </label>
            <button type="button" onClick={() => { setFolder(copy.folder); setDevice(copy.device); setEdit(true) }} className={link}>Changer</button>
            <button type="button" onClick={() => void run(() => api.put<Status>(url, { folder: '' }))} className={link} title="Les fichiers déjà copiés restent sur le Mac">
              Retirer
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
