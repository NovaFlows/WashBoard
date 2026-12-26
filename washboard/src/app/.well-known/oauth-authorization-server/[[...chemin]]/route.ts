import { baseSite } from '@/lib/ia/regles'
import { PORTEE } from '@/lib/ia/connexions'

// Adresses du parcours d'autorisation (RFC 8414), lues par l'assistant avant d'envoyer le laveur chez nous.
export function GET() {
  const base = baseSite()
  return Response.json({
    issuer: base, authorization_endpoint: `${base}/connecter-ia`, token_endpoint: `${base}/api/ia/jeton`, registration_endpoint: `${base}/api/ia/inscription`,
    response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'], scopes_supported: [PORTEE], authorization_response_iss_parameter_supported: true,
  })
}
