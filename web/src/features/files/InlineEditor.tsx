// « Edit here » of the viewer: the file's text, saved by itself a moment after typing stops and when the editor
// closes. A file changed meanwhile (Claude writes memory.md) is never overwritten without being asked; if the
// editor closes on such a conflict, the typed text is kept beside the file.
import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, errorMessage, isApiError } from '@/lib/api'
import { useFileContent } from '@/lib/queries/files'
import { qk } from '@/lib/queries/keys'
import type { FileContent, FileWriteResult } from '@/lib/types'
import { Button, toast } from '@/components/ui'
import { useT } from '@/i18n'
import { basename, dirname, joinPath, kindOf } from './kinds'
import { LazyCodeEditor } from './viewers'
import { FileSkeleton } from './skeletons'

const AFTER_MS = 900

type State = 'saved' | 'saving' | 'conflict' | 'error'

export function InlineEditor({ path }: { path: string }) {
  const t = useT()
  const qc = useQueryClient()
  const name = basename(path)
  const content = useFileContent(path, true)
  const [doc, setDoc] = React.useState<string | null>(null)
  const [state, setState] = React.useState<State>('saved')
  const [error, setError] = React.useState('')
  // the last version known on disk, and the text typed: read by saves that run after a render
  const base = React.useRef<{ content: string; mtime: number } | null>(null)
  const typed = React.useRef<string | null>(null)
  const stuck = React.useRef(false)
  const chain = React.useRef(Promise.resolve())

  const dirty = () => !!base.current && typed.current !== null && typed.current !== base.current.content

  const adopt = React.useCallback((d: FileContent) => {
    base.current = { content: d.content, mtime: d.mtime }
    typed.current = d.content
    stuck.current = false
    setDoc(d.content)
    setState('saved')
  }, [])

  React.useEffect(() => {
    const d = content.data
    if (d && (!base.current || (!dirty() && Math.abs(d.mtime - base.current.mtime) > 1e-6))) adopt(d)
  }, [content.data, adopt])

  const write = React.useCallback(
    async (force = false) => {
      const b = base.current
      const text = typed.current
      if (!b || text === null || text === b.content) return
      setState('saving')
      try {
        const r = await api.put<FileWriteResult>('/api/files/write', { path, content: text, ...(force ? {} : { expected_mtime: b.mtime }) })
        base.current = { content: text, mtime: r.mtime }
        stuck.current = false
        qc.setQueryData<FileContent>(qk.files.read(path), (old) => (old ? { ...old, content: text, mtime: r.mtime, size: new TextEncoder().encode(text).length } : old))
        void qc.invalidateQueries({ queryKey: qk.files.list(dirname(path)) })
        void qc.invalidateQueries({ queryKey: ['iris-tree'] })
        setState('saved')
      } catch (e) {
        stuck.current = true
        setError(errorMessage(e))
        setState(isApiError(e, 'conflict') ? 'conflict' : 'error')
      }
    },
    [path, qc],
  )
  // one write at a time: a second one would carry the mtime of before the first and see a conflict
  const save = React.useCallback((force = false) => (chain.current = chain.current.then(() => write(force))), [write])

  React.useEffect(() => {
    if (doc === null || stuck.current || !dirty()) return
    const id = setTimeout(() => void save(), AFTER_MS)
    return () => clearTimeout(id)
  }, [doc, save])

  React.useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!dirty()) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      // closed or switched to another file: what is typed goes to disk, or beside the file
      void save().then(async () => {
        if (!dirty()) return
        const dot = name.lastIndexOf('.')
        const at = new Date().toLocaleString("sv-SE").replaceAll(":", "-") // 2026-12-23 23-45-12
        const copy = dot > 0 ? `${name.slice(0, dot)} (ma version ${at})${name.slice(dot)}` : `${name} (ma version ${at})`
        try {
          await api.put('/api/files/write', { path: joinPath(dirname(path), copy), content: typed.current, create_only: true })
          toast.info(t('viewer.copyKept', { name: copy }))
        } catch (e) {
          toast.error(t('files.saveFailed'), errorMessage(e))
        }
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per file
  }, [path])

  if (doc === null) return <FileSkeleton kind={kindOf(name)} preview={false} name={name} />

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="viewer-editor">
      {(state === 'conflict' || state === 'error') && (
        <div role="alert" className="flex flex-wrap items-center gap-2 border-b bg-fill-1 px-3 py-2 text-[13px]">
          <span className="min-w-0 flex-1">{state === 'conflict' ? t('viewer.conflict') : error}</span>
          {state === 'conflict' && (
            <Button size="sm" variant="secondary" onClick={() => void content.refetch().then((r) => r.data && adopt(r.data))}>
              {t('viewer.takeDisk')}
            </Button>
          )}
          <Button size="sm" onClick={() => void save(state === 'conflict')}>
            {state === 'conflict' ? t('viewer.keepMine') : t('common.save')}
          </Button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        <LazyCodeEditor
          value={doc}
          filename={name}
          wrap
          autoFocus
          className="h-full"
          label={name}
          readOnly={content.data?.editable === false}
          onChange={(v) => {
            typed.current = v
            setDoc(v)
          }}
          onSave={() => void save()}
        />
      </div>
      <p aria-live="polite" className="shrink-0 border-t px-3 py-1 text-right text-[11px] text-muted-foreground">
        {state === 'saving' || (state === 'saved' && dirty()) ? t('viewer.saving') : state === 'saved' ? t('viewer.saved') : ''}
      </p>
    </div>
  )
}
