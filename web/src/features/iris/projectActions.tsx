// Iris: what can be done with a project, in one place - the ⋯ menu of the project page and the right click (long press
// on a phone) on a project of the sidebar show the same items: new conversation, new topic, Projet / Sessions (the
// structure, structure.tsx), the folder (the Fichiers tab), logo, archive, delete. The logo has its own window (LogoDialog): import an image, or let Iris draw it - from an idea and/or a
// starting image - by a direct call to the model in the background, never through a conversation.
import * as React from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Archive, Folder, Leaf, Pencil, FolderPlus, ImageUp, ListTree, MessageSquarePlus, Paintbrush, Sparkles, Trash2, X } from 'lucide-react'
import { useDeleteProject } from '@/lib/queries'
import { qk } from '@/lib/queries/keys'
import { api } from '@/lib/api'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, DropdownMenuItem, DropdownMenuSeparator, Spinner, Textarea, confirm, toast } from '@/components/ui'
import { ProjectIcon, projectLabel, useArchiveProject } from '@/components/shell/IrisSidebar'
import type { Project } from '@/lib/types'
import { openRename } from './rename'
import { ProjectFootprint } from '@/features/eco/ProjectFootprint'

const StructureDialog = React.lazy(() => import('./structure').then((m) => ({ default: m.StructureDialog })))
const NewTopicDialog = React.lazy(() => import('@/pages/sessions/Tree').then((m) => ({ default: m.NewTopicDialog })))

/** The items of a project's menu, and the windows they open (render `dialogs` next to the menu). */
export function useProjectActions(project: Project) {
  const navigate = useNavigate()
  const archive = useArchiveProject()
  const del = useDeleteProject()
  const [open, setOpen] = React.useState<'logo' | 'topic' | 'structure' | 'footprint' | null>(null)
  const label = projectLabel(project.name)
  const proj = `/p/${encodeURIComponent(project.name)}`
  const toArchive = () =>
    archive.mutate(
      { project: project.name, archived: true },
      {
        onSuccess: () => {
          toast.success(`« ${label} » est rangé dans Archives.`)
          navigate('/settings/archives')
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
      },
    )
  const remove = async () => {
    const ok = await confirm({
      title: `Supprimer « ${label} » ?`,
      description: 'Le projet et ses conversations partent dans la Corbeille (Réglages → Corbeille), d\'où tu peux encore le restaurer.',
      destructive: true,
      confirmText: 'Supprimer',
    })
    if (!ok) return
    del.mutate(project.name, {
      onSuccess: () => {
        archive.mutate({ project: project.name, archived: false })
        toast.success(`« ${label} » est dans la Corbeille.`)
        navigate('/p/general')
      },
    })
  }
  const items = (
    <>
      <DropdownMenuItem onSelect={() => navigate(`${proj}?s=new`)}>
        <MessageSquarePlus /> Nouvelle conversation
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => setOpen('topic')}>
        <FolderPlus /> Nouveau sujet
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => openRename({ kind: 'project', project: project.name })}>
        <Pencil /> Renommer le projet…
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => setOpen('structure')}>
        <ListTree /> Projet / Sessions…
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => navigate(`${proj}?tab=notes`)}>
        <Folder /> Dossier du projet
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => setOpen('logo')}>
        <Paintbrush /> Logo du projet…
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => setOpen('footprint')}>
        <Leaf /> Consommation
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={toArchive}>
        <Archive /> Archiver le projet
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={remove} className="text-destructive focus:text-destructive">
        <Trash2 /> Supprimer le projet
      </DropdownMenuItem>
    </>
  )
  const dialogs = (
    <>
      {open === 'structure' && (
        <React.Suspense fallback={null}>
          <StructureDialog project={project} onClose={() => setOpen(null)} />
        </React.Suspense>
      )}
      {open === 'footprint' && <ProjectFootprint name={project.name} label={label} onClose={() => setOpen(null)} />}
      {open === 'logo' && <LogoDialog project={project} onClose={() => setOpen(null)} />}
      {open === 'topic' && (
        <React.Suspense fallback={null}>
          <NewTopicDialog project={project.name} onClose={() => setOpen(null)} onCreated={(path) => navigate(`${proj}?s=new&in=${encodeURIComponent(path)}`)} />
        </React.Suspense>
      )}
    </>
  )
  return { items, dialogs, newTopic: () => setOpen('topic') }
}

/* ------------------------------------------------------------------ logo */

const toB64 = (f: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(f)
  })
const MAX = 3 * 1024 * 1024

type Job = { state: 'idle' | 'running' | 'done' | 'error'; message?: string }

function LogoDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const qc = useQueryClient()
  const label = projectLabel(project.name)
  const [idea, setIdea] = React.useState('')
  const [base, setBase] = React.useState<File | null>(null)
  const [busy, setBusy] = React.useState<'upload' | 'generate' | 'remove' | null>(null)
  const pick = React.useRef<HTMLInputElement>(null)
  const pickBase = React.useRef<HTMLInputElement>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: qk.workspace })
  const post = (body: Record<string, unknown>) => api.post<{ ok?: boolean; error?: string; message?: string }>('/api/ext/connexions/logo', { project: project.name, ...body })

  // a drawing in progress (started here or before): poll until it ends
  const poll = React.useCallback(() => {
    let stop = false
    const tick = async () => {
      if (stop) return
      const j = await api.get<Job>('/api/ext/connexions/logo-status', { project: project.name }).catch(() => ({ state: 'error' }) as Job)
      if (j.state === 'running') return void window.setTimeout(tick, 3000)
      setBusy(null)
      if (j.state === 'done') {
        refresh()
        toast.success(`Nouveau logo pour « ${label} ».`)
      } else if (j.state === 'error') toast.error(j.message || 'Le logo n\'a pas pu être dessiné.')
    }
    tick()
    return () => {
      stop = true
    }
  }, [project.name]) // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    api.get<Job>('/api/ext/connexions/logo-status', { project: project.name }).then((j) => {
      if (j.state === 'running') {
        setBusy('generate')
        poll()
      }
    }, () => undefined)
  }, [project.name, poll])

  const upload = async (f: File | undefined) => {
    if (!f) return
    if (f.size > MAX) return void toast.error('Image trop lourde (3 Mo au plus).')
    setBusy('upload')
    try {
      const r = await post({ action: 'upload', data: await toB64(f), type: f.type })
      if (r.error) throw new Error(r.message)
      refresh()
      toast.success('Logo importé.')
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }
  const generate = async () => {
    if (base && base.size > MAX) return void toast.error('Image de départ trop lourde (3 Mo au plus).')
    setBusy('generate')
    try {
      const r = await post({ action: 'generate', idea, ...(base ? { data: await toB64(base), type: base.type } : {}) })
      if (r.error) throw new Error(r.message)
      poll()
    } catch (e) {
      setBusy(null)
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }
  const remove = async () => {
    setBusy('remove')
    await post({ action: 'remove' }).catch(() => undefined)
    refresh()
    setBusy(null)
  }
  const drawing = busy === 'generate'
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md" data-iris-logo-dialog>
        <DialogTitle>Logo du projet</DialogTitle>
        <DialogDescription>Le logo de « {label} », affiché dans la barre et en haut du projet. Pas celui d'Osiris.</DialogDescription>
        <div className="flex items-center gap-4 py-2">
          <div className="relative">
            <ProjectIcon p={project} size={64} className="rounded-[14px]" />
            {drawing && (
              <span className="absolute inset-0 flex items-center justify-center rounded-[14px] bg-background/70">
                <Spinner />
              </span>
            )}
          </div>
          <div className="grid flex-1 gap-2">
            <Button variant="outline" size="sm" onClick={() => pick.current?.click()} loading={busy === 'upload'} disabled={!!busy}>
              <ImageUp /> Importer une image
            </Button>
            {project.logo && (
              <Button variant="ghost" size="sm" onClick={remove} loading={busy === 'remove'} disabled={!!busy} className="text-muted-foreground">
                <X /> Retirer le logo
              </Button>
            )}
          </div>
          <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => upload(e.target.files?.[0])} />
        </div>

        <div className="grid gap-2 border-t pt-4">
          <div className="text-sm font-medium">Ou laisser Osiris le dessiner</div>
          <Textarea value={idea} onChange={(e) => setIdea(e.target.value)} rows={2} placeholder="Ton idée (facultatif) : une chaussure de course verte, un style minimal…" disabled={drawing} />
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => pickBase.current?.click()} disabled={drawing} className="text-muted-foreground">
              <ImageUp /> {base ? base.name : 'Partir d\'une image (facultatif)'}
            </Button>
            {base && !drawing && (
              <button type="button" aria-label="Retirer l'image de départ" onClick={() => setBase(null)} className="text-muted-foreground hover:text-foreground">
                <X className="size-4" />
              </button>
            )}
            <input ref={pickBase} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => setBase(e.target.files?.[0] || null)} />
          </div>
          <Button onClick={generate} loading={drawing} disabled={!!busy && !drawing}>
            <Sparkles /> {drawing ? 'Osiris dessine… (tu peux fermer)' : project.logo ? 'Redessiner le logo' : 'Générer le logo'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
