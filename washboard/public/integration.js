/* Réservation WashBoard dans le site du laveur. À coller une fois, là où elle doit apparaître :
   <script src="https://www.washboard.fr/integration.js" data-laveur="votre-lien" async></script> */
(function () {
  var script = document.currentScript
  var laveur = script && script.getAttribute('data-laveur')
  if (!laveur) return
  var base = new URL(script.src).origin
  var url = new URL('/book/' + encodeURIComponent(laveur), base)
  url.searchParams.set('integre', '1')
  // La campagne qui a amené le visiteur sur le site du laveur suit jusqu'à la réservation.
  new URLSearchParams(location.search).forEach(function (valeur, cle) {
    if (/^utm_/.test(cle)) url.searchParams.set(cle, valeur)
  })

  var cadre = document.createElement('iframe')
  cadre.src = url.href
  cadre.title = script.getAttribute('data-titre') || 'Réservation en ligne'
  cadre.allow = 'geolocation'
  cadre.style.cssText = 'display:block;width:100%;height:760px;border:0;border-radius:16px'
  script.parentNode.insertBefore(cadre, script)

  window.addEventListener('message', function (e) {
    var m = e.data
    if (e.source !== cadre.contentWindow || !m || typeof m !== 'object') return
    if (m.type === 'washboard:hauteur' && m.hauteur > 0 && m.hauteur < 20000) cadre.style.height = Math.ceil(m.hauteur) + 'px'
    // Étape suivante : le visiteur est ramené dessus, en laissant la place d'un menu fixe.
    if (m.type === 'washboard:aller' && isFinite(m.y)) window.scrollTo({ top: Math.max(0, cadre.getBoundingClientRect().top + window.pageYOffset + m.y - 90), behavior: 'smooth' })
  })
})()
