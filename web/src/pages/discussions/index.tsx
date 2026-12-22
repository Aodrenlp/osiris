// Iris: the discussions - conversations tied to no project, often short-lived. They live in projects/general (its
// first topic, inbox), which the Projets list hides; the sidebar shows the latest ones above the projects
// (IrisSidebar, Discussions). One column, like a project's Conversation tab, without the tabs.
import { useSearchParams } from 'react-router'
import { MessageCircle, Plus } from 'lucide-react'
import { useWorkspace } from '@/lib/queries'
import { useDocumentTitle } from '@/components/shell/Page'
import { DISCUSSIONS } from '@/components/shell/IrisSidebar'
import { Conversation, useProjectSessions } from '../projet'

export default function DiscussionsPage() {
  const [, setSp] = useSearchParams()
  const { data: ws, isLoading } = useWorkspace()
  const project = ws?.projects.find((p) => p.name === DISCUSSIONS)
  const sessions = useProjectSessions(DISCUSSIONS)
  useDocumentTitle('Discussions')
  if (!project) return <div className="p-10 text-center text-sm text-muted-foreground">{isLoading ? '' : 'Discussions introuvables.'}</div>
  return (
    <div className="flex h-full min-h-0 flex-col" data-iris-discussions>
      <header className="mx-auto flex w-full max-w-[680px] shrink-0 items-center gap-2.5 px-6 pt-10 pb-4 max-md:px-5 max-md:pt-5">
        <MessageCircle className="size-[22px] text-primary" strokeWidth={1.8} />
        <h1 className="iris-display min-w-0 flex-1 truncate text-[24px] leading-tight">Discussions</h1>
        <button
          type="button"
          onClick={() => setSp({ s: 'new' }, { replace: true })}
          aria-label="Nouvelle discussion"
          title="Nouvelle discussion"
          className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <Plus className="size-[18px]" />
        </button>
      </header>
      <div className="min-h-0 flex-1">
        <Conversation project={project} sessions={sessions} listLabel="Discussions" newLabel="Nouvelle discussion" />
      </div>
    </div>
  )
}
