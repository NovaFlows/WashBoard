import { useT } from '@/components/i18n/I18nProvider'

/** Le nombre de demandes de devis qui attendent un prix, « 9+ » au-delà de 9. Rien quand tout est traité. */
export function PastilleNombre({ n, className = '' }: { n: number | null | undefined; className?: string }) {
  const t = useT()
  if (!n || n <= 0) return null
  return (
    <span className={`flex h-[19px] min-w-[19px] items-center justify-center rounded-full px-[5px] text-[11px] font-bold leading-none tabular-nums [font-family:var(--font-archivo)] ${className}`} style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)' }}>
      <span aria-hidden>{n > 9 ? '9+' : n}</span>
      <span className="sr-only"> {t(n > 1 ? '{n} demandes de devis à traiter' : '{n} demande de devis à traiter', { n })}</span>
    </span>
  )
}
