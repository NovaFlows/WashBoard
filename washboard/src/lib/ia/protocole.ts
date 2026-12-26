// Protocole MCP (celui de Claude, ChatGPT et Gemini), en « Streamable HTTP » sans session : une question, une réponse JSON.
// Deux générations à servir : 2025 (`initialize`) et 2026-07-28 (`server/discover`, version portée par chaque requête).

export const VERSIONS_2025 = ['2025-11-25', '2025-06-18', '2025-03-26'] as const
export const VERSION_2026 = '2026-07-28'
const CLE = 'io.modelcontextprotocol/'

export type ResultatOutil = { content: { type: 'text'; text: string }[]; isError?: boolean }
export type OutilDecrit = { name: string; title: string; description: string; inputSchema: object; annotations: object }
export type Serveur = {
  nom: string; version: string; consignes: string
  outils: OutilDecrit[]
  appeler: (nom: string, args: unknown) => Promise<ResultatOutil | null>
}
export type ReponseMcp = { statut: number; corps: object | null }

const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const idValide = (v: unknown): v is string | number => typeof v === 'string' || typeof v === 'number'

export async function traiterMessage(message: unknown, serveur: Serveur): Promise<ReponseMcp> {
  if (!objet(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return { statut: 400, corps: { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } } }
  }
  if (!('id' in message)) return { statut: 202, corps: null }
  if (!idValide(message.id)) return { statut: 400, corps: { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } } }

  const id = message.id
  const params = objet(message.params) ? message.params : {}
  const meta = objet(params._meta) ? params._meta : {}
  const demandee = meta[`${CLE}protocolVersion`]
  const moderne = demandee !== undefined || message.method === 'server/discover'
  const erreur = (code: number, texte: string, data?: object, statut = 200): ReponseMcp =>
    ({ statut, corps: { jsonrpc: '2.0', id, error: { code, message: texte, ...(data ? { data } : {}) } } })
  const infos = { name: serveur.nom, version: serveur.version }
  const ok = (resultat: object, cache = false): ReponseMcp => ({
    statut: 200,
    corps: {
      jsonrpc: '2.0', id,
      result: moderne ? { resultType: 'complete', ...resultat, ...(cache ? { ttlMs: 300_000, cacheScope: 'private' } : {}), _meta: { [`${CLE}serverInfo`]: infos } } : resultat,
    },
  })
  if (demandee !== undefined && demandee !== VERSION_2026) {
    return erreur(-32022, 'Unsupported protocol version', { supported: [VERSION_2026], requested: demandee }, 400)
  }

  switch (message.method) {
    case 'initialize': {
      const voulue = params.protocolVersion
      return ok({
        protocolVersion: (VERSIONS_2025 as readonly unknown[]).includes(voulue) ? voulue : VERSIONS_2025[0],
        capabilities: { tools: {} }, serverInfo: infos, instructions: serveur.consignes,
      })
    }
    case 'server/discover':
      return ok({ supportedVersions: [VERSION_2026], capabilities: { tools: {} }, instructions: serveur.consignes }, true)
    case 'ping': return ok({})
    case 'tools/list': return ok({ tools: serveur.outils }, true)
    case 'tools/call': {
      if (typeof params.name !== 'string') return erreur(-32602, 'Invalid params')
      const r = await serveur.appeler(params.name, params.arguments ?? {})
      return r ? ok(r) : erreur(-32602, `Unknown tool: ${params.name.slice(0, 80)}`)
    }
    default: return erreur(-32601, 'Method not found')
  }
}
