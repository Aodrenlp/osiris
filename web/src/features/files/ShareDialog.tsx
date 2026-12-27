// "Share" of an HTML page, like a published artifact: a link to a copy of the page (server api/shares.py), private
// (signed in to this server) or public. The other links already shared are listed below, to stop one whose file moved.
import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Globe, Lock, Trash2 } from 'lucide-react'
import { Button, CopyButton, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Segmented, Sensitive, toast } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { useT } from '@/i18n'
import { basename } from './kinds'

type Share = { id: string; path: string; name: string; public: boolean; url: string; exists: boolean; stale: boolean }

const linkOf = (s: Share) => `${location.origin}${s.url}`

export default function ShareDialog({ path, onClose }: { path: string; onClose: () => void }) {
  const t = useT()
  const qc = useQueryClient()
  const list = useQuery({ queryKey: ['shares'], queryFn: () => api.get<{ shares: Share[] }>('/api/shares'), staleTime: 0 })
  const mine = list.data?.shares.find((s) => s.path === path)
  const [wanted, setWanted] = React.useState(false) // before the link exists: the visibility it will get
  const [made, setMade] = React.useState<Share | null>(null)
  const share = mine ?? made
  const isPublic = share ? share.public : wanted
  const done = () => void qc.invalidateQueries({ queryKey: ['shares'] })
  const save = useMutation({
    mutationFn: (body: { public: boolean; refresh?: boolean }) => api.post<Share>('/api/shares', { path, ...body }),
    onSuccess: (s) => {
      setMade(s)
      done()
    },
    onError: (e) => toast.error(t('share.failed'), errorMessage(e)),
  })
  const stop = useMutation({
    mutationFn: (id: string) => api.del(`/api/shares/${id}`),
    onSuccess: (_, id) => {
      if (made?.id === id) setMade(null)
      done()
    },
    onError: (e) => toast.error(t('share.failed'), errorMessage(e)),
  })
  const others = list.data?.shares.filter((s) => s.id !== share?.id) ?? []

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="share-dialog">
        <DialogHeader>
          <DialogTitle>{t('share.title')}</DialogTitle>
          <DialogDescription className="truncate">
            <Sensitive>{basename(path)}</Sensitive>
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Segmented
            value={isPublic ? 'public' : 'private'}
            onChange={(v) => (share ? save.mutate({ public: v === 'public' }) : setWanted(v === 'public'))}
            aria-label={t('share.who')}
            options={[
              { value: 'private', label: t('share.private'), icon: <Lock /> },
              { value: 'public', label: t('share.public'), icon: <Globe /> },
            ]}
          />
          <p className="text-sm text-muted-foreground">{isPublic ? t('share.publicHint') : t('share.privateHint')}</p>
          {share ? (
            <>
              <div className="flex items-center gap-1">
                <Input readOnly value={linkOf(share)} onFocus={(e) => e.target.select()} aria-label={t('share.link')} data-testid="share-link" />
                <CopyButton text={linkOf(share)} />
              </div>
              {share.stale && <p className="text-sm text-muted-foreground">{t('share.stale')}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="ghost" onClick={() => stop.mutate(share.id)} disabled={stop.isPending}>
                  {t('share.stop')}
                </Button>
                {share.stale && (
                  <Button onClick={() => save.mutate({ public: share.public, refresh: true })} disabled={save.isPending}>
                    {t('share.update')}
                  </Button>
                )}
              </div>
            </>
          ) : (
            <Button onClick={() => save.mutate({ public: wanted })} disabled={save.isPending || list.isPending} data-testid="share-create">
              {t('share.create')}
            </Button>
          )}
        </div>
        {others.length > 0 && (
          <div className="grid gap-1 border-t pt-3">
            <p className="text-xs font-medium text-muted-foreground">{t('share.others')}</p>
            {others.map((s) => (
              <div key={s.id} className="flex min-w-0 items-center gap-1 text-sm">
                {s.public ? <Globe className="size-3.5 shrink-0 text-muted-foreground" /> : <Lock className="size-3.5 shrink-0 text-muted-foreground" />}
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate hover:underline" title={s.path}>
                  <Sensitive>{s.name}</Sensitive>
                </a>
                <CopyButton text={linkOf(s)} />
                <Button variant="ghost" size="icon-sm" onClick={() => stop.mutate(s.id)} aria-label={t('share.stop')} title={t('share.stop')}>
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
