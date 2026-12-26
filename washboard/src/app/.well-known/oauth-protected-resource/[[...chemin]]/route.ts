import { adresseMcp, baseSite } from '@/lib/ia/regles'
import { PORTEE } from '@/lib/ia/connexions'

// Dit à Claude, ChatGPT et Gemini où demander l'autorisation du laveur (RFC 9728).
export function GET() {
  return Response.json({ resource: adresseMcp(), authorization_servers: [baseSite()], scopes_supported: [PORTEE], bearer_methods_supported: ['header'], resource_name: 'WashBoard' })
}
