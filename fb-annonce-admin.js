/* MALAGA — fb-annonce-admin.js (ADMIN UNIQUEMENT)
   Bouton « Ajouter depuis un lien Facebook » sur la page « Publier une annonce » :
   aperçu de la publication, remplissage du formulaire depuis le texte collé,
   photos depuis la galerie (Cloudinary), lien Facebook conservé avec l'annonce. */
(function () {
  'use strict';
  var CFG = {};
  var FB_RESOLVE = 'https://malaga-fb-resolve.malagagabon.workers.dev';
  var CLOUD = 'enpphgwu', PRESET = 'malaga_photos', MAX_PHOTOS = 10;
  var PHOTOS = [], EN_COURS = 0;
  window.fbPhotosEnCours = 0;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  var HOTE_FB = /^((www|m|web|mbasic)\.)?facebook\.com$|^fb\.watch$|^fb\.com$/i;

  function extraireLien(txt) {
    var urls = String(txt || '').match(/https?:\/\/[^\s<>"']+/g) || [];
    for (var i = 0; i < urls.length; i++) {
      try { var u = new URL(urls[i].replace(/[.,;)!?]+$/, '')); if (HOTE_FB.test(u.hostname)) return u.href; } catch (e) {}
    }
    return null;
  }
  window.fbLienCourant = function () {
    var el = $('fbLien'); if (!el) return null;
    return extraireLien(el.value) || extraireLien(($('fbTexte') || {}).value) || null;
  };
  window.fbPhotosCourantes = function () { return PHOTOS.slice(); };
  window.fbResetAnnonce = function () {
    PHOTOS = []; ['fbLien', 'fbTexte'].forEach(function (i) { if ($(i)) $(i).value = ''; });
    if ($('fbApercu')) $('fbApercu').innerHTML = ''; if ($('fbBilan')) $('fbBilan').innerHTML = ''; rendrePhotos();
  };

  /* ───────────── Aperçu de la publication ───────────── */
  function iframeHtml(href) {
    var u = new URL(href);
    var video = /\/(videos?|reel|watch)\b|\/share\/[vr]\//i.test(u.pathname) || /^fb\.watch$/i.test(u.hostname);
    var w = Math.min(500, Math.max(300, (window.innerWidth || 400) - 70)), h = video ? 500 : 600;
    var src = 'https://www.facebook.com/plugins/' + (video ? 'video' : 'post') + '.php?href=' + encodeURIComponent(href) + '&show_text=true&width=' + w + '&height=' + h;
    return '<iframe src="' + esc(src) + '" width="' + w + '" height="' + h + '" style="border:none;overflow:hidden;max-width:100%;background:#fff;border-radius:10px" scrolling="no" frameborder="0" allowfullscreen="true" allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"></iframe>' +
      '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" style="display:block;margin-top:6px;font-weight:700;color:#1877f2;text-decoration:none">Ouvrir sur Facebook ↗</a>';
  }
  function afficherApercu() {
    var box = $('fbApercu'), href = window.fbLienCourant();
    if (!href) { box.innerHTML = '<p style="color:#c0392b;font-size:13px">⚠️ Collez un lien Facebook valide (facebook.com, fb.watch ou fb.com).</p>'; return; }
    var u = new URL(href);
    if (/^\/share\//.test(u.pathname)) {
      box.innerHTML = '<p style="font-size:13px;opacity:.8">⏳ Résolution du lien court…</p>';
      fetch(FB_RESOLVE + '/?u=' + encodeURIComponent(href)).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (d && d.url) box.innerHTML = iframeHtml(d.url);
        else box.innerHTML = '<p style="font-size:13px">Aperçu indisponible pour ce lien court.</p><a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" style="font-weight:700;color:#1877f2">Ouvrir sur Facebook ↗</a>';
      }).catch(function () {
        box.innerHTML = '<p style="font-size:13px">Aperçu indisponible pour ce lien court.</p><a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" style="font-weight:700;color:#1877f2">Ouvrir sur Facebook ↗</a>';
      });
    } else box.innerHTML = iframeHtml(href);
  }

  /* ───────────── Lecture du texte collé ───────────── */
  var EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu;
  function normTel(s) {
    var d = String(s).replace(/\D/g, '');
    if (d.indexOf('00241') === 0) d = d.slice(5); else if (d.indexOf('241') === 0 && d.length >= 11) d = d.slice(3);
    if (d.length === 9 && d[0] === '0') d = d.slice(1);
    if (d.length < 7 || d.length > 9) return null;
    return '+241 ' + d.match(/.{1,2}/g).join(' ');
  }
  function analyser(txt) {
    var R = {}, T = String(txt || '').replace(/https?:\/\/\S+/g, ' ').replace(/\r/g, ''), N = norm(T);
    var m = T.match(/(?:loyer|prix|montant)[^\d\n]{0,30}(\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+|\d{4,9})/i) || T.match(/(\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+|\d{4,9})\s*(?:fcfa|f\s?cfa|xaf|cfa|f\b)/i);
    if (m) { var p = parseInt(m[1].replace(/\D/g, ''), 10); if (p >= 5000 && p <= 500000000) R.prix = p; }

    var mt = T.match(/(?:t[eé]l\w*|whats\w*|contact\w*|appel\w*|📞|☎️?|📱)[^\d+\n]{0,15}((?:\+|00)?\s*(?:241)?[\s.:\-]*\d[\d\s.\-]{6,14}\d)/i)
      || T.match(/((?:\+|00)\s*241[\s.:\-]*\d[\d\s.\-]{6,14}\d)/) || T.match(/\b((?:0?[67]\d)(?:[\s.\-]?\d{2}){3})\b/);
    if (mt) { var tel = normTel(mt[1]); if (tel) R.tel = tel; }

    var mc = T.match(/(\d{1,2})\s*[-–:]?\s*chambres?/i) || T.match(/chambres?\s*[:=\-–]?\s*(\d{1,2})\b/i); if (mc) R.chambres = parseInt(mc[1], 10);
    var ms = T.match(/(\d{1,2})\s*[-–:]?\s*(?:wc\s*douch\w*|salles?\s*(?:de\s*)?bains?|sdb|douches?)/i); if (ms) R.sdb = parseInt(ms[1], 10);
    var mm = T.match(/(\d{2,4})\s*(?:m2|m²|m\s*carr|mètres?\s*carr)/i); if (mm) R.surface = parseInt(mm[1], 10);

    var l1 = norm((T.split('\n').filter(function (x) { return x.trim(); })[0]) || '');
    if (/\bvilla\b/.test(N)) R.type = 'Villa';
    else if (/residence meublee|meublee?s?\b.{0,40}(par|la) (nuit|nuitee|jour)/.test(N)) R.type = 'Résidence meublée';
    else if (/\bstudio\b/.test(N)) R.type = 'Studio';
    else if (/appartement|\bappart\b|\bapt\b|\bf[2-5]\b/.test(N)) R.type = 'Appartement';
    else if (/\bmaison|duplex|pavillon/.test(N)) R.type = 'Maison';
    else if (/bureau/.test(N)) R.type = 'Bureau';
    else if (/local commercial|boutique|magasin/.test(N)) R.type = 'Local commercial';
    else if (/\bbox\b|entrepot|hangar/.test(N)) R.type = 'Box';
    else if (/chambre/.test(l1) || /chambre (a louer|meublee|individuelle)/.test(N)) R.type = 'Chambre';

    var vs = $('pubVille'), best = '';
    if (vs) Array.prototype.forEach.call(vs.options, function (o) { var t = norm(o.text).trim(); if (t && N.indexOf(t) >= 0 && t.length > best.length) { best = t; R.ville = o.value || o.text; } });

    var ma = T.match(/(\d{1,2})\s*(?:e|è|ème|eme|er|ère|ere)\s*arrondissement/i); if (ma) R.arrondissement = (ma[1] === '1' ? '1er' : ma[1] + 'e') + ' arrondissement';

    var mq = T.match(/(?:quartier|secteur|lieu|zone|situ[ée]e?\s+(?:à|a|au))\s*[:\-]?\s*([A-ZÀ-Ý][^\n,.;()#]{2,34})/)
      || T.match(/(?:à|a)\s+louer\s+(?:à\s+|au\s+|aux\s+|dans\s+(?:le\s+)?)?([A-ZÀ-Ý][^\n,.;:()#]{2,34}?)(?=\s+(?:en|près|pres|proche|avec|bord|situ|se\s)|\s*[\n,.;:()#\d]|\s*$)/);
    if (mq) { var q = mq[1].replace(EMOJI, '').replace(/\s+/g, ' ').replace(/[\s\-–]+$/, '').trim(); if (q && norm(q) !== norm(R.ville || '')) R.quartier = q; }

    var lignes = T.split('\n').map(function (x) { return x.replace(EMOJI, '').replace(/#/g, ' ').replace(/^[\s\-–•*]+/, '').replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    if (lignes.length) R.titre = lignes[0].slice(0, 110);
    R.description = lignes.join('\n').slice(0, 1800);

    var me = T.match(/(\d{1,2})\s*(?:er|e|è|ème|eme)\s*étage/i); R.etageN = me ? parseInt(me[1], 10) : (/rez[\s\-]?de[\s\-]?chauss[ée]e|\brdc\b/i.test(T) ? 0 : null);
    var vues = ['mer', 'ocean', 'lagune', 'degagee', 'route', 'ville', 'jardin', 'montagne']; vues.forEach(function (k) { if (!R.vueK && new RegExp('vue[^\\n]{0,25}' + k).test(N)) R.vueK = k; });
    R.N = N; return R;
  }

  /* ───────────── Position automatique d'après le quartier ───────────── */
  var CTR = { 'Libreville': { lat: 0.3924, lng: 9.4536 }, 'Akanda': { lat: 0.4870, lng: 9.4290 }, 'Owendo': { lat: 0.2870, lng: 9.5010 } };
  var IDS = { q: 'pubQuartier', c: 'pubVille' };
  function depuisAnnonces() { return Promise.resolve(null); }
  function nominatim(q, com, ctr) {
    var url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ga&q=' + encodeURIComponent(q + ', ' + com + ', Gabon');
    return fetch(url, { headers: { 'Accept': 'application/json' } }).then(function (r) { return r.ok ? r.json() : []; }).then(function (j) {
      if (!j || !j[0]) return null;
      var la = parseFloat(j[0].lat), ln = parseFloat(j[0].lon);
      if (isNaN(la) || isNaN(ln) || Math.abs(la - ctr.lat) > 0.35 || Math.abs(ln - ctr.lng) > 0.35) return null;
      return { lat: la, lng: ln };
    }).catch(function () { return null; });
  }
  function positionner() {
    if (!window.fbLienCourant()) return Promise.resolve(null);
    var q = (($(IDS.q) || {}).value || '').trim(), com = ($(IDS.c) || {}).value || 'Libreville', ctr = CTR[com] || CTR['Libreville'];
    var p = q ? depuisAnnonces(q).then(function (r) { return r ? { pos: r, src: 'les annonces du même quartier' } : nominatim(q, com, ctr).then(function (r2) { return r2 ? { pos: r2, src: 'la carte (OpenStreetMap)' } : null; }); }) : Promise.resolve(null);
    return p.then(function (res) {
      var pos = res ? res.pos : { lat: ctr.lat, lng: ctr.lng }, src = res ? res.src : 'le centre de ' + com + ' (quartier inconnu)';
      var la = $('pubLat'), ln = $('pubLng'); if (la && ln) { la.value = pos.lat.toFixed(6); ln.value = pos.lng.toFixed(6); }
    try {
      if (typeof pubMiniMap !== 'undefined' && pubMiniMap && window.L) {
        if (pubMarqueur) pubMiniMap.removeLayer(pubMarqueur);
        pubMarqueur = L.marker([pos.lat, pos.lng], { draggable: true }).addTo(pubMiniMap);
        pubMiniMap.setView([pos.lat, pos.lng], 15);
        pubMarqueur.on('dragend', function () { var pp = pubMarqueur.getLatLng(); $('pubLat').value = pp.lat.toFixed(6); $('pubLng').value = pp.lng.toFixed(6); });
      }
    } catch (e) {}
      var el = $('fbPos'); if (el) el.innerHTML = '📍 <b>Position placée</b> d\'après ' + esc(src) + (q ? ' — quartier « ' + esc(q) + ' »' : '') + '. Vous pouvez la corriger en déplaçant le point sur la carte.';
      return pos;
    });
  }
  window.fbPositionAuto = positionner;

  function flash(el) { try { el.style.outline = '2px solid #0A7A45'; setTimeout(function () { el.style.outline = ''; }, 5000); } catch (e) {} }
  function setv(id, v) {
    var el = $(id); if (!el || v == null || v === '') return false;
    el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); flash(el); return true;
  }
  function setSel(id, test) {
    var el = $(id); if (!el) return false; var ok = false;
    Array.prototype.forEach.call(el.options, function (o) { if (!ok && test(norm(o.text), o)) { el.value = o.value || o.text; ok = true; } });
    if (ok) { el.dispatchEvent(new Event('change', { bubbles: true })); flash(el); } return ok;
  }
  function remplir() {
    var txt = ($('fbTexte') || {}).value || '';
    if (!txt.trim()) { $('fbBilan').innerHTML = '<p style="color:#c0392b;font-size:13px">⚠️ Collez d\'abord le texte de la publication.</p>'; return; }
    var R = analyser(txt), ok = [], ko = [];
    function suivi(nom, b) { (b ? ok : ko).push(nom); }
    if (R.type) { setSel('pubType', function (t) { return t === norm(R.type); }); try { adapterPubFormulaireAuType(); } catch (e) {} }
    suivi('Type', !!R.type);
    suivi('Ville', R.ville ? setSel('pubVille', function (t) { return t === norm(R.ville); }) : false);
    suivi('Quartier', setv('pubQuartier', R.quartier));
    if (R.arrondissement) { setv('pubArrondissement', R.arrondissement); ok.push('Arrondissement'); }
    suivi('Loyer', setv('pubPrix', R.prix));
    suivi('Téléphone', setv('pubTel', R.tel));
    suivi('Titre', setv('pubTitre', R.titre));
    setv('pubDesc', R.description);
    if (R.surface) { setv('pubSurface', R.surface); ok.push('Surface'); }
    if (R.chambres != null) { setv('pubChambres', R.chambres); ok.push('Chambres'); }
    if (R.sdb != null) { setv('pubSdb', R.sdb); ok.push('Salles de bain'); }
    if (R.etageN != null) {
      var n = R.etageN;
      if (setSel('pubEtage', function (t) { return n === 0 ? /rez|rdc/.test(t) : new RegExp('(^|\\s)' + n + '(er|e|eme)?(\\s|$)').test(t); })) ok.push('Étage');
    }
    if (R.vueK && setSel('pubVue', function (t) { return t.indexOf(R.vueK) >= 0; })) ok.push('Vue');
    var nbEq = 0;
    var SYN = { climatisation: /clim/, parking: /parking|garage/, gardien: /gardien|securite/, meuble: /meubl/, groupe: /groupe elec|generateur/, wifi: /wi-?fi/, balcon: /balcon/, jardin: /jardin/, piscine: /piscine/, terrasse: /terrasse/, ascenseur: /ascenseur/ };
    Array.prototype.forEach.call(document.querySelectorAll('#tagsPicker input'), function (cb) {
      var v = norm(cb.value), hit = v && R.N.indexOf(v) >= 0;
      Object.keys(SYN).forEach(function (k) { if (!hit && v.indexOf(k) >= 0 && SYN[k].test(R.N)) hit = true; });
      if (hit && !cb.checked) { cb.checked = true; nbEq++; }
    });
    if (nbEq) ok.push(nbEq + ' équipement(s)');
    var h = '<div style="font-size:13px;line-height:1.6"><b>✅ Rempli :</b> ' + esc(ok.join(', ') || '—') + '<br>';
    var man = ko.filter(function (x) { return ['Type', 'Ville', 'Quartier', 'Loyer', 'Téléphone', 'Titre'].indexOf(x) >= 0; });
    if (man.length) h += '<b style="color:#c0392b">⚠️ À compléter à la main :</b> ' + esc(man.join(', ')) + '<br>';
    h += '<span id="fbPos">📍 Calcul de la position d\'après le quartier…</span><br>Vérifiez les champs surlignés.</div>';
    $('fbBilan').innerHTML = h;
    positionner();
    var lien = window.fbLienCourant(); if (lien && !$('fbLien').value) $('fbLien').value = lien;
    try { $('pubType').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
  }

  /* ───────────── Photos (galerie → Cloudinary) ───────────── */
  function compresser(file) {
    return new Promise(function (resolve) {
      try {
        var fr = new FileReader();
        fr.onerror = function () { resolve(file); };
        fr.onload = function () {
          var img = new Image();
          img.onerror = function () { resolve(file); };
          img.onload = function () {
            var ratio = Math.min(1, 1280 / img.width), c = document.createElement('canvas');
            c.width = Math.round(img.width * ratio); c.height = Math.round(img.height * ratio);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            c.toBlob(function (b) { resolve(b || file); }, 'image/jpeg', 0.78);
          };
          img.src = fr.result;
        };
        fr.readAsDataURL(file);
      } catch (e) { resolve(file); }
    });
  }
  function envoyer(blob) {
    var fd = new FormData(); fd.append('file', blob, 'photo.jpg'); fd.append('upload_preset', PRESET);
    return fetch('https://api.cloudinary.com/v1_1/' + CLOUD + '/auto/upload', { method: 'POST', body: fd }).then(function (r) {
      if (!r.ok) throw new Error('Échec Cloudinary'); return r.json();
    }).then(function (j) { return j.secure_url; });
  }
  function ajouterFichiers(files) {
    var liste = Array.prototype.slice.call(files).slice(0, MAX_PHOTOS - PHOTOS.length);
    if (!liste.length) { alert('Maximum ' + MAX_PHOTOS + ' photos.'); return; }
    var st = $('fbPhotoStatut');
    liste.forEach(function (f) {
      EN_COURS++; window.fbPhotosEnCours = EN_COURS; st.textContent = '⏳ Envoi de ' + EN_COURS + ' photo(s)…';
      compresser(f).then(envoyer).then(function (url) { PHOTOS.push(url); rendrePhotos(); })
        .catch(function (e) { alert('Photo non envoyée : ' + (e && e.message ? e.message : e)); })
        .then(function () { EN_COURS--; window.fbPhotosEnCours = EN_COURS; st.textContent = EN_COURS ? '⏳ Envoi de ' + EN_COURS + ' photo(s)…' : ''; });
    });
  }
  function rendrePhotos() {
    var box = $('fbPhotos'); if (!box) return;
    box.innerHTML = PHOTOS.map(function (u, i) {
      return '<div style="position:relative;width:84px;height:84px"><img src="' + esc(u) + '" style="width:84px;height:84px;object-fit:cover;border-radius:10px;border:' + (i === 0 ? '2px solid #0A7A45' : '1px solid rgba(127,127,127,.4)') + '">' +
        '<button type="button" data-del="' + i + '" style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:0;background:#c0392b;color:#fff;font-size:12px;cursor:pointer">✕</button>' +
        (i > 0 ? '<button type="button" data-first="' + i + '" style="position:absolute;bottom:2px;left:2px;border:0;border-radius:8px;background:rgba(0,0,0,.6);color:#fff;font-size:10px;padding:2px 5px;cursor:pointer">⭐</button>' : '<span style="position:absolute;bottom:2px;left:2px;border-radius:8px;background:#0A7A45;color:#fff;font-size:10px;padding:2px 5px">Principale</span>') + '</div>';
    }).join('');
  }

  /* ───────────── Injection dans la page « Publier » ───────────── */
  var IN = 'width:100%;padding:10px;border-radius:10px;border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit;font-size:14px;box-sizing:border-box;margin:4px 0 10px;';
  var BT = 'padding:9px 14px;border-radius:12px;border:1px solid #0A7A45;background:transparent;color:inherit;cursor:pointer;font-weight:700;font-size:13px;margin:2px 6px 2px 0;';
  function injecter() {
    var pg = $('page-publier'); if (!pg || $('fbAnnonceBox')) return !!$('fbAnnonceBox');
    var form = pg.querySelector('.form-card'); if (!form) return false;
    var box = document.createElement('div'); box.id = 'fbAnnonceBox'; box.className = 'card';
    box.style.cssText = 'margin-bottom:14px;padding:14px;border:1px solid rgba(24,119,242,.45);border-radius:14px';
    box.innerHTML = '<button type="button" id="fbToggle" style="' + BT + 'background:#1877f2;border-color:#1877f2;color:#fff;font-size:14px">🔗 Ajouter depuis un lien Facebook</button>' +
      '<span style="font-size:12px;opacity:.7">Réservé à l\'admin</span>' +
      '<div id="fbPanel" style="display:none;margin-top:12px">' +
      '<label style="font-size:13px;font-weight:700">1. Lien de la publication Facebook</label><input type="url" id="fbLien" placeholder="https://www.facebook.com/..." style="' + IN + '">' +
      '<button type="button" id="fbAfficher" style="' + BT + '">👁️ Afficher la publication</button><div id="fbApercu" style="margin:10px 0;text-align:center"></div>' +
      '<label style="font-size:13px;font-weight:700">2. Texte de la publication (copiez-le depuis Facebook, collez-le ici)</label><textarea id="fbTexte" rows="6" placeholder="Collez ici le texte de l\'annonce…" style="' + IN + '"></textarea>' +
      '<button type="button" id="fbRemplir" style="' + BT + '">✨ Remplir le formulaire</button><div id="fbBilan" style="margin:8px 0 12px"></div>' +
      '<label style="font-size:13px;font-weight:700">3. Photos (galerie du téléphone, 10 max)</label><br>' +
      '<input type="file" id="fbFichiers" accept="image/*" multiple style="display:none"><button type="button" id="fbChoisir" style="' + BT + '">📷 Choisir des photos</button><span id="fbPhotoStatut" style="font-size:12px"></span>' +
      '<div id="fbPhotos" style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px"></div></div>';
    form.parentNode.insertBefore(box, form);
    $('fbToggle').addEventListener('click', function () { var p = $('fbPanel'); p.style.display = p.style.display === 'none' ? 'block' : 'none'; });
    $('fbAfficher').addEventListener('click', afficherApercu);
    $('fbRemplir').addEventListener('click', remplir);
    var qe = $('pubQuartier'); if (qe) qe.addEventListener('change', function () { if (window.fbLienCourant()) { if (!$('fbPos')) $('fbBilan').insertAdjacentHTML('beforeend', '<div id="fbPos"></div>'); positionner(); } });
    $('fbChoisir').addEventListener('click', function () { $('fbFichiers').click(); });
    $('fbFichiers').addEventListener('change', function (e) { if (e.target.files.length) ajouterFichiers(e.target.files); e.target.value = ''; });
    $('fbPhotos').addEventListener('click', function (e) {
      var d = e.target.closest('[data-del]'), f = e.target.closest('[data-first]');
      if (d) { PHOTOS.splice(+d.getAttribute('data-del'), 1); rendrePhotos(); }
      else if (f) { var i = +f.getAttribute('data-first'); PHOTOS.unshift(PHOTOS.splice(i, 1)[0]); rendrePhotos(); }
    });
    return true;
  }
  var essais = 0, iv = setInterval(function () { essais++; if (injecter() || essais > 60) clearInterval(iv); }, 500);
})();
