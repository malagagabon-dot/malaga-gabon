/* ═══════════════════════════════════════════
   MALAGA — sw.js (Service Worker)
   Mise en cache basique des fichiers statiques pour permettre
   l'installation de la PWA et un fonctionnement minimal hors-ligne.
   Les données (annonces, etc.) restent toujours chargées en direct
   depuis Firestore quand une connexion est disponible : ce cache
   ne concerne QUE les fichiers de l'application elle-même.
═══════════════════════════════════════════ */

// Change ce numéro à chaque mise à jour importante du site pour forcer
// les navigateurs à recharger les fichiers en cache.
const CACHE_NAME = "malaga-cache-v1797951266";

const FICHIERS_A_METTRE_EN_CACHE = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./nav.js",
  "./i18n.js",
  "./auth.js",
  "./malaga-reference.js",
  "./grille-adaptive.js",
  "./guide.js",
  "./contact-signalement.js",
  "./firebase-config.js",
  "./manifest.json",
  "./img/logo.png",
  "./img/icon-192-v2.png",
  "./img/icon-512-v2.png",
  "./img/icon-night-192.png"
];

// Installation : on met en cache les fichiers essentiels
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(FICHIERS_A_METTRE_EN_CACHE))
  );
  self.skipWaiting();
});

// Activation : on supprime les anciens caches (versions précédentes)
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((noms) =>
      Promise.all(
        noms
          .filter((nom) => nom !== CACHE_NAME && nom !== "malaga-notif-settings")
          .map((nom) => caches.delete(nom))
      )
    )
  );
  self.clients.claim();
});

// Stratégie : "réseau d'abord, cache en secours"
// — Pour Firebase (Firestore/Auth) : on ne touche JAMAIS, ces requêtes
//   passent directement, sans passer par le service worker.
// — Pour le reste (fichiers du site) : on essaie le réseau en premier
//   pour avoir toujours la dernière version ; si hors-ligne, on sert
//   la version en cache.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = event.request.url;

  // Ne jamais intercepter les appels vers Firebase / Google APIs
  if (
    url.includes("firestore.googleapis.com") ||
    url.includes("firebaseapp.com") ||
    url.includes("googleapis.com") ||
    url.includes("gstatic.com")
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((reponse) => {
        // Met à jour le cache avec la réponse fraîche
        const copie = reponse.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copie));
        return reponse;
      })
      .catch(() => caches.match(event.request))
  );
});


// ══════ MALAGA notifications pro : push appli fermée, vibration par type, urgence, ne pas déranger ══════
var _MV = { like:[100,50,100,50,200], visite:[80,40,80,40,240], message:[120,60,120], alert:[300,100,300,100,300,100,500], 'default':[200,100,200] };
function _malagaType(t) {
  t = String(t || '').toLowerCase();
  if (/urgent|alerte/.test(t)) return 'alert';
  if (/like|aim/.test(t)) return 'like';
  if (/visite|rdv|rendez|serv/.test(t)) return 'visite';
  if (/message/.test(t)) return 'message';
  return 'default';
}
function _malagaShow(title, options, type) {
  return caches.open('malaga-notif-settings')
    .then(function (c) { return c.match(self.registration.scope + '__notif_settings__'); })
    .then(function (r) { return r ? r.json() : {}; })
    .catch(function () { return {}; })
    .then(function (s) {
      s = s || {};
      var urgent = (type === 'alert');
      options.vibrate = _MV[type] || _MV['default'];
      if (s.vibration === false) delete options.vibrate;
      if (urgent) options.requireInteraction = true;
      var d = s.dnd;
      if (d && d.on && !urgent) {
        var t = new Date(), n = t.getHours() * 60 + t.getMinutes();
        var f = function (h) { var p = String(h || '0:0').split(':'); return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0); };
        var a = f(d.from), b = f(d.to);
        if (a <= b ? (n >= a && n < b) : (n >= a || n < b)) { options.silent = true; delete options.vibrate; }
      }
      return self.registration.showNotification(title, options);
    });
}
self.addEventListener('push', function (event) {
  var p = {};
  try { p = event.data ? event.data.json() : {}; } catch (e) { p = { notification: { title: 'MALAGA', body: event.data ? event.data.text() : '' } }; }
  var n = p.notification || {}, d = p.data || {};
  var title = n.title || d.title || d.titre || p.title || 'MALAGA';
  var body = n.body || d.body || d.message || p.body || '';
  var url = d.url || d.link || (p.fcmOptions && p.fcmOptions.link) || './index.html';
  var type = _malagaType((d.type || d.tag || '') + ' ' + title + ' ' + body);
  var options = {
    body: body,
    icon: n.icon || d.icon || './img/icon-192-v2.png',
    badge: './img/icon-192-v2.png',
    tag: d.tag || ('malaga-' + type),
    renotify: true,
    data: { url: url },
    actions: [{ action: 'open', title: '👀 Voir' }, { action: 'dismiss', title: '✕ Ignorer' }]
  };
  event.waitUntil(_malagaShow(title, options, type));
});
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  if (event.action === 'dismiss') return;
  var url = new URL((event.notification.data && event.notification.data.url) || './index.html', self.registration.scope).href;
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if ('focus' in list[i]) { list[i].focus(); if ('navigate' in list[i]) list[i].navigate(url); return; }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});
self.addEventListener('message', function (event) {
  if (!event.data) return;
  if (event.data.type === 'SET_BADGE' && self.navigator && self.navigator.setAppBadge) {
    var c = parseInt(event.data.count, 10) || 0;
    if (c > 0) self.navigator.setAppBadge(c); else if (self.navigator.clearAppBadge) self.navigator.clearAppBadge();
  }
});
