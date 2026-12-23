import { cn } from '@/lib/utils'
import { Mascot } from '@/features/iris/Mascot'
import * as React from 'react'
import { resolveTheme, useUI } from '@/stores/ui'
import { useAuthState } from '@/lib/queries'

/** `boot`: where the boot logo of index.html lands (the first visible one). The theme in use may bring its own logo
 *  (per mode); one that cannot load (signed out: theme files need a session) falls back to the Harness logo. */
export function LogoMark({ className, boot }: { className?: string; boot?: boolean }) {
  const logo = useUI((s) => s.customTheme?.logo)
  const mode = useUI((s) => s.customTheme?.mode ?? resolveTheme(s.theme))
  // an organization's logo (Accounts: on its Hub and in its accounts) comes before the theme's
  const brand = useAuthState().data?.brand
  // a dark logo alone is shown in both modes (as a light one alone is)
  const branded = brand?.logo || brand?.logo_dark ? `/api/brand/logo?dark=${brand.logo_dark && (mode === 'dark' || !brand.logo) ? 1 : 0}&v=${brand.rev}` : null
  const own = branded || (logo ? logo[mode] : null)
  const [failed, setFailed] = React.useState<string | null>(null)
  const shared = cn('mx-logo size-7 shrink-0 select-none', className)
  // Iris: the mascot itself, which follows light and dark
  if (!own || failed === own)
    return (
      <span data-boot-logo={boot || undefined} className={cn('inline-flex items-center justify-center', shared)} aria-hidden>
        <Mascot className="size-full" />
      </span>
    )
  return <img src={own} onError={() => setFailed(own)} alt="" width={28} height={28} draggable={false} data-boot-logo={boot || undefined} className={cn(shared, 'rounded-md object-contain')} aria-hidden />
}

/** The product name: an organization's own (its brand) with "Iris" under it, else Iris. */
export function ProductName({ className }: { className?: string }) {
  const name = useAuthState().data?.brand?.name
  if (!name) return <span className={cn('iris-display truncate text-[16px]', className)}>Osiris</span>
  return (
    <span className="grid min-w-0 leading-tight" data-testid="brand-name">
      <span className={cn('truncate text-[15px] font-semibold tracking-tight', className)}>{name}</span>
      <span className="truncate text-[10.5px] text-muted-foreground">Osiris</span>
    </span>
  )
}

export function Logo({ collapsed, className, nameClassName, boot }: { collapsed?: boolean; className?: string; nameClassName?: string; boot?: boolean }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <LogoMark boot={boot} />
      {!collapsed && <ProductName className={nameClassName} />}
    </span>
  )
}
