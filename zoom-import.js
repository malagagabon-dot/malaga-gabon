/* ============================================================
   MALAGA — Import des annonces immobilières de ZOOM HEBDO
   Bouton vert dans le panneau admin → analyse le PDF (ou la
   parution via lien) → aperçu → enregistrement dans Firestore,
   avec le lien source, sans doublons.
   ============================================================ */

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

/* Document Firestore : mêmes champs que publier.html */
export function mapDoc(a, ctx) {
  const resid = a.type !== 'terrain' && a.type !== 'local';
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
    commune: resolveCommune(a, ctx.ref),
    arrondissement: '',
    quartier: a.quartier || '',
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
    .replace(/(?:CHAMBRE\/\s*STUDIO|APPARTEMENT|MAISON|TERRAIN|(?:AUTRE )?BIEN IMMO|AUTO)\s+À\s*(?:LOUER|VENDRE)(?=\s|$)/g, ' ')
    .replace(/^\s*À\s*(?:LOUER|VENDRE)\s+/, ' ');
}

function fixText(s) {
  const unit = new RegExp(`((?:[${UP}0-9'’.\\/+()-]+\\s+){1,6}?)\\1`, 'g');
  // 1) lignes imprimées deux fois (le PDF double chaque ligne de titre)
  s = s.replace(unit, '$1');
  s = s.replace(new RegExp(`((?:[${UP}]\\s){3,}[${UP}])\\s+\\1`, 'g'), '$1');
  // 2) lettres espacées « A L I B A N D E N G » → « ALIBANDENG » (et doublon éventuel)
  s = s.replace(new RegExp(`(?:À\\s)?\\b(?:[${UP}]\\s){2,}[${UP}]\\b`, 'g'), (m) => {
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
  const prix = pm ? parseInt(pm[1].replace(/[.\s]/g, ''), 10) : null;
  const vente = type === 'terrain' || /\bvend\b|à vendre/i.test(body)
    || (prix != null && prix >= 3000000 && !/loyer|caution/i.test(all));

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
  let full = pages.map((p) => p.replace(/\s+/g, ' ')).join(' ');
  // pdf.js rend parfois les codes lettre par lettre : « G A 0 3 3 2 6 1 2 0 3 L 0 0 2 5 »
  full = full.replace(/G\s?A\s?(\d)\s?(\d)\s?(\d)\s+(\d)\s?(\d)\s?(\d)\s?(\d)\s?(\d)\s?(\d)\s+([A-Z])\s?(\d)\s?(\d)\s?(\d)\s?(\d)/g,
    (m, ...g) => `GA${g[0]}${g[1]}${g[2]} ${g.slice(3, 9).join('')} ${g[9]}${g.slice(10, 14).join('')}`);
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

/* Reconstruit le texte d'une page à partir des éléments pdf.js :
   les lettres espacées d'un même mot (« M A Z D A ») sont recollées, les vrais
   espaces entre mots sont gardés, et un changement de ligne devient un espace. */
export function itemsToText(items) {
  let out = '', lastY = null;
  const vus = new Set();
  for (const it of items) {
    let t = it.str;
    const y = it.transform ? it.transform[5] : it.y;
    const x = it.transform ? it.transform[4] : it.x;
    // le PDF imprime chaque titre deux fois au même endroit : on ignore la copie
    const cle = t + '|' + Math.round(x) + '|' + Math.round(y);
    if (t.trim() !== '' && vus.has(cle)) continue;
    vus.add(cle);
    if (t.trim() === '') { if (!out.endsWith(' ')) out += ' '; continue; }
    if (lastY !== null && Math.abs(y - lastY) > 2 && !out.endsWith(' ')) out += ' ';
    lastY = y;
    if (/^(?:\S ){2,}\S$/.test(t) || new RegExp(`^[${UP}] [${UP}]$`).test(t)) t = t.replace(/ /g, '');
    out += t;
    if (it.hasEOL && !out.endsWith(' ')) out += ' ';
  }
  return out;
}

async function pdfToPages(buf) {
  await loadScript(PDFJS_URL);
  const lib = window.pdfjsLib;
  lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const pdf = await lib.getDocument({ data: buf }).promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const c = await (await pdf.getPage(n)).getTextContent();
    pages.push(itemsToText(c.items));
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

/* ---------- 3 bis. MESSAGE WHATSAPP AUX MEMBRES ---------- */
export const SITE_URL = 'https://malagagabon-dot.github.io/malaga-gabon/';
const LAST_KEY = 'malagaZoomDernierImport';
const PLURIEL = { studio: ['studio', 'studios'], chambre: ['chambre', 'chambres'], appartement: ['appartement', 'appartements'],
  maison: ['maison', 'maisons'], villa: ['villa', 'villas'], local: ['local commercial', 'locaux commerciaux'], terrain: ['terrain', 'terrains'] };

export function summarize(ads, meta) {
  const types = {}; const quartiers = {}; const prix = [];
  ads.forEach((a) => {
    types[a.type] = (types[a.type] || 0) + 1;
    if (a.quartier) quartiers[a.quartier] = (quartiers[a.quartier] || 0) + 1;
    if (a.prix && a.mode !== 'vente') prix.push(a.prix);
  });
  return {
    n: ads.length, types, meta: meta || {},
    quartiers: Object.entries(quartiers).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([q]) => q),
    min: prix.length ? Math.min(...prix) : null, max: prix.length ? Math.max(...prix) : null
  };
}
function saveLast(sum) { try { localStorage.setItem(LAST_KEY, JSON.stringify(sum)); } catch (e) { /* ignoré */ } }
function loadLast() { try { return JSON.parse(localStorage.getItem(LAST_KEY)) || null; } catch (e) { return null; } }

const fcfa = (n) => Number(n).toLocaleString('fr-FR').replace(/\u202f/g, ' ') + ' FCFA';

export function buildMessage(sum, n) {
  const total = n || (sum && sum.n) || 0;
  const s = total > 1 ? 's' : '';
  const lignes = [];
  lignes.push('🏠 *MALAGA — Nouvelles annonces disponibles !*', '', 'Bonjour {prenom},', '');
  lignes.push(`*${total} nouvelle${s} annonce${s}* de logement ${total > 1 ? 'viennent' : 'vient'} d'être ajoutée${s} à la liste publique de MALAGA` +
    (sum && sum.meta && sum.meta.numero ? ` (journal Zoom Hebdo n°${sum.meta.numero}${sum.meta.date ? ' du ' + sum.meta.date : ''}).` : '.'));
  if (sum && sum.types && Object.keys(sum.types).length) {
    lignes.push('', '📋 *Au programme :*');
    Object.entries(sum.types).sort((x, y) => y[1] - x[1]).forEach(([t, c]) => {
      const lab = PLURIEL[t] || [t, t + 's'];
      lignes.push(`• ${c} ${c > 1 ? lab[1] : lab[0]}`);
    });
  }
  if (sum && sum.min) lignes.push('', `💰 Loyers de ${fcfa(sum.min)}${sum.max && sum.max !== sum.min ? ' à ' + fcfa(sum.max) : ''}`);
  if (sum && sum.quartiers && sum.quartiers.length) lignes.push(`📍 Quartiers : ${sum.quartiers.join(', ')}`);
  lignes.push('', `👉 Voir les annonces : ${SITE_URL}`, '',
    '💡 Filtrez par quartier, budget et nombre de chambres, puis contactez directement le propriétaire depuis la fiche.', '',
    'Vous recevez ce message car vous êtes inscrit(e) sur MALAGA. Pour ne plus en recevoir, répondez STOP.', '',
    '— L\'équipe MALAGA');
  return lignes.join('\n');
}

/* Numéro gabonais → format international sans « + » pour wa.me */
export function normPhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('241')) return d.length === 11 ? d : '';
  if (d.startsWith('0')) d = d.slice(1);
  return d.length === 8 ? '241' + d : '';
}

/* ---------- 4. INTERFACE (bouton vert + fenêtre) ---------- */
const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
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
.zi-row .zi-t,.zi-row .zi-q{margin:0 0 6px;padding:8px;font-size:14px}
.zi-go{display:block;width:100%;padding:13px;border:0;border-radius:12px;background:#009E60;color:#fff;font:700 16px inherit;font-family:inherit;margin-top:10px}
.zi-go[disabled]{opacity:.5}
.zi-sec{background:transparent;border:1px solid #009E60;color:#009E60}
.zi-msg{margin:8px 0;font-size:14px}
.zi-box textarea{width:100%;box-sizing:border-box;min-height:220px;padding:10px;border:1px solid #9bc9b3;border-radius:10px;font:14px/1.4 inherit;font-family:inherit;background:transparent;color:inherit}
.zi-box input[type=number]{width:100%;box-sizing:border-box;padding:10px;margin:6px 0 10px;border:1px solid #9bc9b3;border-radius:10px;font:inherit;background:transparent;color:inherit}
.zi-wa{display:inline-block;padding:8px 12px;border-radius:10px;background:#25D366;color:#fff;font-weight:700;text-decoration:none;font-size:14px;white-space:nowrap}
.zi-wa.done{background:#9aa7a0}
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

  /* ----- Bouton 2 : prévenir les membres par WhatsApp ----- */
  const btnWa = document.createElement('button');
  btnWa.className = 'zi-btn'; btnWa.type = 'button';
  btnWa.style.cssText += ';background:#fff;color:#007a4a;border:2px solid #009E60;box-shadow:none';
  btnWa.textContent = '📣 Prévenir les membres (WhatsApp)';
  btn.parentNode.insertBefore(btnWa, btn.nextSibling);
  btnWa.addEventListener('click', () => openWhatsApp());

  async function openWhatsApp() {
    const last = loadLast();
    const ov = document.createElement('div'); ov.className = 'zi-ov';
    ov.innerHTML = `<div class="zi-box">
      <h3>📣 Prévenir les membres</h3>
      <div class="zi-msg">Chaque membre inscrit avec un numéro reçoit le message sur WhatsApp. WhatsApp s'ouvre un membre à la fois : tu appuies sur « Envoyer » dans WhatsApp, puis tu reviens ici.</div>
      <label class="zi-msg">Nombre d'annonces ajoutées</label>
      <input type="number" id="waN" min="1" value="${last ? last.n : ''}" placeholder="ex. 18">
      <label class="zi-msg">Message (modifiable — {prenom} est remplacé pour chaque membre)</label>
      <textarea id="waMsg"></textarea>
      <button class="zi-go zi-sec" id="waRegen">🔄 Regénérer le message</button>
      <button class="zi-go zi-sec" id="waCopy">📋 Copier le message</button>
      <div id="waList"><div class="zi-msg">⏳ Chargement des membres…</div></div>
      <button class="zi-go zi-sec" id="waClose">Fermer</button></div>`;
    document.body.appendChild(ov);
    const $ = (id) => ov.querySelector('#' + id);
    const msg = $('waMsg');
    const regen = () => { msg.value = buildMessage(last, parseInt($('waN').value, 10) || (last && last.n) || 0); };
    regen();
    $('waRegen').onclick = regen;
    $('waN').oninput = regen;
    $('waCopy').onclick = async () => { try { await navigator.clipboard.writeText(msg.value.replace(/\{prenom\}/g, '')); $('waCopy').textContent = '✅ Copié'; } catch (e) { msg.select(); } };
    $('waClose').onclick = () => ov.remove();

    // lot d'envoi : permet de reprendre où on s'était arrêté
    const lot = 'malagaWaEnvoyes:' + (last && last.meta && last.meta.numero ? last.meta.numero : 'manuel');
    const dejaEnvoyes = () => { try { return new Set(JSON.parse(localStorage.getItem(lot)) || []); } catch (e) { return new Set(); } };
    const marquer = (id) => { const s = dejaEnvoyes(); s.add(id); try { localStorage.setItem(lot, JSON.stringify([...s])); } catch (e) { /* ignoré */ } };

    let membres = [];
    try {
      const snap = await window.dbAdmin.collection('users').get();
      let sansNumero = 0;
      snap.docs.forEach((d) => {
        const u = d.data();
        if (u.demo === true || u.role === 'admin' || u.isAdmin === true || u.optOutWhatsapp === true) return;
        const num = normPhone(u.whatsapp) || normPhone(u.tel) || normPhone(u.telephone) || normPhone(u.phone);
        if (!num) { sansNumero++; return; }
        const nom = (u.prenom || (u.nom || '').split(' ')[0] || u.raisonSociale || '').trim();
        membres.push({ id: d.id, nom, complet: u.nom || u.raisonSociale || nom, num });
      });
      membres = [...new Map(membres.slice().reverse().map((m) => [m.num, m])).values()].reverse();   // un seul envoi par numéro
      ov.dataset.sansNumero = sansNumero;
    } catch (e) {
      console.error(e);
      $('waList').innerHTML = '<div class="zi-msg">❌ Impossible de lire les membres : ' + esc(e.message) + '</div>';
      return;
    }

    const rendre = () => {
      const faits = dejaEnvoyes();
      const reste = membres.filter((m) => !faits.has(m.id));
      $('waList').innerHTML =
        `<div class="zi-msg"><b>${membres.length}</b> membre(s) avec un numéro valide` +
        (+ov.dataset.sansNumero ? ` · ${ov.dataset.sansNumero} sans numéro (ignorés)` : '') +
        ` · ${faits.size} déjà contacté(s)</div>` +
        (reste.length ? `<button class="zi-go" id="waNext">▶ Envoyer au suivant (${esc(reste[0].complet || reste[0].num)})</button>` : '<div class="zi-msg">✅ Tous les membres ont été contactés.</div>') +
        membres.map((m) => `<div class="zi-row"><div style="flex:1"><b>${esc(m.complet || '—')}</b><small>+${m.num}</small></div>
          <a class="zi-wa ${faits.has(m.id) ? 'done' : ''}" data-id="${esc(m.id)}" href="#">${faits.has(m.id) ? '✔ Renvoyer' : '💬 Envoyer'}</a></div>`).join('');
      const ouvrir = (m) => {
        const texte = msg.value.replace(/\{prenom\}/g, m.nom || '').replace(/Bonjour ,/, 'Bonjour,');
        window.open('https://wa.me/' + m.num + '?text=' + encodeURIComponent(texte), '_blank');
        marquer(m.id); setTimeout(rendre, 400);
      };
      ov.querySelectorAll('.zi-wa').forEach((a) => {
        a.onclick = (ev) => { ev.preventDefault(); ouvrir(membres.find((m) => m.id === a.dataset.id)); };
      });
      const nx = ov.querySelector('#waNext');
      if (nx) nx.onclick = () => ouvrir(reste[0]);
    };
    rendre();
  }

  function openModal() {
    const ov = document.createElement('div'); ov.className = 'zi-ov';
    ov.innerHTML = `<div class="zi-box">
      <h3>📰 Import Zoom Hebdo</h3>
      <div class="zi-msg">Choisis le PDF de la parution, ou colle son lien.</div>
      <input type="file" accept="application/pdf" id="ziFile">
      <input type="text" id="ziUrl" value="${DEFAULT_PARUTION}" placeholder="Lien de la parution">
      <label class="zi-msg"><input type="checkbox" id="ziSales"> Inclure aussi les ventes (terrains, maisons à vendre)</label>
      <button class="zi-go" id="ziRun">Analyser</button>
      <button class="zi-go zi-sec" id="ziClose">Fermer</button>
      <div id="ziOut"></div></div>`;
    document.body.appendChild(ov);
    const $ = (id) => ov.querySelector('#' + id);
    $('ziClose').onclick = () => ov.remove();
    $('ziRun').onclick = () => analyse($, ov);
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
      const list = ads.filter((a) => withSales || a.mode === 'location');
      if (!list.length) { out.innerHTML = '<div class="zi-msg">Aucune annonce immobilière trouvée.</div>'; run.disabled = false; return; }
      out.innerHTML = `<div class="zi-msg"><b>${list.length}</b> annonce(s) trouvée(s) — n°${meta.numero || '?'} du ${meta.date || '?'}. Corrige le titre ou le quartier si besoin. Les ⚠️ (prix ou contact manquant) ne sont pas cochées.</div>` +
        list.map((a, i) => `<div class="zi-row"><input type="checkbox" data-i="${i}" ${a.incomplete ? '' : 'checked'}>
          <div style="flex:1;min-width:0">
            <input type="text" class="zi-t" value="${esc(a.titre)}" aria-label="Titre">
            <input type="text" class="zi-q" value="${esc(a.quartier)}" placeholder="Quartier ?" aria-label="Quartier">
            <small>${a.incomplete ? '⚠️ ' : ''}${a.mode === 'vente' ? 'Vente' : 'Location'} · ${a.prix ? a.prix.toLocaleString('fr-FR') + ' FCFA' : 'prix ?'} · ${a.chambres ?? '?'} ch · ${esc(a.telephone || 'sans contact')}</small>
          </div></div>`).join('') +
        '<button class="zi-go" id="ziSave">✅ Publier la sélection</button>';
      out.querySelector('#ziSave').onclick = () => save(out, list, { meta, sourceUrl });
    } catch (e) {
      out.innerHTML = `<div class="zi-msg">❌ ${e.message}</div>`;
    }
    run.disabled = false;
  }

  async function save(out, list, ctx) {
    const picked = [...out.querySelectorAll('input[data-i]:checked')].map((c) => {
      const a = list[+c.dataset.i], row = c.closest('.zi-row');
      return { ...a, titre: row.querySelector('.zi-t').value.trim() || a.titre, quartier: row.querySelector('.zi-q').value.trim() };
    });
    const owner = auth && auth.currentUser;
    if (!owner) { out.insertAdjacentHTML('afterbegin', '<div class="zi-msg">❌ Connecte-toi d\'abord en admin.</div>'); return; }
    ctx = { ...ctx, owner, ref, serverTimestamp };
    const bt = out.querySelector('#ziSave'); bt.disabled = true;
    let ok = 0, dup = 0, ko = 0; const saved = [];
    for (const a of picked) {
      bt.textContent = `⏳ ${ok + dup + ko}/${picked.length}…`;
      try {
        const dref = doc(db, collectionName, 'zh-' + a.ref);
        if ((await getDoc(dref)).exists()) { dup++; continue; }
        await setDoc(dref, { ...map(a, ctx), ...extra });
        ok++; saved.push(a);
      } catch (e) { console.error(e); ko++; }
    }
    bt.textContent = `✅ ${ok} ajoutée(s) · ${dup} déjà présente(s)` + (ko ? ` · ${ko} erreur(s)` : '');
    if (ok) {
      saveLast(summarize(saved, ctx.meta));
      out.insertAdjacentHTML('beforeend', '<button class="zi-go" id="ziWa">📣 Prévenir les membres sur WhatsApp</button>');
      out.querySelector('#ziWa').onclick = () => openWhatsApp();
    }
  }
}
