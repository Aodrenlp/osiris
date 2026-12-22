// Iris: « Reformuler » in the message box. One press rewrites the message more clearly, the substance untouched (a
// small model call, extension connexions: POST /api/ext/connexions/reformuler); a second press brings back the
// sentence as it was typed. Typing in the reformulated text keeps it (the way back is then dropped).
import * as React from 'react'
import { Undo2, WandSparkles } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button, Spinner, Tooltip, toast } from '@/components/ui'

export function ReformulateButton({ text, setText, disabled }: { text: string; setText: (v: string) => void; disabled?: boolean }) {
  const [saved, setSaved] = React.useState<{ original: string; rewritten: string } | null>(null)
  const [busy, setBusy] = React.useState(false)
  const asked = React.useRef('')
  // the text changed by hand (or sent): the reformulation is the user's text now
  const back = saved && text === saved.rewritten ? saved : null
  React.useEffect(() => {
    if (saved && text !== saved.rewritten) setSaved(null)
  }, [text, saved])

  const run = async () => {
    if (back) {
      setText(back.original)
      setSaved(null)
      return
    }
    const original = text
    if (!original.trim() || busy) return
    asked.current = original
    setBusy(true)
    try {
      const r = await api.post<{ text?: string; error?: string; message?: string }>('/api/ext/connexions/reformuler', { text: original })
      if (!r.text) throw new Error(r.message || 'La reformulation a échoué.')
      // typed something meanwhile: keep what was typed
      if (asked.current !== original) return
      setSaved({ original, rewritten: r.text })
      setText(r.text)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const label = back ? 'Revenir à ma phrase' : busy ? 'Reformulation…' : 'Reformuler le message'
  return (
    <Tooltip content={label}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        aria-pressed={!!back}
        disabled={disabled || busy || (!back && !text.trim())}
        onClick={run}
        data-iris-reformulate
        className={cn('max-md:size-11 max-md:rounded-full max-md:[&_svg]:size-5 max-md:@max-md:size-10!', back && 'bg-primary/12 text-primary hover:bg-primary/18 hover:text-primary')}
      >
        {busy ? <Spinner className="size-4" /> : back ? <Undo2 /> : <WandSparkles />}
      </Button>
    </Tooltip>
  )
}
