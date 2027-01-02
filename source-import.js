/* MALAGA — import d'une autre source (PDF). Ne modifie pas l'import Zoom. */
import { mapDoc, normPhone, summarize } from './zoom-import.js?v=1798800001';

const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const TYPES = [['studio','Studios',/studio/i],['chambre','Chambres',/chambre/i],['appartement','Appartements',/appart/i],
  ['villa','Villas',/villa/i],['maison','Maisons',/maison|duplex/i],['local','Locaux commerciaux',/local|magasin|boutique|bureau|entrep[ôo]t/i],['terrain','Terrains',/terrain|parcelle/i]];
const PHONE = /(?:(?:\+|00)\s?241[\s.-]?0?|\b0)[1-9]\d?(?:[\s.-]?\d{2}){3}\b/g;
const PRIX = /(\d{1,3}(?:[\s.,]\d{3})+|\d{4,})\s*(?:F\s?CFA|FCFA|XAF|francs|F\b)/i;
const QUARTIERS = /\b(Akanda|Angondj[ée]|Owendo|Alenakiri|Louis|Glass|Nzeng[- ]Ayong|PK\s?\d+|Charbonnages|Batterie IV|Lalala|Oloumi|Sotega|Mindoub[ée]|Okala|Sabli[èe]re|London|Nombakele|Akebe|Bikel[ée]|IAI)\b/i;
const PRIX_FR = /(?:\bFr|FCFA|XAF)\.?[ \t]*(\d{1,3}(?:[\s.,]\d{3})+|\d{4,})/i;
const PIED = /^(maison|appartement|villa|studio|chambre|terrain|local|bureau|garage)[^,]{0,30} à (louer|vendre), *\d+ *chambres?/i;
const BRUIT = /^(il y a|la semaine|le mois|l'année|hier|aujourd|trier|dernières|filtrer|recevez|liens utiles|https?:|\d+ *\/ *\d+$)|expat\.com|à (louer|vendre) \d+/i;
const slug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* Pages Expat.com : chaque carte se termine par « Maison à louer, 2 chambres… ». */
function parseExpat(lines) {
  const out = []; let card = [];
  for (const l of lines) {
    if (!l || BRUIT.test(l)) continue;
    const f = l.match(PIED);
    if (!f) { card.push(l); continue; }
    const noms = card.filter((x) => !PRIX_FR.test(x) && !/^(libreville|port[- ]gentil|franceville)$/i.test(x));
    const titre = (noms[noms.length - 1] || '').replace(/ *(libreville|port[- ]gentil|franceville)$/i, '').trim();
    if (titre) {
      const a = parseOne([titre, ...card.filter((x) => PRIX_FR.test(x)).slice(0, 1), l].join('. '));
      if (a) {
        a.titre = titre.slice(0, 70);
        a.mode = f[2].toLowerCase() === 'vendre' ? 'vente' : 'location';
        a.slug = slug(titre);
        out.push(a);
      }
    }
    card = [];
  }
  return out;
}

const NUMS = { un:1, une:1, deux:2, trois:3, quatre:4, cinq:5 };

/* Découpe : une ligne vide ou un titre « N. » sépare ; un téléphone termine une annonce. */
export function parseAds(text, liens = []) {
  const lignes = text.split('\n').map((x) => x.replace(/\s+/g, ' ').trim());
  if (lignes.filter((x) => PIED.test(x)).length >= 2) {
    const reste = [...liens];
    return parseExpat(lignes).map((a) => {
      const i = reste.findIndex((u) => slug(u.split('/').pop().replace(/^\d+-|\.html.*$/g, '')) === a.slug);
      if (i >= 0) a.lien = reste.splice(i, 1)[0];
      return a;
    });
  }
  const blocks = []; let cur = [], tel = false;
  const push = () => { if (cur.length) blocks.push(cur.join(' ')); cur = []; tel = false; };
  for (const raw of text.split('\n')) {
    const l = raw.replace(/\s+/g, ' ').trim();
    const hasTel = l.match(PHONE) !== null;
    if (!l || /^\d{1,3}[.)]\s/.test(l)) push();
    else if (tel && !hasTel) push();
    if (l) cur.push(l.replace(/^\d{1,3}[.)]\s/, ''));
    tel = tel || hasTel;
  }
  push();
  return blocks.map(parseOne).filter(Boolean);
}

function parseOne(b) {
  const found = TYPES.map(([k,,re]) => [k, b.search(re)]).filter((x) => x[1] >= 0).sort((x, y) => x[1] - y[1]);
  if (!found.length || /recrute|salaire|candidat/i.test(b)) return null;
  let type = found[0][0];
  /* « 2 chambres » décrit le logement, ce n'est pas la catégorie */
  if (type === 'chambre' && found[1] && /(\d+|deux|trois|quatre)\s+chambres/i.test(b)) type = found[1][0];
  const pm = b.match(PRIX) || b.match(PRIX_FR);
  const prix = pm ? parseInt(pm[1].replace(/\D/g, ''), 10) : null;
  const tels = [...new Set((b.match(PHONE) || []).map(normPhone).filter(Boolean))];
  const num = (re) => { const m = b.match(re); return m ? (+m[1] || NUMS[m[1].toLowerCase()] || null) : null; };
  const q = b.match(QUARTIERS);
  const vente = type === 'terrain' || /à vendre|\bvente\b|\bvend\b/i.test(b) || (prix >= 3000000 && !/loyer|louer|location/i.test(b));
  const equipements = [['Climatisé',/climatis/i],['Parking',/parking/i],['Gardien',/gardien/i],['Wi-Fi',/wi-?fi/i],['Forage',/forage/i],
    ['Surpresseur',/surpresseur/i],['Terrasse',/terrasse/i],['Carrelé',/carrel/i],['Clôturé',/cl[ôo]tur|barri[èe]re/i]].filter(([, re]) => re.test(b)).map(([l]) => l);
  return {
    type, mode: vente ? 'vente' : 'location', prix, quartier: q ? q[1] : '',
    titre: b.split(/[.!?:\n]/)[0].slice(0, 70).trim(), description: b,
    chambres: num(/(\d+|une?|deux|trois|quatre|cinq)\s+(?:grandes?\s+)?chambres?/i),
    salons: num(/(\d+|une?|deux)\s+(?:salons?|séjour)/i), douches: num(/(\d+|une?|deux|trois)\s+douches?/i),
    equipements, conditions: '',
    telephone: tels[0] ? '+' + tels[0] : '', whatsapp: tels[0] || '',
    incomplete: !prix || !tels.length
  };
}

async function pdfText(buf, liens) {
  if (!window.pdfjsLib) await new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = PDFJS + 'pdf.min.js';
    s.onload = ok; s.onerror = () => ko(new Error('Chargement pdf.js impossible')); document.head.appendChild(s);
  });
  const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
  const pdf = await lib.getDocument({ data: buf, isEvalSupported: false }).promise; let out = '';
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    for (const an of await page.getAnnotations()) {
      if (an.url && /expat\.com\/.*\/\d+-[^/]+\.html/.test(an.url) && !liens.includes(an.url)) liens.push(an.url);
    }
    const { items } = await page.getTextContent();
    let y = null;
    for (const it of items) {
      if (!it.str.trim()) { out += ' '; continue; }
      const ny = it.transform[5], h = it.height || 10;
      if (y !== null && Math.abs(y - ny) > 2) out += Math.abs(y - ny) > h * 1.8 ? '\n\n' : '\n';
      out += it.str; y = ny;
    }
    out += '\n\n';
  }
  return out;
}

const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
function hash(s) { let h = 5381; for (const c of s) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); }

export function initSourceImport({ db, auth, doc, getDoc, setDoc, serverTimestamp, ref }) {
  const btn = document.createElement('button');
  btn.className = 'zi-btn'; btn.type = 'button'; btn.textContent = '📄 Importer une autre source (PDF)';
  const zi = document.querySelectorAll('.zi-btn');
  if (zi.length) zi[zi.length - 1].after(btn); else document.body.appendChild(btn);

  const net = document.createElement('button');
  net.className = 'zi-btn'; net.type = 'button'; net.textContent = '🧹 Masquer la source (annonces publiées)';
  btn.after(net);
  net.onclick = async () => {
    net.disabled = true; net.textContent = '⏳ Nettoyage…';
    try {
      const snap = await window.dbAdmin.collection('annonces').where('importe', '==', true).get();
      let n = 0;
      for (const d of snap.docs) {
        const x = d.data(), m = {};
        const desc = String(x.description || '').replace(/\s*Annonce reprise (du journal Zoom Hebdo|de :)[^\n]*/g, '').trim();
        if (desc !== (x.description || '')) m.description = desc;
        if (/^Annonce /.test(x.proprietaireNom || '')) m.proprietaireNom = 'Annonceur';
        if (x.sourceNom) { m.origineNom = x.sourceNom; m.sourceNom = ''; }
        if (x.sourceUrl) { m.origineUrl = x.sourceUrl; m.sourceUrl = ''; }
        if (Object.keys(m).length) { await d.ref.update(m); n++; }
      }
      net.textContent = `✅ ${n} annonce(s) nettoyée(s)`;
    } catch (e) { console.error(e); net.textContent = '❌ ' + e.message; }
    net.disabled = false;
  };

  const liens = document.createElement('div'); liens.id = 'siLiens';
  liens.innerHTML = [['📰 Ouvrir Zoom Hebdo', 'https://www.zoomhebdo.com/'], ['🌍 Ouvrir Expat.com (locations Gabon)', 'https://www.expat.com/fr/immobilier/afrique/gabon/a-louer.html']]
    .map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener" class="zi-btn" style="text-align:center;text-decoration:none">${t}</a>`).join('');
  (btn.nextElementSibling || btn).after(liens);
  const paire = (b, l) => {
    if (!b || !l) return;
    const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:8px;align-items:stretch';
    b.before(r); r.append(b, l); b.style.flex = '1';
    l.style.cssText += ';width:auto;flex:0 0 auto;display:flex;align-items:center;font-size:14px';
    l.textContent = '🔗 Site';
  };
  const [lienZoom, lienExpat] = liens.querySelectorAll('a');
  paire(zi[0], lienZoom); paire(btn, lienExpat); liens.remove();

  btn.onclick = () => {
    const ov = document.createElement('div'); ov.className = 'zi-ov';
    ov.innerHTML = `<div class="zi-box"><h3>📄 Importer une autre source</h3>
      <input type="text" id="siName" placeholder="Nom de la source (ex. Agence X)">
      <input type="text" id="siUrl" placeholder="Lien de la source (facultatif)">
      <input type="file" accept="application/pdf" id="siFile">
      <button class="zi-go" id="siRun">Analyser</button><button class="zi-go zi-sec" id="siClose">Fermer</button>
      <div id="siOut"></div></div>`;
    document.body.appendChild(ov);
    const $ = (id) => ov.querySelector('#' + id);
    $('siClose').onclick = () => ov.remove();
    $('siRun').onclick = async () => {
      const out = $('siOut'), name = $('siName').value.trim(), file = $('siFile').files[0];
      const say = (t) => { out.innerHTML = `<div class="zi-msg">${esc(t)}</div>`; };
      if (!name || !file) return say('Indiquez le nom de la source et choisissez un PDF.');
      say('⏳ Lecture du PDF…');
      try {
        const liens = [];
        const text = await pdfText(await file.arrayBuffer(), liens);
        if (!text.trim()) return say('Ce PDF ne contient que des images : aucun texte à lire.');
        const list = parseAds(text, liens);
        if (!list.length) return say('Aucune annonce immobilière détectée.');
        preview(out, list, name, $('siUrl').value.trim());
      } catch (e) { say('❌ ' + e.message); }
    };
  };

  function preview(out, list, name, url) {
    const row = (a, i) => `<div class="zi-row"><input type="checkbox" data-i="${i}" ${!a.incomplete || a.lien ? 'checked' : ''}><div style="flex:1;min-width:0">
      <input type="text" class="zi-t" value="${esc(a.titre)}"><input type="text" class="zi-q" value="${esc(a.quartier)}" placeholder="Quartier ?">
      <select class="zi-c">${TYPES.map(([k, l]) => `<option value="${k}" ${k === a.type ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select class="zi-m"><option value="location">Location</option><option value="vente" ${a.mode === 'vente' ? 'selected' : ''}>Vente</option></select>
      <small>${a.incomplete ? '⚠️ ' : ''}${a.prix ? a.prix.toLocaleString('fr-FR') + ' FCFA' : 'prix ?'} · ${esc(a.telephone || 'sans contact')}${a.lien ? ' · 🔗 lien trouvé' : ''}</small>
      <details><summary>Texte</summary><small>${esc(a.description)}</small></details></div></div>`;
    out.innerHTML = `<div class="zi-msg"><b>${list.length}</b> annonce(s). Vérifiez, corrigez, cochez. ⚠️ = prix ou contact manquant.</div>` +
      TYPES.map(([k, label]) => {
        const g = list.map((a, i) => a.type === k ? row(a, i) : '').join('');
        return g ? `<h3>${label}</h3>${g}` : '';
      }).join('') + '<button class="zi-go" id="siSave">✅ Publier la sélection</button>';
    const bt = out.querySelector('#siSave');
    bt.onclick = async () => {
      const owner = auth && auth.currentUser;
      if (!owner) { bt.textContent = '❌ Connectez-vous en admin, puis réessayez'; return; }
      bt.disabled = true; let ok = 0, dup = 0, ko = 0; const saved = [];
      for (const c of out.querySelectorAll('input[data-i]:checked')) {
        const r = c.closest('.zi-row'), v = (s) => r.querySelector(s).value.trim(), base = list[+c.dataset.i];
        const a = { ...base, titre: v('.zi-t') || base.titre, quartier: v('.zi-q'), type: v('.zi-c'), mode: v('.zi-m') };
        a.ref = hash([name, base.description].join('|').toLowerCase());
        bt.textContent = `⏳ ${ok + dup + ko + 1}…`;
        try {
          const d = doc(db, 'annonces', 'src-' + a.ref);
          if ((await getDoc(d)).exists()) { dup++; continue; }
          await setDoc(d, { ...mapDoc(a, { owner, ref, serverTimestamp, sourceUrl: a.lien || url, meta: {} }),
            proprietaireNom: 'Annonceur', description: a.description,
            source: 'externe', sourceNom: '', sourceUrl: '', origineNom: name, origineUrl: a.lien || url, sourceDate: new Date().toLocaleDateString('fr-FR') });
          ok++; saved.push(a);
        } catch (e) { console.error(e); ko++; }
      }
      bt.textContent = `✅ ${ok} ajoutée(s) · ${dup} déjà présente(s)` + (ko ? ` · ${ko} erreur(s)` : '');
    };
  }
}
