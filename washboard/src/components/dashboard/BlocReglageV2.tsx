import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'

/** Bloc titré d'une feuille de réglage. */
export function Bloc({ titre, aide, children }: { titre: string; aide?: string; children: React.ReactNode }) {
  return (
    <section className="mb-5">
      <div className="flex items-baseline justify-between pb-2">
        <h3 className={`text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{titre}</h3>
        {aide && <span className={`text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{aide}</span>}
      </div>
      {children}
    </section>
  )
}
