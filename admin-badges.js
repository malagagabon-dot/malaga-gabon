/* admin-badges.js v1 — décomptes des pastilles du menu admin (lecture seule) */
(function () {
  'use strict';
  function set(id, n) {
    var el = document.getElementById(id);
    if (el) el.textContent = String(n || 0);
  }
  function arr(name) {
    try { var v = (0, eval)(name); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function call(name) {
    try { var f = (0, eval)(name); if (typeof f === 'function') f(); } catch (e) {}
  }
  var started = false, connDone = false;
  function tick() {
    if (!window.dbAdmin) return;
    if (!started) {
      started = true;
      call('demarrerEcouteMessages');
      call('demarrerEcouteNotificationsGlobales');
    }
    var msgs = arr('messagesData');
    set('badgeMessages', msgs.filter(function (m) { return !m.lu; }).length);
    set('badgeNotifs', arr('notificationsGlobalesData').length);
    var likes = arr('likesData'), ids = {}, k;
    likes.forEach(function (l) { k = l.annonceId || l.bienId || l.annonce || l.targetId; if (k) ids[k] = 1; });
    var nb = Object.keys(ids).length;
    set('badgeClassement', nb || likes.length);
    if (!connDone) {
      connDone = true;
      try { call('loadConnexions'); } catch (e) {}
    }
    var r = document.getElementById('connexionsResume'), m2 = r && /(\d+)\s+connexion/.exec(r.textContent || '');
    if (m2) set('badgeConnexions', +m2[1]);
  }
  setInterval(tick, 3000);
  setTimeout(tick, 1500);
})();
