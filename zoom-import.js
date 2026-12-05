/* ============================================================
   MALAGA — Import des annonces immobilières de ZOOM HEBDO
   Bouton vert dans le panneau admin → analyse le PDF (ou la
   parution via lien) → aperçu → enregistrement dans Firestore,
   avec le lien source, sans doublons.
   ============================================================ */

import { QUARTIERS } from "./malaga-reference.js";

const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const DEFAULT_PARUTION = 'https://www.zoomhebdo.com/parution/663';

/* ---------- 1. ALIGNEMENT AVEC LA BASE MALAGA (collection « annonces ») ---------- */
function flat(x, out = []) {
  if (typeof x === 'string') out.push(x);
  else if (Array.isArray(x)) x.forEach((v) => flat(v, out));
  else if (x && typeof x === 'object') Object.values(x).forEach((v) => flat(v, out));
  return out;
}

/* Retrouve la valeur EXACTE utilisée par ton site (TYPES_BIEN, EQUIPEMENTS, COMMUNES) */
function resolveType(kind, ref) {
  const list = flat(ref && ref.TYPES_BIEN).filter((t) => !/h[ôo]tel|motel|auberge/i.test(t));
  const re = { studio: /studio/i, chambre: /chambre/i, appartement: /appart/i, maison: /maison/i,
    villa: /villa/i, local: /local|magasin|boutique|commerc/i, terrain: /terrain|parcelle/i }[kind];
  const hit = list.filter((t) => re.test(t)).sort((x, y) => x.length - y.length)[0];
  return hit || { studio: 'Studio', chambre: 'Chambre', appartement: 'Appartement', maison: 'Maison',
    villa: 'Villa', local: 'Local commercial', terrain: 'Terrain' }[kind];
}

function resolveCommune(a, ref) {
  const list = flat(ref && ref.COMMUNES);
  const want = /owendo|alenakiri/i.test(a.quartier + ' ' + a.titre) ? 'Owendo'
    : /akanda|angondj/i.test(a.quartier + ' ' + a.titre) ? 'Akanda' : 'Libreville';
  return list.find((c) => c.toLowerCase() === want.toLowerCase()) || (list.length ? '' : want);
}

function resolveEquip(tags, ref) {
  const list = flat(ref && ref.EQUIPEMENTS);
  const rx = { 'Climatisé': /climat/i, 'Parking': /parking/i, 'Gardien': /gardien/i, 'Wi-Fi': /wi-?fi/i,
    'Vidéosurveillance': /vid[ée]o|cam[ée]ra|surveill/i, 'Forage': /forage/i, 'Surpresseur': /surpresseur/i,
    'Chauffe-eau': /chauffe/i };
  const out = [];
  tags.forEach((t) => { const r = rx[t]; const h = r && list.find((e) => r.test(e)); if (h && !out.includes(h)) out.push(h); });
  return out;
}

/* ---------- 1b. LOCALISATION (division administrative réelle du site : malaga-reference.js) ---------- */
const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const COMMUNE_INDICES = [['alenakiri', 'Owendo'], ['owendo', 'Owendo'], ['angondje', 'Akanda'], ['akanda', 'Akanda']];

/* Cherche le quartier de l'annonce dans la liste du site ; l'arrondissement n'est renseigné que s'il est certain
   (un quartier présent dans plusieurs arrondissements, comme Nzeng-Ayong, reste sans arrondissement). */
export function localiser(a) {
  const txt = ' ' + norm((a.quartier || '') + ' ' + (a.titre || '')) + ' ';
  const hits = [];
  Object.entries(QUARTIERS || {}).forEach(([cle, liste]) => {
    const [commune, arr] = cle.split('|');
    (liste || []).forEach((q) => { const n = norm(q); if (n.length >= 4 && txt.includes(' ' + n + ' ')) hits.push({ commune, arr, q, n: n.length }); });
  });
  if (hits.length) {
    const best = Math.max(...hits.map((h) => h.n));
    const top = hits.filter((h) => h.n === best);
    const cles = new Set(top.map((h) => h.commune + '|' + h.arr));
    const communes = new Set(top.map((h) => h.commune));
    return { commune: communes.size === 1 ? top[0].commune : 'Libreville', arrondissement: cles.size === 1 ? top[0].arr : '', quartier: top[0].q };
  }
  const ind = COMMUNE_INDICES.find(([k]) => txt.includes(' ' + k + ' '));
  return { commune: ind ? ind[1] : 'Libreville', arrondissement: '', quartier: a.quartier || '' };
}

/* Répare un titre déjà enregistré (« Lala- L A à Droite », « A U PK11 »…) */
export function reparerTitre(t) {
  let x = String(t || '');
  x = x.replace(/(?:^| )(?:[A-Za-z] )+[A-Za-z](?= |$)/g, (m) => m.replace(/(?<=\S) (?=\S)/g, ''));
  x = x.replace(/(\p{L}{2,})-\s(\p{L}{2,})/gu, (_, p, q) => p + q.toLowerCase());
  x = x.replace(/Nzeng Ay\s?Ong/g, 'Nzeng Ayong').replace(/\bAU (PK\d+)/g, 'au $1');
  return x.replace(/\s+/g, ' ').trim();
}

/* Document Firestore : mêmes champs que publier.html */
export function mapDoc(a, ctx) {
  const resid = a.type !== 'terrain' && a.type !== 'local';
  const loc = localiser(a);
  const owner = ctx.owner || {};
  const note = `Annonce reprise du journal Zoom Hebdo n°${ctx.meta.numero || '?'}${ctx.meta.date ? ' du ' + ctx.meta.date : ''}.`;
  return {
    proprietaireId: owner.uid || '',
    proprietaireNom: 'Annonce Zoom Hebdo',
    proprietaireTel: a.telephone,
    proprietaireEmail: '',
    proprietaireCompteType: 'particulier',
    proprietaireRaisonSociale: '',
    proprietaireLogoUrl: '',
    proprietaireStatutEntreprise: '',
    whatsapp: a.whatsapp,
    titre: a.titre,
    type: resolveType(a.type, ctx.ref),
    prix: a.prix,
    description: [a.description, a.conditions && !/Modalités/i.test(a.description) ? 'Modalités : ' + a.conditions : '', note].filter(Boolean).join('\n\n'),
    commune: loc.commune,
    arrondissement: loc.arrondissement,
    quartier: loc.quartier,
    pointRepere: '',
    zoneCaractere: '',
    lat: null, lng: null,
    surface: null,
    chambres: resid ? a.chambres : null,
    salons: resid ? a.salons : null,
    sdb: resid ? a.douches : null,
    douches: resid ? a.douches : null,
    cuisineType: '', doucheType: '', etat: '', numeroBien: '', etage: '', vue: '',
    cloture: a.equipements.includes('Clôturé'),
    materiau: '',
    terrasse: a.equipements.includes('Terrasse'),
    carreaux: a.equipements.includes('Carrelé'),
    couleurMurale: '',
    eau: '', electricite: '', compteur: '',
    equipements: resolveEquip(a.equipements, ctx.ref),
    moyensPaiement: [],
    uniteTarif: a.mode === 'vente' ? '' : 'mois',
    capacitePersonnes: null, typeLit: '', nbChambresCategorie: null,
    photos: [], video: '',
    statut: 'disponible',
    vues: 0,
    dateCreation: ctx.serverTimestamp(),
    dateModification: ctx.serverTimestamp(),
    // --- traçabilité de la source ---
    mode: a.mode,
    source: 'zoomhebdo',
    sourceNom: 'Zoom Hebdo',
    sourceUrl: ctx.sourceUrl,
    sourceRef: a.ref,
    sourceParution: ctx.meta.numero || '',
    sourceDate: ctx.meta.date || '',
    importe: true
  };
}

/* ---------- 2. ANALYSE DU TEXTE (fonctions pures, testables) ---------- */
const CODE_RE = /GA\d{3}\s+\d{6}\s+[A-Z]\d{4}/g;
const UP = 'A-ZÀ-ÖØ-Þ';
const IMMO_WORD = /^(STUDIOS?|CHAMBRES?|MAISON|VILLA|APPARTE-?MENT|APPARTEMENT|TERRAIN|PARCELLE|LOCAL|MAGASIN|BOUTIQUE)$/;
const TYPES = [
  ['studio', /STUDIO/], ['chambre', /CHAMBRE/], ['appartement', /APPART/],
  ['villa', /VILLA/], ['maison', /MAISON/], ['local', /LOCAL|MAGASIN|BOUTIQUE/],
  ['terrain', /TERRAIN|PARCELLE/]
];
const NOT_HOUSING = /salaire|recrute|recherche (?:un|une|des)|cherche (?:un|une|des)|candidat|exp[ée]rience requise/i;
const NUMS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6 };

function stripJunk(s) {
  s = s.replace(/\u00a0/g, ' ');
  const i = s.indexOf('POINTS DE DÉPÔT');
  if (i >= 0) {
    const re = /\+241\s*\d{3}\s*\d{2}\s*\d{2}\s*\d{2}/g;
    re.lastIndex = i; let m, end = -1;
    while ((m = re.exec(s))) end = m.index + m[0].length;
    if (end > 0) s = s.slice(0, i) + ' ' + s.slice(end);
  }
  return s
    .replace(/DÉPÔT DES ANNONCES[\s\S]*?obligatoire pour toute annonce\./g, ' ')
    .replace(/RAPPEL DES CONDITIONS GÉNÉRALES[\s\S]*?élémentaires requises\./g, ' ')
    .replace(/IMPORTANT EXIGEZ UN REÇU[\s\S]*?chez Zoom Hebdo\./g, ' ')
    .replace(/\bZOOM(?:\s+ZOOM)?\s+(?:Immo|Emploi|Véhicule)(?:\s+(?:Immo|Emploi|Véhicule))?/g, ' ')
    .replace(/(?:CHAMBRE\/\s*STUDIO|APPARTEMENT|MAISON|TERRAIN|AUTRE BIEN IMMO|AUTO)\s+À\s+(?:LOUER|VENDRE)(?=\s|$)/g, ' ')
    .replace(/^\s*À\s+(?:LOUER|VENDRE)\s+/, ' ');
}

function fixText(s) {
  // 0) lettres capitales isolées (« L A », « D O », « A U ») recollées : le PDF espace les mots courts des titres justifiés
  s = s.replace(/(?:^|(?<= ))(?:[A-Z] ){1,}[A-Z](?= |$)/g, (m) => m.replace(/ /g, ''));
  s = s.replace(/NZENG[ -]*AY\s*ONG/g, 'NZENG AYONG');
  const unit = new RegExp(`((?:[${UP}0-9'’.\\/+()-]+\\s+){1,6}?)\\1`, 'g');
  // 1) lignes imprimées deux fois (le PDF double chaque ligne de titre)
  s = s.replace(unit, '$1');
  s = s.replace(new RegExp(`((?:[${UP}]\\s){3,}[${UP}])\\s+\\1`, 'g'), '$1');
  // 2) lettres espacées « A L I B A N D E N G » → « ALIBANDENG » (et doublon éventuel)
  s = s.replace(new RegExp(`(?:À\\s)?\\b(?:[${UP}]\\s){3,}[${UP}]\\b`, 'g'), (m) => {
    let pre = ''; let t = m;
    if (/^À\s/.test(t)) { pre = 'À '; t = t.slice(2); }
    t = t.replace(/\s/g, '');
    if (t.endsWith('À')) t = t.slice(0, -1) + ' À';
    return pre + t;
  });
  s = s.replace(new RegExp(`([${UP}]{4,})\\1`, 'g'), '$1');
  // 3) coupures de mots « LALA- LA », « AMÉ- RICAINE », « fon- cier »
  s = s.replace(new RegExp(`([${UP}]{2,})\\s?-\\s([${UP}]{2,})`, 'g'), '$1$2');
  s = s.replace(/([a-zà-ÿ])-\s+([a-zà-ÿ])/g, '$1$2');
  s = s.replace(unit, '$1');
  return s.replace(/\s+/g, ' ').trim();
}

const toNum = (v) => (v == null ? null : (/^\d+$/.test(v) ? +v : NUMS[v.toLowerCase()] || null));

function niceTitle(t) {
  const small = new Set(['à', 'au', 'aux', 'de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'sur']);
  return t.toLowerCase().split(' ').map((w, i) => {
    if (i > 0 && small.has(w)) return w;
    return w.replace(/(^|['’(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  }).join(' ').replace(/\bPk(\d+)/g, 'PK$1').replace(/\bC\.e\.i\b/i, 'C.E.I');
}

function phones(s) {
  const out = [];
  const re = /\b0\d{2}\s?\d{2}\s?\d{2}\s?\d{2}\b/g;
  let m;
  while ((m = re.exec(s))) {
    const d = m[0].replace(/\s/g, '');
    if (!out.includes(d)) out.push(d);
  }
  return out;
}

function parseSegment(seg, code) {
  const s = fixText(stripJunk(seg));
  const ci = s.lastIndexOf('Contact');
  const head = ci >= 0 ? s.slice(0, ci).trim() : s;
  const contactPart = ci >= 0 ? s.slice(ci) : '';

  const toks = head.split(' ');
  const isUp = (t) => new RegExp(`^[${UP}0-9'’.\\/&+()-]+$`).test(t) && new RegExp(`[${UP}]`).test(t);
  const i = toks.findIndex((t) => isUp(t) && IMMO_WORD.test(t.replace(/[.,]/g, '')));
  if (i < 0) return null;
  let a = i; while (a > 0 && isUp(toks[a - 1]) && i - a < 3) a--;
  const isLow = (t) => !!t && /^[a-zà-ÿ]/.test(t);
  let b = i;
  while (b + 1 < toks.length && b - i < 8) {
    const t = toks[b + 1];
    if (/^F?CFA$/.test(t)) break;
    if (isUp(t) || t === '+') { b++; continue; }
    if (/^\d{1,2}$/.test(t) && !isLow(toks[b + 2])) { b++; continue; }
    break;
  }
  const titreRaw = toks.slice(a, b + 1).join(' ').replace(/\s+À$/, ' À');
  const body = toks.slice(b + 1).join(' ').trim();
  if (NOT_HOUSING.test(body)) return null;

  const type = (TYPES.map(([k, re]) => [k, titreRaw.search(re)]).filter(([, p]) => p >= 0)
    .sort((x, y) => x[1] - y[1])[0] || [])[0];
  if (!type) return null;

  const all = titreRaw + ' ' + body;
  const pm = all.match(/(?:Prix|Loyer)\s*:?\s*(\d{1,3}(?:[.\s]\d{3})+|\d{4,})\s*F?\s*CFA/i)
    || all.match(/(\d{1,3}(?:[.\s]\d{3})+)\s*F\s*CFA/i);
  let prix = pm ? parseInt(pm[1].replace(/[.\s]/g, ''), 10) : null;
  const vente = type === 'terrain' || /\bvend\b|à vendre/i.test(body)
    || (prix != null && prix >= 3000000 && !/loyer|caution/i.test(all));
  if (!vente && prix != null && prix > 1500000) prix = null;   // loyer irréaliste : prix lu dans l'annonce voisine

  // quartier : après « À / AU » dans le titre, sinon premier lieu cité dans le texte
  let quartier = '';
  const q = titreRaw.match(/\s(?:À|AU|AUX|DERRIÈRE|PRÈS DE|EN FACE DE)\s+(.+)$/);
  if (q) quartier = niceTitle(q[1].replace(/^(?:LA|LE)\s+/, '').replace(/^L['’]/, ''));
  if (!quartier || /^Louer$/i.test(quartier)) {
    const q2 = body.match(/\b(?:à|au|aux)\s+((?:PK\s?\d+|[A-ZÉÈ][\p{L}'’-]+)(?:\s+(?:[A-Z0-9][\p{L}0-9'’-]*)){0,2})/u);
    quartier = q2 ? q2[1] : '';
  }

  const cm = all.match(/(\d+|une?|deux|trois|quatre|cinq)\s+(?:grandes?\s+)?chambres?/i);
  const sm = all.match(/(\d+|une?|deux|trois)\s+(?:grand\s+|petit\s+)?(?:salon|séjour)/i);
  const dm = all.match(/(\d+|une?|deux|trois)\s+douches?/i);
  const equip = [];
  [[/climatis/i, 'Climatisé'], [/parking/i, 'Parking'], [/gardien/i, 'Gardien'],
   [/wi-?fi/i, 'Wi-Fi'], [/vid[ée]osurveillance|cam[ée]ras?/i, 'Vidéosurveillance'],
   [/forage/i, 'Forage'], [/surpresseur/i, 'Surpresseur'], [/terrasse/i, 'Terrasse'],
   [/carrel/i, 'Carrelé'], [/chauffe-eau/i, 'Chauffe-eau'], [/compteur/i, 'Compteur personnel'],
   [/dans la barri[èe]re|dans la cl[ôo]ture|cl[ôo]tur/i, 'Clôturé']
  ].forEach(([re, l]) => re.test(all) && equip.push(l));

  const modal = body.match(/Modalités\s*:?\s*([^.]*)/i);
  const tels = phones(contactPart);
  const intl = (d) => '241' + d.replace(/^0/, '');
  const fmt = (d) => { const x = intl(d); return `+${x.slice(0, 3)} ${x.slice(3, 5)} ${x.slice(5, 7)} ${x.slice(7, 9)} ${x.slice(9)}`.trim(); };

  return {
    ref: code.replace(/\s+/g, '-'),
    titre: niceTitle(titreRaw),
    type,
    mode: vente ? 'vente' : 'location',
    prix,
    quartier,
    chambres: cm ? toNum(cm[1]) : (/chambre/i.test(all) ? 1 : null),
    salons: sm ? toNum(sm[1]) : null,
    douches: dm ? toNum(dm[1]) : (/douche/i.test(all) ? 1 : null),
    equipements: equip,
    conditions: modal ? modal[1].trim() : '',
    description: body.replace(/\s*Prix\s*:.*?FCFA\.?/i, (m) => m).trim(),
    incomplete: !prix || !tels.length,
    telephone: tels.length ? fmt(tels[0]) : '',
    telephones: tels.map(fmt),
    whatsapp: tels.length ? intl(tels[0]) : ''
  };
}

export function parseZoomPages(pages) {
  const full = pages.map((p) => p.replace(/\s+/g, ' ')).join(' ');
  const nm = full.match(/N°\s*(\d{3,4})\s+du\s+(\d{2}-\d{2}-\d{4})/);
  const meta = { numero: nm ? nm[1] : '', date: nm ? nm[2] : '' };
  const ads = []; const idx = new Map();
  const re = new RegExp(CODE_RE.source, 'g');
  let last = 0, m;
  while ((m = re.exec(full))) {
    const ad = parseSegment(full.slice(last, m.index), m[0]);
    last = m.index + m[0].length;
    if (!ad) continue;
    const key = ad.titre.toLowerCase() + '|' + (ad.prix || '');
    const prev = idx.has(key) ? ads[idx.get(key)] : null;
    if (!prev) { idx.set(key, ads.length); ads.push(ad); continue; }
    if (prev.telephone && ad.telephone && prev.telephone !== ad.telephone) { ads.push(ad); continue; }
    if (!prev.telephone && ad.telephone) ads[idx.get(key)] = ad;   // même annonce (À la une + liste) : on garde la version complète
  }
  return { meta, ads };
}

/* ---------- 3. LECTURE DU PDF / DE LA PARUTION ---------- */
function loadScript(src) {
  return new Promise((ok, ko) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Chargement pdf.js impossible'));
    document.head.appendChild(s);
  });
}

/* Le PDF de Zoom Hebdo imprime les colonnes justifiées lettre par lettre :
   « G A 0 4 3 », « N z e n g - A y o n g », « 1 7 0 . 0 0 0 F C FA ».
   On recolle toute suite de 3 caractères isolés ou plus ; sinon les codes
   d'annonce (GA043 261203 L0001) ne sont plus reconnus et presque rien n'est trouvé. */
function despace(s) {
  if (!/ \S(?: |$)/.test(s)) return s;
  const out = []; let run = [];
  const flush = () => { if (run.length >= 3) out.push(run.join('')); else out.push(...run); run = []; };
  for (const w of s.split(' ')) { if (w.length === 1) run.push(w); else { flush(); out.push(w); } }
  flush();
  return out.join(' ').replace(/FC FA/g, 'FCFA');
}

/* ---------- 3b. PHOTOS D'ORIGINE (annonces avec photo dans le PDF) ---------- */
const CLOUD = { name: 'enpphgwu', preset: 'malaga_photos' };   // mêmes réglages que publier.html
const photosByRef = new Map();                                  // code d'annonce → [Blob JPEG]
const mulM = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];

/* Position de chaque image de la page (repère PDF) */
export function placeImages(ops, OPS) {
  const out = []; let ctm = [1, 0, 0, 1, 0, 0]; const st = [];
  ops.fnArray.forEach((fn, i) => {
    const ar = ops.argsArray[i];
    if (fn === OPS.save) st.push(ctm);
    else if (fn === OPS.restore) ctm = st.pop() || ctm;
    else if (fn === OPS.transform) ctm = mulM(ctm, ar);
    else if (fn === OPS.paintFormXObjectBegin) { st.push(ctm); if (ar && ar[0]) ctm = mulM(ctm, ar[0]); }
    else if (fn === OPS.paintFormXObjectEnd) ctm = st.pop() || ctm;
    else if (fn === OPS.paintImageXObject) {
      out.push({ id: ar[0], iw: ar[1], ih: ar[2], w: Math.abs(ctm[0]), h: Math.abs(ctm[3]),
        x: Math.min(ctm[4], ctm[4] + ctm[0]), y: Math.min(ctm[5], ctm[5] + ctm[3]) });
    }
  });
  return out;
}

/* Rattache chaque photo à l'annonce dont le code se trouve juste en dessous, dans la même colonne */
export function photosParCode(places, items, pageW) {
  const res = new Map();
  places.filter((p) => p.iw >= 150 && p.ih >= 100 && p.w < pageW * 0.45 && p.w / p.h > 0.7 && p.w / p.h < 2.5)
    .forEach((p) => {
      const below = items.filter((t) => t.str.trim() && t.transform[5] < p.y + 2
        && t.transform[4] >= p.x - 20 && t.transform[4] <= p.x + p.w)
        .sort((a, b) => b.transform[5] - a.transform[5]);
      const txt = below.slice(0, 200).map((t) => despace(t.str)).join(' ').replace(/\s+/g, ' ');
      const m = new RegExp(CODE_RE.source).exec(txt);
      if (!m) return;
      const ref = m[0].replace(/\s+/g, '-');
      const arr = res.get(ref) || [];
      if (!arr.some((q) => q.id === p.id) && arr.length < 3) arr.push(p);
      res.set(ref, arr);
    });
  res.forEach((arr) => arr.sort((a, b) => a.x - b.x));
  return res;
}

async function imageToBlob(page, id) {
  const img = await new Promise((ok, ko) => {
    const t = setTimeout(() => ko(new Error('image illisible')), 8000);
    page.objs.get(id, (o) => { clearTimeout(t); ok(o); });
  });
  const tmp = document.createElement('canvas'); tmp.width = img.width; tmp.height = img.height;
  const tc = tmp.getContext('2d');
  if (img.bitmap) tc.drawImage(img.bitmap, 0, 0);
  else {
    const n = img.width * img.height; const d = new Uint8ClampedArray(n * 4);
    if (img.kind === 3) d.set(img.data.subarray(0, n * 4));
    else if (img.kind === 2) for (let i = 0, j = 0; i < n; i++, j += 3) { d[i * 4] = img.data[j]; d[i * 4 + 1] = img.data[j + 1]; d[i * 4 + 2] = img.data[j + 2]; d[i * 4 + 3] = 255; }
    else return null;
    tc.putImageData(new ImageData(d, img.width, img.height), 0, 0);
  }
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(tmp, 0, 0);
  return new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.92));
}

const PHOTO_GENERIQUE = 'https://placehold.co/800x600?text=Photo+%C3%A0+ajouter';
async function photoParDefaut(type) {
  try { if (window.chargerPhotosDefaut) await window.chargerPhotosDefaut(); } catch (e) { /* ignore */ }
  return (window.MALAGA_PHOTOS_DEFAUT && window.MALAGA_PHOTOS_DEFAUT.obtenir(type)) || PHOTO_GENERIQUE;
}

async function uploadPhoto(blob) {
  const fd = new FormData();
  fd.append('file', new File([blob], 'zoomhebdo.jpg', { type: 'image/jpeg' }));
  fd.append('upload_preset', CLOUD.preset);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD.name}/auto/upload`, { method: 'POST', body: fd });
  if (!r.ok) throw new Error('Échec de l\'envoi vers Cloudinary');
  return (await r.json()).secure_url;
}

async function pdfToPages(buf) {
  await loadScript(PDFJS_URL);
  const lib = window.pdfjsLib;
  lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const pdf = await lib.getDocument({ data: buf }).promise;
  photosByRef.clear();
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const c = await (await pdf.getPage(n)).getTextContent();
    pages.push(c.items.map((it) => despace(it.str) + ' ').join(''));
    try {                                   // photos d'origine des annonces de cette page
      const pg = await pdf.getPage(n);
      const found = photosParCode(placeImages(await pg.getOperatorList(), lib.OPS), c.items, pg.view[2]);
      for (const [ref, arr] of found) {
        const blobs = [];
        for (const p of arr) { try { const b = await imageToBlob(pg, p.id); if (b) blobs.push(b); } catch (e) { console.warn('photo ignorée', e); } }
        if (blobs.length) photosByRef.set(ref, blobs);
      }
    } catch (e) { console.warn('photos non lues', e); }
  }
  return pages;
}

async function viaProxy(url, proxy, kind) {
  const target = proxy ? proxy + (proxy.includes('?') ? '' : '?url=') + encodeURIComponent(url) : url;
  const r = await fetch(target);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return kind === 'buf' ? r.arrayBuffer() : r.text();
}

async function pdfFromParution(url, proxy) {
  const html = await viaProxy(url, proxy, 'text');
  const m = html.match(/(?:href|src|data-url|data-pdf)=["']([^"']+\.pdf[^"']*)["']/i)
    || html.match(/https?:\/\/[^"'\s<>]+\.pdf[^"'\s<>]*/i);
  if (!m) throw new Error('PDF introuvable sur la page de la parution');
  const pdfUrl = new URL(m[1] || m[0], url).href;
  return viaProxy(pdfUrl, proxy, 'buf');
}

/* ---------- 4. INTERFACE (bouton vert + fenêtre) ---------- */
const CSS = `
.zi-btn{display:block;width:100%;box-sizing:border-box;margin:10px 0;padding:14px;border:0;border-radius:14px;
 background:linear-gradient(135deg,#009E60,#007a4a);color:#fff;font:700 18px/1.2 inherit;font-family:inherit;
 box-shadow:0 4px 12px rgba(0,158,96,.3);cursor:pointer}
.zi-ov{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:99999;display:flex;align-items:flex-end;justify-content:center}
.zi-box{background:var(--card,#fff);color:var(--text,#16231d);width:100%;max-width:560px;max-height:92vh;overflow:auto;
 border-radius:20px 20px 0 0;padding:18px;box-sizing:border-box;font-family:inherit}
.zi-box h3{margin:0 0 6px;color:#009E60;font-size:20px}
.zi-box input[type=text],.zi-box input[type=file]{width:100%;box-sizing:border-box;padding:10px;margin:6px 0 10px;border:1px solid #9bc9b3;border-radius:10px;font:inherit;background:transparent;color:inherit}
.zi-row{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid rgba(0,158,96,.2)}
.zi-row small{opacity:.75;display:block}
.zi-go{display:block;width:100%;padding:13px;border:0;border-radius:12px;background:#009E60;color:#fff;font:700 16px inherit;font-family:inherit;margin-top:10px}
.zi-go[disabled]{opacity:.5}
.zi-sec{background:transparent;border:1px solid #009E60;color:#009E60}
.zi-msg{margin:8px 0;font-size:14px}
`;

export function initZoomImport(opts) {
  const { db, doc, getDoc, setDoc, serverTimestamp, auth } = opts;
  const ref = opts.ref || {};
  const collectionName = opts.collectionName || 'annonces';
  const proxy = opts.proxy || '';
  const map = opts.mapDoc || mapDoc;
  const extra = opts.defaults || {};

  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  const btn = document.createElement('button');
  btn.className = 'zi-btn'; btn.type = 'button';
  btn.textContent = '📰 Importer depuis Zoom Hebdo';
  const anchor = [...document.querySelectorAll('button,a')].find((e) => /Publier une annonce/i.test(e.textContent));
  if (anchor) anchor.parentNode.insertBefore(btn, anchor);
  else { btn.style.cssText += 'position:fixed;bottom:80px;left:16px;right:16px;width:auto;z-index:9999'; document.body.appendChild(btn); }
  btn.addEventListener('click', openModal);

  function openModal() {
    const ov = document.createElement('div'); ov.className = 'zi-ov';
    ov.innerHTML = `<div class="zi-box">
      <h3>📰 Import Zoom Hebdo</h3>
      <div class="zi-msg">Choisis le PDF de la parution, ou colle son lien.</div>
      <input type="file" accept="application/pdf" id="ziFile">
      <input type="text" id="ziUrl" value="${DEFAULT_PARUTION}" placeholder="Lien de la parution">
      <label class="zi-msg"><input type="checkbox" id="ziSales"> Inclure aussi les ventes (terrains, maisons à vendre)</label>
      <button class="zi-go" id="ziRun">Analyser</button>
      <button class="zi-go zi-sec" id="ziFix">🔧 Corriger les annonces Zoom déjà publiées</button>
      <button class="zi-go zi-sec" id="ziClose">Fermer</button>
      <div id="ziOut"></div></div>`;
    document.body.appendChild(ov);
    const $ = (id) => ov.querySelector('#' + id);
    $('ziClose').onclick = () => ov.remove();
    $('ziFix').onclick = () => corriger($);
    $('ziRun').onclick = () => analyse($, ov);
  }


  /* Remet à jour les annonces Zoom déjà publiées : titre, commune/arrondissement/quartier, photo générique du type */
  async function corriger($) {
    const out = $('ziOut'); const bt = $('ziFix');
    bt.disabled = true; out.innerHTML = '<div class="zi-msg">⏳ Correction en cours…</div>';
    try {
      const snap = await window.dbAdmin.collection(collectionName).where('source', '==', 'zoomhebdo').get();
      let n = 0, lot = window.dbAdmin.batch(), k = 0;
      for (const d of snap.docs) {
        const x = d.data(); const up = {};
        const titre = reparerTitre(x.titre);
        if (titre !== x.titre) up.titre = titre;
        const quartierSrc = reparerTitre(x.quartier || '');
        const l = localiser({ titre, quartier: quartierSrc });
        if (l.commune !== x.commune) up.commune = l.commune;
        if (l.arrondissement && l.arrondissement !== x.arrondissement) up.arrondissement = l.arrondissement;
        const qFinal = l.quartier || quartierSrc;
        if (qFinal && qFinal !== x.quartier) up.quartier = qFinal;
        const vide = !Array.isArray(x.photos) || !x.photos.length || (x.photos.length === 1 && /placehold\.co/.test(x.photos[0] || ''));
        if (vide) { const p = await photoParDefaut(x.type); if (p && p !== (x.photos || [])[0]) up.photos = [p]; }
        if (!Object.keys(up).length) continue;
        up.dateModification = firebase.firestore.FieldValue.serverTimestamp();
        lot.update(d.ref, up); n++; k++;
        if (k === 15) { await lot.commit(); lot = window.dbAdmin.batch(); k = 0; }
      }
      if (k) await lot.commit();
      out.innerHTML = `<div class="zi-msg">✅ ${n} annonce(s) corrigée(s) sur ${snap.size}.</div>`;
    } catch (e) { console.error(e); out.innerHTML = `<div class="zi-msg">❌ ${e.message}</div>`; }
    bt.disabled = false;
  }

  async function analyse($) {
    const out = $('ziOut'); const run = $('ziRun');
    run.disabled = true; out.innerHTML = '<div class="zi-msg">⏳ Lecture du journal…</div>';
    try {
      const file = $('ziFile').files[0];
      let buf, sourceUrl = $('ziUrl').value.trim() || DEFAULT_PARUTION;
      if (file) {
        buf = await file.arrayBuffer();
        const fm = file.name.match(/ZOOM_HEBDO_\d+_(\d+)/i);
        if (fm && !$('ziUrl').dataset.touched) sourceUrl = 'https://www.zoomhebdo.com/parution/' + fm[1];
      } else {
        try { buf = await pdfFromParution(sourceUrl, proxy); }
        catch (e) {
          throw new Error('Impossible de lire le lien depuis le navigateur (' + e.message +
            '). Télécharge le PDF puis choisis-le avec le champ fichier ci-dessus.');
        }
      }
      const { meta, ads } = parseZoomPages(await pdfToPages(buf));
      const withSales = $('ziSales').checked;
      const list = ads.filter((a) => a.telephone && (withSales || a.mode === 'location'));
      list.forEach((a) => { a.photoBlobs = photosByRef.get(a.ref) || []; });
      if (!list.length) { out.innerHTML = '<div class="zi-msg">Aucune annonce immobilière trouvée.</div>'; run.disabled = false; return; }
      out.innerHTML = `<div class="zi-msg"><b>${list.length}</b> annonce(s) trouvée(s) — n°${meta.numero || '?'} du ${meta.date || '?'}. Les ⚠️ sont incomplètes (prix ou contact manquant) : elles ne sont pas cochées.</div>` +
        list.map((a, i) => `<label class="zi-row"><input type="checkbox" data-i="${i}" ${a.incomplete ? '' : 'checked'}>
          <span><b>${a.titre}</b>${a.incomplete ? ' ⚠️' : ''}<small>${a.mode === 'vente' ? 'Vente' : 'Location'} · ${a.prix ? a.prix.toLocaleString('fr-FR') + ' FCFA' : 'prix ?'} · ${a.quartier || 'quartier ?'}</small>
          <small>${a.chambres ?? '?'} ch · ${a.telephone || 'sans contact'}</small>${a.photoBlobs.length ? '<small>📷 ' + a.photoBlobs.length + ' photo(s) du journal</small>' + a.photoBlobs.map((b) => '<img src="' + URL.createObjectURL(b) + '" style="height:52px;border-radius:6px;margin:4px 4px 0 0">').join('') : ''}</span></label>`).join('') +
        '<button class="zi-go" id="ziSave">✅ Publier la sélection</button>';
      out.querySelector('#ziSave').onclick = () => save(out, list, { meta, sourceUrl });
    } catch (e) {
      out.innerHTML = `<div class="zi-msg">❌ ${e.message}</div>`;
    }
    run.disabled = false;
  }

  async function save(out, list, ctx) {
    const picked = [...out.querySelectorAll('input[data-i]:checked')].map((c) => list[+c.dataset.i]);
    const owner = auth && auth.currentUser;
    if (!owner) { out.insertAdjacentHTML('afterbegin', '<div class="zi-msg">❌ Connecte-toi d\'abord en admin.</div>'); return; }
    ctx = { ...ctx, owner, ref, serverTimestamp };
    const bt = out.querySelector('#ziSave'); bt.disabled = true;
    let ok = 0, dup = 0, ko = 0;
    for (const a of picked) {
      bt.textContent = `⏳ ${ok + dup + ko}/${picked.length}…`;
      try {
        const dref = doc(db, collectionName, 'zh-' + a.ref);
        if ((await getDoc(dref)).exists()) { dup++; continue; }
        const urls = [];
        for (const b of (a.photoBlobs || [])) {
          try { urls.push(await uploadPhoto(b)); } catch (e) { console.error('photo', e); }
        }
        const data = { ...map(a, ctx), ...extra };
        data.photos = urls.length ? urls : [await photoParDefaut(data.type)];      // photo d'origine du journal ; sinon photo par défaut du type
        await setDoc(dref, data);
        ok++;
      } catch (e) { console.error(e); ko++; }
    }
    bt.textContent = `✅ ${ok} ajoutée(s) · ${dup} déjà présente(s)` + (ko ? ` · ${ko} erreur(s)` : '');
  }
}
