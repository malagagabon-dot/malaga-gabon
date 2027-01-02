/* ============================================================
   MALAGA — Répartition et nettoyage des annonces (panneau admin)
   - Compte les annonces par ORIGINE (démo, OpenStreetMap, import…,
     propriétaires réels, origine inconnue).
   - Permet de supprimer un groupe à la fois, après aperçu.
   - Les annonces publiées par de vrais propriétaires sont protégées
     (aucun bouton de suppression sur ce groupe).
   - Masque les boutons de génération de démos.
   Script classique : à charger APRÈS admin.js. Utilise window.dbAdmin.
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 1. Classement (fonction pure) ---------- */
  function groupeDe(a) {
    if (a.demo === true) return { id: 'demo', label: '🧪 Fausses annonces (démos)', supprimable: true };
    if (a.source === 'osm') return { id: 'osm', label: '🗺️ Importées depuis OpenStreetMap', supprimable: true };
    if (a.source === 'zoomhebdo') return { id: 'zoomhebdo', label: '📰 Import Zoom Hebdo (test)', supprimable: true };
    if (a.source) return { id: 'src:' + a.source, label: '📥 Importées — source « ' + a.source + ' »', supprimable: true };
    if (a.proprietaireId) return { id: 'proprietaires', label: '✅ Publiées par de vrais propriétaires', supprimable: false };
    return { id: 'inconnue', label: '❓ Origine inconnue (ni propriétaire, ni source)', supprimable: true };
  }

  function regrouper(liste) {
    const groupes = new Map();
    liste.forEach((a) => {
      const g = groupeDe(a);
      if (!groupes.has(g.id)) groupes.set(g.id, { ...g, items: [] });
      groupes.get(g.id).items.push(a);
    });
    // protégé en dernier, le reste par taille décroissante
    return [...groupes.values()].sort((x, y) =>
      (x.supprimable === y.supprimable ? y.items.length - x.items.length : x.supprimable ? -1 : 1));
  }

  if (typeof module !== 'undefined') module.exports = { groupeDe, regrouper };
  if (typeof document === 'undefined') return;

  /* ---------- 2. Interface ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const CSS = `
  #nettoyageCard{background:var(--card,#fff);border:1px solid rgba(0,158,96,.35);border-radius:16px;padding:14px;margin:12px 0;box-sizing:border-box}
  #nettoyageCard h3{margin:0 0 4px;color:#009E60;font-size:18px}
  #nettoyageCard .nt-sub{font-size:13px;opacity:.8;margin-bottom:10px}
  #nettoyageCard .nt-btn{display:block;width:100%;box-sizing:border-box;padding:12px;border:0;border-radius:12px;background:#009E60;color:#fff;font:700 15px inherit;font-family:inherit;cursor:pointer}
  #nettoyageCard .nt-btn[disabled]{opacity:.5}
  #nettoyageCard .nt-row{border-top:1px solid rgba(0,158,96,.2);padding:10px 0}
  #nettoyageCard .nt-head{display:flex;justify-content:space-between;gap:8px;align-items:center;font-weight:700}
  #nettoyageCard .nt-n{background:#009E60;color:#fff;border-radius:999px;padding:2px 10px;font-size:14px}
  #nettoyageCard .nt-act{display:flex;gap:8px;margin-top:8px}
  #nettoyageCard .nt-act button{flex:1;padding:9px;border-radius:10px;font:600 13px inherit;font-family:inherit;cursor:pointer;background:transparent;border:1px solid #009E60;color:#009E60}
  #nettoyageCard .nt-act .nt-del{border-color:#d93025;color:#d93025}
  #nettoyageCard .nt-liste{font-size:12.5px;margin-top:8px;opacity:.9}
  #nettoyageCard .nt-liste div{padding:2px 0}
  #nettoyageCard .nt-keep{font-size:12.5px;margin-top:6px;opacity:.8}
  #nettoyageCard .nt-msg{margin-top:8px;font-size:13.5px}`;

  let derniers = [];

  const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  /* ---------- Doublons : on juge sur tous les éléments ---------- */
  const COMMUNES = ['akanda', 'owendo', 'ntoum'];
  const VIDES = new Set('libreville estuaire gabon komo mondah arrondissement quartier rue avenue boulevard voie impasse route rond point de du des d la le les l er eme 1er 2eme 3eme'.split(' '));
  const nomDe = (a) => { const n = norm(String(a.titre || '').replace(/à compléter/i, '')); return n === 'annonce facebook' ? '' : n; };
  const telDe = (a) => { const t = String(a.whatsapp || a.proprietaireTel || a.telephone || a.tel || '').replace(/\D/g, '').slice(-8); return t.length === 8 ? t : ''; };
  const liensDe = (a) => [a.lienFacebook, a.origineUrl].filter((l) => /\/\d+-[^/]+\.html|\/(share|posts|videos)\/|fbid=/.test(l || ''))
    .map((l) => String(l).replace(/[?&](mibextid|rdid|share_url)=[^&]*/g, '').replace(/\/$/, ''));
  function lieuDe(a) {
    const nom = nomDe(a);
    const mots = String(a.quartier || '').split(',').map(norm).filter((s) => s && s !== nom).join(' ').split(' ')
      .filter((m) => m && !VIDES.has(m) && !/^\d+$/.test(m));
    return { communes: mots.filter((m) => COMMUNES.includes(m)), precis: mots.filter((m) => !COMMUNES.includes(m)) };
  }
  const differe = (x, y) => Boolean(x && y && x !== y);
  const commun = (x, y) => x.some((v) => y.includes(v));
  function estDoublon(a, b) {
    if (differe(Number(a.prix) || 0, Number(b.prix) || 0) || differe(a.type, b.type) || differe(a.numeroBien, b.numeroBien)) return false;
    if (differe(telDe(a), telDe(b))) return false;
    const la = lieuDe(a), lb = lieuDe(b);
    if (la.communes.length && lb.communes.length && !commun(la.communes, lb.communes)) return false;
    const flou = !la.precis.length || !lb.precis.length;
    if (!flou && !commun(la.precis, lb.precis)) return false;
    if (commun(liensDe(a), liensDe(b))) return true;
    if (nomDe(a) && nomDe(a) === nomDe(b)) return true;
    // noms différents : même numéro, même prix et même lieu obligatoires
    return Boolean(telDe(a) && telDe(a) === telDe(b) && Number(a.prix) && Number(a.prix) === Number(b.prix) && !flou);
  }
  // chaque membre doit être compatible avec TOUS les autres
  function groupesDoublons(liste) {
    const groupes = [];
    const poids = (a) => lieuDe(a).precis.length + (telDe(a) ? 100 : 0);
    [...liste].sort((x, y) => poids(y) - poids(x)).forEach((a) => {
      const g = groupes.find((m) => m.every((b) => estDoublon(a, b)));
      if (g) g.push(a); else groupes.push([a]);
    });
    return groupes.filter((g) => g.length > 1);
  }
  // encadre ce qui est identique chez un autre membre du groupe
  function ligne(a, g, k, date) {
    const autres = g.filter((b) => b !== a);
    const cadre = (txt, pareil) => pareil ? '<span style="display:inline-block;border:2px solid #f59e0b;border-radius:6px;padding:0 4px;margin:1px">' + esc(txt) + '</span>' : esc(txt);
    const morceaux = (t, sep) => String(t || '').split(sep).map((s) => s.trim()).filter(Boolean);
    const utile = (s) => norm(s).split(' ').some((m) => !VIDES.has(m));
    const parties = (champ, sep, joint) => morceaux(a[champ], sep).map((s) => cadre(s, utile(s) && autres.some((b) => morceaux(b[champ], sep).map(norm).includes(norm(s))))).join(joint);
    const tel = telDe(a), prix = Number(a.prix) || 0;
    const desc = /^Établissement importé/.test(a.description || '') ? '' : parties('description', /(?<=[.!?])\s+|\n+/, ' ');
    return '<label style="display:block;padding:8px 0;font-size:13px;text-align:left"><input type="checkbox" class="nt-dbl" data-k="' + k + '"> ' +
      cadre(a.titre || a.id, autres.some((b) => nomDe(a) && nomDe(a) === nomDe(b))) +
      '<br>📍 ' + (parties('quartier', ',', ', ') || 'lieu non renseigné') +
      '<br>📞 ' + (tel ? cadre(tel, autres.some((b) => telDe(b) === tel)) : 'pas de numéro') +
      (prix ? '<br>💰 ' + cadre(prix.toLocaleString('fr-FR') + ' FCFA', autres.some((b) => Number(b.prix) === prix)) : '') +
      (desc ? '<br>📝 ' + desc : '') +
      '<br>🏷️ ' + (a.type ? esc(a.type) : 'type non renseigné') +
      (manques(a).length ? '<br><span style="color:#d93025">⚠️ Manque : ' + manques(a).join(', ') + '</span>' : '') +
      '<br>' + date + (a.masquee ? ' (déjà masquée)' : '') +
      ' <a href="index.html?annonce=' + encodeURIComponent(a.id) + '" target="_blank">Voir</a></label>';
  }

  const manques = (a) => [!a.type && 'type de logement', !telDe(a) && 'numéro', !Number(a.prix) && 'prix', !lieuDe(a).precis.length && 'lieu précis'].filter(Boolean);
  const sur = (g) => g.every((a) => a.type && lieuDe(a).precis.length);
  const quand = (a) => a.dateCreation && a.dateCreation.toMillis ? a.dateCreation.toMillis() : 0;
  const score = (a) => (a.masquee ? -100 : 0) + (telDe(a) ? 8 : 0) + (a.type ? 4 : 0) + Math.min(lieuDe(a).precis.length, 3) + (Number(a.prix) ? 2 : 0);
  const meilleur = (g) => [...g].sort((x, y) => score(y) - score(x) || quand(y) - quand(x))[0];
  function anomalies(liste) {
    const n = (m) => liste.filter((a) => manques(a).includes(m)).length;
    const sansType = liste.filter((a) => !a.type);
    return '<div class="nt-msg">⚠️ Sur ' + liste.length + ' annonces : ' + ['type de logement', 'numéro', 'prix', 'lieu précis'].map((m) => n(m) + ' sans ' + m).join(', ') + '.</div>' +
      (sansType.length ? '<details class="nt-liste"><summary>Voir les annonces sans type (' + sansType.length + ')</summary>' +
        sansType.map((a) => '<div>' + esc(a.titre || a.id) + ' <a href="index.html?annonce=' + encodeURIComponent(a.id) + '" target="_blank">Voir</a></div>').join('') + '</details>' : '');
  }

  async function chercherDoublons() {
    const out = document.getElementById('ntOut');
    out.innerHTML = '<div class="nt-msg">⏳ Recherche des doublons…</div>';
    try {
      const snap = await window.dbAdmin.collection('annonces').get();
      const liste = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const groupes = groupesDoublons(liste);
      if (!groupes.length) { out.innerHTML = '<div class="nt-msg">✅ Aucun doublon probable sur ' + liste.length + ' annonces.</div>'; return; }
      const plats = [], auto = [];
      const date = (a) => a.dateCreation && a.dateCreation.toDate ? a.dateCreation.toDate().toLocaleDateString('fr-FR') : 'date inconnue';
      out.innerHTML = '<div class="nt-msg"><b>' + groupes.length + '</b> groupe(s) de doublons possibles. Vérifiez avant de cocher et gardez-en un par groupe.</div>' + anomalies(liste) +
        '<label style="display:block;padding:10px 0;font-weight:700"><input type="checkbox" id="ntTousDbl"> Sélectionner tous les doublons sûrs (<span id="ntNb">0</span>)</label>' +
        '<div class="nt-act"><button type="button" id="ntMasquerHaut">🙈 Masquer la sélection</button><button type="button" class="nt-del" id="ntEffacerHaut">🗑️ Supprimer la sélection</button></div>' +
        groupes.map((g, n) => '<div class="nt-row"><div class="nt-head"><span>Groupe ' + (n + 1) + (sur(g) ? ' · sûr' : ' · ⚠️ à vérifier') + '</span><span class="nt-n">' + g.length + '</span></div>' +
          g.map((a) => { plats.push(a); if (sur(g) && a !== meilleur(g)) auto.push(plats.length - 1); return ligne(a, g, plats.length - 1, date(a)); }).join('') + '</div>').join('') +
        '<div class="nt-act"><button type="button" id="ntMasquer">🙈 Masquer la sélection</button><button type="button" class="nt-del" id="ntEffacer">🗑️ Supprimer la sélection</button></div>';
      const agir = async (effacer) => {
        const sel = Array.from(out.querySelectorAll('.nt-dbl:checked')).map((c) => plats[+c.dataset.k]);
        if (!sel.length) { alert('Cochez au moins une annonce.'); return; }
        if (!confirm((effacer ? 'Supprimer DÉFINITIVEMENT ' : 'Masquer du site public ') + sel.length + ' annonce(s) ?')) return;
        try {
          for (let i = 0; i < sel.length; i += 200) {
            const lot = window.dbAdmin.batch();
            sel.slice(i, i + 200).forEach((a) => {
              const ref = window.dbAdmin.collection('annonces').doc(a.id);
              if (effacer) lot.delete(ref); else lot.update(ref, { masquee: true });
              lot.set(window.dbAdmin.collection('journalModeration').doc(), { annonceId: a.id, titre: a.titre || '', action: effacer ? 'supprimée (doublon)' : 'masquée (doublon)', role: 'admin', date: new Date() });
            });
            await lot.commit();
          }
          alert(sel.length + ' annonce(s) traitée(s).');
          chercherDoublons();
        } catch (e) { console.error(e); alert('Erreur : ' + e.message); }
      };
      out.querySelector('#ntMasquer').onclick = () => agir(false);
      out.querySelector('#ntEffacer').onclick = () => agir(true);
      out.querySelector('#ntMasquerHaut').onclick = () => agir(false);
      out.querySelector('#ntEffacerHaut').onclick = () => agir(true);
      out.querySelector('#ntNb').textContent = auto.length;
      out.querySelector('#ntTousDbl').onchange = (e) => {
        out.querySelectorAll('.nt-dbl').forEach((c) => { if (auto.includes(+c.dataset.k)) c.checked = e.target.checked; });
      };
    } catch (e) { console.error(e); out.innerHTML = '<div class="nt-msg">❌ ' + esc(e.message) + '</div>'; }
  }

  function monter() {
    if (document.getElementById('nettoyageCard')) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

    // 3 boutons de génération de démos masqués (la suppression passe par ce panneau)
    document.querySelectorAll(
      '[onclick*="supprimerAnnoncesDemo"],[onclick*="semerAnnoncesDemo"],[onclick*="semerAnnoncesHotelsDemo"]'
    ).forEach((b) => { b.style.display = 'none'; });

    const card = document.createElement('div');
    card.id = 'nettoyageCard';
    card.innerHTML = `<h3>🧹 Répartition des annonces</h3>
      <div class="nt-sub">Vois d'où viennent tes annonces et supprime uniquement les groupes que tu ne reconnais pas.</div>
      <button class="nt-btn" id="ntAnalyser" type="button">🔍 Analyser mes annonces</button>
      <div id="ntOut"></div>`;
    const osm = document.querySelector('[onclick*="ouvrirModalImportOSM"]');
    const pub = osm && osm.parentNode.querySelector('[onclick*="publier"]');
    if (pub) pub.parentNode.insertBefore(card, pub.nextSibling);
    else document.body.appendChild(card);
    card.querySelector('#ntAnalyser').addEventListener('click', analyser);
    const dbl = document.createElement('button');
    dbl.type = 'button'; dbl.className = 'nt-btn'; dbl.style.marginTop = '8px'; dbl.textContent = '🔁 Chercher les doublons';
    dbl.onclick = chercherDoublons;
    card.querySelector('#ntAnalyser').after(dbl);
  }

  async function analyser() {
    const out = document.getElementById('ntOut');
    const btn = document.getElementById('ntAnalyser');
    if (!window.dbAdmin) { out.innerHTML = '<div class="nt-msg">❌ Base non prête, recharge la page.</div>'; return; }
    btn.disabled = true; out.innerHTML = '<div class="nt-msg">⏳ Lecture des annonces…</div>';
    try {
      const snap = await window.dbAdmin.collection('annonces').get();
      derniers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      afficher();
    } catch (e) {
      console.error(e);
      out.innerHTML = '<div class="nt-msg">❌ ' + esc(e.message) + '</div>';
    }
    btn.disabled = false;
  }

  function afficher() {
    const out = document.getElementById('ntOut');
    const groupes = regrouper(derniers);
    out.innerHTML = `<div class="nt-msg"><b>${derniers.length}</b> annonce(s) au total.</div>` +
      groupes.map((g, i) => `<div class="nt-row" data-i="${i}">
        <div class="nt-head"><span>${esc(g.label)}</span><span class="nt-n">${g.items.length}</span></div>
        <div class="nt-act">
          <button type="button" class="nt-voir">👁️ Voir</button>
          ${g.supprimable ? '<button type="button" class="nt-del">🗑️ Supprimer ce groupe</button>' : ''}
        </div>
        ${g.supprimable ? '' : '<div class="nt-keep">Groupe protégé : pas de suppression en bloc. Ouvre « Voir » pour choisir les annonces à supprimer.</div>'}
        <div class="nt-liste" hidden></div></div>`).join('');
    out.querySelectorAll('.nt-row').forEach((row) => {
      const g = groupes[+row.dataset.i];
      row.querySelector('.nt-voir').onclick = () => {
        const box = row.querySelector('.nt-liste');
        box.hidden = !box.hidden;
        if (!box.hidden) voirSelection(g, box);
      };
      const del = row.querySelector('.nt-del');
      if (del) del.onclick = () => supprimer(g);
    });
  }

  function voirSelection(g, box) {
    const st = 'display:block;padding:6px 0;text-align:left;';
    box.innerHTML = '<label style="' + st + '"><input type="checkbox" class="nt-tout"> <b>Tout sélectionner</b></label>' +
      g.items.map((a, k) => '<label style="' + st + '"><input type="checkbox" class="nt-ck" data-k="' + k + '"> ' +
        esc(a.titre || a.proprietaireNom || a.id) + (a.quartier ? ' — ' + esc(a.quartier) : '') +
        (a.prix ? ' — ' + Number(a.prix).toLocaleString('fr-FR') + ' FCFA' : '') + '</label>').join('') +
      '<button type="button" class="nt-del nt-delsel" disabled style="margin-top:8px">🗑️ Supprimer la sélection (0)</button>';
    const cks = Array.from(box.querySelectorAll('.nt-ck'));
    const tout = box.querySelector('.nt-tout');
    const bt = box.querySelector('.nt-delsel');
    const maj = () => {
      const n = cks.filter((c) => c.checked).length;
      bt.disabled = !n; bt.textContent = '🗑️ Supprimer la sélection (' + n + ')';
      tout.checked = n === cks.length;
    };
    tout.onchange = () => { cks.forEach((c) => { c.checked = tout.checked; }); maj(); };
    cks.forEach((c) => { c.onchange = maj; });
    bt.onclick = () => supprimerSelection(g, cks.filter((c) => c.checked).map((c) => g.items[+c.dataset.k]));
  }

  async function supprimerSelection(g, sel) {
    if (!sel.length) return;
    const exemples = sel.slice(0, 5).map((a) => '• ' + (a.titre || a.proprietaireNom || a.id)).join('\n');
    if (!confirm('Supprimer définitivement ' + sel.length + ' annonce(s) ?\n\n' +
      exemples + (sel.length > 5 ? '\n…' : '') + '\n\nCette action est irréversible.')) return;
    if (sel.length === g.items.length) {
      const rep = prompt('Tu vas supprimer TOUTES les annonces de ce groupe (' + sel.length + '). Tape SUPPRIMER pour confirmer.');
      if (rep !== 'SUPPRIMER') return;
    }
    const out = document.getElementById('ntOut');
    out.insertAdjacentHTML('afterbegin', '<div class="nt-msg">⏳ Suppression…</div>');
    try {
      for (let i = 0; i < sel.length; i += 400) {
        const batch = window.dbAdmin.batch();
        sel.slice(i, i + 400).forEach((a) => batch.delete(window.dbAdmin.collection('annonces').doc(a.id)));
        await batch.commit();
      }
      await analyser();
      document.getElementById('ntOut').insertAdjacentHTML('afterbegin',
        '<div class="nt-msg">✅ ' + sel.length + ' annonce(s) supprimée(s).</div>');
    } catch (e) {
      console.error(e);
      out.insertAdjacentHTML('afterbegin', '<div class="nt-msg">❌ ' + esc(e.message) + '</div>');
    }
  }

  async function supprimer(g) {
    const exemples = g.items.slice(0, 5).map((a) => '• ' + (a.titre || a.proprietaireNom || a.id)).join('\n');
    if (!confirm('Supprimer définitivement ' + g.items.length + ' annonce(s) du groupe\n« ' + g.label + ' » ?\n\n' +
      exemples + (g.items.length > 5 ? '\n…' : '') + '\n\nCette action est irréversible.')) return;
    const out = document.getElementById('ntOut');
    out.insertAdjacentHTML('afterbegin', '<div class="nt-msg">⏳ Suppression…</div>');
    try {
      for (let i = 0; i < g.items.length; i += 400) {
        const batch = window.dbAdmin.batch();
        g.items.slice(i, i + 400).forEach((a) => batch.delete(window.dbAdmin.collection('annonces').doc(a.id)));
        await batch.commit();
      }
      await analyser();
      document.getElementById('ntOut').insertAdjacentHTML('afterbegin',
        '<div class="nt-msg">✅ ' + g.items.length + ' annonce(s) supprimée(s).</div>');
    } catch (e) {
      console.error(e);
      out.insertAdjacentHTML('afterbegin', '<div class="nt-msg">❌ ' + esc(e.message) + '</div>');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', monter);
  else monter();
})();
