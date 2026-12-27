// Sizes of folders (GET /api/files/sizes): the project's « Fichiers » tab and the Files page.
import { useQueries } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { fmtBytes } from '@/lib/format'

export type FolderSizes = { total: number; files: number; folders: Record<string, number>; partial: boolean }

/** fmtBytes, with « o, Ko, Mo, Go, To » in French. */
export function fmtSize(n: number, lang = 'fr'): string {
  const s = fmtBytes(n)
  return lang.startsWith('fr') ? s.replace(/B$/, 'o').replace('.', ',') : s
}

/** The sizes of one folder, or of the same folder kept in several places (added up). Undefined while counting; a place
 *  where the folder does not exist counts for nothing. Under the 'files' key: any change of a file counts again. */
export function useFolderSizes(paths: string[]): { data: FolderSizes | undefined; refetch: () => void } {
  const results = useQueries({
    queries: paths.map((path) => ({
      queryKey: ['files', 'sizes', path],
      queryFn: () => api.get<FolderSizes>('/api/files/sizes', { path }),
      staleTime: 30_000,
      retry: false,
    })),
  })
  const found = results.flatMap((r) => (r.data ? [r.data] : []))
  const data =
    !found.length || results.some((r) => r.isPending)
      ? undefined
      : found.reduce<FolderSizes>(
          (sum, s) => {
            sum.total += s.total
            sum.files += s.files
            sum.partial ||= s.partial
            for (const [name, n] of Object.entries(s.folders)) sum.folders[name] = (sum.folders[name] || 0) + n
            return sum
          },
          { total: 0, files: 0, folders: {}, partial: false },
        )
  return { data, refetch: () => results.forEach((r) => void r.refetch()) }
}
