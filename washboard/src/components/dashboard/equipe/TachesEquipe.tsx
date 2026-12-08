'use client'

import { useState } from 'react'
import { Check, Pencil } from 'lucide-react'
import { corps, corpsFort, puce } from '@/components/dashboard/FeuilleV2'
import { ASSIGNES, TITRE_MAX, concerne, type Assigne, type Idee, type Tache } from '@/lib/tachesEquipe'
import { Carte, Section } from './EcranEquipe'

// Tâches à faire de l'équipe : on en ajoute une pour Alexandre, Ryan ou Yanis,
// on la modifie, on la marque « En cours », on la supprime (coche) une fois faite.

type Filtre = 'toutes' | Assigne

const champ = `h-11 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-[14.5px] ${corps}`
const boutonPlein = `h-11 rounded-[var(--v2-radius-pilule)] bg-[color:var(--v2-color-encre)] px-4 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-surface)] disabled:opacity-40`
const boutonDiscret = `h-11 px-2 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-gris)]`

export default function TachesEquipe({ taches: initiales, actif, enCoursActif = false, idees: ideesInitiales = [], ideesActives = false }: { taches: Tache[]; actif: boolean; enCoursActif?: boolean; idees?: Idee[]; ideesActives?: boolean }) {
  const [taches, setTaches] = useState(initiales)
  const [idees, setIdees] = useState(ideesInitiales)
  const [idee, setIdee] = useState('')
  const [envoiIdee, setEnvoiIdee] = useState(false)
  const [erreurIdee, setErreurIdee] = useState<string | null>(null)
  // Idée dont on choisit la personne à qui la confier, et son choix.
  const [transfert, setTransfert] = useState<string | null>(null)
  const [cible, setCible] = useState<Assigne>(ASSIGNES[0])
  // Tâche ou idée en cours de modification (une seule à la fois) et sa saisie.
  const [edition, setEdition] = useState<{ genre: 'tache' | 'idee'; id: string } | null>(null)
  const [brouillon, setBrouillon] = useState('')
  const [brouillonAssigne, setBrouillonAssigne] = useState<Assigne>(ASSIGNES[0])
  const [enregistrement, setEnregistrement] = useState(false)

  function modifierTache(t: Tache) {
    setEdition({ genre: 'tache', id: t.id }); setBrouillon(t.titre); setBrouillonAssigne(t.assigne_a); setErreur(null)
  }
  function modifierIdee(i: Idee) {
    setEdition({ genre: 'idee', id: i.id }); setBrouillon(i.titre); setTransfert(null); setErreurIdee(null)
  }

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault()
    if (!edition || !brouillon.trim() || enregistrement) return
    const { genre, id } = edition
    const signaler = genre === 'tache' ? setErreur : setErreurIdee
    setEnregistrement(true); signaler(null)
    try {
      const corpsRequete = genre === 'tache' ? { titre: brouillon, assigne_a: brouillonAssigne } : { titre: brouillon }
      const r = await fetch(`/api/support/${genre === 'tache' ? 'taches' : 'idees'}/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpsRequete) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { signaler(j.error ?? 'Modification impossible. Réessayez.'); return }
      if (genre === 'tache') setTaches(l => l.map(x => x.id === id ? { ...x, ...j.tache } : x))
      else setIdees(l => l.map(x => x.id === id ? j.idee : x))
      setEdition(null)
    } catch {
      signaler('Modification impossible. Réessayez.')
    } finally {
      setEnregistrement(false)
    }
  }

  const echapper = (e: React.KeyboardEvent) => { if (e.key === 'Escape') setEdition(null) }

  async function ajouterIdee(e: React.FormEvent) {
    e.preventDefault()
    if (!idee.trim() || envoiIdee) return
    setEnvoiIdee(true); setErreurIdee(null)
    try {
      const r = await fetch('/api/support/idees', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ titre: idee }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setErreurIdee(j.error ?? 'Enregistrement impossible. Réessayez.'); return }
      setIdees(l => [...l, j.idee])
      setIdee('')
    } catch {
      setErreurIdee('Enregistrement impossible. Réessayez.')
    } finally {
      setEnvoiIdee(false)
    }
  }

  async function supprimerIdee(i: Idee) {
    setErreurIdee(null)
    const avant = idees
    setIdees(l => l.filter(x => x.id !== i.id))
    try {
      const r = await fetch(`/api/support/idees/${i.id}`, { method: 'DELETE' })
      if (!r.ok) throw new Error()
    } catch {
      setIdees(avant)
      setErreurIdee('Suppression impossible. Réessayez.')
    }
  }

  async function transferer(i: Idee) {
    setErreurIdee(null)
    try {
      const r = await fetch(`/api/support/idees/${i.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assigne_a: cible }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setErreurIdee(j.error ?? 'Transfert impossible. Réessayez.'); return }
      setIdees(l => l.filter(x => x.id !== i.id))
      setTaches(l => [...l, j.tache])
      setTransfert(null)
    } catch {
      setErreurIdee('Transfert impossible. Réessayez.')
    }
  }
  const [filtre, setFiltre] = useState<Filtre>('toutes')
  const [titre, setTitre] = useState('')
  const [assigne, setAssigne] = useState<Assigne>(ASSIGNES[0])
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const visibles = taches.filter(t => filtre === 'toutes' || concerne(t, filtre))

  async function ajouter(e: React.FormEvent) {
    e.preventDefault()
    if (!titre.trim() || envoi) return
    setEnvoi(true); setErreur(null)
    try {
      const r = await fetch('/api/support/taches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ titre, assigne_a: assigne }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setErreur(j.error ?? 'Enregistrement impossible. Réessayez.'); return }
      setTaches(t => [...t, j.tache])
      setTitre('')
    } catch {
      setErreur('Enregistrement impossible. Réessayez.')
    } finally {
      setEnvoi(false)
    }
  }

  async function basculerEnCours(t: Tache) {
    setErreur(null)
    const avant = taches
    const enCours = !t.en_cours_depuis
    setTaches(l => l.map(x => x.id === t.id ? { ...x, en_cours_depuis: enCours ? new Date().toISOString() : null } : x))
    try {
      const r = await fetch(`/api/support/taches/${t.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ en_cours: enCours }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setTaches(avant); setErreur(j.error ?? 'Modification impossible. Réessayez.'); return }
    } catch {
      setTaches(avant)
      setErreur('Modification impossible. Réessayez.')
    }
  }

  async function terminer(t: Tache) {
    setErreur(null)
    const avant = taches
    setTaches(l => l.filter(x => x.id !== t.id))
    try {
      const r = await fetch(`/api/support/taches/${t.id}`, { method: 'DELETE' })
      if (!r.ok) throw new Error()
    } catch {
      setTaches(avant)
      setErreur('Suppression impossible. Réessayez.')
    }
  }

  return (
    <>
    <Section titre={`Tâches à faire${taches.length ? ` · ${taches.length}` : ''}`}>
      {!actif ? (
        <Carte className="px-4 py-4"><p className={`text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>Les tâches ne sont pas encore activées en base.</p></Carte>
      ) : (
        <div className="space-y-3">
          <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Filtrer par membre">
            {(['toutes', ...ASSIGNES] as Filtre[]).map(f => (
              <button key={f} type="button" aria-pressed={filtre === f} onClick={() => setFiltre(f)} className={puce(filtre === f)}>
                {f === 'toutes' ? 'Toutes' : f} {f === 'toutes' ? taches.length : taches.filter(t => concerne(t, f)).length}
              </button>
            ))}
          </div>

          <Carte>
            {visibles.length === 0 ? (
              <p className={`px-4 py-4 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>Aucune tâche{filtre !== 'toutes' ? ` pour ${filtre === 'Équipe' ? 'l’équipe' : filtre}` : ''}.</p>
            ) : (
              <ul className="divide-y divide-[color:var(--v2-filet)]">
                {visibles.map(t => edition?.genre === 'tache' && edition.id === t.id ? (
                  <li key={t.id} className="px-4 py-3">
                    <form onSubmit={enregistrer} onKeyDown={echapper} className="flex flex-wrap gap-2">
                      <input
                        value={brouillon} onChange={e => setBrouillon(e.target.value)} maxLength={TITRE_MAX} aria-label="Texte de la tâche" autoFocus
                        className={`${champ} min-w-0 flex-[1_1_220px]`}
                      />
                      <select value={brouillonAssigne} onChange={e => setBrouillonAssigne(e.target.value as Assigne)} aria-label="Attribuer à" className={champ}>
                        {ASSIGNES.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                      <button type="submit" disabled={!brouillon.trim() || enregistrement} className={boutonPlein}>Enregistrer</button>
                      <button type="button" onClick={() => setEdition(null)} className={boutonDiscret}>Annuler</button>
                    </form>
                  </li>
                ) : (
                  <li
                    key={t.id} className="relative flex items-center gap-3 px-4 py-2"
                    style={enCoursActif && t.en_cours_depuis ? { background: 'color-mix(in srgb, var(--v2-color-accent) 5%, transparent)' } : undefined}
                  >
                    {enCoursActif && t.en_cours_depuis && (
                      <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-r-full" style={{ background: 'var(--v2-color-accent)' }} />
                    )}
                    <button type="button" onClick={() => terminer(t)} aria-label={`Terminer et supprimer : ${t.titre}`} className="flex h-11 w-11 shrink-0 items-center justify-center -ml-2.5">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[color:var(--v2-filet-fort)] text-transparent hover:text-[color:var(--v2-color-gris)]">
                        <Check size={14} strokeWidth={2.5} aria-hidden />
                      </span>
                    </button>
                    {enCoursActif ? (
                      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5 py-1 sm:flex-row sm:items-center sm:gap-3">
                        <span className={`min-w-0 break-words text-[14.5px] leading-snug sm:flex-1 ${corps}`}>{t.titre}</span>
                        <PuceEnCours tache={t} onBasculer={() => basculerEnCours(t)} />
                      </div>
                    ) : (<>
                      <span className={`min-w-0 flex-1 break-words text-[14.5px] leading-snug ${corps}`}>{t.titre}</span>
                      <span className={`shrink-0 text-[12.5px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{t.assigne_a}</span>
                    </>)}
                    <button type="button" onClick={() => modifierTache(t)} aria-label={`Modifier : ${t.titre}`} className="flex h-11 w-11 shrink-0 items-center justify-center -mr-2.5 text-[color:var(--v2-color-gris)] hover:text-[color:var(--v2-color-encre)]">
                      <Pencil size={15} strokeWidth={2} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Carte>

          <form onSubmit={ajouter} className="flex flex-wrap gap-2">
            <input
              value={titre} onChange={e => setTitre(e.target.value)} maxLength={TITRE_MAX} placeholder="Nouvelle tâche…" aria-label="Nouvelle tâche"
              className={`h-11 min-w-0 flex-[1_1_220px] rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-[14.5px] ${corps}`}
            />
            <select
              value={assigne} onChange={e => setAssigne(e.target.value as Assigne)} aria-label="Attribuer à"
              className={`h-11 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-[14.5px] ${corps}`}
            >
              {ASSIGNES.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <button type="submit" disabled={!titre.trim() || envoi} className={`h-11 rounded-[var(--v2-radius-pilule)] bg-[color:var(--v2-color-encre)] px-5 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-surface)] disabled:opacity-40`}>
              Ajouter
            </button>
          </form>
          {erreur && <p role="alert" className={`text-[13px] ${corps} text-[color:var(--v2-color-rouge)]`}>{erreur}</p>}
        </div>
      )}
    </Section>

    <Section titre={`Idées${idees.length ? ` · ${idees.length}` : ''}`}>
      {!ideesActives ? (
        <Carte className="px-4 py-4"><p className={`text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>Les idées ne sont pas encore activées en base.</p></Carte>
      ) : (
        <div className="space-y-3">
          <Carte>
            {idees.length === 0 ? (
              <p className={`px-4 py-4 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>Aucune idée pour l’instant. Note ici ce qui n’est pas encore une tâche.</p>
            ) : (
              <ul className="divide-y divide-[color:var(--v2-filet)]">
                {idees.map(i => (
                  <li key={i.id} className="px-4 py-3">
                    {edition?.genre === 'idee' && edition.id === i.id ? (
                      <form onSubmit={enregistrer} onKeyDown={echapper} className="flex flex-wrap gap-2">
                        <input
                          value={brouillon} onChange={e => setBrouillon(e.target.value)} maxLength={TITRE_MAX} aria-label="Texte de l’idée" autoFocus
                          className={`${champ} min-w-0 flex-[1_1_220px]`}
                        />
                        <button type="submit" disabled={!brouillon.trim() || enregistrement} className={boutonPlein}>Enregistrer</button>
                        <button type="button" onClick={() => setEdition(null)} className={boutonDiscret}>Annuler</button>
                      </form>
                    ) : (<>
                    <p className={`break-words text-[14.5px] leading-snug ${corps}`}>{i.titre}</p>
                    {transfert === i.id ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <select
                          value={cible} onChange={e => setCible(e.target.value as Assigne)} aria-label="Attribuer à"
                          className={`h-11 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-[14.5px] ${corps}`}
                        >
                          {ASSIGNES.map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                        <button type="button" onClick={() => transferer(i)} className={`h-11 rounded-[var(--v2-radius-pilule)] bg-[color:var(--v2-color-encre)] px-4 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-surface)]`}>Créer la tâche</button>
                        <button type="button" onClick={() => setTransfert(null)} className={`h-11 px-2 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>Annuler</button>
                      </div>
                    ) : (
                      <div className="mt-1 flex gap-1">
                        <button type="button" onClick={() => { setTransfert(i.id); setCible(ASSIGNES[0]); setEdition(null) }} className={`h-11 pr-3 text-[13.5px] ${corpsFort}`} style={{ color: 'var(--v2-color-accent)' }}>Passer en tâche</button>
                        <button type="button" onClick={() => modifierIdee(i)} aria-label={`Modifier l’idée : ${i.titre}`} className={`h-11 px-3 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>Modifier</button>
                        <button type="button" onClick={() => supprimerIdee(i)} aria-label={`Supprimer l’idée : ${i.titre}`} className={`h-11 px-3 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>Supprimer</button>
                      </div>
                    )}
                    </>)}
                  </li>
                ))}
              </ul>
            )}
          </Carte>

          <form onSubmit={ajouterIdee} className="flex flex-wrap gap-2">
            <input
              value={idee} onChange={e => setIdee(e.target.value)} maxLength={TITRE_MAX} placeholder="Nouvelle idée…" aria-label="Nouvelle idée"
              className={`h-11 min-w-0 flex-[1_1_220px] rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-[14.5px] ${corps}`}
            />
            <button type="submit" disabled={!idee.trim() || envoiIdee} className={`h-11 rounded-[var(--v2-radius-pilule)] bg-[color:var(--v2-color-encre)] px-5 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-surface)] disabled:opacity-40`}>
              Ajouter
            </button>
          </form>
          {erreurIdee && <p role="alert" className={`text-[13px] ${corps} text-[color:var(--v2-color-rouge)]`}>{erreurIdee}</p>}
        </div>
      )}
    </Section>
    </>
  )
}

/** Statut d'une tâche, une seule pastille qui bascule : « À faire · Ryan » ↔ « En cours · Ryan ».
 *  La zone touchable déborde de la pastille (44 px) sans changer la mise en page. */
function PuceEnCours({ tache, onBasculer }: { tache: Tache; onBasculer: () => void }) {
  const enCours = !!tache.en_cours_depuis
  return (
    <button
      type="button" onClick={onBasculer} aria-pressed={enCours} aria-label={`En cours : ${tache.titre}`}
      title={enCours ? 'Remettre à faire' : 'Marquer en cours'}
      className="group -my-2 shrink-0 rounded-[var(--v2-radius-pilule)] py-2"
    >
      <span
        className={`inline-flex h-7 items-center gap-2 rounded-[var(--v2-radius-pilule)] border pl-2.5 pr-3 text-[12.5px] leading-none ${corpsFort} transition-colors duration-150 motion-reduce:transition-none ${
          enCours
            ? 'border-transparent'
            : 'border-[color:var(--v2-filet)] text-[color:var(--v2-color-gris)] group-hover:border-[color:var(--v2-color-gris)] group-hover:text-[color:var(--v2-color-encre)]'
        }`}
        style={enCours ? { background: 'color-mix(in srgb, var(--v2-color-accent) 16%, transparent)', color: 'var(--v2-color-accent)' } : undefined}
      >
        <span
          aria-hidden
          className={`h-[7px] w-[7px] shrink-0 rounded-full transition-colors duration-150 motion-reduce:transition-none ${enCours ? '' : 'border-[1.5px] border-current'}`}
          style={enCours ? { background: 'var(--v2-color-accent)', boxShadow: '0 0 0 3px color-mix(in srgb, var(--v2-color-accent) 22%, transparent)' } : undefined}
        />
        <span>{enCours ? 'En cours' : 'À faire'}</span>
        <span aria-hidden className="opacity-60">·</span>
        <span>{tache.assigne_a}</span>
      </span>
    </button>
  )
}
