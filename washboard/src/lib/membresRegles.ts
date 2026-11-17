// Constantes du multi-laveurs, SANS dépendance serveur : importables depuis un composant navigateur.
export const MOT_DE_PASSE_MIN = 8
export const NOM_MAX = 60

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Un identifiant qui n'a pas la forme d'un UUID ne peut correspondre à rien : 404 plutôt qu'une erreur de base (500). */
export const estUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)
