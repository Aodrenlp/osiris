// The project's « Fichiers » tab: its folder (the Osiris folder and the same project in Harness Maxxing, as one),
// browsed as a list or as icons; import of files, folders and zips; where it lives and how to take a copy.
import * as React from 'react'
import { useSearchParams, useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowUp, ChevronRight, Download, FileArchive, FileText, Files, Folder, FolderOpen, FolderUp, HardDrive, LayoutGrid, List, Search, Sparkles, Upload, X } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, toast } from '@/components/ui'
import { fmtSize, useFolderSizes } from '@/lib/queries/folderSizes'
import { openFileViewer } from '@/features/files/viewerStore'
import { Thumb } from '@/features/files/Thumb'
import { MacCopy } from './MacCopy'
import { fromDrop, fromInput, importTree, summary, type ImportReport, type TreeItem } from './importTree'

export type ProjectNotes = {
  data?: { pinned: { path: string; name: string; mtime: number }[]; items: { path: string; name: string; folder?: string; mtime: number }[] }
  refetch: () => unknown
}
type TreeEntry = { name: string; dir: boolean; path: string; size: number; mtime: number }
type TreePayload = { dir: string; entries: TreeEntry[]; total: number; roots: string[]; error?: string; message?: string }

const VIEW_KEY = 'iris-files-view'
const IMAGE = /\.(png|jpe?g|gif|webp|avif|heic)$/i
const shortDate = (s: number) => new Date(s * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const row = 'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent/60 max-md:py-2.5'
const quiet = 'flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'

export function ProjectFiles({ notes, project }: { notes: ProjectNotes; project: string }) {
  const [sp, setSp] = useSearchParams()
  const navigate = useNavigate()
  const dir = sp.get('dir') || ''
  const go = (d: string) => setSp({ tab: 'notes', ...(d ? { dir: d } : {}) }, { replace: true })
  const [q, setQ] = React.useState('')
  const [view, setViewState] = React.useState<'list' | 'grid'>(() => (localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'list'))
  const setView = (v: 'list' | 'grid') => {
    localStorage.setItem(VIEW_KEY, v)
    setViewState(v)
  }
  const tree = useQuery({
    queryKey: ['iris-tree', project, dir],
    queryFn: () => api.get<TreePayload>('/api/ext/connexions/tree', { project, dir }),
    staleTime: 15_000,
  })
  const data = notes.data
  const needle = q.trim().toLowerCase()
  const found = needle && data ? data.items.filter((n) => n.name.toLowerCase().includes(needle) || (n.folder || '').toLowerCase().includes(needle)) : []
  const entries = tree.data?.entries || []
  const files = entries.filter((e) => !e.dir)
  const crumbs = dir ? dir.split('/') : []
  // the folder shown, on each side that holds the project (the Osiris one first: imports go there)
  const roots = tree.data?.roots || []
  const at = (root: string) => (dir ? `${root}/${dir}` : root)
  const sizes = useFolderSizes(roots.map(at))
  const weight = (e: TreeEntry) => {
    const n = e.dir ? sizes.data?.folders[e.name] : e.size
    return n === undefined ? '' : fmtSize(n)
  }

  /* ---------------- import */
  const [busy, setBusy] = React.useState('')
  const [report, setReport] = React.useState<ImportReport | null>(null)
  const [replace, setReplace] = React.useState(false)
  const [over, setOver] = React.useState(false)
  const depth = React.useRef(0)
  const zipInput = React.useRef<HTMLInputElement>(null)
  const folderInput = React.useRef<HTMLInputElement>(null)
  const fileInput = React.useRef<HTMLInputElement>(null)

  const run = async (read: () => Promise<{ items: TreeItem[]; folders: string[] }>, unzip: boolean) => {
    const root = roots[0]
    if (!root || busy) return
    setBusy('Lecture…')
    setReport(null)
    try {
      const { items, folders } = await read()
      if (!items.length && !folders.length) return
      setBusy('Import…')
      const r = await importTree(at(root), items, folders, { unzip, replace }, (n, all) => setBusy(`Import… ${n} / ${all}`))
      setReport(r)
      toast.success(summary(r))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Import impossible.')
    } finally {
      setBusy('')
      tree.refetch()
      notes.refetch()
      sizes.refetch()
    }
  }
  const picked = (e: React.ChangeEvent<HTMLInputElement>, unzip: boolean) => {
    const items = fromInput(e.target.files || [])
    e.target.value = ''
    run(async () => ({ items, folders: [] }), unzip)
  }

  const download = async (path: string) => {
    try {
      await api.get('/api/files/zip', { path, check: 1 })
      window.location.assign(`/api/files/zip?path=${encodeURIComponent(path)}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Téléchargement impossible.')
    }
  }

  const openEntry = (e: TreeEntry) => (e.dir ? go(dir ? `${dir}/${e.name}` : e.name) : openFileViewer(e.path, files.map((f) => f.path)))
  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files')

  return (
    <div
      className="relative h-full min-h-0"
      onDragEnter={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        depth.current++
        setOver(true)
      }}
      onDragOver={(e) => hasFiles(e) && e.preventDefault()}
      onDragLeave={(e) => {
        if (hasFiles(e) && --depth.current <= 0) setOver(false)
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        depth.current = 0
        setOver(false)
        const dropped = fromDrop(e.dataTransfer)
        run(() => dropped, true)
      }}
    >
      {over && (
        <div className="pointer-events-none absolute inset-2 z-10 grid place-items-center rounded-xl border-2 border-dashed border-primary bg-background/90 text-sm font-medium">
          Déposer ici : dossiers, fichiers ou zip
        </div>
      )}
      <input ref={zipInput} type="file" accept=".zip,application/zip" className="hidden" onChange={(e) => picked(e, true)} />
      <input ref={folderInput} type="file" multiple className="hidden" onChange={(e) => picked(e, false)} {...({ webkitdirectory: '' } as object)} />
      <input ref={fileInput} type="file" multiple className="hidden" onChange={(e) => picked(e, false)} />

      <div className="h-full overflow-y-auto">
        <div className="mx-auto max-w-[680px] px-4 pb-16 max-md:px-3">
          <label className="mb-2 flex items-center gap-2 rounded-md bg-fill-1 px-2.5 py-1.5 text-sm max-md:py-2">
            <Search className="size-3.5 shrink-0 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un document du projet" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground" />
            {q && (
              <button type="button" aria-label="Effacer" onClick={() => setQ('')} className="text-muted-foreground hover:text-foreground">
                <X className="size-3.5" />
              </button>
            )}
          </label>

          {!needle && (
            <div className="mb-2 flex min-w-0 items-center gap-1">
              <nav aria-label="Dossier" className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5 text-[13px] text-muted-foreground">
                <button type="button" onClick={() => go('')} className={cn('rounded px-1 py-0.5 hover:bg-accent hover:text-foreground', !dir && 'font-semibold text-foreground')}>
                  Dossier du projet
                </button>
                {crumbs.map((c, i) => (
                  <React.Fragment key={i}>
                    <ChevronRight className="size-3.5 shrink-0 opacity-50" />
                    <button
                      type="button"
                      onClick={() => go(crumbs.slice(0, i + 1).join('/'))}
                      className={cn('max-w-[40vw] truncate rounded px-1 py-0.5 hover:bg-accent hover:text-foreground', i === crumbs.length - 1 && 'font-semibold text-foreground')}
                    >
                      {c}
                    </button>
                  </React.Fragment>
                ))}
              </nav>
              <button type="button" onClick={() => setView(view === 'list' ? 'grid' : 'list')} className={quiet} aria-label={view === 'list' ? 'Afficher en icônes' : 'Afficher en liste'} title={view === 'list' ? 'Afficher en icônes' : 'Afficher en liste'}>
                {view === 'list' ? <LayoutGrid className="size-4" /> : <List className="size-4" />}
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className={quiet} disabled={!!busy || !roots.length}>
                    <Upload className="size-4" />
                    {busy || 'Importer'}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => zipInput.current?.click()}>
                    <FileArchive className="size-4" /> Un zip (son contenu)
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => folderInput.current?.click()}>
                    <FolderUp className="size-4" /> Un dossier
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => fileInput.current?.click()}>
                    <Files className="size-4" /> Des fichiers
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuCheckboxItem checked={replace} onCheckedChange={(v) => setReplace(!!v)} onSelect={(e) => e.preventDefault()}>
                    Remplacer les mêmes noms (l’ancien est gardé)
                  </DropdownMenuCheckboxItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}

          {!needle && sizes.data && (
            <p className="mb-2 px-1 text-xs text-muted-foreground tabular-nums">
              {dir ? 'Ce dossier' : 'Tout le projet'} : {sizes.data.partial && 'au moins '}
              <span className="font-semibold text-foreground">{fmtSize(sizes.data.total)}</span> · {sizes.data.files.toLocaleString('fr-FR')} fichier{sizes.data.files > 1 ? 's' : ''}
            </p>
          )}

          {report && !needle && (
            <div className="mb-3 rounded-lg bg-fill-1 px-3 py-2 text-[13px]">
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1">
                  {summary(report)}
                  {report.unwrapped && `. Le contenu de « ${report.unwrapped} » a été posé directement ici.`}
                </p>
                <button type="button" aria-label="Fermer" onClick={() => setReport(null)} className="text-muted-foreground hover:text-foreground">
                  <X className="size-3.5" />
                </button>
              </div>
              {report.beside_count > 0 && (
                <p className="mt-1 break-words text-muted-foreground">
                  {replace ? 'Remplacés (l’ancien est à côté, « avant import »)' : 'Nom déjà pris, ajoutés à côté (« importé »)'} : {report.beside.slice(0, 12).join(', ')}
                  {report.beside_count > 12 && ` et ${report.beside_count - 12} autres`}
                </p>
              )}
              {report.skipped_count > 0 && <p className="mt-1 break-words text-muted-foreground">Laissés de côté (cachés, dépendances) : {report.skipped.slice(0, 6).join(', ')}{report.skipped_count > 6 && '…'}</p>}
            </div>
          )}

          {!dir && !needle && data && data.pinned.length > 0 && (
            <ul className="mb-2 grid border-b border-border pb-2">
              {data.pinned.map((n) => (
                <li key={n.path}>
                  <button type="button" onClick={() => openFileViewer(n.path, data.pinned.map((x) => x.path))} className={row}>
                    <Sparkles className="size-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate text-sm">{n.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{shortDate(n.mtime)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {needle ? (
            <>
              <ul className="grid grid-cols-1">
                {found.map((n) => (
                  <li key={n.path}>
                    <button type="button" onClick={() => openFileViewer(n.path, found.map((x) => x.path))} className={row}>
                      <FileText className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-sm">{n.name}</span>
                      {n.folder && <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">{n.folder}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              {!found.length && <p className="px-2 py-6 text-center text-sm text-muted-foreground">Aucun document ne correspond.</p>}
            </>
          ) : (
            <>
              {dir && (
                <button type="button" onClick={() => go(crumbs.slice(0, -1).join('/'))} className={cn(row, 'text-muted-foreground')}>
                  <ArrowUp className="size-4 shrink-0" />
                  <span className="text-sm">Dossier parent</span>
                </button>
              )}
              {view === 'grid' ? (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-1">
                  {entries.map((e) => (
                    <li key={e.name} className="min-w-0">
                      <button type="button" onClick={() => openEntry(e)} title={e.name} className="flex h-full w-full flex-col items-center gap-1.5 rounded-lg px-1.5 py-2.5 hover:bg-accent/60">
                        <span className="grid h-14 w-full place-items-center">
                          {e.dir ? (
                            <Folder className="size-14 fill-primary/20 text-primary/80" strokeWidth={1.2} />
                          ) : IMAGE.test(e.name) ? (
                            <Thumb path={e.path} w={208} className="max-h-14 max-w-full rounded-md object-contain" />
                          ) : (
                            <FileText className="size-12 text-muted-foreground" strokeWidth={1} />
                          )}
                        </span>
                        <span className="line-clamp-2 w-full break-words text-center text-[12px] leading-tight">{e.name}</span>
                        <span className="text-[11px] leading-none text-muted-foreground tabular-nums">{weight(e)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="grid grid-cols-1">
                  {entries.map((e) => (
                    <li key={e.name}>
                      <button type="button" onClick={() => openEntry(e)} className={row}>
                        {e.dir ? <Folder className="size-4 shrink-0 text-primary/80" /> : <FileText className="size-4 shrink-0 text-muted-foreground" />}
                        <span className="min-w-0 flex-1 truncate text-sm">{e.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{weight(e)}</span>
                        <span className="w-14 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{shortDate(e.mtime)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {tree.data && !entries.length && <p className="px-2 py-6 text-center text-sm text-muted-foreground">Dossier vide. Glisse un dossier ou un zip ici.</p>}
              {tree.data?.error && <p className="px-2 py-6 text-center text-sm text-muted-foreground">{tree.data.message}</p>}
              {tree.data && tree.data.total > entries.length && <p className="px-2 py-2 text-xs text-muted-foreground">… et {tree.data.total - entries.length} autres.</p>}

              {roots.length > 0 && (
                <section aria-label="Emplacement" className="mt-6 border-t border-border px-1 pt-3 text-[13px]">
                  <h2 className="flex items-center gap-1.5 font-semibold">
                    <HardDrive className="size-4 text-muted-foreground" /> Emplacement
                  </h2>
                  <p className="mt-1 text-muted-foreground">
                    L’original est sur ton serveur.
                  </p>
                  <MacCopy project={project} />
                  {roots.map((root) => (
                    <div key={root} className="mt-2">
                      <p className="break-all">
                        <span className="font-medium">{root.startsWith('/root/maxxing/') ? 'Côté Harness Maxxing' : 'Côté Osiris'}</span>
                        <span className="text-muted-foreground"> · {at(root)}</span>
                      </p>
                      <div className="-ml-2 flex flex-wrap">
                        <button type="button" onClick={() => download(at(root))} className={quiet}>
                          <Download className="size-3.5" /> Télécharger une copie (.zip)
                        </button>
                        <button type="button" onClick={() => navigate(`/files?path=${encodeURIComponent(at(root))}`)} className={quiet}>
                          <FolderOpen className="size-3.5" /> Ouvrir dans Fichiers
                        </button>
                      </div>
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
