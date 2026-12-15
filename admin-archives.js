/* MALAGA : archives des annonces (admin) */
(function () {
  var JOURS = 7, ouverts = {}, derniereSig = null;
  function ms(a) { var d = a && a.dateCreation; if (!d) return 0; if (d.toMillis) return d.toMillis(); if (d.seconds) return d.seconds * 1000; var t = new Date(d).getTime(); return isNaN(t) ? 0 : t; }
  function permanent(a) {
    return /h[oô]tel|motel|auberge|r[ée]sidence/i.test(a.type || '') || !!a.nomEtablissement || !!a.residenceId
      || a.proprietaireCompteType === 'entreprise' || a.proprietaireCompteType === 'hotel';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function liste() {
    var data = (typeof annoncesData !== 'undefined' && annoncesData) ? annoncesData : [];
    var now = Date.now();
    return data.filter(function (a) { var t = ms(a); return t && !permanent(a) && (now - t) / 86400000 >= JOURS; });
  }
  function zone() {
    var z = document.getElementById('archivesAnnonces');
    if (z) return z;
    var p = document.getElementById('page-verification');
    if (!p) return null;
    z = document.createElement('div');
    z.id = 'archivesAnnonces';
    z.style.cssText = 'margin:16px 0;background:#fff;border:1px solid #ddd;border-radius:12px;padding:12px;';
    var h = p.querySelector('.page-header');
    if (h && h.nextSibling) p.insertBefore(z, h.nextSibling); else p.appendChild(z);
    z.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-act]');
      if (!b) return;
      var id = b.getAttribute('data-id');
      if (b.getAttribute('data-act') === 'rep' && typeof republierAnnonce === 'function') republierAnnonce(id);
      if (b.getAttribute('data-act') === 'sup' && typeof supprimerAnnonce === 'function') supprimerAnnonce(id);
    });
    z.addEventListener('toggle', function (ev) {
      var d = ev.target; if (d && d.getAttribute && d.getAttribute('data-type') != null) ouverts[d.getAttribute('data-type')] = d.open;
    }, true);
    return z;
  }
  function rendre() {
    var z = zone();
    if (!z || z.offsetParent === null) return;
    var l = liste();
    var sig = l.length + ':' + l.map(function (a) { return a.id; }).join(',');
    if (sig === derniereSig) return;
    derniereSig = sig;
    var groupes = {};
    l.forEach(function (a) { var t = String(a.type || '').trim() || 'Autres'; (groupes[t] = groupes[t] || []).push(a); });
    var noms = Object.keys(groupes).sort();
    var html = '<div style="font-weight:800;font-size:16px;margin-bottom:4px">🗄️ Annonces archivées (' + l.length + ')</div>'
      + '<div style="font-size:12px;color:#666;margin-bottom:10px">Plus de ' + JOURS + ' jours : retirées de la liste publique. Les hôtels, motels, résidences, auberges et agences ne sont jamais archivés.</div>';
    if (!l.length) html += '<div style="padding:12px;color:#666">Aucune annonce archivée.</div>';
    noms.forEach(function (n) {
      var items = groupes[n].sort(function (x, y) { return ms(y) - ms(x); });
      html += '<details data-type="' + esc(n) + '"' + (ouverts[n] ? ' open' : '') + ' style="border:1px solid #e5e5e5;border-radius:10px;margin-bottom:8px;padding:8px 10px">'
        + '<summary style="font-weight:700;cursor:pointer">' + esc(n) + ' (' + items.length + ')</summary>';
      items.forEach(function (a) {
        var j = Math.floor((Date.now() - ms(a)) / 86400000);
        var date = new Date(ms(a)).toLocaleDateString('fr-FR');
        html += '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;padding:8px 0;border-top:1px solid #f0f0f0">'
          + '<div style="min-width:0;flex:1 1 200px"><div style="font-weight:600;font-size:13px">' + esc(a.titre || a.title || 'Sans titre') + '</div>'
          + '<div style="font-size:11px;color:#777">' + esc(a.commune || a.ville || '') + ' · publiée le ' + date + ' (il y a ' + j + ' j)</div></div>'
          + '<div style="display:flex;gap:6px">'
          + '<button data-act="rep" data-id="' + esc(a.id) + '" style="background:#0A7A45;color:#fff;border:0;border-radius:8px;padding:8px 10px;font-weight:700;font-size:12px">🔄 Republier</button>'
          + '<button data-act="sup" data-id="' + esc(a.id) + '" style="background:#EF4444;color:#fff;border:0;border-radius:8px;padding:8px 10px;font-weight:700;font-size:12px">🗑️ Supprimer</button>'
          + '</div></div>';
      });
      html += '</details>';
    });
    z.innerHTML = html;
  }
  setInterval(rendre, 2000);
  document.addEventListener('DOMContentLoaded', function () { setTimeout(rendre, 500); });
})();
