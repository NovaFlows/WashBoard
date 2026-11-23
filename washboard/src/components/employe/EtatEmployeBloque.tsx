import { getT } from '@/lib/i18n/serveur'
import { EmployeShell } from '@/components/employe/EmployeShell'

/** Écran d'un employé dont l'accès est fermé : compte désactivé, ou entreprise qui n'a plus le multi-laveurs. */
export async function EtatEmployeBloque({ nom, raison }: { nom: string; raison: 'desactive' | 'indisponible' }) {
  const t = await getT()
  return (
    <EmployeShell nom={nom} onglets={false}>
      <div className="mx-auto max-w-xl">
        <h1 className="text-2xl font-bold">{t('Mon agenda')}</h1>
        <p className="mt-4 text-[color:var(--v2-color-gris)]">
          {raison === 'desactive'
            ? t('Ce compte est désactivé. Contactez votre responsable.')
            : t('Votre agenda n’est plus disponible. Contactez votre responsable.')}
        </p>
      </div>
    </EmployeShell>
  )
}
