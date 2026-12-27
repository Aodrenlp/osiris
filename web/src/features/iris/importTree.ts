// Import a tree into a folder of the server: files with their relative path, empty folders, zips
// (POST /api/files/import, server/maxxing/treeimport.py: nothing is erased, hidden files stay out).
import { api } from '@/lib/api'

export type TreeItem = { file: File; rel: string }
export type ImportReport = {
  added: number
  identical: number
  beside: string[]
  beside_count: number
  skipped: string[]
  skipped_count: number
  unwrapped: string
}

const BATCH_FILES = 200
const BATCH_BYTES = 200 * 1024 * 1024
const BATCH_FOLDERS = 700

export const fromInput = (files: FileList | File[]): TreeItem[] => Array.from(files).map((file) => ({ file, rel: file.webkitRelativePath || file.name }))

/** What was dropped, folders walked. The entries are taken before any await: the DataTransfer empties after the event. */
export async function fromDrop(dt: DataTransfer): Promise<{ items: TreeItem[]; folders: string[] }> {
  const dropped = Array.from(dt.items)
    .filter((it) => it.kind === 'file')
    .map((it) => ({ entry: it.webkitGetAsEntry?.() ?? null, file: it.getAsFile() }))
  const items: TreeItem[] = []
  const folders: string[] = []
  const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
    const rel = prefix + entry.name
    if (entry.name.startsWith('.') || entry.name === 'node_modules') return
    if (entry.isFile) {
      const file = await new Promise<File>((ok, ko) => (entry as FileSystemFileEntry).file(ok, ko))
      items.push({ file, rel })
      return
    }
    folders.push(rel)
    const reader = (entry as FileSystemDirectoryEntry).createReader()
    // readEntries answers by hundreds at most: read until it answers nothing
    for (;;) {
      const part = await new Promise<FileSystemEntry[]>((ok, ko) => reader.readEntries(ok, ko))
      if (!part.length) break
      for (const child of part) await walk(child, `${rel}/`)
    }
  }
  for (const d of dropped) {
    if (d.entry) await walk(d.entry, '')
    else if (d.file) items.push({ file: d.file, rel: d.file.name })
  }
  return { items, folders }
}

export const hasFolder = (dt: DataTransfer) => Array.from(dt.items).some((it) => it.kind === 'file' && !!it.webkitGetAsEntry?.()?.isDirectory)

/** A whole project dropped as one folder, into a project: its content goes in, not the folder (as for a zip). */
function unwrap(dir: string, items: TreeItem[], folders: string[]) {
  const parts = dir.replace(/\/+$/, '').split('/')
  const rels = [...items.map((i) => i.rel), ...folders]
  const top = rels[0]?.split('/')[0]
  const isProject = parts[parts.length - 2] === 'projects' && rels.every((r) => r === top || r.startsWith(`${top}/`)) && rels.some((r) => r.startsWith(`${top}/topics/`))
  if (!isProject) return { items, folders, unwrapped: '' }
  const cut = (r: string) => r.slice(top.length + 1)
  return { items: items.map((i) => ({ file: i.file, rel: cut(i.rel) })), folders: folders.filter((f) => f !== top).map(cut), unwrapped: top }
}

export async function importTree(
  dir: string,
  given: TreeItem[],
  emptyFolders: string[],
  opts: { unzip: boolean; replace: boolean },
  onProgress?: (done: number, total: number) => void,
): Promise<ImportReport> {
  const { items, folders, unwrapped } = unwrap(dir, given, emptyFolders)
  const total: ImportReport = { added: 0, identical: 0, beside: [], beside_count: 0, skipped: [], skipped_count: 0, unwrapped }
  const left = [...items]
  const dirs = [...folders]
  let done = 0
  while (left.length || dirs.length) {
    const fd = new FormData()
    for (const f of dirs.splice(0, BATCH_FOLDERS)) fd.append('folder', f)
    let n = 0
    let bytes = 0
    while (left.length && n < BATCH_FILES && (!n || bytes + left[0].file.size <= BATCH_BYTES)) {
      const { file, rel } = left.shift()!
      fd.append('file', file, file.name)
      fd.append('rel', rel)
      bytes += file.size
      n++
    }
    const r = await api.post<ImportReport>(`/api/files/import?dir=${encodeURIComponent(dir)}&unzip=${opts.unzip}&replace=${opts.replace}`, fd)
    total.added += r.added
    total.identical += r.identical
    total.beside.push(...r.beside)
    total.beside_count += r.beside_count
    total.skipped.push(...r.skipped)
    total.skipped_count += r.skipped_count
    total.unwrapped ||= r.unwrapped
    done += n
    onProgress?.(done, items.length)
  }
  return total
}

export function summary(r: ImportReport): string {
  const s = (n: number) => (n > 1 ? 's' : '')
  return [
    `${r.added} fichier${s(r.added)} importé${s(r.added)}`,
    r.identical ? `${r.identical} déjà là` : '',
    r.skipped_count ? `${r.skipped_count} laissé${s(r.skipped_count)} de côté` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
