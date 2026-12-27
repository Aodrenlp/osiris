// The notes of a task, written as they look (from Daylist's editor): « / » for headings, checklists, highlight,
// lists… and a small bar on a selection. Kept as Markdown, which is what Osiris reads.
import * as React from 'react'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import { Markdown } from '@tiptap/markdown'
import Highlight from '@tiptap/extension-highlight'
import { Bold, Code2, Heading1, Heading2, Heading3, Highlighter, Italic, List, ListOrdered, ListTree, Minus, Quote, SquareCheck } from 'lucide-react'
import { cn } from '@/lib/utils'

export const HIGHLIGHTS = ['#FFF3A3', '#C8F0C8', '#C6E2FF', '#FFC2C7']

/** Highlight that keeps its colour in Markdown: ==text== (yellow) or <mark data-color="#…">text</mark>. */
/* eslint-disable @typescript-eslint/no-explicit-any */
const ColorHighlight = Highlight.extend({
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-color') || el.style.getPropertyValue('--hl') || null,
        renderHTML: (attrs: { color?: string | null }) => (attrs.color ? { 'data-color': attrs.color, style: `--hl: ${attrs.color}` } : {}),
      },
    }
  },
  renderMarkdown: (node: any, h: any) => {
    const c = node.attrs?.color as string | undefined
    const inner = h.renderChildren(node)
    return c && /^#[0-9a-f]{3,8}$/i.test(c) && c.toUpperCase() !== HIGHLIGHTS[0] ? `<mark data-color="${c}">${inner}</mark>` : `==${inner}==`
  },
  parseMarkdown: (token: any, h: any) => h.applyMark('highlight', h.parseInline(token.tokens || []), token.color ? { color: token.color } : undefined),
  markdownTokenizer: {
    name: 'highlight',
    level: 'inline',
    start: (src: string) => {
      const found = [src.indexOf('=='), src.indexOf('<mark')].filter((i) => i >= 0)
      return found.length ? Math.min(...found) : -1
    },
    tokenize(src: string, _tokens: any, h: any) {
      const plain = /^(==)(?!\s)([^=]*[^=\s])(==)/.exec(src)
      if (plain) return { type: 'highlight', raw: plain[0], text: plain[2], tokens: h.inlineTokens(plain[2]) }
      const mark = /^<mark data-color="(#[0-9a-fA-F]{3,8})">([\s\S]*?)<\/mark>/.exec(src)
      if (mark) return { type: 'highlight', raw: mark[0], text: mark[2], color: mark[1], tokens: h.inlineTokens(mark[2]) }
      return undefined
    },
  },
}).configure({ multicolor: true })
/* eslint-enable @typescript-eslint/no-explicit-any */

type Command = { id: string; label: string; keys: string; icon: React.ElementType; run?: (e: Editor) => void }

const COMMANDS: Command[] = [
  { id: 'subtask', label: 'Sous-tâche', keys: 'sous-tache subtask enfant', icon: ListTree },
  { id: 'check', label: 'Case à cocher', keys: 'case cocher checklist todo liste', icon: SquareCheck, run: (e) => e.chain().focus().toggleTaskList().run() },
  { id: 'h1', label: 'Titre 1', keys: 'titre heading h1 #', icon: Heading1, run: (e) => e.chain().focus().setNode('heading', { level: 1 }).run() },
  { id: 'h2', label: 'Titre 2', keys: 'titre heading h2 ##', icon: Heading2, run: (e) => e.chain().focus().setNode('heading', { level: 2 }).run() },
  { id: 'h3', label: 'Titre 3', keys: 'titre heading h3 ###', icon: Heading3, run: (e) => e.chain().focus().setNode('heading', { level: 3 }).run() },
  { id: 'hl', label: 'Surligner', keys: 'surligner highlight couleur', icon: Highlighter, run: (e) => e.chain().focus().toggleHighlight({ color: HIGHLIGHTS[0] }).run() },
  { id: 'bullet', label: 'Liste à puces', keys: 'liste puces bullet', icon: List, run: (e) => e.chain().focus().toggleBulletList().run() },
  { id: 'ordered', label: 'Liste numérotée', keys: 'liste numerotee ordered', icon: ListOrdered, run: (e) => e.chain().focus().toggleOrderedList().run() },
  { id: 'quote', label: 'Citation', keys: 'citation quote', icon: Quote, run: (e) => e.chain().focus().toggleBlockquote().run() },
  { id: 'code', label: 'Bloc de code', keys: 'code bloc', icon: Code2, run: (e) => e.chain().focus().toggleCodeBlock().run() },
  { id: 'hr', label: 'Ligne', keys: 'ligne separateur horizontal', icon: Minus, run: (e) => e.chain().focus().setHorizontalRule().run() },
]

const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

type Spot = { left: number; top: number; bottom: number }
type Slash = Spot & { from: number; to: number; query: string }

export function NoteEditor({ value, onSave, onSubtask }: { value: string; onSave: (markdown: string) => void; onSubtask?: () => void }) {
  const box = React.useRef<HTMLDivElement>(null)
  const [slash, setSlash] = React.useState<Slash | null>(null)
  const [active, setActive] = React.useState(0)
  const [bar, setBar] = React.useState<Spot | null>(null)
  // what was last written or received: only what the person types is saved (reading never rewrites the notes)
  const known = React.useRef(value)
  const typed = React.useRef<string | null>(null)
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const save = React.useRef(onSave)
  save.current = onSave
  const flush = React.useCallback(() => {
    clearTimeout(timer.current)
    const md = typed.current
    typed.current = null
    if (md === null || md === known.current) return
    known.current = md
    save.current(md)
  }, [])
  const menu = React.useRef<{ open: boolean; key: (k: string) => boolean }>({ open: false, key: () => false })

  const spot = (e: Editor, pos: number): Spot => {
    const c = e.view.coordsAtPos(pos)
    const r = box.current!.getBoundingClientRect()
    return { left: Math.max(0, Math.min(c.left - r.left, r.width - 230)), top: c.top - r.top, bottom: c.bottom - r.top }
  }
  const look = (e: Editor) => {
    const { from, to, empty, $from } = e.state.selection
    setBar(empty || !e.isFocused ? null : spot(e, from))
    if (!empty || !$from.parent.isTextblock || $from.parent.type.name === 'codeBlock') return setSlash(null)
    const m = /(?:^|\s)\/([\p{L}\d-]{0,20})$/u.exec($from.parent.textBetween(0, $from.parentOffset, undefined, '￼'))
    if (!m) return setSlash(null)
    const start = to - m[1].length - 1
    setSlash((was) => {
      if (was?.query !== m[1]) setActive(0)
      return { from: start, to, query: m[1], ...spot(e, start) }
    })
  }

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: true } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      ColorHighlight,
      Placeholder.configure({ placeholder: 'Notes  (« / » pour les titres, cases, sous-tâches…)' }),
      Markdown.configure({ markedOptions: { breaks: true } }),
    ],
    content: value,
    contentType: 'markdown',
    onUpdate: ({ editor }) => {
      // empty lines come out as « &nbsp; »: not something to keep in notes Osiris reads
      typed.current = editor.getMarkdown().replace(/^&nbsp;$/gm, '').trimEnd()
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, 900)
      look(editor)
    },
    onSelectionUpdate: ({ editor }) => look(editor),
    onBlur: () => {
      flush()
      setTimeout(() => {
        setSlash(null)
        setBar(null)
      }, 150)
    },
    editorProps: {
      attributes: { 'aria-label': 'Notes' },
      handleKeyDown: (_view, e) => menu.current.open && menu.current.key(e.key),
    },
  })

  // changed from outside (Osiris « précise » the task): taken unless the person is writing in it
  React.useEffect(() => {
    if (!editor || value === known.current || typed.current !== null) return
    known.current = value
    editor.commands.setContent(value, { contentType: 'markdown', emitUpdate: false })
  }, [value, editor])
  React.useEffect(() => flush, [flush])

  const items = slash
    ? COMMANDS.filter((c) => (c.id !== 'subtask' || onSubtask) && (!slash.query || plain(c.label).includes(plain(slash.query)) || c.keys.includes(plain(slash.query))))
    : []
  const at = Math.min(active, Math.max(0, items.length - 1))
  const run = (c: Command) => {
    if (!editor || !slash) return
    editor.chain().focus().deleteRange({ from: slash.from, to: slash.to }).run()
    setSlash(null)
    if (c.run) c.run(editor)
    else {
      editor.commands.blur()
      onSubtask?.()
    }
  }
  menu.current = {
    open: items.length > 0,
    key: (k) => {
      if (k === 'ArrowDown' || k === 'ArrowUp') setActive((at + (k === 'ArrowDown' ? 1 : items.length - 1)) % items.length)
      else if (k === 'Enter' || k === 'Tab') run(items[at])
      else if (k === 'Escape') setSlash(null)
      else return false
      return true
    },
  }

  const tool = (label: string, Icon: React.ElementType, on: boolean, act: () => void) => (
    <button key={label} type="button" title={label} aria-label={label} aria-pressed={on} onClick={act} className={cn('grid size-7 place-items-center rounded-md hover:bg-accent', on && 'bg-accent text-primary')}>
      <Icon className="size-3.5" />
    </button>
  )

  return (
    <div ref={box} className="mx-note relative">
      <EditorContent editor={editor} />
      {bar && editor && !slash && (
        // mousedown would take the selection away before the button acts
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-20 flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-pop"
          style={bar.top > 44 ? { left: bar.left, top: bar.top - 42 } : { left: bar.left, top: bar.bottom + 30 }}
        >
          {tool('Gras', Bold, editor.isActive('bold'), () => editor.chain().focus().toggleBold().run())}
          {tool('Italique', Italic, editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run())}
          {tool('Titre 1', Heading1, editor.isActive('heading', { level: 1 }), () => editor.chain().focus().toggleHeading({ level: 1 }).run())}
          {tool('Titre 2', Heading2, editor.isActive('heading', { level: 2 }), () => editor.chain().focus().toggleHeading({ level: 2 }).run())}
          {tool('Titre 3', Heading3, editor.isActive('heading', { level: 3 }), () => editor.chain().focus().toggleHeading({ level: 3 }).run())}
          {tool('Case à cocher', SquareCheck, editor.isActive('taskList'), () => editor.chain().focus().toggleTaskList().run())}
          <span className="mx-1 h-4 w-px bg-border" />
          {HIGHLIGHTS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label="Surligner"
              title="Surligner"
              onClick={() =>
                editor.isActive('highlight', { color: c }) ? editor.chain().focus().unsetHighlight().run() : editor.chain().focus().setHighlight({ color: c }).run()
              }
              className={cn('size-5 rounded-full border border-black/10', editor.isActive('highlight', { color: c }) && 'ring-2 ring-primary')}
              style={{ background: c }}
            />
          ))}
        </div>
      )}
      {slash && items.length > 0 && (
        <div role="menu" className="absolute z-20 max-h-72 w-56 overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-pop" style={{ left: slash.left, top: slash.bottom + 6 }}>
          {items.map((c, i) => (
            <button
              key={c.id}
              type="button"
              role="menuitem"
              ref={(el) => void (i === at && el?.scrollIntoView({ block: 'nearest' }))}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(c)}
              onMouseEnter={() => setActive(i)}
              className={cn('flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px]', i === at && 'bg-accent')}
            >
              <c.icon className="size-4 text-muted-foreground" />
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
