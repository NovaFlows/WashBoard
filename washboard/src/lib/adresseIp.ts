// Adresses IP qu'un serveur ne doit jamais aller chercher pour le compte d'un laveur : boucle
// locale, réseaux privés, lien-local (métadonnées des hébergeurs), CGNAT, réservées, et leurs
// formes IPv6 (dont l'IPv4 « mappée » ::ffff:a.b.c.d). Le contrôle portait jusqu'ici sur le
// texte de l'adresse seulement (audit Claude Security, 2026-11-30, F17).

function ipv4Privee(ip: string): boolean {
  const p = ip.split('.').map(Number)
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true
  const [a, b, c] = p
  return a === 0 || a === 10 || a === 127
    || (a === 100 && b >= 64 && b <= 127)          // CGNAT
    || (a === 169 && b === 254)                     // lien-local, métadonnées
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 192 && b === 0 && (c === 0 || c === 2)) // le reste de 192.0 est public : WordPress.com y est (192.0.78.x)
    || (a === 198 && (b === 18 || b === 19))        // bancs de test
    || a >= 224                                     // multicast et réservées
}

/** Développe une adresse IPv6 en 8 groupes de 16 bits ; `null` si illisible. */
function groupesIpv6(ip: string): number[] | null {
  let s = ip.toLowerCase()
  // Fin en IPv4 (::ffff:1.2.3.4) : convertie en deux groupes.
  const v4 = s.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/)
  if (v4) {
    const p = v4[1].split('.').map(Number)
    s = s.slice(0, -v4[1].length) + ((p[0] << 8) | p[1]).toString(16) + ':' + ((p[2] << 8) | p[3]).toString(16)
  }
  const [gauche, droite] = s.split('::')
  const g = gauche ? gauche.split(':') : []
  const d = droite !== undefined && droite ? droite.split(':') : []
  const manquants = 8 - g.length - d.length
  if (s.includes('::') ? manquants < 1 : g.length !== 8) return null
  const tous = [...g, ...Array(s.includes('::') ? manquants : 0).fill('0'), ...d].map(x => parseInt(x, 16))
  return tous.length === 8 && tous.every(n => Number.isInteger(n) && n >= 0 && n <= 0xffff) ? tous : null
}

/** 4 ou 6 si le texte est une adresse IP, 0 sinon. Sans le module `net` : ce fichier sert aussi
 *  dans le navigateur (contrôle du formulaire de réglages). */
export function versionIp(texte: string): 0 | 4 | 6 {
  const t = texte.replace(/^\[|\]$/g, '').split('%')[0]
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(t)) return t.split('.').every(n => Number(n) <= 255) ? 4 : 0
  return t.includes(':') && /^[0-9a-f:.]+$/i.test(t) && groupesIpv6(t) ? 6 : 0
}

export function adresseIpPrivee(ip: string): boolean {
  const brute = ip.replace(/^\[|\]$/g, '').split('%')[0]
  const version = versionIp(brute)
  if (version === 4) return ipv4Privee(brute)
  if (version !== 6) return true
  const g = groupesIpv6(brute)
  if (!g) return true
  if (g.every(n => n === 0)) return true                                     // ::
  if (g.slice(0, 7).every(n => n === 0) && g[7] === 1) return true           // ::1
  // IPv4 mappée (::ffff:a.b.c.d) ou compatible (::a.b.c.d) : on juge l'IPv4.
  if (g.slice(0, 5).every(n => n === 0) && (g[5] === 0xffff || g[5] === 0)) {
    return ipv4Privee(`${g[6] >> 8}.${g[6] & 0xff}.${g[7] >> 8}.${g[7] & 0xff}`)
  }
  if (g[0] === 0x64 && g[1] === 0xff9b) return ipv4Privee(`${g[6] >> 8}.${g[6] & 0xff}.${g[7] >> 8}.${g[7] & 0xff}`) // NAT64
  if ((g[0] & 0xfe00) === 0xfc00) return true                                // fc00::/7 (ULA)
  if ((g[0] & 0xffc0) === 0xfe80) return true                                // fe80::/10 (lien-local)
  if ((g[0] & 0xff00) === 0xff00) return true                                // multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true                        // documentation
  return false
}
