/* Réservation WashBoard dans le site du laveur. Une ligne, collée une fois, n'importe où dans le site :
   <script src="https://www.washboard.fr/integration.js" data-laveur="votre-lien" async></script>
   Tous les boutons qui mènent à sa page WashBoard, ou à #reserver, ouvrent alors la réservation comme une page de son site,
   avec sa propre adresse à partager : https://son-site.fr/#reserver
   Avec data-ici, elle s'affiche plutôt à l'endroit de la ligne (outils qui enferment le code collé dans un cadre, comme Wix).
   Prestation déjà cochée, par son nom ou son identifiant : <a href="#reserver" data-prestation="nettoyage-canape">, ou dans un lien
   partagé https://son-site.fr/?prestation=nettoyage-canape#reserver, ou data-prestation sur la ligne elle-même.
   Réservation enregistrée : window.addEventListener('washboard:reservation', function (e) { e.detail }) reçoit
   { id, prestation, debut, montant }. Jamais les coordonnées du client. */
(function () {
  var script = document.currentScript
  var laveur = script && script.getAttribute('data-laveur')
  if (!laveur || (window.__washboard && !script.hasAttribute('data-ici'))) return
  var base = new URL(script.src).origin

  var prestationDuLien = null

  function creerCadre(mode) {
    var url = new URL('/book/' + encodeURIComponent(laveur), base)
    url.searchParams.set('integre', mode)
    // La campagne qui a amené le visiteur sur le site du laveur suit jusqu'à la réservation.
    new URLSearchParams(location.search).forEach(function (valeur, cle) {
      if (/^utm_/.test(cle)) url.searchParams.set(cle, valeur)
    })
    var prestation = prestationDuLien || new URLSearchParams(location.search).get('prestation') || script.getAttribute('data-prestation')
    if (prestation) url.searchParams.set('prestation', prestation)
    var cadre = document.createElement('iframe')
    cadre.src = url.href
    cadre.title = { en: 'Online booking', es: 'Reserva en línea', de: 'Online buchen' }[langue] || 'Réservation en ligne'
    cadre.allow = 'geolocation'
    return cadre
  }
  function annoncerReservation(cadre, e) {
    var m = e.data
    if (!cadre || e.source !== cadre.contentWindow || !m || m.type !== 'washboard:reservation') return
    window.dispatchEvent(new CustomEvent('washboard:reservation', { detail: m.reservation }))
  }
  var langue = (document.documentElement.lang || 'fr').slice(0, 2).toLowerCase()

  if (script.hasAttribute('data-ici')) {
    var ici = creerCadre('1')
    ici.style.cssText = 'display:block;width:100%;height:760px;border:0;border-radius:16px'
    script.parentNode.insertBefore(ici, script)
    window.addEventListener('message', function (e) {
      annoncerReservation(ici, e)
      var m = e.data
      if (e.source !== ici.contentWindow || !m || typeof m !== 'object') return
      if (m.type === 'washboard:hauteur' && m.hauteur > 0 && m.hauteur < 20000) ici.style.height = Math.ceil(m.hauteur) + 'px'
      // Étape suivante : le visiteur est ramené dessus, en laissant la place d'un menu fixe.
      if (m.type === 'washboard:aller' && isFinite(m.y)) window.scrollTo({ top: Math.max(0, ici.getBoundingClientRect().top + window.pageYOffset + m.y - 90), behavior: 'smooth' })
    })
    return
  }

  window.__washboard = true
  var ANCRE = '#reserver'
  var page = null
  var ouverteIci = false
  var defilement = ''
  var retourVers = null

  // La barre du haut reprend le fond, l'écriture et le nom du site : on ne le quitte pas.
  function couleurDeFond() {
    var vues = [document.body, document.documentElement]
    for (var i = 0; i < vues.length; i++) {
      var c = getComputedStyle(vues[i]).backgroundColor
      if (c && c !== 'transparent' && !/, 0\)$/.test(c)) return c
    }
    return '#fff'
  }
  function nomDuSite() {
    var og = document.querySelector('meta[property="og:site_name"]')
    return script.getAttribute('data-nom') || (og && og.content) || location.hostname.replace(/^www\./, '')
  }

  function ouvrir() {
    if (page) return
    var style = getComputedStyle(document.body)
    page = document.createElement('div')
    page.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;margin:0;background:' + couleurDeFond() + ';color:' + style.color + ';font-family:' + style.fontFamily.replace(/"/g, "'")
    var barre = document.createElement('div')
    barre.style.cssText = 'flex:none;display:flex;align-items:center;gap:12px;min-height:56px;padding:env(safe-area-inset-top,0px) 16px 0;border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent)'
    var retour = document.createElement('button')
    retour.type = 'button'
    retour.textContent = '← ' + ({ en: 'Back', es: 'Volver', de: 'Zurück' }[langue] || 'Retour')
    retour.style.cssText = 'all:unset;box-sizing:border-box;cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:16px;color:inherit'
    retour.onfocus = function () { if (retour.matches(':focus-visible')) retour.style.outline = '2px solid currentColor' }
    retour.onblur = function () { retour.style.outline = '' }
    retour.onclick = fermer
    var nom = document.createElement('strong')
    nom.textContent = nomDuSite()
    nom.style.cssText = 'margin-left:auto;font-size:17px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'
    var cadre = creerCadre('plein')
    cadre.style.cssText = 'flex:1;width:100%;min-height:0;border:0;display:block'
    barre.append(retour, nom)
    page.append(barre, cadre)
    defilement = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    retourVers = document.activeElement
    document.body.appendChild(page)
    retour.focus({ preventScroll: true })
  }
  function retirer() {
    if (!page) return
    page.remove()
    page = null
    document.documentElement.style.overflow = defilement
    if (retourVers && retourVers.focus) retourVers.focus({ preventScroll: true })
  }
  function fermer() {
    // Arrivé par un bouton du site : même effet que « précédent ». Arrivé directement par le lien partagé : on reste sur le site.
    if (ouverteIci) history.back()
    // Le cadre a pu changer de page (abonnement) : « précédent » n'aurait alors reculé que dedans.
    setTimeout(function () {
      if (!page) return
      history.replaceState(null, '', location.pathname + location.search)
      suivreAdresse()
    }, ouverteIci ? 250 : 0)
  }
  function suivreAdresse() {
    if (location.hash === ANCRE) ouvrir()
    else { ouverteIci = false; retirer() }
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    var lien = e.target.closest && e.target.closest('a[href]')
    if (!lien) return
    var u
    try { u = new URL(lien.href, location.href) } catch (_) { return }
    var versWashboard = /(^|\.)washboard\.fr$/.test(u.hostname) && u.pathname.replace(/\/$/, '').toLowerCase() === '/book/' + laveur.toLowerCase()
    var versAncre = u.hash === ANCRE && u.origin === location.origin && u.pathname === location.pathname
    if (!versWashboard && !versAncre) return
    e.preventDefault()
    e.stopPropagation()
    if (page) return
    prestationDuLien = lien.getAttribute('data-prestation') || u.searchParams.get('prestation')
    history.pushState(null, '', ANCRE)
    ouverteIci = true
    ouvrir()
  }, true)
  window.addEventListener('message', function (e) { annoncerReservation(page && page.querySelector('iframe'), e) })
  window.addEventListener('popstate', suivreAdresse)
  window.addEventListener('hashchange', suivreAdresse)
  suivreAdresse()
})()
