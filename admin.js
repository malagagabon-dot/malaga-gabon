/* ═══════════════════════════════════════════════════════════
   MALAGA – admin.js
   Panneau d'administration — authentification Firebase réelle
   (compte admin unique).
   Annonces, Utilisateurs, Signalements & Messages : branchés EN TEMPS
   RÉEL sur Firestore (collections "annonces", "users", "signalements",
   "messages"). Les deux dernières sont alimentées par le site public
   via contact-signalement.js (formulaires du menu "Nous écrire" et
   "Signaler un problème").
   Réservations : branchées en temps réel via reservations-admin.js.
═══════════════════════════════════════════════════════════ */

'use strict';

const ADMIN_EMAIL = 'malagagabon@gmail.com';

/* ══════════ Lit plusieurs noms de champ possibles pour un même document
   (les pages du site public peuvent nommer les champs différemment) ══════════ */
/* Lit plusieurs noms de champ possibles, en priorisant le schéma réel du site
   public (voir app.js) : commune, quartier, arrondissement, proprietaireNom,
   description, equipements... Les anciens noms restent en repli. */
function champ(obj, ...cles) {
  for (const c of cles) {
    if (obj && obj[c] !== undefined && obj[c] !== null && obj[c] !== '') return obj[c];
  }
  return undefined;
}
function texte(obj, ...cles) { return champ(obj, ...cles) ?? '—'; }
function nombre(obj, ...cles) { const v = champ(obj, ...cles); return typeof v === 'number' ? v : (parseInt(v) || 0); }

/* ══════════ SÉCURITÉ : échappement HTML ══════════
   Empêche l'injection de code (XSS) via des données saisies par les
   utilisateurs (titres d'annonces, noms, messages...) puis affichées
   avec innerHTML. Utiliser sur TOUTE valeur d'origine utilisateur avant
   de l'insérer dans un template HTML. Exposée sur window pour être
   utilisable aussi par reservations-admin.js (script classique, même
   portée globale). */
function escapeHTML(valeur) {
  const div = document.createElement('div');
  div.textContent = valeur === undefined || valeur === null ? '' : String(valeur);
  return div.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
window.escapeHTML = escapeHTML;
function photoSure(u) { const s = String(u || ''); return s.startsWith('https://res.cloudinary.com/enpphgwu/') ? escapeHTML(s) : ''; }
function gpsSur(p) { return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng); }
function idSur(v) { const s = String(v ?? ''); return /["'\\<>&\r\n\u2028\u2029]/.test(s) ? '' : s; }

let currentUser = null;
let annoncesData = [];       // alimenté en temps réel depuis Firestore "annonces"
let usersData = [];          // alimenté en temps réel depuis Firestore "users"
let signalementsData = [];   // alimenté en temps réel depuis Firestore "signalements"
let messagesData = [];       // alimenté en temps réel depuis Firestore "messages"
let likesData = [];          // alimenté en temps réel depuis Firestore "likes"
let theme = localStorage.getItem('malaga_admin_theme') || 'light';
let ecouteAnnoncesDemarree = false;
let ecouteUsersDemarree = false;
let ecouteSignalementsDemarree = false;
let ecouteMessagesDemarree = false;
let ecouteLikesDemarree = false;
let ecouteNotifsPrefsDemarree = false;
let ecouteNotifsGlobalesDemarree = false;
let notifsPrefsData = [];        // alimenté en temps réel depuis Firestore "notifsPrefs"
let notificationsGlobalesData = []; // alimenté en temps réel depuis Firestore "notificationsGlobales"
let verificationsData = [];      // alimenté en temps réel depuis Firestore "verificationsIdentite"
let alertesFraudeData = [];      // alimenté en temps réel depuis Firestore "alertesFraude"
let ecouteVerifDemarree = false;
let ecouteAlertesFraudeDemarree = false;
let demandesQRData = [];         // alimenté en temps réel depuis Firestore "demandesQR"
let ecouteQRDemarree = false;
let revendicationsData = [];     // alimenté en temps réel depuis Firestore "demandesRevendication"
let ecouteRevendicationsDemarree = false;
let intervalChronoProprio = null; // rafraîchit le chrono JJ:HH:MM:SS de l'onglet "Propriétaires actifs"
const selectionVerif = new Set(); // uids sélectionnés pour l'impression groupée
let pageActuelle = 'dashboard';
let periodeClassement = 'tout';

/* ══════════════════════════════════════════════════════════
   INITIALISATION
══════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initTopbarDate();
  initSidebar();
  preChargerCouleursAdmin();
  initToggleMdp();
  initMdpOublieAdmin();
  initListesReference();
  checkAuth();
});

/* ══════════════════════════════════════════════════════════
   LISTES DE RÉFÉRENCE (issues de malaga-reference.js via
   window.MALAGA_REF, voir le pont de module dans admin.html)
══════════════════════════════════════════════════════════ */
function initListesReference() {
  const ref = window.MALAGA_REF || {};
  const remplir = (id, liste = [], placeholder) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = (placeholder !== undefined ? `<option value="">${placeholder}</option>` : '') +
      (liste || []).map(v => `<option>${v}</option>`).join('');
  };

  // Modal "Modifier l'annonce"
  remplir('modZoneCaractere', ref.ZONES_CARACTERE, 'Non précisé');
  remplir('modCuisineType', ref.CUISINE_TYPES);
  remplir('modDoucheType', ref.DOUCHE_TYPES);
  remplir('modMateriau', ref.MATERIAUX);
  remplir('modCouleurMurale', ref.COULEURS_MURALES);
  remplir('modEtage', ref.ETAGES);
  remplir('modVue', ref.VUES);
  // STANDING_HOTEL commence déjà par "Non classé" — pas de placeholder séparé.
  remplir('modStanding', ref.STANDING_HOTEL);
  remplir('pubEtage', ref.ETAGES);
  remplir('pubVue', ref.VUES);

  // Filtres avancés (page Annonces)
  remplir('faaZone', ref.ZONES_CARACTERE, 'Indifférent');
  remplir('faaType', ref.TYPES_BIEN, 'Tous');
  remplir('faaCuisineType', ref.CUISINE_TYPES, 'Indifférent');
  remplir('faaDoucheType', ref.DOUCHE_TYPES, 'Indifférent');
  remplir('faaMateriau', ref.MATERIAUX, 'Indifférent');
  remplir('faaCouleur', ref.COULEURS_MURALES, 'Indifférente');

  // Sélection individuelle "Modifier la photo d'une annonce précise"
  remplir('filtrePhotoCategorie', ref.TYPES_BIEN, 'Toutes les catégories');

  const optionsPaliers = '<option value="">Indifférent</option>' +
    (ref.PALIERS_PIECES || [1, 2, 3, 4, 5]).map(n => `<option value="${n}">${n}+</option>`).join('');
  ['faaChambres', 'faaSalons', 'faaDouches'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = optionsPaliers;
  });
}

function toggleFiltresAvancesAdmin() {
  const panneau = document.getElementById('filtresAvancesAdmin');
  if (!panneau) return;
  panneau.style.display = panneau.style.display === 'none' ? 'block' : 'none';
}

function reinitialiserFiltresAvancesAdmin() {
  ['faaTexteLoc', 'faaPrixMin', 'faaPrixMax'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  ['faaZone', 'faaType', 'faaChambres', 'faaSalons', 'faaDouches', 'faaCuisineType',
    'faaDoucheType', 'faaMateriau', 'faaCouleur', 'faaTerrasse', 'faaCarreaux'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  filtrerAnnonces();
}

/* ══════════════════════════════════════════════════════════
   AFFICHER / MASQUER LE MOT DE PASSE (icône œil)
══════════════════════════════════════════════════════════ */
function initToggleMdp() {
  document.querySelectorAll('.btn-oeil').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.cible);
      if (!input) return;
      const estVisible = input.type === 'text';
      input.type = estVisible ? 'password' : 'text';
      btn.textContent = estVisible ? '👁️' : '🙈';
      btn.classList.toggle('actif', !estVisible);
      btn.setAttribute('aria-label', estVisible ? 'Afficher le mot de passe' : 'Masquer le mot de passe');
    });
  });
}

/* ══════════════════════════════════════════════════════════
   AUTHENTIFICATION (Firebase réelle — compte admin unique)
══════════════════════════════════════════════════════════ */
function checkAuth() {
  authAdmin.onAuthStateChanged((user) => {
    if (user && user.email === ADMIN_EMAIL) {
      onLoginSuccess(user);
    } else {
      document.getElementById('loginOverlay').classList.remove('hidden');
    }
  });
}

function adminLogin() {
  const email = document.getElementById('adminEmail').value.trim();
  const password = document.getElementById('adminPassword').value;
  const btn = document.getElementById('loginBtnText');
  const errEl = document.getElementById('loginError');
  const successEl = document.getElementById('loginResetSuccess');

  successEl.classList.add('hidden');

  if (!email || !password) {
    errEl.textContent = '⚠️ Remplissez tous les champs';
    errEl.classList.remove('hidden');
    return;
  }

  btn.textContent = '⏳ Connexion...';
  errEl.classList.add('hidden');

  authAdmin.signInWithEmailAndPassword(email, password)
    .then((cred) => {
      if (cred.user.email !== ADMIN_EMAIL) {
        authAdmin.signOut();
        throw { code: 'auth/unauthorized' };
      }
      // onLoginSuccess est déclenché automatiquement par onAuthStateChanged (checkAuth)
    })
    .catch((err) => {
      const messages = {
        'auth/invalid-email': "Adresse email invalide.",
        'auth/user-not-found': "Aucun compte administrateur avec cet email.",
        'auth/wrong-password': "Mot de passe incorrect.",
        'auth/invalid-credential': "Email ou mot de passe incorrect.",
        'auth/too-many-requests': "Trop de tentatives. Réessayez dans quelques minutes.",
        'auth/unauthorized': "Ce compte n'a pas les droits administrateur."
      };
      errEl.textContent = '❌ ' + (messages[err.code] || "Une erreur est survenue. Réessayez.");
      errEl.classList.remove('hidden');
      btn.textContent = 'Se connecter';
    });
}

/* ══════════ MOT DE PASSE OUBLIÉ (admin) ══════════ */
function initMdpOublieAdmin() {
  const lien = document.getElementById('lienMdpOublieAdmin');
  if (!lien) return;
  lien.addEventListener('click', (e) => {
    e.preventDefault();
    const errEl = document.getElementById('loginError');
    const successEl = document.getElementById('loginResetSuccess');
    const email = document.getElementById('adminEmail').value.trim() || ADMIN_EMAIL;

    errEl.classList.add('hidden');
    successEl.classList.add('hidden');
    lien.textContent = 'Envoi...';

    authAdmin.sendPasswordResetEmail(email, {
      url: "https://malagagabon-dot.github.io/malaga-gabon/reinitialiser.html"
    })
      .then(() => {
        successEl.classList.remove('hidden');
        lien.textContent = 'Mot de passe oublié ?';
      })
      .catch((err) => {
        const messages = {
          'auth/invalid-email': "Adresse email invalide.",
          'auth/user-not-found': "Aucun compte administrateur avec cet email.",
          'auth/too-many-requests': "Trop de tentatives. Réessayez dans quelques minutes."
        };
        errEl.textContent = '❌ ' + (messages[err.code] || "Une erreur est survenue. Réessayez.");
        errEl.classList.remove('hidden');
        lien.textContent = 'Mot de passe oublié ?';
      });
  });
}

function onLoginSuccess(user) {
  currentUser = user;
  document.getElementById('loginOverlay').classList.add('hidden');
  document.getElementById('adminName').textContent = 'KOZANGUE Patrick';
  document.getElementById('adminEmailDisplay').textContent = user.email || '';
  demarrerEcouteAnnonces();
  demarrerEcouteUtilisateurs();
  demarrerEcouteSignalements();
  demarrerEcouteMessages();
  demarrerEcouteVerification();
  demarrerEcouteAlertesFraude();
  demarrerEcouteQR();
  demarrerEcouteRevendications();
  demarrerEcouteConnexionsNotif();
  loadDashboard();

  // Lien profond depuis le message WhatsApp envoyé par un propriétaire qui
  // demande l'activation de son code QR premium (?qrDemande=idDuDocument) :
  // on ouvre
  // directement la page dédiée pour que l'admin puisse valider en un clic
  // après discussion et réception du paiement.
  const paramsAdmin = new URLSearchParams(location.search);
  if (paramsAdmin.get('page') === 'utilisateurs') showPage('utilisateurs');
  const qrDemandeUid = paramsAdmin.get('qrDemande');
  if (qrDemandeUid) {
    showPage('codesqr');
    setTimeout(() => {
      document.getElementById('filterQR').value = '';
      filtrerQR();
      const ligne = document.getElementById('ligneQR-' + qrDemandeUid);
      if (ligne) {
        ligne.scrollIntoView({ behavior: 'smooth', block: 'center' });
        ligne.classList.add('ligne-mise-en-avant');
      }
    }, 400);
  }

  initClicAlertesAdmin();
}

/* ══════════════════════════════════════════════════════════
   CENTRE D'ALERTES ADMIN (🔔 topbar) — remplace l'icône de traduction
   (celle-ci restait de toute façon sans effet dans la topbar ; elle reste
   disponible pour les visiteurs via le menu ☰ du site public).
   Agrège, par catégorie, ce qui nécessite l'attention de l'admin : signale-
   ments non traités, vérifications d'identité en attente, alertes anti-
   fraude, demandes de code QR premium en attente. Chaque ligne cliquable
   ouvre directement l'outil de gestion concerné (showPage). Pas de liste
   item par item comme côté utilisateur : ici les tableaux dédiés existent
   déjà pour le détail, l'admin a juste besoin d'un aperçu qui pointe dessus.
══════════════════════════════════════════════════════════ */
let clicAlertesAdminInit = false;
function initClicAlertesAdmin() {
  if (clicAlertesAdminInit) return;
  clicAlertesAdminInit = true;

  const btn = document.getElementById('btnAlertesAdmin');
  if (!btn) return;
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('alertesPanelAdmin')?.classList.toggle('ouvert');
  });
  document.addEventListener('click', (e) => {
    const panel = document.getElementById('alertesPanelAdmin');
    if (!panel || !panel.classList.contains('ouvert')) return;
    if (panel.contains(e.target) || e.target.closest('#btnAlertesAdmin')) return;
    panel.classList.remove('ouvert');
  });
}

function construirePanneauAlertesAdmin() {
  let panel = document.getElementById('alertesPanelAdmin');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'alertesPanelAdmin';
    panel.className = 'alertes-panel-admin';
    document.body.appendChild(panel);
  }
  return panel;
}

function rendreAlertesAdmin() {
  const nbSignal = signalementsData.filter(s => !s.traite).length;
  const nbVerif = verificationsData.filter(v => v.statut === 'attente').length;
  const nbFraude = alertesFraudeData.filter(a => !a.traite).length;
  const nbQR = demandesQRData.filter(q => q.statut === 'en_attente').length;
  const nbRevendications = revendicationsData.filter(r => r.statut === 'en_attente').length;
  const nbConn = (connNouvelles || []).length;
  const nbSecu = window.secuNbOuvertes || 0;
  const vuComptes = Number(localStorage.getItem('malaga_comptes_vus')) || Date.now() - 7 * 864e5;
  const nbComptes = usersData.filter(u => u.email && (u.dateCreation?.toMillis?.() || 0) > vuComptes).length;
  const nbAbo = Number(document.getElementById('badgeHotels')?.textContent) || 0;
  const total = nbSignal + nbVerif + nbFraude + nbQR + nbRevendications + nbConn + nbSecu + nbComptes + nbAbo;

  const badge = document.getElementById('badgeAlertesAdmin');
  if (badge) {
    badge.textContent = total || '';
    badge.style.display = total ? 'flex' : 'none';
  }

  const categories = [
    { n: nbComptes, icone: '👤', texte: 'nouveau(x) compte(s)', page: 'utilisateurs' },
    { n: nbAbo, icone: '🏨', texte: 'abonnement(s) à traiter', page: 'abonnements' },
    { n: nbSignal, icone: '🚨', texte: 'signalement(s) non traité(s)', page: 'signalements' },
    { n: nbVerif, icone: '📁', texte: "vérification(s) d'identité en attente", page: 'verification' },
    { n: nbFraude, icone: '⚠️', texte: 'alerte(s) anti-fraude', page: 'verification' },
    { n: nbQR, icone: '🔲', texte: 'demande(s) de code QR premium en attente', page: 'codesqr' },
    { n: nbRevendications, icone: '🔑', texte: 'revendication(s) de propriétaire en attente', page: 'proprietaires' },
    { n: nbConn, icone: '🕒', texte: 'nouvelle(s) connexion(s)', page: 'connexions' },
    { n: nbSecu, icone: '🛡️', texte: 'alerte(s) de sécurité à examiner', page: 'securite' }
  ].filter(c => c.n > 0);

  const panel = construirePanneauAlertesAdmin();
  setTimeout(connDetailsPanneau, 0);
  panel.innerHTML = `
    <div class="alertes-titre-admin">🔔 Alertes</div>
    <div class="alertes-liste-admin">
      ${categories.length ? categories.map(c => `
        <button type="button" class="alertes-item-admin" data-page="${c.page}">
          <span class="alertes-icone-admin">${c.icone}</span>
          <span>${c.n} ${c.texte}</span>
        </button>`).join('') : `<div class="alertes-vide-admin">Aucune alerte en attente 👍</div>`}
    </div>`;

  panel.querySelectorAll('.alertes-item-admin').forEach(el => {
    el.addEventListener('click', () => {
      if (el.dataset.page === 'abonnements') document.getElementById('navHotels')?.click();
      else showPage(el.dataset.page);
      panel.classList.remove('ouvert');
      if (el.dataset.page === 'utilisateurs') { localStorage.setItem('malaga_comptes_vus', String(Date.now())); rendreAlertesAdmin(); }
    });
  });
}

function adminLogout() {
  if (confirm('Êtes-vous sûr de vouloir vous déconnecter ?')) {
    authAdmin.signOut().then(() => location.reload());
  }
}

/* ══════════════════════════════════════════════════════════
   ÉCOUTE TEMPS RÉEL — ANNONCES (Firestore, collection "annonces")
══════════════════════════════════════════════════════════ */
function demarrerEcouteAnnonces() {
  if (ecouteAnnoncesDemarree) return;
  ecouteAnnoncesDemarree = true;

  if (!window.dbAdmin) {
    toast('❌ Firebase non initialisé (firebase-config-compat.js)');
    return;
  }

  window.dbAdmin.collection('annonces').onSnapshot((snap) => {
    annoncesData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    try {
      const idModif = new URLSearchParams(location.search).get('modifier');
      if (idModif && !window._modifierOuvert && annoncesData.some(x => x.id === idModif)) {
        window._modifierOuvert = true;
        history.replaceState(null, '', location.pathname);
        showPage('annonces');
        setTimeout(() => modifierAnnonce(idModif), 300);
      }
    } catch (e) { console.warn('Ouverture directe impossible :', e); }
    document.getElementById('badgeAnnonces').textContent = annoncesData.length;
    if (pageActuelle === 'dashboard') loadDashboard();
    if (pageActuelle === 'annonces') { filtrerAnnonces(); rendreImportsEnAttente(); chargerPhotosDefaut(); verifierAnciensImportsOSM(); rendreListePhotoParProprietaire(); }
  }, (err) => {
    console.error('Erreur de synchronisation des annonces :', err);
    const tbody = document.getElementById('annoncesTableBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="8" class="table-empty">Impossible de charger les annonces. Vérifiez les règles Firestore.</td></tr>';
  });
}

/* ══════════════════════════════════════════════════════════
   ÉCOUTE TEMPS RÉEL — UTILISATEURS (Firestore, collection "users")
══════════════════════════════════════════════════════════ */
function demarrerEcouteUtilisateurs() {
  if (ecouteUsersDemarree) return;
  ecouteUsersDemarree = true;

  if (!window.dbAdmin) return;

  window.dbAdmin.collection('users').onSnapshot((snap) => {
    usersData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    document.getElementById('badgeUsers').textContent = usersData.length;
    try { rendreAlertesAdmin(); } catch (e) { console.warn('cloche comptes :', e); }

    const enAttente = usersData.filter(u => (u.compteType === 'entreprise' || u.compteType === 'hotel') && u.statutEntreprise === 'attente').length;
    const badgeEnt = document.getElementById('badgeEntreprisesAttente');
    if (badgeEnt) badgeEnt.textContent = enAttente;

    if (pageActuelle === 'dashboard') loadDashboard();
    if (pageActuelle === 'utilisateurs') filtrerUsers();
    if (pageActuelle === 'entreprises') filtrerEntreprises();
  }, (err) => {
    console.error('Erreur de synchronisation des utilisateurs :', err);
    const tbody = document.getElementById('usersTableBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Impossible de charger les utilisateurs. Vérifiez les règles Firestore.</td></tr>';
  });
}

/* ══════════════════════════════════════════════════════════
   ÉCOUTE TEMPS RÉEL — VÉRIFICATIONS D'IDENTITÉ
   (Firestore, collection "verificationsIdentite")
   Alimentée par connexion.html/auth.js à l'inscription (voir
   enregistrerVerificationIdentite). Jointe à usersData (même uid) pour
   afficher nom/email/tel dans le tableau.
══════════════════════════════════════════════════════════ */
function demarrerEcouteVerification() {
  if (ecouteVerifDemarree) return;
  ecouteVerifDemarree = true;
  if (!window.dbAdmin) return;

  window.dbAdmin.collection('verificationsIdentite').onSnapshot((snap) => {
    verificationsData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    calculerKpiVerif();
    if (pageActuelle === 'verification') filtrerVerif();
    rendreAlertesAdmin();
  }, (err) => {
    console.error('Erreur de synchronisation des vérifications d\'identité :', err);
    const tbody = document.getElementById('verifTableBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Impossible de charger les dossiers. Vérifiez les règles Firestore.</td></tr>';
  });
}

/* ══════════════════════════════════════════════════════════
   ÉCOUTE TEMPS RÉEL — ALERTES ANTI-FRAUDE (Firestore, collection "alertesFraude")
   Alimentée automatiquement à l'inscription (voir auth.js).
══════════════════════════════════════════════════════════ */
function demarrerEcouteAlertesFraude() {
  if (ecouteAlertesFraudeDemarree) return;
  ecouteAlertesFraudeDemarree = true;
  if (!window.dbAdmin) return;

  window.dbAdmin.collection('alertesFraude').orderBy('dateCreation', 'desc').onSnapshot((snap) => {
    alertesFraudeData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const nbNonTraitees = alertesFraudeData.filter(a => !a.traite).length;
    const badge = document.getElementById('badgeFraude');
    if (badge) badge.textContent = nbNonTraitees;
    if (pageActuelle === 'verification') { loadAlertesFraude(); filtrerVerif(); }
    rendreAlertesAdmin();
  }, (err) => {
    console.error('Erreur de synchronisation des alertes anti-fraude :', err);
    const tbody = document.getElementById('alertesFraudeBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Impossible de charger les alertes. Vérifiez les règles Firestore.</td></tr>';
  });
}

/* ══════════════════════════════════════════════════════════
   ÉCOUTE TEMPS RÉEL — DEMANDES D'ACTIVATION QR PREMIUM
   (Firestore, collection "demandesQR", doc id = uid du propriétaire)
   Écrite par profil.html quand un propriétaire clique "Demander l'activation".
   Monétisation : la vue plein écran / impression / téléchargement du code QR
   d'un propriétaire ne s'active QUE via validerDemandeQR() ci-dessous, après
   discussion et réception du paiement à distance par l'admin.
══════════════════════════════════════════════════════════ */
function demarrerEcouteQR() {
  if (ecouteQRDemarree) return;
  ecouteQRDemarree = true;
  if (!window.dbAdmin) return;

  window.dbAdmin.collection('demandesQR').onSnapshot((snap) => {
    demandesQRData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const nbAttente = demandesQRData.filter(q => q.statut === 'en_attente').length;
    const badge = document.getElementById('badgeQR');
    if (badge) badge.textContent = nbAttente;
    if (pageActuelle === 'codesqr') filtrerQR();
    rendreAlertesAdmin();
  }, (err) => {
    console.error('Erreur de synchronisation des demandes QR :', err);
    const tbody = document.getElementById('qrTableBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Impossible de charger les demandes. Vérifiez les règles Firestore.</td></tr>';
  });
}

let filtreStatutQRActuel = '';
function filtrerQRParStatut(statut) {
  filtreStatutQRActuel = statut;
  const select = document.getElementById('filterStatutQR');
  if (select) select.value = statut;
  filtrerQR();
}

function calculerKpiQR() {
  const total = demandesQRData.length;
  const attente = demandesQRData.filter(q => q.statut === 'en_attente').length;
  const actifs = demandesQRData.filter(q => q.statut === 'validee').length;
  const refusees = demandesQRData.filter(q => q.statut === 'refusee').length;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('kpiQRTotal', total);
  set('kpiQRAttente', attente);
  set('kpiQRActifs', actifs);
  set('kpiQRRefusees', refusees);
}

function filtrerQR() {
  calculerKpiQR();
  const recherche = (document.getElementById('filterQR')?.value || '').toLowerCase();
  const statutFiltre = document.getElementById('filterStatutQR')?.value || filtreStatutQRActuel;
  const tbody = document.getElementById('qrTableBody');
  if (!tbody) return;

  let liste = demandesQRData.slice().sort((a, b) => (b.dateDemande?.seconds || 0) - (a.dateDemande?.seconds || 0));
  if (statutFiltre) liste = liste.filter(q => q.statut === statutFiltre);
  if (recherche) {
    liste = liste.filter(q =>
      (q.proprietaireNom || '').toLowerCase().includes(recherche) ||
      (q.numeroMalaga || '').toLowerCase().includes(recherche) ||
      (q.proprietaireTel || '').toLowerCase().includes(recherche));
  }

  if (!liste.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Aucune demande.</td></tr>';
    return;
  }

  const badgesStatut = {
    en_attente: '<span class="badge badge-yellow">⏳ En attente</span>',
    validee: '<span class="badge badge-green">✅ Activé</span>',
    refusee: '<span class="badge badge-red">🚫 Refusée</span>'
  };

  tbody.innerHTML = liste.map(q => {
    const dateStr = q.dateDemande?.toDate ? q.dateDemande.toDate().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const telPropre = (q.proprietaireTel || '').replace(/[^\d]/g, '');
    let actions = '';
    if (q.statut === 'en_attente') {
      actions = `<button class="btn-outline-sm" style="color:#059669;border-color:#059669;" onclick="validerDemandeQR('${idSur(q.id)}')">✅ Activer</button>
        <button class="btn-outline-sm" style="color:#B91C1C;border-color:#B91C1C;" onclick="refuserDemandeQR('${idSur(q.id)}')">🚫 Refuser</button>`;
    } else if (q.statut === 'validee') {
      actions = `<button class="btn-outline-sm" style="color:#B91C1C;border-color:#B91C1C;" onclick="revoquerAccesQR('${idSur(q.id)}')">⛔ Révoquer</button>`;
    } else {
      actions = `<button class="btn-outline-sm" style="color:#059669;border-color:#059669;" onclick="validerDemandeQR('${idSur(q.id)}')">✅ Activer quand même</button>`;
    }
    if (telPropre) {
      actions += ` <a class="btn-outline-sm" href="https://wa.me/${telPropre}" target="_blank" rel="noopener">💬</a>`;
    }
    return `<tr id="ligneQR-${idSur(q.id)}">
      <td>${escapeHTML(q.proprietaireNom || '—')}</td>
      <td style="font-family:'Courier New',monospace;font-weight:700;">${escapeHTML(q.numeroMalaga || '—')}</td>
      <td>${escapeHTML(q.typeCompte || '—')}</td>
      <td>${escapeHTML(q.proprietaireTel || '—')}</td>
      <td>${badgesStatut[q.statut] || q.statut || '—'}</td>
      <td>${dateStr}</td>
      <td style="display:flex;gap:6px;flex-wrap:wrap;">${actions}</td>
    </tr>`;
  }).join('');
}

/* Active la vue plein écran / impression / téléchargement du QR pour ce
   propriétaire (users/{uid}.qrPremiumActif = true), après discussion et
   réception du paiement à distance — c'est le geste final de monétisation.
   Envoie ensuite une confirmation WhatsApp au propriétaire concerné.
   NOTE : `idDemande` est l'id du document demandesQR (généré par addDoc côté
   profil.html), PAS l'uid du propriétaire — les deux sont différents depuis
   qu'une demande peut être renvoyée plusieurs fois. L'uid réel se lit dans
   demande.proprietaireId. */
function validerDemandeQR(idDemande) {
  const demande = demandesQRData.find(q => q.id === idDemande);
  if (!demande) { alert('Demande introuvable. Rafraîchissez la page et réessayez.'); return; }
  if (!confirm(`Confirmer l'activation de la vue plein écran / impression du code QR pour ${demande.proprietaireNom || 'ce membre'} ?\n\nÀ n'utiliser qu'après réception effective du paiement.`)) return;

  Promise.all([
    window.dbAdmin.collection('users').doc(demande.proprietaireId).update({
      qrPremiumActif: true,
      qrPremiumActiveLe: firebase.firestore.FieldValue.serverTimestamp()
    }),
    window.dbAdmin.collection('demandesQR').doc(idDemande).update({
      statut: 'validee',
      dateTraitement: firebase.firestore.FieldValue.serverTimestamp()
    })
  ]).then(() => {
    const telPropre = (demande.proprietaireTel || '').replace(/[^\d]/g, '');
    if (telPropre) {
      const texte = `Bonjour ${demande.proprietaireNom || ''}, votre code QR MALAGA est activé ✅. Vous pouvez maintenant l'afficher en plein écran, l'imprimer et le télécharger depuis votre profil.`;
      window.open(`https://wa.me/${telPropre}?text=${encodeURIComponent(texte)}`, '_blank');
    }
  }).catch((err) => {
    console.error('Erreur activation QR premium :', err);
    alert('Impossible d\'activer l\'accès (' + (err.code || err.message || 'erreur inconnue') + '). Réessayez.');
  });
}

function refuserDemandeQR(idDemande) {
  const demande = demandesQRData.find(q => q.id === idDemande);
  if (!demande) { alert('Demande introuvable. Rafraîchissez la page et réessayez.'); return; }
  if (!confirm(`Refuser la demande d'activation QR de ${demande.proprietaireNom || 'ce membre'} ?`)) return;

  window.dbAdmin.collection('demandesQR').doc(idDemande).update({
    statut: 'refusee',
    dateTraitement: firebase.firestore.FieldValue.serverTimestamp()
  }).catch((err) => {
    console.error('Erreur refus demande QR :', err);
    alert('Impossible de refuser la demande (' + (err.code || err.message || 'erreur inconnue') + '). Réessayez.');
  });
}

function revoquerAccesQR(idDemande) {
  const demande = demandesQRData.find(q => q.id === idDemande);
  if (!demande) { alert('Demande introuvable. Rafraîchissez la page et réessayez.'); return; }
  if (!confirm(`Révoquer l'accès premium QR de ${demande.proprietaireNom || 'ce membre'} ?`)) return;

  Promise.all([
    window.dbAdmin.collection('users').doc(demande.proprietaireId).update({ qrPremiumActif: false }),
    window.dbAdmin.collection('demandesQR').doc(idDemande).update({
      statut: 'refusee',
      dateTraitement: firebase.firestore.FieldValue.serverTimestamp()
    })
  ]).catch((err) => {
    console.error('Erreur révocation accès QR :', err);
    alert('Impossible de révoquer l\'accès (' + (err.code || err.message || 'erreur inconnue') + '). Réessayez.');
  });
}
window.filtrerQRParStatut = filtrerQRParStatut;
window.filtrerQR = filtrerQR;
window.validerDemandeQR = validerDemandeQR;
window.refuserDemandeQR = refuserDemandeQR;
window.revoquerAccesQR = revoquerAccesQR;

/* ══════════════════════════════════════════════════════════
   🔑 PROPRIÉTAIRES D'ÉTABLISSEMENTS
   ------------------------------------------------------------
   Revendication ("demandesRevendication") : un compte connecté déclare
   posséder un établissement publié sans propriétaire lié (annonces/{id}
   sans proprietaireId — typiquement les imports OpenStreetMap, voir
   importerSelectionOSM). L'admin ouvre la fiche (photos + position GPS
   envoyée par le déclarant, comparée à celle de l'annonce), puis Accepte
   (avec une durée) ou Refuse. L'attribution manuelle fait la même chose
   sans passer par une revendication.
   Dans les deux cas, ce qui est réellement écrit se limite à des champs
   sur annonces/{id} : proprietaireId, proprietaireNom, proprietaireTel,
   abonnementDepuisLe, abonnementExpireLe — ce dernier est déjà lu par
   app.js (estAnnonceVisibleSelonAbonnement) pour masquer du site public
   les établissements expirés une fois l'interrupteur "Abonnements
   propriétaires" activé. Il n'existe donc PAS de collection Firestore
   "proprietairesActifs" séparée : l'onglet "Propriétaires actifs" est
   simplement dérivé d'annoncesData, déjà alimenté en temps réel par
   demarrerEcouteAnnonces() depuis la connexion admin.
══════════════════════════════════════════════════════════ */
function basculerOngletProprio(nomOnglet) {
  document.querySelectorAll('.onglet-proprio').forEach(el => el.classList.add('hidden'));
  document.getElementById('ongletProprio' + nomOnglet.charAt(0).toUpperCase() + nomOnglet.slice(1))?.classList.remove('hidden');
  document.querySelectorAll('.tab-proprio-btn').forEach(btn => btn.classList.toggle('actif', btn.dataset.onglet === nomOnglet));
}
window.basculerOngletProprio = basculerOngletProprio;

/* ───────── Écoute temps réel des revendications ─────────
   Démarrée dès la connexion admin (voir onLoginSuccess), comme demandesQR,
   pour que le badge de la sidebar et le centre d'alertes 🔔 restent à jour
   même si l'admin n'a pas encore ouvert la page 🔑 Propriétaires. */
function demarrerEcouteRevendications() {
  if (ecouteRevendicationsDemarree) return;
  ecouteRevendicationsDemarree = true;
  if (!window.dbAdmin) return;

  window.dbAdmin.collection('demandesRevendication').onSnapshot((snap) => {
    revendicationsData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const nbAttente = revendicationsData.filter(r => r.statut === 'en_attente').length;
    const badge = document.getElementById('badgeProprietaires');
    if (badge) badge.textContent = nbAttente;
    if (pageActuelle === 'proprietaires') { calculerKpiProprietaires(); filtrerRevendications(); }
    rendreAlertesAdmin();
  }, (err) => {
    console.error('Erreur de synchronisation des revendications :', err);
    const tbody = document.getElementById('revendicationsTableBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Impossible de charger les revendications. Vérifiez les règles Firestore.</td></tr>';
  });
}

/* Pas de collection dédiée à écouter : les propriétaires actifs sont
   dérivés d'annoncesData (voir filtrerProprioActifs). Cette fonction ne
   sert qu'à conserver le nom attendu par showPage('proprietaires'). */
function demarrerEcouteProprietairesActifs() {
  filtrerProprioActifs();
}

function calculerKpiProprietaires() {
  const maintenant = Date.now();
  const attente = revendicationsData.filter(r => r.statut === 'en_attente').length;
  const etablissementsAbonnes = annoncesData.filter(a => champ(a, 'proprietaireId') && a.abonnementExpireLe);
  const actifs = etablissementsAbonnes.filter(a => dateMs(a.abonnementExpireLe) > maintenant).length;
  const expireBientot = etablissementsAbonnes.filter(a => {
    const t = dateMs(a.abonnementExpireLe);
    return t > maintenant && t <= maintenant + 7 * 86400000;
  }).length;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('kpiPropRevAttente', attente);
  set('kpiPropActifs', actifs);
  set('kpiPropExpireBientot', expireBientot);
}

function filtrerRevendications() {
  calculerKpiProprietaires();
  const recherche = (document.getElementById('filterRevendications')?.value || '').toLowerCase();
  const statutFiltre = document.getElementById('filterStatutRevendication')?.value || '';
  const tbody = document.getElementById('revendicationsTableBody');
  if (!tbody) return;

  let liste = revendicationsData.slice().sort((a, b) => (b.dateDemande?.seconds || 0) - (a.dateDemande?.seconds || 0));
  if (statutFiltre) liste = liste.filter(r => r.statut === statutFiltre);
  if (recherche) {
    liste = liste.filter(r =>
      (r.proprietaireNom || '').toLowerCase().includes(recherche) ||
      (r.nomEtablissement || '').toLowerCase().includes(recherche) ||
      (r.telephone || '').toLowerCase().includes(recherche));
  }

  if (!liste.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Aucune revendication.</td></tr>';
    return;
  }

  const badgesStatut = {
    en_attente: '<span class="badge badge-yellow">⏳ En attente</span>',
    validee: '<span class="badge badge-green">✅ Acceptée</span>',
    refusee: '<span class="badge badge-red">🚫 Refusée</span>'
  };

  tbody.innerHTML = liste.map(r => {
    const dateStr = r.dateDemande?.toDate ? r.dateDemande.toDate().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const gps = gpsSur(r.positionGPS)
      ? `<a href="https://www.google.com/maps?q=${r.positionGPS.lat},${r.positionGPS.lng}" target="_blank" rel="noopener">📍 Voir</a>`
      : '—';
    return `<tr id="ligneRevendication-${idSur(r.id)}">
      <td>${escapeHTML(r.proprietaireNom || '—')}</td>
      <td>${escapeHTML(r.nomEtablissement || '—')}</td>
      <td>${escapeHTML(r.telephone || '—')}</td>
      <td>${gps}</td>
      <td>${badgesStatut[r.statut] || r.statut || '—'}</td>
      <td>${dateStr}</td>
      <td><button class="btn-outline-sm" onclick="ouvrirFicheRevendication('${idSur(r.id)}')">👁️ Voir la fiche</button></td>
    </tr>`;
  }).join('');
}
window.filtrerRevendications = filtrerRevendications;

/* ───────── Fiche détaillée d'une revendication ─────────
   Photos justificatives + position GPS envoyée par le déclarant (comparée
   à celle de l'annonce quand elle existe) + décision (durée puis
   Accepter, ou Refuser). Réutilise la structure modale déjà stylée pour
   modalFicheVerif (voir CSS .fiche-print juste au-dessus dans admin.html). */
function ouvrirFicheRevendication(id) {
  const r = revendicationsData.find(x => x.id === id);
  if (!r) { toast('❌ Revendication introuvable. Rafraîchissez la page.'); return; }

  const annonce = annoncesData.find(a => a.id === r.etablissementId);
  const dateStr = r.dateDemande?.toDate ? r.dateDemande.toDate().toLocaleString('fr-FR') : '—';
  const telPropre = (r.telephone || '').replace(/[^\d]/g, '');
  const gpsLien = gpsSur(r.positionGPS)
    ? `<a href="https://www.google.com/maps?q=${r.positionGPS.lat},${r.positionGPS.lng}" target="_blank" rel="noopener">📍 ${Number(r.positionGPS.lat).toFixed(5)}, ${Number(r.positionGPS.lng).toFixed(5)}</a>`
    : '—';

  // Écart entre la position envoyée par le déclarant et celle enregistrée
  // sur l'annonce : un repère simple pour détecter une revendication
  // suspecte (établissement à Owendo revendiqué depuis une position à
  // Akanda...). N'empêche jamais l'acceptation, c'est juste indicatif.
  let ecartTexte = '';
  if (annonce && r.positionGPS && annonce.lat != null && annonce.lng != null) {
    const dist = distanceKm(annonce.lat, annonce.lng, r.positionGPS.lat, r.positionGPS.lng);
    ecartTexte = dist > 1
      ? `<p style="color:#B91C1C;font-size:12px;margin:4px 0 0;">⚠️ Position envoyée à ${dist.toFixed(1)} km de l'établissement enregistré — à vérifier.</p>`
      : `<p style="color:#059669;font-size:12px;margin:4px 0 0;">✅ Position cohérente avec l'établissement (≈ ${Math.round(dist * 1000)} m).</p>`;
  }

  const photos = Array.isArray(r.photos) ? r.photos : [];
  const galerie = photos.length
    ? `<div class="photos-defaut-grid">${photos.map(url => `<div class="photo-defaut-cadre"><div class="photo-defaut-apercu"><img src="${escapeHTML(url)}" alt="Photo justificative"></div></div>`).join('')}</div>`
    : '<p style="font-size:12.5px;color:#8A93A3;">Aucune photo jointe.</p>';

  const boutonsDecision = r.statut === 'en_attente' ? `
    <div class="form-group" style="margin-top:14px;">
      <label>Durée à accorder si acceptée</label>
      <select id="ficheRevendicationDuree">
        <option value="1mois">1 mois</option>
        <option value="1trimestre">1 trimestre (3 mois)</option>
        <option value="6mois">6 mois</option>
        <option value="1an">1 an</option>
      </select>
    </div>
    <div class="modal-actions">
      <button class="btn-outline" style="color:#B91C1C;border-color:#B91C1C;" onclick="refuserRevendication('${idSur(r.id)}')">🚫 Refuser</button>
      <button class="btn-primary" onclick="accepterRevendication('${idSur(r.id)}')">✅ Accepter et attribuer</button>
    </div>` : `<p style="font-size:12.5px;color:#8A93A3;margin-top:10px;">Déjà traitée${r.dateTraitement?.toDate ? ' le ' + r.dateTraitement.toDate().toLocaleString('fr-FR') : ''}.</p>`;

  document.getElementById('ficheRevendicationContenu').innerHTML = `
    <p style="font-weight:700;font-size:15px;margin:0 0 2px;">${escapeHTML(r.nomEtablissement || 'Établissement')}</p>
    <p style="font-size:12.5px;color:#8A93A3;margin:0 0 12px;">Revendiqué le ${dateStr}</p>
    <p><strong>Propriétaire déclaré :</strong> ${escapeHTML(r.proprietaireNom || '—')}</p>
    <p><strong>Téléphone :</strong> ${escapeHTML(r.telephone || '—')} ${telPropre ? `<a href="https://wa.me/${telPropre}" target="_blank" rel="noopener">💬</a>` : ''}</p>
    <p><strong>Position GPS envoyée :</strong> ${gpsLien}</p>
    ${ecartTexte}
    <p style="margin-top:12px;"><strong>Photos justificatives :</strong></p>
    ${galerie}
    ${boutonsDecision}
  `;
  document.getElementById('modalFicheRevendication').classList.remove('hidden');
}
window.ouvrirFicheRevendication = ouvrirFicheRevendication;

function fermerFicheRevendication() {
  document.getElementById('modalFicheRevendication').classList.add('hidden');
}
window.fermerFicheRevendication = fermerFicheRevendication;

/* Distance à vol d'oiseau (Haversine), en kilomètres. */
function distanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/* Ajoute une durée ('1mois'/'1trimestre'/'6mois'/'1an') à une date de
   départ. Utilisée à la fois pour une nouvelle attribution (départ =
   maintenant) et pour un renouvellement (départ = échéance actuelle si
   elle n'est pas encore dépassée). */
function ajouterDuree(depuis, duree) {
  const d = new Date(depuis);
  if (duree === '1mois') d.setMonth(d.getMonth() + 1);
  else if (duree === '1trimestre') d.setMonth(d.getMonth() + 3);
  else if (duree === '6mois') d.setMonth(d.getMonth() + 6);
  else if (duree === '1an') d.setFullYear(d.getFullYear() + 1);
  return d;
}

function dateMs(champTimestamp) {
  return champTimestamp?.toDate ? champTimestamp.toDate().getTime() : new Date(champTimestamp).getTime();
}

function accepterRevendication(id) {
  const r = revendicationsData.find(x => x.id === id);
  if (!r) { toast('❌ Revendication introuvable.'); return; }
  if (!r.etablissementId) { toast('❌ Établissement introuvable pour cette revendication.'); return; }
  const duree = document.getElementById('ficheRevendicationDuree')?.value || '1mois';
  if (!confirm(`Attribuer « ${r.nomEtablissement || 'cet établissement'} » à ${r.proprietaireNom || 'ce propriétaire'} pour ${duree} ?`)) return;

  const maintenant = new Date();
  const expiration = ajouterDuree(maintenant, duree);

  Promise.all([
    window.dbAdmin.collection('annonces').doc(r.etablissementId).update({
      proprietaireId: r.proprietaireId,
      proprietaireNom: r.proprietaireNom || '',
      proprietaireTel: r.telephone || '',
      whatsapp: r.telephone || '',
      abonnementDepuisLe: firebase.firestore.Timestamp.fromDate(maintenant),
      abonnementExpireLe: firebase.firestore.Timestamp.fromDate(expiration)
    }),
    window.dbAdmin.collection('demandesRevendication').doc(id).update({
      statut: 'validee',
      dureeAccordee: duree,
      dateTraitement: firebase.firestore.FieldValue.serverTimestamp()
    })
  ]).then(() => {
    toast('✅ Établissement attribué');
    fermerFicheRevendication();
    const telPropre = (r.telephone || '').replace(/[^\d]/g, '');
    if (telPropre) {
      const texteMsg = `Bonjour ${r.proprietaireNom || ''}, votre revendication de l'établissement « ${r.nomEtablissement || ''} » sur MALAGA est acceptée ✅. Vous en êtes maintenant le propriétaire enregistré, pour une durée de ${duree}.`;
      window.open(`https://wa.me/${telPropre}?text=${encodeURIComponent(texteMsg)}`, '_blank');
    }
  }).catch((err) => {
    console.error('Erreur acceptation revendication :', err);
    toast('❌ Impossible d\'attribuer (' + (err.code || err.message || 'erreur inconnue') + ')');
  });
}
window.accepterRevendication = accepterRevendication;

function refuserRevendication(id) {
  const r = revendicationsData.find(x => x.id === id);
  if (!r) { toast('❌ Revendication introuvable.'); return; }
  if (!confirm(`Refuser la revendication de ${r.proprietaireNom || 'ce propriétaire'} ?`)) return;

  window.dbAdmin.collection('demandesRevendication').doc(id).update({
    statut: 'refusee',
    dateTraitement: firebase.firestore.FieldValue.serverTimestamp()
  }).then(() => {
    toast('✅ Revendication refusée');
    fermerFicheRevendication();
  }).catch((err) => {
    console.error('Erreur refus revendication :', err);
    toast('❌ Impossible de refuser (' + (err.code || err.message || 'erreur inconnue') + ')');
  });
}
window.refuserRevendication = refuserRevendication;

/* ───────── Attribution manuelle (sans revendication) ───────── */
function remplirSelectAttributionUtilisateurs() {
  const select = document.getElementById('attribUtilisateurSelect');
  if (!select) return;
  const valeurActuelle = select.value;
  const utilisateurs = usersData.slice().sort((a, b) => texte(a, 'nom').localeCompare(texte(b, 'nom')));
  select.innerHTML = '<option value="">— Choisir un utilisateur —</option>' +
    utilisateurs.map(u => `<option value="${idSur(u.id)}">${escapeHTML(texte(u, 'nom') || texte(u, 'email'))} (${escapeHTML(texte(u, 'email'))})</option>`).join('');
  if (valeurActuelle && utilisateurs.some(u => u.id === valeurActuelle)) select.value = valeurActuelle;
}
window.remplirSelectAttributionUtilisateurs = remplirSelectAttributionUtilisateurs;

/* Établissements attribuables = annonces sans proprietaireId (imports OSM
   ou fiches publiées par l'admin sans compte lié). Une fois attribué ou
   revendiqué avec succès, un établissement disparaît naturellement de
   cette liste (proprietaireId est alors renseigné). */
function etablissementsAttribuables() {
  return annoncesData.filter(a => !champ(a, 'proprietaireId'));
}

function rendreListeAttributionEtablissements() {
  const conteneur = document.getElementById('attribListeEtablissements');
  if (!conteneur) return;
  const liste = etablissementsAttribuables();
  if (!liste.length) {
    conteneur.innerHTML = '<p style="font-size:12.5px;color:#8A93A3;margin:0;">Aucun établissement disponible (tous ont déjà un propriétaire).</p>';
    return;
  }
  conteneur.innerHTML = liste.map(a => `
    <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;padding:4px 0;">
      <input type="checkbox" class="attrib-etablissement-checkbox" value="${idSur(a.id)}">
      <span>${escapeHTML(texte(a, 'nomEtablissement', 'titre'))} <span style="color:#8A93A3;">— ${escapeHTML(texte(a, 'commune'))}</span></span>
    </label>`).join('');
}
window.rendreListeAttributionEtablissements = rendreListeAttributionEtablissements;

function filtrerListeAttributionEtablissements() {
  const recherche = (document.getElementById('attribFiltreEtablissement')?.value || '').toLowerCase();
  document.querySelectorAll('#attribListeEtablissements label').forEach(label => {
    label.style.display = !recherche || label.textContent.toLowerCase().includes(recherche) ? 'flex' : 'none';
  });
}
window.filtrerListeAttributionEtablissements = filtrerListeAttributionEtablissements;

function validerAttributionManuelle() {
  const uid = document.getElementById('attribUtilisateurSelect')?.value;
  const duree = document.getElementById('attribDuree')?.value || '1mois';
  const idsChoisis = Array.from(document.querySelectorAll('.attrib-etablissement-checkbox:checked')).map(cb => cb.value);

  if (!uid) { toast('⚠️ Choisissez un utilisateur'); return; }
  if (!idsChoisis.length) { toast('⚠️ Sélectionnez au moins un établissement'); return; }

  const u = usersData.find(x => x.id === uid);
  if (!u) { toast('❌ Utilisateur introuvable'); return; }
  if (!confirm(`Attribuer ${idsChoisis.length} établissement(s) à ${texte(u, 'nom') || texte(u, 'email')} pour ${duree} ?`)) return;

  const maintenant = new Date();
  const expiration = ajouterDuree(maintenant, duree);
  const batch = window.dbAdmin.batch();
  idsChoisis.forEach(id => {
    batch.update(window.dbAdmin.collection('annonces').doc(id), {
      proprietaireId: uid,
      proprietaireNom: texte(u, 'nom') || texte(u, 'email'),
      proprietaireTel: champ(u, 'whatsapp', 'telephone', 'tel') || '',
      whatsapp: champ(u, 'whatsapp', 'telephone', 'tel') || '',
      abonnementDepuisLe: firebase.firestore.Timestamp.fromDate(maintenant),
      abonnementExpireLe: firebase.firestore.Timestamp.fromDate(expiration)
    });
  });

  batch.commit().then(() => {
    toast(`✅ ${idsChoisis.length} établissement(s) attribué(s)`);
    rendreListeAttributionEtablissements();
    document.getElementById('attribUtilisateurSelect').value = '';
  }).catch((err) => {
    console.error('Erreur attribution manuelle :', err);
    toast('❌ Impossible d\'attribuer (' + (err.code || err.message || 'erreur inconnue') + ')');
  });
}
window.validerAttributionManuelle = validerAttributionManuelle;

/* ───────── Propriétaires actifs (dérivé d'annoncesData) + chrono ───────── */
function filtrerProprioActifs() {
  const recherche = (document.getElementById('filterProprioActifs')?.value || '').toLowerCase();
  const tbody = document.getElementById('proprioActifsTableBody');
  if (!tbody) return;

  let liste = annoncesData.filter(a => champ(a, 'proprietaireId') && a.abonnementExpireLe);
  if (recherche) {
    liste = liste.filter(a =>
      (texte(a, 'proprietaireNom') || '').toLowerCase().includes(recherche) ||
      (texte(a, 'nomEtablissement', 'titre') || '').toLowerCase().includes(recherche));
  }
  liste.sort((a, b) => dateMs(a.abonnementExpireLe) - dateMs(b.abonnementExpireLe));

  calculerKpiProprietaires();
  clearInterval(intervalChronoProprio);

  if (!liste.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Aucun propriétaire actif.</td></tr>';
    return;
  }

  tbody.innerHTML = liste.map(a => {
    const depuisStr = a.abonnementDepuisLe ? new Date(dateMs(a.abonnementDepuisLe)).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    return `<tr id="ligneProprioActif-${idSur(a.id)}">
      <td>${escapeHTML(texte(a, 'proprietaireNom'))}</td>
      <td>${escapeHTML(texte(a, 'nomEtablissement', 'titre'))}</td>
      <td>${depuisStr}</td>
      <td><span class="chrono-proprio" data-expire="${dateMs(a.abonnementExpireLe)}">—</span></td>
      <td style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn-outline-sm" style="color:#059669;border-color:#059669;" onclick="renouvelerAbonnement('${idSur(a.id)}')">🔄 Renouveler</button>
        <button class="btn-outline-sm" style="color:#B91C1C;border-color:#B91C1C;" onclick="retirerAbonnement('${idSur(a.id)}')">⛔ Retirer</button>
      </td>
    </tr>`;
  }).join('');

  mettreAJourChronoProprio();
  intervalChronoProprio = setInterval(mettreAJourChronoProprio, 1000);
}
window.filtrerProprioActifs = filtrerProprioActifs;

/* Chrono JJ:HH:MM:SS coloré : vert (> 7 jours restants), orange (≤ 7
   jours), rouge une fois l'échéance dépassée ("⛔ Expiré"). Ne touche que
   le texte des cellules déjà rendues (pas de reconstruction du tableau),
   pour ne pas faire clignoter la liste toutes les secondes. */
function mettreAJourChronoProprio() {
  document.querySelectorAll('.chrono-proprio').forEach(el => {
    const expire = parseInt(el.dataset.expire, 10);
    const restant = expire - Date.now();
    if (restant <= 0) {
      el.textContent = '⛔ Expiré';
      el.style.color = '#B91C1C';
      el.style.fontWeight = '700';
      return;
    }
    const j = Math.floor(restant / 86400000);
    const h = Math.floor((restant % 86400000) / 3600000);
    const m = Math.floor((restant % 3600000) / 60000);
    const s = Math.floor((restant % 60000) / 1000);
    const pad = (n) => String(n).padStart(2, '0');
    el.textContent = `${pad(j)}:${pad(h)}:${pad(m)}:${pad(s)}`;
    el.style.color = j > 7 ? '#059669' : (j >= 1 ? '#D97706' : '#B91C1C');
    el.style.fontWeight = '700';
    el.style.fontFamily = "'Courier New', monospace";
  });
}

function renouvelerAbonnement(annonceId) {
  const a = annoncesData.find(x => x.id === annonceId);
  if (!a) { toast('❌ Établissement introuvable.'); return; }
  const duree = prompt('Durée du renouvellement : 1mois, 1trimestre, 6mois ou 1an', '1mois');
  if (!duree) return;
  if (!['1mois', '1trimestre', '6mois', '1an'].includes(duree)) {
    toast('⚠️ Durée invalide (1mois / 1trimestre / 6mois / 1an)');
    return;
  }
  // Repart de l'échéance actuelle si elle n'est pas encore dépassée, sinon
  // de maintenant — un renouvellement anticipé ne fait pas perdre de temps
  // au propriétaire.
  const base = a.abonnementExpireLe && dateMs(a.abonnementExpireLe) > Date.now() ? new Date(dateMs(a.abonnementExpireLe)) : new Date();
  const nouvelleExpiration = ajouterDuree(base, duree);

  window.dbAdmin.collection('annonces').doc(annonceId).update({
    abonnementExpireLe: firebase.firestore.Timestamp.fromDate(nouvelleExpiration)
  }).then(() => toast('✅ Abonnement renouvelé'))
    .catch((err) => { console.error(err); toast('❌ Erreur lors du renouvellement'); });
}
window.renouvelerAbonnement = renouvelerAbonnement;

function retirerAbonnement(annonceId) {
  const a = annoncesData.find(x => x.id === annonceId);
  if (!a) { toast('❌ Établissement introuvable.'); return; }
  if (!confirm(`Retirer l'abonnement de ${texte(a, 'proprietaireNom')} sur « ${texte(a, 'nomEtablissement', 'titre')} » ? L'établissement redeviendra disponible pour attribution.`)) return;

  window.dbAdmin.collection('annonces').doc(annonceId).update({
    proprietaireId: firebase.firestore.FieldValue.delete(),
    proprietaireNom: firebase.firestore.FieldValue.delete(),
    proprietaireTel: firebase.firestore.FieldValue.delete(),
    abonnementDepuisLe: firebase.firestore.FieldValue.delete(),
    abonnementExpireLe: firebase.firestore.FieldValue.delete()
  }).then(() => {
    toast('✅ Abonnement retiré, établissement disponible pour attribution');
    rendreListeAttributionEtablissements();
  }).catch((err) => { console.error(err); toast('❌ Erreur lors du retrait'); });
}
window.retirerAbonnement = retirerAbonnement;

/* ══════════════════════════════════════════════════════════
   ÉCOUTE TEMPS RÉEL — SIGNALEMENTS (Firestore, collection "signalements")
   Écrit par le site public via contact-signalement.js (formulaire
   "🚩 Signaler un problème" dans le menu).
══════════════════════════════════════════════════════════ */
function demarrerEcouteSignalements() {
  if (ecouteSignalementsDemarree) return;
  ecouteSignalementsDemarree = true;
  if (!window.dbAdmin) return;

  window.dbAdmin.collection('signalements').orderBy('dateCreation', 'desc').onSnapshot((snap) => {
    signalementsData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const nbNonTraites = signalementsData.filter(s => !s.traite).length;
    const badge = document.getElementById('badgeSignal');
    if (badge) badge.textContent = nbNonTraites;
    const kpi = document.getElementById('kpiSignal');
    if (kpi) kpi.textContent = nbNonTraites;
    if (pageActuelle === 'dashboard') loadDashboard();
    if (pageActuelle === 'signalements') loadSignalements();
    rendreAlertesAdmin();
  }, (err) => {
    console.error('Erreur de synchronisation des signalements :', err);
    const tbody = document.getElementById('signalementsBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Impossible de charger les signalements. Vérifiez les règles Firestore.</td></tr>';
  });
}

/* ══════════════════════════════════════════════════════════
   ÉCOUTE TEMPS RÉEL — MESSAGES (Firestore, collection "messages")
   Écrit par le site public via contact-signalement.js (formulaire
   "✉️ Nous écrire" dans le menu).
══════════════════════════════════════════════════════════ */
function demarrerEcouteMessages() {
  if (ecouteMessagesDemarree) return;
  ecouteMessagesDemarree = true;
  if (!window.dbAdmin) return;

  window.dbAdmin.collection('messages').orderBy('dateCreation', 'desc').onSnapshot((snap) => {
    messagesData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (pageActuelle === 'messages') loadMessages();
  }, (err) => {
    console.error('Erreur de synchronisation des messages :', err);
    const tbody = document.getElementById('messagesBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Impossible de charger les messages. Vérifiez les règles Firestore.</td></tr>';
  });
}

/* ══════════════════════════════════════════════════════════
   ÉCOUTE TEMPS RÉEL — LIKES (Firestore, collection "likes")
   Écrite par le site public via nav.js (clic sur ❤️). Le compteur
   all-time (nbLikes) est directement sur le document "annonces" ;
   cette écoute sert seulement au classement par période (semaine/mois).
══════════════════════════════════════════════════════════ */
function demarrerEcouteLikes() {
  if (ecouteLikesDemarree) return;
  ecouteLikesDemarree = true;
  if (!window.dbAdmin) return;

  window.dbAdmin.collection('likes').onSnapshot((snap) => {
    likesData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (pageActuelle === 'classement') rendreClassement();
  }, (err) => {
    console.error('Erreur de synchronisation des likes :', err);
    const tbody = document.getElementById('classementTableBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Impossible de charger les likes. Vérifiez les règles Firestore.</td></tr>';
  });
}

/* ══════════════════════════════════════════════════════════
   CLASSEMENT DES LIKES
══════════════════════════════════════════════════════════ */
let alUneType = '';
const TYPES_ALUNE = ['Résidence meublée','Maison','Villa','Appartement','Studio','Chambre',"Chambre d'hôtel",'Chambre de motel','Bureau','Local commercial','Box',"Chambre d'auberge"];
function normAlUne(s) { return String(s).toLowerCase().replace(/’/g, "'").trim(); }
function typeAlUne(a) {
  const cles = ['type','typeBien','typeLogement','categorie','category'];
  for (const k of cles) {
    if (typeof a[k] === 'string' && a[k].trim()) {
      const t = TYPES_ALUNE.find((x) => normAlUne(x) === normAlUne(a[k]));
      return t || a[k].trim();
    }
  }
  for (const v of Object.values(a)) {
    if (typeof v === 'string') {
      const t = TYPES_ALUNE.find((x) => normAlUne(x) === normAlUne(v));
      if (t) return t;
    }
  }
  return 'Autre';
}
function villeAlUne(a) {
  const v = a.ville || a.commune || a.city || '';
  return typeof v === 'string' ? v.trim() : '';
}
function urlPhotoAlUne(a) {
  const estUrl = (v) => typeof v === 'string' && /^(https?:\/\/|data:image)/i.test(v.trim());
  const lire = (v) => {
    if (estUrl(v)) return v.trim();
    if (Array.isArray(v)) { for (const e of v) { const r = lire(e); if (r) return r; } return ''; }
    if (v && typeof v === 'object') { return lire(v.url || v.src || v.photo || v.image || ''); }
    return '';
  };
  const cles = ['photos','photo','photoPrincipale','images','image','imageUrl','photoUrl','photoURL','urlPhoto','couverture','miniature'];
  for (const k of cles) { const r = lire(a[k]); if (r) return r; }
  for (const v of Object.values(a)) {
    if (estUrl(v) && (/\.(jpe?g|png|webp|gif)(\?|$)/i.test(v) || /firebasestorage|googleusercontent|cloudinary|imgur/i.test(v))) return v.trim();
    if (Array.isArray(v)) { const r = lire(v); if (r && /\.(jpe?g|png|webp|gif)(\?|$)/i.test(r) || r && /firebasestorage|googleusercontent|cloudinary|imgur|^data:image/i.test(r)) return r; }
  }
  return '';
}
function vignetteAlUne(a) {
  const u = urlPhotoAlUne(a);
  const vide = '<div style="width:64px;height:64px;flex:none;border-radius:8px;background:#e5e7eb;display:flex;align-items:center;justify-content:center;font-size:26px;">🏠</div>';
  if (!u) return vide;
  return '<img src="' + escapeHTML(u) + '" loading="lazy" alt="" style="width:64px;height:64px;flex:none;object-fit:cover;border-radius:8px;background:#e5e7eb;" onerror="this.outerHTML=\'<div style=&quot;width:64px;height:64px;flex:none;border-radius:8px;background:#e5e7eb;display:flex;align-items:center;justify-content:center;font-size:26px;&quot;>🏠</div>\'">';
}
const alUneOuverts = new Set();
function choisirTypeAlUne(i) {
  const t = (window._alUneTypes || [])[i];
  if (t === undefined) return;
  if (alUneOuverts.has(t)) alUneOuverts.delete(t); else alUneOuverts.add(t);
  rendreAlUne();
  if (alUneOuverts.has(t)) {
    const el = document.getElementById('alUneG' + i);
    if (el) el.scrollIntoView({ block: 'start' });
  }
}
function toutPlierAlUne() { alUneOuverts.clear(); rendreAlUne(); }
function rendreAlUne() {
  const liste = document.getElementById('alUneListe');
  const res = document.getElementById('alUneResultats');
  const chips = document.getElementById('alUneChips');
  const sel = document.getElementById('alUneVille');
  if (!liste || !res) return;
  const data = (typeof annoncesData !== 'undefined' && annoncesData) ? annoncesData : [];
  const nomA = (x) => String(x.titre || x.title || x.nom || x.id);
  const ligne = (x) => {
    const on = estALaUneAdmin(x);
    const fin = on ? ' · jusqu\'au ' + new Date(msALaUneAdmin(x)).toLocaleDateString('fr-FR') : '';
    const lbl = on ? 'Retirer' : '⭐ Mettre à la une';
    const col = on ? '#B91C1C' : '#B45309';
    return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px;margin-bottom:6px;border:1px solid #ccc;border-radius:8px;">'
      + vignetteAlUne(x) + '<div style="min-width:0;flex:1;"><div style="font-weight:600;font-size:13px;">' + (on ? '⭐ ' : '') + escapeHTML(nomA(x).substring(0, 40)) + '</div>'
      + '<div style="font-size:11px;opacity:.75;">' + escapeHTML(String(x.id)) + ' · ' + escapeHTML(villeAlUne(x)) + escapeHTML(fin) + '</div></div>'
      + '<button onclick="alUnePage(\'' + x.id + '\')" style="background:' + col + ';color:#fff;border:0;border-radius:6px;padding:8px 12px;font-size:12px;white-space:nowrap;">' + lbl + '</button></div>';
  };
  if (sel && sel.options.length <= 1) {
    const villes = [...new Set(data.map(villeAlUne).filter(Boolean))].sort();
    villes.forEach((v) => { const o = document.createElement('option'); o.value = v; o.textContent = v; sel.appendChild(o); });
  }
  const ville = sel ? sel.value : '';
  const q = (document.getElementById('filterAlUne')?.value || '').toLowerCase().trim();
  const filtrees = data.filter((x) =>
    (!ville || villeAlUne(x) === ville) &&
    (q.length < 2 || Object.values(x).some((v) => typeof v === 'string' && v.toLowerCase().includes(q))));
  const groupes = {};
  filtrees.forEach((x) => { const t = typeAlUne(x); (groupes[t] = groupes[t] || []).push(x); });
  const types = TYPES_ALUNE.filter((t) => groupes[t]).concat(Object.keys(groupes).filter((t) => !TYPES_ALUNE.includes(t)));
  window._alUneTypes = types;
  if (chips) {
    chips.innerHTML = types.map((t, i) => {
      const actif = alUneOuverts.has(t);
      return '<button onclick="choisirTypeAlUne(' + i + ')" style="border:1px solid ' + (actif ? '#FACC15' : '#999') + ';background:' + (actif ? '#FACC15' : 'transparent') + ';color:' + (actif ? '#1A2332' : 'inherit') + ';border-radius:20px;padding:8px 14px;font-size:13px;font-weight:600;">'
        + escapeHTML(t) + ' <span style="opacity:.8;">' + groupes[t].length + '</span></button>';
    }).join('') + '<button onclick="toutPlierAlUne()" style="border:1px solid #999;background:transparent;color:inherit;border-radius:20px;padding:8px 14px;font-size:13px;font-weight:600;">▲ Tout plier</button>';
  }
  const actives = data.filter(estALaUneAdmin).sort((x, y) => msALaUneAdmin(x) - msALaUneAdmin(y));
  liste.innerHTML = actives.length ? actives.map(ligne).join('') : '<div style="font-size:13px;opacity:.7;">Aucune annonce à la une.</div>';
  res.innerHTML = types.length ? types.map((t, i) => {
    const ouvert = alUneOuverts.has(t);
    const items = groupes[t];
    let corps = '';
    if (ouvert) {
      corps = '<div style="padding:8px 0;">' + items.slice(0, 60).map(ligne).join('')
        + (items.length > 60 ? '<div style="font-size:12px;opacity:.7;">60 affichées sur ' + items.length + ' : affine avec la ville ou la recherche.</div>' : '') + '</div>';
    }
    return '<div id="alUneG' + i + '">'
      + '<div onclick="choisirTypeAlUne(' + i + ')" style="display:flex;align-items:center;justify-content:space-between;background:' + window.MALAGA_CAT.fond(t) + ';color:#0B1220;border-radius:10px;padding:14px 16px;margin-top:10px;font-weight:700;font-size:16px;cursor:pointer;">'
      + '<span>' + escapeHTML(t) + ' <span style="background:#fff;color:#0F7B3F;border-radius:20px;padding:2px 10px;margin-left:6px;font-size:14px;">' + items.length + '</span></span>'
      + '<span>' + (ouvert ? '▼' : '▶') + '</span></div>' + corps + '</div>';
  }).join('') : '<div style="font-size:13px;opacity:.7;">Aucune annonce trouvée.</div>';
}
function alUnePage(id) {
  const a = annoncesData.find((x) => x.id === id);
  if (!a) return;
  const ref = window.dbAdmin.collection('annonces').doc(id);
  if (estALaUneAdmin(a)) {
    window.retirerUne(id)
      .then(() => { delete a.miseEnAvantJusqua; a.uneCreneaux = (a.uneCreneaux || []).filter(c => c.debut > Date.now()); toast('⭐ Retirée de la une'); rendreAlUne(); })
      .catch((err) => { console.error(err); toast('❌ Erreur : ' + (err.code || err.message)); });
    return;
  }
  const saisie = prompt('Mettre à la une pendant combien de jours ?', '7');
  if (saisie === null) return;
  const n = parseInt(saisie, 10);
  if (!n || n < 1 || n > 365) { toast('❌ Nombre de jours invalide (1 à 365)'); return; }
  const ts = firebase.firestore.Timestamp.fromDate(new Date(Date.now() + n * 86400000));
  ref.update({ miseEnAvantJusqua: ts })
    .then(() => { a.miseEnAvantJusqua = ts; toast('⭐ À la une pendant ' + n + ' jour(s)'); rendreAlUne(); })
    .catch((err) => { console.error(err); toast('❌ Erreur : ' + (err.code || err.message)); });
}
function changerPeriodeClassement() {
  periodeClassement = document.getElementById('filterPeriodeClassement')?.value || 'tout';
  rendreClassement();
}

function trierClassement() {
  // Un seul critère de tri pour l'instant (nombre de likes, décroissant) ;
  // le clic sur l'en-tête ré-affiche simplement le classement à jour.
  rendreClassement();
}

function rendreClassement() {
  const tbody = document.getElementById('classementTableBody');
  if (!tbody) return;

  const recherche = (document.getElementById('filterClassement')?.value || '').toLowerCase().trim();

  let compteurs; // Map annonceId -> nombre de likes sur la période choisie
  if (periodeClassement === 'tout') {
    compteurs = new Map(annoncesData.map(a => [a.id, nombre(a, 'nbLikes')]));
  } else {
    const maintenant = Date.now();
    const seuilMs = periodeClassement === 'semaine' ? 7 * 24 * 3600 * 1000 : 30 * 24 * 3600 * 1000;
    compteurs = new Map();
    likesData.forEach(l => {
      const t = l.dateLike?.toMillis?.() || 0;
      if (!t || maintenant - t > seuilMs) return;
      compteurs.set(l.annonceId, (compteurs.get(l.annonceId) || 0) + 1);
    });
  }

  let lignes = annoncesData
    .map(a => ({ annonce: a, likes: compteurs.get(a.id) || 0 }))
    .filter(({ likes }) => periodeClassement === 'tout' || likes > 0)
    .filter(({ annonce }) => {
      if (!recherche) return true;
      const titre = String(texte(annonce, 'titre', 'title')).toLowerCase();
      const proprio = String(texte(annonce, 'proprietaireNom', 'proprio')).toLowerCase();
      return titre.includes(recherche) || proprio.includes(recherche);
    })
    .sort((a, b) => b.likes - a.likes);

  if (lignes.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Aucun like pour le moment.</td></tr>';
    return;
  }

  tbody.innerHTML = lignes.map(({ annonce: a, likes }, i) => {
    const rang = i + 1;
    const tendance = rang <= 3 && likes > 0 ? ' <span class="badge" style="background:#FEF3C7;color:#92400E;">🔥 Tendance</span>' : '';
    return `
      <tr>
        <td style="font-weight:700;">${rang === 1 ? '🥇' : rang === 2 ? '🥈' : rang === 3 ? '🥉' : rang}</td>
        <td style="font-weight:600;">${escapeHTML(String(texte(a, 'titre', 'title')).substring(0, 30))}${tendance}</td>
        <td>${escapeHTML(texte(a, 'proprietaireNom', 'proprio'))}</td>
        <td>${escapeHTML(texte(a, 'commune', 'ville'))}</td>
        <td style="font-weight:700;">❤️ ${likes}</td>
        <td><button onclick="voirAnnonce('${idSur(a.id)}')" style="padding:4px 8px;background:#3A75C4;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;">Voir</button></td>
      </tr>
    `;
  }).join('');
}

/* ══════════════════════════════════════════════════════════
   NAVIGATION
══════════════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════════════
   ÉCOUTE TEMPS RÉEL — VISITES DU SITE (Firestore, "visites")
   Écrit par tracking.js sur chaque page publique (type "page") et à
   chaque ouverture de fiche annonce (type "annonce"). Lecture réservée
   à l'admin (règle globale) — jamais exposé aux visiteurs.
══════════════════════════════════════════════════════════ */
let visitesData = [];
let ecouteVisitesDemarree = false;
let filtreVisites = { mode: 'tout', cible: null, titre: null };

function filtrerVisites(mode, cible = null, titre = null) {
  filtreVisites = { mode, cible, titre };
  rendreStatsVisites();
  document.getElementById('visitesTableBody')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
window.filtrerVisites = filtrerVisites;

function demarrerEcouteVisites() {
  if (ecouteVisitesDemarree) return;
  ecouteVisitesDemarree = true;
  if (!window.dbAdmin) return;

  window.dbAdmin.collection('visites').orderBy('dateCreation', 'desc').limit(300).onSnapshot((snap) => {
    visitesData = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(v => v.type !== 'engagement');
    rendreStatsVisites();
  }, (err) => {
    console.error('Erreur de synchronisation des visites :', err);
  });
}

function rendreStatsVisites() {
  const debutJour = new Date(); debutJour.setHours(0, 0, 0, 0);
  const versMillis = (v) => v?.dateCreation?.toMillis ? v.dateCreation.toMillis() : 0;

  const visitesAujourdhui = visitesData.filter(v => versMillis(v) >= debutJour.getTime());
  const sessionsUniquesAujourdhui = new Set(visitesAujourdhui.map(v => v.session)).size;
  const sessionsUniquesTotal = new Set(visitesData.map(v => v.session)).size;
  const scansQRTotal = visitesData.filter(v => v.type === 'qr').length;

  const elJour = document.getElementById('kpiVisitesJour');
  if (elJour) elJour.textContent = visitesAujourdhui.length;
  const elVisiteursJour = document.getElementById('kpiVisiteursJour');
  if (elVisiteursJour) elVisiteursJour.textContent = sessionsUniquesAujourdhui;
  const elVisiteursTotal = document.getElementById('kpiVisiteursTotal');
  if (elVisiteursTotal) elVisiteursTotal.textContent = sessionsUniquesTotal;
  const elQRTotal = document.getElementById('kpiQRTotal');
  if (elQRTotal) elQRTotal.textContent = scansQRTotal;

  const compteurAnnonces = {};
  visitesData.filter(v => v.type === 'annonce').forEach(v => {
    compteurAnnonces[v.cible] = compteurAnnonces[v.cible] || { cible: v.cible, titre: v.titre || v.cible, total: 0 };
    compteurAnnonces[v.cible].total++;
  });
  const topAnnonces = Object.values(compteurAnnonces).sort((a, b) => b.total - a.total).slice(0, 5);
  const elTop = document.getElementById('chartTopVisites');
  if (elTop) {
    elTop.innerHTML = topAnnonces.length
      ? topAnnonces.map((a, i) => `<div class="bar-row-clic" data-idx="${i}" style="cursor:pointer;display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #eee;"><span>${escapeHTML(a.titre)}</span><strong>${a.total}</strong></div>`).join('')
      : '<div class="table-empty">Aucune consultation enregistrée.</div>';
    elTop.querySelectorAll('.bar-row-clic').forEach(el => {
      el.addEventListener('click', () => {
        const a = topAnnonces[Number(el.dataset.idx)];
        filtrerVisites('annonce', a.cible, a.titre);
      });
    });
  }

  // Applique le filtre actif (déclenché par le clic sur une tuile ou une annonce du Top 5)
  let visitesAffichees = visitesData;
  let texteFiltre = '';
  if (filtreVisites.mode === 'jour') {
    visitesAffichees = visitesAujourdhui;
    texteFiltre = "Filtre : aujourd'hui";
  } else if (filtreVisites.mode === 'annonce') {
    visitesAffichees = visitesData.filter(v => v.type === 'annonce' && v.cible === filtreVisites.cible);
    texteFiltre = `Filtre : annonce « ${filtreVisites.titre || filtreVisites.cible} »`;
  } else if (filtreVisites.mode === 'qr') {
    visitesAffichees = visitesData.filter(v => v.type === 'qr');
    texteFiltre = '🔲 Filtre : scans du code QR';
  }

  const elLabel = document.getElementById('filtreVisitesLabel');
  const elLabelTexte = document.getElementById('filtreVisitesTexte');
  if (elLabel && elLabelTexte) {
    elLabel.style.display = filtreVisites.mode === 'tout' ? 'none' : 'flex';
    elLabelTexte.textContent = texteFiltre;
  }

  const corps = document.getElementById('visitesTableBody');
  if (!corps) return;
  if (visitesAffichees.length === 0) {
    corps.innerHTML = '<tr><td colspan="4" class="table-empty">Aucune visite pour ce filtre.</td></tr>';
    return;
  }
  corps.innerHTML = visitesAffichees.slice(0, 100).map(v => {
    const u = v.uid ? usersData.find(x => x.id === v.uid) : null;
    const qui = u ? (u.nom || u.email || 'Compte inconnu') : (v.uid ? 'Compte inconnu' : 'Visiteur anonyme');
    const quoi = v.type === 'annonce' ? `Annonce : ${v.titre || v.cible}`
      : v.type === 'qr' ? `🔲 Code QR : ${v.titre || v.cible}`
      : `Page : ${v.cible}`;
    const ou = [v.ville, v.pays].filter(Boolean).join(', ') || '—';
    const quand = v.dateCreation?.toDate ? v.dateCreation.toDate().toLocaleString('fr-FR') : '—';
    return `<tr><td>${quand}</td><td>${escapeHTML(qui)}</td><td>${escapeHTML(quoi)}</td><td>${escapeHTML(ou)}</td></tr>`;
  }).join('');
}

function showPage(pageId) {
  pageActuelle = pageId;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + pageId).classList.add('active');

  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach(n => n.classList.remove('active'));
  document.querySelectorAll(`[data-page="${pageId}"]`).forEach(el => el.classList.add('active'));

  const titles = {
    'dashboard': 'Tableau de bord',
    'annonces': 'Gestion des annonces',
    'utilisateurs': 'Utilisateurs',
    'entreprises': '🏢 Comptes professionnels',
    'verification': '📁 Vérification & Archives',
    'codesqr': '🔲 Codes QR — accès premium',
    'proprietaires': '🔑 Propriétaires d\'établissements',
    'signalements': 'Signalements',
    'reservations': 'Demandes de visite',
    'messages': 'Messages',
    'connexions': '🕒 Connexions', engagement: 'Engagement',
    'stats': 'Statistiques',
    'publier': 'Publier une annonce',
    'classement': '🔥 Classement des likes',
    'alune': '⭐ À la une',
    'notifications': '🔔 Notifications',
    'parametres': '⚙️ Paramètres du site'
  };
  document.getElementById('topbarTitle').textContent = titles[pageId] || 'MALAGA Admin';

  if (pageId === 'dashboard') loadDashboard();
  else if (pageId === 'annonces') { filtrerAnnonces(); rendreImportsEnAttente(); chargerPhotosDefaut(); verifierAnciensImportsOSM(); }
  else if (pageId === 'utilisateurs') filtrerUsers();
  else if (pageId === 'entreprises') filtrerEntreprises();
  else if (pageId === 'verification') { filtrerVerif(); loadAlertesFraude(); }
  else if (pageId === 'codesqr') { demarrerEcouteQR(); filtrerQR(); }
  else if (pageId === 'proprietaires') {
    demarrerEcouteRevendications();
  demarrerEcouteConnexionsNotif();
    demarrerEcouteProprietairesActifs();
    filtrerRevendications();
    remplirSelectAttributionUtilisateurs();
    rendreListeAttributionEtablissements();
    filtrerProprioActifs();
  }
  else if (pageId === 'signalements') loadSignalements();
  else if (pageId === 'reservations' && window.chargerReservations) window.chargerReservations();
  else if (pageId === 'messages') loadMessages();
  else if (pageId === 'connexions') loadConnexions();
  else if (pageId === 'engagement' && window.loadEngagement) window.loadEngagement();
  else if (pageId === 'stats') demarrerEcouteVisites();
  else if (pageId === 'publier') { initPubMiniMap(); adapterPubFormulaireAuType(); }
  else if (pageId === 'alune') { rendreAlUne(); }
  else if (pageId === 'classement') { demarrerEcouteLikes(); rendreClassement(); }
  else if (pageId === 'notifications') { demarrerEcouteNotifsPrefs(); demarrerEcouteNotificationsGlobales(); }
  else if (pageId === 'parametres') chargerParametresSite();
}

/* ══════════════════════════════════════════════════════════
   ÉCOUTE TEMPS RÉEL — PRÉFÉRENCES DE NOTIFICATIONS (Firestore, "notifsPrefs")
   Un document par visiteur/utilisateur (écrit par nav.js, menu "🔔 Activer
   les notifications"). Permet de savoir combien de personnes ont activé les
   notifications, sans jamais accéder à leurs données personnelles.
══════════════════════════════════════════════════════════ */
function demarrerEcouteNotifsPrefs() {
  if (ecouteNotifsPrefsDemarree) return;
  ecouteNotifsPrefsDemarree = true;
  if (!window.dbAdmin) return;

  window.dbAdmin.collection('notifsPrefs').onSnapshot((snap) => {
    notifsPrefsData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    rendreStatNotifsPrefs();
  }, (err) => {
    console.error('Erreur de synchronisation des préférences de notifications :', err);
  });
}

function rendreStatNotifsPrefs() {
  const el = document.getElementById('kpiNotifsActives');
  if (el) el.textContent = notifsPrefsData.filter(p => p.actif).length;
  const elTotal = document.getElementById('kpiNotifsTotal');
  if (elTotal) elTotal.textContent = notifsPrefsData.length;
}

/* ══════════════════════════════════════════════════════════
   NOTIFICATIONS GLOBALES (Firestore, "notificationsGlobales")
   Diffusées par l'admin à tous les visiteurs ayant activé les notifications
   (bandeau in-app + notification native si le navigateur le permet). Lues en
   temps réel côté public par nav.js (initEcouteNotificationsGlobales).
══════════════════════════════════════════════════════════ */
function demarrerEcouteNotificationsGlobales() {
  if (ecouteNotifsGlobalesDemarree) return;
  ecouteNotifsGlobalesDemarree = true;
  if (!window.dbAdmin) return;

  window.dbAdmin.collection('notificationsGlobales').orderBy('dateEnvoi', 'desc').onSnapshot((snap) => {
    notificationsGlobalesData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    rendreHistoriqueNotifsGlobales();
  }, (err) => {
    console.error('Erreur de synchronisation des notifications globales :', err);
    const tbody = document.getElementById('notifsGlobalesBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="4" class="table-empty">Impossible de charger l\'historique.</td></tr>';
  });
}

function rendreHistoriqueNotifsGlobales() {
  const tbody = document.getElementById('notifsGlobalesBody');
  if (!tbody) return;

  if (notificationsGlobalesData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" class="table-empty">Aucune notification envoyée pour le moment.</td></tr>';
    return;
  }

  tbody.innerHTML = notificationsGlobalesData.map(n => {
    const date = n.dateEnvoi?.toDate ? n.dateEnvoi.toDate().toLocaleString('fr-FR') : '—';
    return `
      <tr>
        <td>${date}</td>
        <td style="font-weight:700;">${escapeHTML(n.titre || '—')}</td>
        <td>${escapeHTML(n.message || '—')}</td>
        <td>${escapeHTML(n.envoyePar || '—')}</td>
      </tr>`;
  }).join('');
}

function envoyerNotificationGlobale() {
  const titreEl = document.getElementById('notifGlobaleTitre');
  const messageEl = document.getElementById('notifGlobaleMessage');
  const titre = titreEl.value.trim();
  const message = messageEl.value.trim();

  if (!titre || !message) {
    alert('Merci de renseigner un titre et un message.');
    return;
  }
  if (!confirm(`Envoyer cette notification à tous les utilisateurs ayant activé les notifications (${notifsPrefsData.filter(p => p.actif).length} personne(s)) ?`)) return;

  const btn = document.getElementById('btnEnvoyerNotifGlobale');
  btn.disabled = true; btn.textContent = 'Envoi…';

  window.dbAdmin.collection('notificationsGlobales').add({
    titre,
    message,
    envoyePar: (window.currentAdminEmail || currentUser?.email || 'Administrateur'),
    dateEnvoi: firebase.firestore.FieldValue.serverTimestamp()
  }).then(() => {
    titreEl.value = '';
    messageEl.value = '';
    alert('✅ Notification envoyée à tous les utilisateurs concernés.');
  }).catch((err) => {
    console.error('Erreur envoi notification globale :', err);
    alert('❌ Impossible d\'envoyer la notification. Réessayez.');
  }).finally(() => {
    btn.disabled = false; btn.textContent = '📢 Envoyer à tous';
  });
}
window.envoyerNotificationGlobale = envoyerNotificationGlobale;

/* ══════════════════════════════════════════════════════════
   TUILES KPI CLIQUABLES — redirection vers les données du décompte
══════════════════════════════════════════════════════════ */
function allerVersKpi(pageId) {
  showPage(pageId);
  // Petit scroll en haut de la page ciblée, utile sur mobile
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function filtrerEntreprisesParStatut(statut) {
  showPage('entreprises');
  const select = document.getElementById('filterStatutEntreprise');
  if (select) {
    select.value = statut;
    filtrerEntreprises();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function filtrerReservationsParStatut(statut) {
  showPage('reservations');
  const select = document.getElementById('filterResStatut');
  if (select) {
    // "__aujourdhui__" : pas de statut Firestore dédié, on affiche simplement
    // la liste complète (déjà utilisée pour calculer le compteur du jour).
    if (statut !== '__aujourdhui__') {
      select.value = statut;
    }
    select.dispatchEvent(new Event('change'));
  }
  if (typeof filtrerReservations === 'function') filtrerReservations();
  else if (window.chargerReservations) window.chargerReservations();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ══════════════════════════════════════════════════════════
   PUBLIER — mini-carte de géolocalisation (obligatoire)
   Initialisée à la demande (au premier affichage de la page)
   pour que Leaflet mesure correctement un conteneur visible.
══════════════════════════════════════════════════════════ */
let pubMiniMap = null;
let pubMarqueur = null;
function initPubMiniMap() {
  if (!pubMiniMap && window.L) {
    pubMiniMap = L.map('pubMiniMap').setView([0.3924, 9.4536], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap' }).addTo(pubMiniMap);
    pubMiniMap.on('click', (e) => placerPubMarqueur(e.latlng.lat, e.latlng.lng));
    document.getElementById('pubBtnMaPosition')?.addEventListener('click', () => {
      if (!navigator.geolocation) { alert("La géolocalisation n'est pas disponible sur cet appareil."); return; }
      navigator.geolocation.getCurrentPosition(
        (pos) => placerPubMarqueur(pos.coords.latitude, pos.coords.longitude),
        () => alert('Impossible de récupérer la position. Placez le repère manuellement sur la carte.')
      );
    });
  }
  setTimeout(() => pubMiniMap?.invalidateSize(), 150);
}
function placerPubMarqueur(lat, lng) {
  if (pubMarqueur) pubMiniMap.removeLayer(pubMarqueur);
  pubMarqueur = L.marker([lat, lng], { draggable: true }).addTo(pubMiniMap);
  pubMarqueur.on('dragend', () => {
    const p = pubMarqueur.getLatLng();
    document.getElementById('pubLat').value = p.lat;
    document.getElementById('pubLng').value = p.lng;
  });
  pubMiniMap.setView([lat, lng], 15);
  document.getElementById('pubLat').value = lat;
  document.getElementById('pubLng').value = lng;
}

/* ══════════════════════════════════════════════════════════
   DASHBOARD
══════════════════════════════════════════════════════════ */
function loadDashboard() {
  document.getElementById('kpiAnnonces').textContent = annoncesData.length;
  document.getElementById('kpiUsers').textContent = usersData.length;
  document.getElementById('kpiVues').textContent = annoncesData.reduce((s, a) => s + nombre(a, 'vues'), 0).toLocaleString();
  document.getElementById('kpiSignal').textContent = signalementsData.filter(s => !s.traite).length;

  const tbody = document.getElementById('dashAnnoncesBody');
  if (annoncesData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Aucune annonce pour le moment</td></tr>';
  } else {
    tbody.innerHTML = annoncesData.slice(0, 5).map(a => {
      const titre = texte(a, 'titre', 'title');
      return `
        <tr>
          <td style="font-weight:700;">${escapeHTML(String(titre).substring(0, 30))}</td>
          <td>${escapeHTML(texte(a, 'commune', 'ville'))}</td>
          <td>${nombre(a, 'prix', 'prixMensuel', 'loyer').toLocaleString()}</td>
          <td><span style="background:#D1FAE5;padding:4px 8px;border-radius:6px;font-size:11px;font-weight:700;">${escapeHTML(texte(a, 'statut', 'disponibilite'))}</span></td>
          <td><button onclick="voirAnnonce('${idSur(a.id)}')" style="padding:6px 10px;background:#009E60;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:12px;">Voir</button></td>
        </tr>
      `;
    }).join('');
  }

  const sigDiv = document.getElementById('dashSignalements');
  if (signalementsData.length === 0) {
    sigDiv.innerHTML = '<p style="color:#888;padding:20px;text-align:center;">Aucun signalement</p>';
  } else {
    sigDiv.innerHTML = signalementsData.slice(0, 3).map(s => `
      <div style="padding:12px;border-bottom:1px solid #eee;font-size:13px;">
        <strong>${escapeHTML(s.type)}</strong> - ${escapeHTML(s.date)}
        <p style="color:#888;margin:4px 0 0 0;font-size:12px;">${escapeHTML(s.desc)}</p>
      </div>
    `).join('');
  }
}

/* ══════════════════════════════════════════════════════════
   ANNONCES (temps réel Firestore)
══════════════════════════════════════════════════════════ */
/* ── Menu ⋮ des annonces : modifier / republier / masquer / supprimer ── */
function fermerMenuAnnonce() { const m = document.getElementById('menuAnnonce'); if (m) m.remove(); }
function menuAnnonce(ev, id) {
  ev.stopPropagation();
  const a = annoncesData.find(x => x.id === id);
  if (!a) return;
  fermerMenuAnnonce();
  const r = ev.currentTarget.getBoundingClientRect();
  const m = document.createElement('div');
  m.id = 'menuAnnonce';
  m.style.cssText = 'position:fixed;z-index:99999;background:#fff;border:1px solid #ddd;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.25);min-width:190px;padding:6px;';
  const items = [
    ['✏️ Modifier', "modifierAnnonce('" + id + "')", '#222'],
    ['🔄 Republier', "republierAnnonce('" + id + "')", '#222'],
    [estALaUneAdmin(a) ? '⭐ Retirer de la une' : '⭐ Mettre à la une', "alUneAnnonce('" + id + "')", '#B45309'],
    [a.masquee ? '👁️ Démasquer' : '🙈 Masquer', "masquerAnnonce('" + id + "')", '#222'],
    ['🗑️ Supprimer', "supprimerAnnonce('" + id + "')", '#EF4444']
  ];
  m.innerHTML = items.map(it => '<button onclick="fermerMenuAnnonce();' + it[1] + '" style="display:block;width:100%;text-align:left;padding:11px 12px;background:none;border:none;border-radius:8px;font-size:14px;font-weight:600;color:' + it[2] + ';cursor:pointer;">' + it[0] + '</button>').join('');
  document.body.appendChild(m);
  const h = m.offsetHeight, w = m.offsetWidth;
  m.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + 'px';
  m.style.top = (r.bottom + 4 + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';
}
if (!window.__menuAnnonceInit) {
  window.__menuAnnonceInit = true;
  document.addEventListener('click', fermerMenuAnnonce);
  window.addEventListener('scroll', fermerMenuAnnonce, true);
  window.addEventListener('resize', fermerMenuAnnonce);
}
function msALaUneAdmin(a) {
  const n = Date.now();
  const c = ((a && a.uneCreneaux) || []).find(x => x.debut <= n && x.fin > n);
  const t = a && a.miseEnAvantJusqua;
  let m = !t ? 0 : typeof t.toMillis === 'function' ? t.toMillis() : typeof t.seconds === 'number' ? t.seconds * 1000 : new Date(t).getTime() || 0;
  return Math.max(m, c ? c.fin : 0);
}
function estALaUneAdmin(a) { return msALaUneAdmin(a) > Date.now(); }
function alUneAnnonce(id) {
  const a = annoncesData.find(x => x.id === id);
  if (!a) return;
  const ref = window.dbAdmin.collection('annonces').doc(id);
  if (estALaUneAdmin(a)) {
    window.retirerUne(id)
      .then(() => toast('⭐ Retirée de la une'))
      .catch((err) => { console.error(err); toast('❌ Erreur : ' + (err.code || err.message)); });
    return;
  }
  const saisie = prompt('Mettre à la une pendant combien de jours ?', '7');
  if (saisie === null) return;
  const n = parseInt(saisie, 10);
  if (!n || n < 1 || n > 365) { toast('❌ Nombre de jours invalide (1 à 365)'); return; }
  const fin = new Date(Date.now() + n * 86400000);
  ref.update({ miseEnAvantJusqua: firebase.firestore.Timestamp.fromDate(fin) })
    .then(() => toast('⭐ À la une pendant ' + n + ' jour(s)'))
    .catch((err) => { console.error(err); toast('❌ Erreur : ' + (err.code || err.message)); });
}
async function voirJournalModeration() {
  try {
    const snap = await window.dbAdmin.collection('journalModeration').orderBy('date', 'desc').limit(20).get();
    const lignes = snap.docs.map(d => { const x = d.data(); return x.date.toDate().toLocaleString('fr-FR') + ' : ' + x.action + ' : ' + (x.titre || x.annonceId) + ' (' + x.role + ')'; });
    alert(lignes.join('\n') || 'Aucune décision enregistrée.');
  } catch (err) { console.error(err); toast('❌ Journal illisible'); }
}

function masquerAnnonce(id) {
  const a = annoncesData.find(x => x.id === id);
  if (!a) return;
  const v = !a.masquee;
  if (!confirm(v ? 'Masquer cette annonce du site public ?' : 'Rétablir cette annonce ?')) return;
  window.dbAdmin.collection('annonces').doc(id).update({ masquee: v }).then(() => window.dbAdmin.collection('journalModeration')
    .add({ annonceId: id, titre: a.titre || '', action: v ? 'masquée' : 'rétablie', role: 'admin', date: new Date() })
    .catch((err) => console.warn('journal :', err)))
    .then(() => toast(v ? '🙈 Annonce masquée' : '👁️ Annonce de nouveau visible'))
    .catch((err) => { console.error(err); toast('❌ Erreur : ' + (err.code || err.message)); });
}
function republierAnnonce(id) {
  window.dbAdmin.collection('annonces').doc(id).update({
    dateCreation: firebase.firestore.FieldValue.serverTimestamp(),
    statut: 'disponible',
    masquee: false
  })
    .then(() => toast('🔄 Annonce republiée'))
    .catch((err) => { console.error(err); toast('❌ Erreur : ' + (err.code || err.message)); });
}

function trierEtGrouperAnnonces(data) {
  const ORDRE = ['Annonces Facebook','Maison','Appartement','Studio','Villa','Chambre','Bureau','Local commercial','Box','Hôtel','Motel','Auberge','Résidence meublée'];
  const ms = (a) => { const d = a.dateCreation; if (!d) return 0; if (d.toMillis) return d.toMillis(); if (d.seconds) return d.seconds * 1000; const t = new Date(d).getTime(); return isNaN(t) ? 0 : t; };
  const groupes = {};
  data.forEach(a => { const t = String(texte(a, 'type') || '').trim() || (a.sourceFacebook ? 'Annonces Facebook' : 'Autres'); (groupes[t] = groupes[t] || []).push(a); });
  const noms = Object.keys(groupes).sort((x, y) => { const i = ORDRE.indexOf(x), j = ORDRE.indexOf(y); return ((i < 0 ? 99 : i) - (j < 0 ? 99 : j)) || x.localeCompare(y); });
  const out = [];
  noms.forEach(n => { groupes[n].sort((x, y) => ms(y) - ms(x)); out.push({ __groupe: n, __n: groupes[n].length }); groupes[n].forEach(a => out.push(a)); });
  return out;
}

function loadAnnonces(liste) {
  const tbody = document.getElementById('annoncesTableBody');
  const data = liste || annoncesData;

  if (data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="table-empty">Aucune annonce ne correspond</td></tr>';
    return;
  }

  tbody.innerHTML = trierEtGrouperAnnonces(data).map(a => {
    if (a.__groupe) return `<tr><td colspan="8" style="${window.MALAGA_CAT.styleGroupe(a.__groupe)}"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;"><span>${escapeHTML(a.__groupe)} (${a.__n})</span><a href="publier.html?fb=1${(a.__groupe === 'Autres' || a.__groupe === 'Annonces Facebook') ? '' : '&type=' + encodeURIComponent(a.__groupe)}" onclick="event.stopPropagation()" style="background:#5B9DFF;color:#0B1220;font-weight:800;font-size:12px;padding:6px 12px;border-radius:8px;text-decoration:none;white-space:nowrap;">➕ Ajouter lien Facebook</a></div></td></tr>`;
    const titre = texte(a, 'titre', 'title');
    return `
      <tr style="${a.masquee ? 'opacity:.55;' : ''}">
        <td style="box-shadow:inset 6px 0 0 ${window.MALAGA_CAT.couleur(typeAlUne(a))};padding-left:14px;font-size:11px;color:#0A7A45;font-family:'Courier New',monospace;font-weight:700;" title="${idSur(a.id)}">${(window.MALAGA_ID?.numeroAnnonce(a.id)) || a.id}</td>
        <td style="font-weight:600;">${estALaUneAdmin(a) ? '⭐ ' : ''}${escapeHTML(String(titre).substring(0, 20))}</td>
        <td>${escapeHTML(texte(a, 'proprietaireNom', 'proprio', 'nomProprietaire'))}${champ(a, 'proprietaireCompteType') === 'entreprise' ? ' 🏢' : ' 🏠'}</td>
        <td>${escapeHTML(texte(a, 'commune', 'ville'))}</td>
        <td>${nombre(a, 'prix', 'prixMensuel', 'loyer').toLocaleString()}</td>
        <td>${nombre(a, 'vues').toLocaleString()}</td>
        <td><span style="background:#D1FAE5;padding:3px 8px;border-radius:6px;font-size:11px;">${escapeHTML(texte(a, 'statut', 'disponibilite'))}</span>${a.masquee ? ' <span style="background:#E5E7EB;color:#555;padding:3px 8px;border-radius:6px;font-size:11px;">🙈 Masquée</span>' : ''}</td>
        <td style="white-space:nowrap;">
          <button onclick="voirAnnonce('${idSur(a.id)}')" style="padding:4px 8px;background:#3A75C4;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;margin-right:4px;">Voir</button>
          <button onclick="menuAnnonce(event,'${idSur(a.id)}')" aria-label="Actions" style="padding:3px 10px;background:#fff;color:#333;border:1px solid #ccc;border-radius:5px;cursor:pointer;font-size:17px;font-weight:900;line-height:1.1;">⋮</button>
        </td>
      </tr>
    `;
  }).join('');
}

function filtrerAnnonces() {
  const $ = (id) => document.getElementById(id);
  const texteRecherche = ($('filterAnnonce')?.value || '').toLowerCase().trim();
  const statut = $('filterStatut')?.value || '';
  const ville = $('filterVille')?.value || '';

  // Filtres avancés (facultatifs, tiroir repliable)
  const texteLoc = ($('faaTexteLoc')?.value || '').toLowerCase().trim();
  const zone = $('faaZone')?.value || '';
  const type = $('faaType')?.value || '';
  const chambresMin = $('faaChambres')?.value || '';
  const salonsMin = $('faaSalons')?.value || '';
  const douchesMin = $('faaDouches')?.value || '';
  const cuisineType = $('faaCuisineType')?.value || '';
  const doucheType = $('faaDoucheType')?.value || '';
  const materiau = $('faaMateriau')?.value || '';
  const couleur = $('faaCouleur')?.value || '';
  const terrasse = $('faaTerrasse')?.value || '';
  const carreaux = $('faaCarreaux')?.value || '';
  const prixMin = $('faaPrixMin')?.value || '';
  const prixMax = $('faaPrixMax')?.value || '';

  const filtrees = annoncesData.filter(a => {
    const titre = String(texte(a, 'titre', 'title')).toLowerCase();
    const quartier = String(texte(a, 'quartier', 'adresse')).toLowerCase();
    const rue = String(champ(a, 'pointRepere') || '').toLowerCase();
    const villeAnnonce = texte(a, 'commune', 'ville');
    const statutAnnonce = texte(a, 'statut', 'disponibilite');
    const prix = nombre(a, 'prix', 'prixMensuel', 'loyer');

    const correspondTexte = !texteRecherche || titre.includes(texteRecherche) || quartier.includes(texteRecherche);
    const correspondStatut = !statut || statutAnnonce === statut;
    const correspondVille = !ville || villeAnnonce === ville;

    const correspondLoc = !texteLoc || quartier.includes(texteLoc) || rue.includes(texteLoc);
    const correspondZone = !zone || champ(a, 'zoneCaractere') === zone;
    const correspondType = !type || champ(a, 'type') === type;
    const correspondChambres = !chambresMin || nombre(a, 'chambres') >= parseInt(chambresMin);
    const correspondSalons = !salonsMin || nombre(a, 'salons') >= parseInt(salonsMin);
    const correspondDouches = !douchesMin || nombre(a, 'douches', 'sdb') >= parseInt(douchesMin);
    const correspondCuisine = !cuisineType || champ(a, 'cuisineType') === cuisineType;
    const correspondDouche = !doucheType || champ(a, 'doucheType') === doucheType;
    const correspondMateriau = !materiau || champ(a, 'materiau') === materiau;
    const correspondCouleur = !couleur || champ(a, 'couleurMurale') === couleur;
    const correspondTerrasse = !terrasse || (terrasse === 'oui' ? !!a.terrasse : !a.terrasse);
    const correspondCarreaux = !carreaux || (carreaux === 'oui' ? !!a.carreaux : !a.carreaux);
    const correspondPrixMin = !prixMin || prix >= parseInt(prixMin);
    const correspondPrixMax = !prixMax || prix <= parseInt(prixMax);

    return correspondTexte && correspondStatut && correspondVille &&
      correspondLoc && correspondZone && correspondType && correspondChambres &&
      correspondSalons && correspondDouches && correspondCuisine && correspondDouche &&
      correspondMateriau && correspondCouleur && correspondTerrasse && correspondCarreaux &&
      correspondPrixMin && correspondPrixMax;
  });

  loadAnnonces(filtrees);
}

function voirAnnonce(id) {
  const a = annoncesData.find(x => x.id === id);
  if (!a) return;
  alert(`${texte(a, 'titre', 'title')}\n${texte(a, 'commune', 'ville')} — ${nombre(a, 'prix', 'prixMensuel', 'loyer').toLocaleString()} FCFA/${a.type === 'Résidence meublée' ? (a.uniteTarif || 'nuit') : 'mois'}\nStatut : ${texte(a, 'statut', 'disponibilite')}`);
}

function supprimerAnnonce(id) {
  const a = annoncesData.find(x => x.id === id);
  if (!a) return;
  document.getElementById('modalTitle').textContent = 'Supprimer cette annonce ?';
  document.getElementById('modalMsg').textContent = `« ${texte(a, 'titre', 'title')} » sera définitivement supprimée du site.`;
  const btn = document.getElementById('modalConfirmBtn');
  btn.textContent = 'Supprimer';
  btn.onclick = () => {
    window.dbAdmin.collection('annonces').doc(id).delete()
      .then(() => toast('✅ Annonce supprimée'))
      .catch((err) => { console.error(err); toast('❌ Erreur lors de la suppression'); });
    fermerModal();
  };
  document.getElementById('modalConfirm').classList.remove('hidden');
}

let annonceEnEdition = null;
let modPhotosActuelles = [];

/* ══════════ GALERIE PHOTO PLEIN ÉCRAN (lightbox) ══════════
   Même comportement que sur index.html / profil.html / mes-annonces.html.
   Exposée sur window : renderPhotosModif() insère l'appel via onclick inline
   (script classique, sans modules). */
let lightboxPhotos = [], lightboxIndex = 0;

function ouvrirLightbox(photos, indexDepart) {
  lightboxPhotos = (photos || []).filter(Boolean);
  if (!lightboxPhotos.length) return;
  lightboxIndex = Math.min(indexDepart || 0, lightboxPhotos.length - 1);

  let overlay = document.getElementById('lightboxOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'lightboxOverlay';
    overlay.className = 'lightbox-overlay';
    overlay.innerHTML = `
      <button type="button" class="lightbox-fermer" aria-label="Fermer">✕</button>
      <button type="button" class="lightbox-prec" aria-label="Photo précédente">‹</button>
      <img class="lightbox-img" alt="Photo en plein écran">
      <button type="button" class="lightbox-suiv" aria-label="Photo suivante">›</button>
      <div class="lightbox-compteur"></div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('.lightbox-fermer').onclick = fermerLightbox;
    overlay.addEventListener('click', (e) => { if (e.target === overlay) fermerLightbox(); });
    overlay.querySelector('.lightbox-prec').onclick = (e) => { e.stopPropagation(); naviguerLightbox(-1); };
    overlay.querySelector('.lightbox-suiv').onclick = (e) => { e.stopPropagation(); naviguerLightbox(1); };
    document.addEventListener('keydown', (e) => {
      if (!overlay.classList.contains('ouverte')) return;
      if (e.key === 'Escape') fermerLightbox();
      if (e.key === 'ArrowLeft') naviguerLightbox(-1);
      if (e.key === 'ArrowRight') naviguerLightbox(1);
    });
  }

  mettreAJourLightbox();
  overlay.classList.add('ouverte');
  document.body.style.overflow = 'hidden';
}

function mettreAJourLightbox() {
  const overlay = document.getElementById('lightboxOverlay');
  if (!overlay) return;
  overlay.querySelector('.lightbox-img').src = lightboxPhotos[lightboxIndex];
  overlay.querySelector('.lightbox-compteur').textContent = `${lightboxIndex + 1} / ${lightboxPhotos.length}`;
  const multi = lightboxPhotos.length > 1;
  overlay.querySelector('.lightbox-prec').style.display = multi ? 'flex' : 'none';
  overlay.querySelector('.lightbox-suiv').style.display = multi ? 'flex' : 'none';
}

function naviguerLightbox(delta) {
  lightboxIndex = (lightboxIndex + delta + lightboxPhotos.length) % lightboxPhotos.length;
  mettreAJourLightbox();
}

function fermerLightbox() {
  document.getElementById('lightboxOverlay')?.classList.remove('ouverte');
  document.body.style.overflow = '';
}

(function injecterStylesLightbox() {
  if (document.getElementById('malagaLightboxStyles')) return;
  const style = document.createElement('style');
  style.id = 'malagaLightboxStyles';
  style.textContent = `
    .lightbox-overlay{position:fixed;inset:0;background:rgba(0,0,0,.92);display:none;align-items:center;justify-content:center;z-index:3000;}
    .lightbox-overlay.ouverte{display:flex;}
    .lightbox-img{max-width:92vw;max-height:88vh;object-fit:contain;border-radius:6px;}
    .lightbox-fermer{position:absolute;top:16px;right:16px;background:rgba(255,255,255,.15);border:none;color:#fff;width:38px;height:38px;border-radius:50%;font-size:18px;cursor:pointer;}
    .lightbox-prec,.lightbox-suiv{position:absolute;top:50%;transform:translateY(-50%);background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:26px;cursor:pointer;align-items:center;justify-content:center;display:flex;}
    .lightbox-prec{left:12px;}
    .lightbox-suiv{right:12px;}
    .lightbox-compteur{position:absolute;bottom:18px;left:50%;transform:translateX(-50%);color:#fff;font-size:12.5px;background:rgba(255,255,255,.15);padding:4px 12px;border-radius:20px;}
    .photo-row img{cursor:zoom-in;}
  `;
  document.head.appendChild(style);
})();

function renderPhotosModif() {
  const wrap = document.getElementById('modPhotosManager');
  if (!wrap) return;
  wrap.innerHTML = modPhotosActuelles.length
    ? modPhotosActuelles.map((url, i) => `
      <div class="photo-row" data-i="${i}">
        <img src="${(url || '').replace(/"/g, '&quot;')}" alt="Photo ${i + 1}" onerror="this.style.visibility='hidden'" onclick="ouvrirLightbox(modPhotosActuelles, ${i})" />
        <input type="text" value="${(url || '').replace(/"/g, '&quot;')}"
               placeholder="https://exemple.com/photo.jpg"
               oninput="modPhotosActuelles[${i}] = this.value; document.querySelectorAll('.photo-row')[${i}].querySelector('img').src = this.value;" />
        <button type="button" class="photo-remove" onclick="supprimerPhotoModif(${i})" title="Supprimer cette photo">✕</button>
      </div>
    `).join('')
    : '<p class="photos-empty">Aucune photo pour l\'instant. Clique sur « Ajouter une photo » ci-dessous.</p>';
}

async function importerPhotoModif(input) {
  const fichier = input.files && input.files[0];
  if (!fichier) return;
  const btn = document.getElementById('btnImportPhotoModif');
  const texteInitial = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Envoi…'; }
  try {
    const optimisee = await compresserImage(fichier);
    const url = await uploaderVersCloudinary(optimisee);
    const vide = modPhotosActuelles.findIndex((u) => !u || !String(u).trim());
    if (vide >= 0) modPhotosActuelles[vide] = url; else modPhotosActuelles.push(url);
    renderPhotosModif();
    toast('✅ Photo importée : pense à appuyer sur Enregistrer');
  } catch (err) {
    console.error(err);
    toast('❌ Envoi impossible : ' + (err.message || err));
  } finally {
    input.value = '';
    if (btn) { btn.disabled = false; btn.textContent = texteInitial; }
  }
}
window.importerPhotoModif = importerPhotoModif;

function ajouterPhotoModif() {
  modPhotosActuelles.push('');
  renderPhotosModif();
}

function supprimerPhotoModif(i) {
  modPhotosActuelles.splice(i, 1);
  renderPhotosModif();
}

/* Même logique que côté publication : masque chambres/salons/sdb/cuisine/douche
   dans la modale de modification quand le type de bien n'est pas résidentiel. */
function adapterModFormulaireAuType() {
  const typeActuel = document.getElementById('modType').value;
  const residentiel = TYPES_RESIDENTIELS_ADMIN.includes(typeActuel);
  ['modGroupeChambres', 'modGroupeSalons', 'modGroupeSdb', 'modGroupeCuisine', 'modGroupeDouche'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = residentiel ? '' : 'none';
  });

  // Champ Standing (nombre d'étoiles) : uniquement utile — et affiché — pour
  // une chambre d'hôtel/de motel (voir libelleEtoiles côté site public,
  // app.js). Masqué pour tous les autres types de bien.
  const groupeStanding = document.getElementById('modGroupeStanding');
  if (groupeStanding) groupeStanding.style.display = TYPES_HEBERGEMENT_ADMIN.includes(typeActuel) ? '' : 'none';
  const groupeResidence = document.getElementById('modGroupeResidence');
  if (groupeResidence) groupeResidence.style.display = typeActuel === 'Résidence meublée' ? '' : 'none';
  
}
window.adapterModFormulaireAuType = adapterModFormulaireAuType;

function modifierAnnonce(id) {
  const a = annoncesData.find(x => x.id === id);
  if (!a) return;
  annonceEnEdition = id;

  document.getElementById('modTitre').value = texte(a, 'titre', 'title') === '—' ? '' : texte(a, 'titre', 'title');
  const ancien = /^(Studio|F2|F3|F4) meublé \(résidence\)$/.exec(a.type || '');
  document.getElementById('modType').value = ancien ? 'Résidence meublée' : (champ(a, 'type') || 'Maison');
  document.getElementById('modResModele').value = (ancien && !a.modele ? ancien[1] : a.modele) || 'Studio';
  document.getElementById('modResUnite').value = ['semaine', 'mois'].includes(a.uniteTarif) ? a.uniteTarif : 'nuit';
  document.getElementById('modResCaution').value = a.caution || '';
  document.getElementById('modResDureeMin').value = a.dureeMin || '';
  adapterModFormulaireAuType();
  document.getElementById('modCommune').value = champ(a, 'commune', 'ville') || 'Libreville';
  document.getElementById('modArrondissement').value = champ(a, 'arrondissement') || '';
  document.getElementById('modQuartier').value = champ(a, 'quartier', 'adresse') || '';
  document.getElementById('modPointRepere').value = champ(a, 'pointRepere') || '';
  document.getElementById('modZoneCaractere').value = champ(a, 'zoneCaractere') || '';
  document.getElementById('modPrix').value = nombre(a, 'prix', 'prixMensuel', 'loyer') || '';
  document.getElementById('modSurface').value = champ(a, 'surface') || '';
  document.getElementById('modChambres').value = champ(a, 'chambres') || '';
  document.getElementById('modSalons').value = champ(a, 'salons') || '';
  document.getElementById('modSdb').value = champ(a, 'sdb') || '';
  document.getElementById('modNumeroBien').value = champ(a, 'numeroBien') || '';
  document.getElementById('modEtage').value = champ(a, 'etage') || 'Non précisé';
  document.getElementById('modVue').value = champ(a, 'vue') || 'Non précisé';
  document.getElementById('modCuisineType').value = champ(a, 'cuisineType') || '';
  document.getElementById('modDoucheType').value = champ(a, 'doucheType') || '';
  document.getElementById('modMateriau').value = champ(a, 'materiau') || '';
  document.getElementById('modCouleurMurale').value = champ(a, 'couleurMurale') || '';
  // Les imports OSM arrivent avec standing = "Non classé (à définir)", qui ne
  // correspond à aucune option exacte de la liste STANDING_HOTEL : on retombe
  // alors proprement sur "Non classé" plutôt que de laisser le select vide.
  const standingEl = document.getElementById('modStanding');
  if (standingEl) {
    const standingBrut = champ(a, 'standing') || '';
    const optionsValides = Array.from(standingEl.options).map(o => o.value);
    standingEl.value = optionsValides.includes(standingBrut) ? standingBrut : optionsValides[0];
  }
  const hintEl = document.getElementById('modStandingSourceHint');
  if (hintEl) {
    hintEl.textContent = a.standingSource === 'osm' ? '⭐ Détecté automatiquement depuis OpenStreetMap — vérifie et corrige si besoin.'
      : a.standingSource === 'chaine_connue' ? '⭐ Détecté automatiquement (chaîne internationale connue) — vérifie et corrige si besoin.'
      : '';
  }
  document.getElementById('modTerrasse').value = a.terrasse ? 'oui' : 'non';
  document.getElementById('modCertifie').checked = a.standingCertifie === true;
  document.getElementById('modCarreaux').value = a.carreaux ? 'oui' : 'non';
  document.getElementById('modStatut').value = (champ(a, 'statut', 'disponibilite') === 'occupe') ? 'occupe' : 'disponible';
  document.getElementById('modDescription').value = champ(a, 'description') || '';
  document.getElementById('modProprioNom').value = champ(a, 'proprietaireNom', 'proprio', 'nomProprietaire') || '';
  document.getElementById('modProprioTel').value = champ(a, 'proprietaireTel', 'whatsapp') || '';

  const equipementsActuels = Array.isArray(a.equipements) ? a.equipements : [];
  document.querySelectorAll('#modTagsPicker input[type="checkbox"]').forEach(cb => {
    cb.checked = equipementsActuels.includes(cb.value);
  });

  modPhotosActuelles = Array.isArray(a.photos) ? [...a.photos] : [];
  renderPhotosModif();

  document.getElementById('modalModifierAnnonce').classList.remove('hidden');
}

function fermerModalModifier() {
  document.getElementById('modalModifierAnnonce').classList.add('hidden');
  annonceEnEdition = null;
  modPhotosActuelles = [];
}

function enregistrerModificationAnnonce() {
  if (!annonceEnEdition) return;

  const titre = document.getElementById('modTitre').value.trim();
  const prix = document.getElementById('modPrix').value;
  if (!titre) {
    alert('⚠️ Le titre est obligatoire.');
    return;
  }

  const equipements = Array.from(document.querySelectorAll('#modTagsPicker input:checked')).map(el => el.value);
  const photos = modPhotosActuelles.map(u => (u || '').trim()).filter(Boolean);
  const btn = document.getElementById('modBtnEnregistrer');
  btn.textContent = '⏳ Enregistrement...';

  const typeChoisi = document.getElementById('modType').value;
  const residentiel = TYPES_RESIDENTIELS_ADMIN.includes(typeChoisi);

  window.dbAdmin.collection('annonces').doc(annonceEnEdition).update({
    titre,
    type: typeChoisi,
    ...(typeChoisi === 'Résidence meublée' ? {
      modele: document.getElementById('modResModele').value,
      uniteTarif: document.getElementById('modResUnite').value,
      caution: parseInt(document.getElementById('modResCaution').value) || null,
      dureeMin: parseInt(document.getElementById('modResDureeMin').value) || null
    } : {}),
    commune: document.getElementById('modCommune').value,
    arrondissement: document.getElementById('modArrondissement').value.trim(),
    quartier: document.getElementById('modQuartier').value.trim(),
    pointRepere: document.getElementById('modPointRepere').value.trim(),
    zoneCaractere: document.getElementById('modZoneCaractere').value,
    prix: parseInt(prix) || 0,
    surface: parseInt(document.getElementById('modSurface').value) || null,
    chambres: residentiel ? (parseInt(document.getElementById('modChambres').value) || null) : null,
    salons: residentiel ? (parseInt(document.getElementById('modSalons').value) || null) : null,
    sdb: residentiel ? (parseInt(document.getElementById('modSdb').value) || null) : null,
    douches: residentiel ? (parseInt(document.getElementById('modSdb').value) || null) : null,
    numeroBien: document.getElementById('modNumeroBien').value.trim(),
    etage: document.getElementById('modEtage').value,
    vue: document.getElementById('modVue').value,
    cuisineType: residentiel ? document.getElementById('modCuisineType').value : '',
    doucheType: residentiel ? document.getElementById('modDoucheType').value : '',
    materiau: document.getElementById('modMateriau').value,
    couleurMurale: document.getElementById('modCouleurMurale').value,
    standingCertifie: TYPES_HEBERGEMENT_ADMIN.includes(typeChoisi) && document.getElementById('modCertifie').checked,
    standing: TYPES_HEBERGEMENT_ADMIN.includes(typeChoisi) ? document.getElementById('modStanding').value : firebase.firestore.FieldValue.delete(),
    // Dès qu'un humain enregistre le formulaire, la valeur devient une
    // correction/confirmation manuelle : on efface l'étiquette "détecté
    // automatiquement" pour ne plus l'afficher comme telle la prochaine fois.
    standingSource: firebase.firestore.FieldValue.delete(),
    terrasse: document.getElementById('modTerrasse').value === 'oui',
    carreaux: document.getElementById('modCarreaux').value === 'oui',
    statut: document.getElementById('modStatut').value,
    description: document.getElementById('modDescription').value.trim(),
    equipements,
    photos,
    proprietaireNom: document.getElementById('modProprioNom').value.trim(),
    proprietaireTel: document.getElementById('modProprioTel').value.trim(),
    // Une fois la fiche modifiée manuellement, elle sort du pense-bête
    // "à compléter" (sans effet si le champ n'existait pas déjà).
    aCompleter: firebase.firestore.FieldValue.delete(),
    dateModification: firebase.firestore.FieldValue.serverTimestamp()
  }).then(() => {
    toast('✅ Annonce mise à jour');
    fermerModalModifier();
  }).catch((err) => {
    console.error(err);
    toast('❌ Erreur lors de la mise à jour');
  }).finally(() => {
    btn.textContent = '💾 Enregistrer';
  });
}

/* ══════════════════════════════════════════════════════════
   ANNONCES DÉMO — génération et nettoyage en un clic
   Chaque annonce démo porte le champ demo:true, ce qui permet
   de toutes les supprimer d'un coup sans toucher aux vraies
   annonces publiées par de vrais propriétaires.
══════════════════════════════════════════════════════════ */
function annoncesDemoData() {
  // Images thématiques (habitat/architecture) via LoremFlickr — plus adaptées
  // au contexte "logement" que des photos aléatoires de nature.
  // `lock` fige la même image à chaque rechargement pour une annonce donnée.
  const photo = (mots, lock) => [0, 1, 2].map(n =>
    `https://loremflickr.com/800/600/${encodeURIComponent(mots)}?lock=${lock + n}`
  );

  // Vendeurs fictifs réutilisés sur plusieurs annonces (comme dans la réalité,
  // une agence ou une société publie plusieurs biens sous le même compte).
  const VENDEUR_AGENCE = {
    proprietaireCompteType: "entreprise", proprietaireTypeEntreprise: "Agence immobilière",
    proprietaireStatutEntreprise: "verifie", proprietaireRaisonSociale: "Gabon Immo Services",
    proprietaireNom: "Sylvie Ondo", proprietaireTel: "+241 74 12 34 56", whatsapp: "+241 74 12 34 56"
  };
  const VENDEUR_SOCIETE_1 = {
    proprietaireCompteType: "entreprise", proprietaireTypeEntreprise: "Société privée",
    proprietaireStatutEntreprise: "attente", proprietaireRaisonSociale: "SOGACI Patrimoine",
    proprietaireNom: "Jean-Marc Nzue", proprietaireTel: "+241 66 98 12 45", whatsapp: "+241 66 98 12 45"
  };
  const VENDEUR_SOCIETE_2 = {
    proprietaireCompteType: "entreprise", proprietaireTypeEntreprise: "Société privée",
    proprietaireStatutEntreprise: "verifie", proprietaireRaisonSociale: "AtlanticBiz Gabon",
    proprietaireNom: "Carine Mba", proprietaireTel: "+241 62 45 67 89", whatsapp: "+241 62 45 67 89"
  };
  const VENDEUR_PARTICULIER_1 = {
    proprietaireCompteType: "particulier",
    proprietaireNom: "Pauline Ntoutoume", proprietaireTel: "+241 65 11 22 33", whatsapp: "+241 65 11 22 33"
  };
  const VENDEUR_PARTICULIER_2 = {
    proprietaireCompteType: "particulier",
    proprietaireNom: "Rodrigue Ekomy", proprietaireTel: "+241 77 88 99 00", whatsapp: "+241 77 88 99 00"
  };

  return [
    // ── VILLA — Agence immobilière (vérifiée) ──────────────
    {
      ...VENDEUR_AGENCE,
      titre: "Villa de standing avec piscine à Cap Estérias",
      type: "Villa", commune: "Akanda", arrondissement: "1er arrondissement", quartier: "Cap Estérias",
      pointRepere: "À 200 m de la plage, après le carrefour Cap Estérias",
      zoneCaractere: "Bord de mer / lagune",
      prix: 550000, surface: 220, chambres: 4, salons: 2, sdb: 3, douches: 3,
      cloture: true, materiau: "Dur (parpaing / béton)", couleurMurale: "Bleu ciel",
      cuisineType: "Interne", doucheType: "Interne", terrasse: true, carreaux: true,
      eau: "Forage", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Villa de standing en bord de mer avec piscine privée, grand jardin arboré, terrasse donnant sur la lagune, parking pour 2 véhicules et groupe électrogène de secours. Cadre exceptionnel, idéale pour une résidence de fonction.",
      equipements: ["Meublé", "Climatisé", "Piscine", "Jardin", "Parking", "Groupe électrogène", "Gardiennage"],
      statut: "disponible", lat: 0.5320, lng: 9.3650, photos: photo("villa,house,exterior", 101)
    },
    // ── APPARTEMENT — Société privée (en attente de vérification) ──
    {
      ...VENDEUR_SOCIETE_1,
      titre: "Appartement moderne 2 chambres aux Cocotiers",
      type: "Appartement", commune: "Libreville", arrondissement: "2e arrondissement", quartier: "Cocotiers",
      pointRepere: "Immeuble Le Baobab, près de la pharmacie des Cocotiers",
      zoneCaractere: "Centre-ville",
      prix: 220000, surface: 85, chambres: 2, salons: 1, sdb: 1, douches: 1,
      cloture: false, materiau: "Dur (parpaing / béton)", couleurMurale: "Crème / Ivoire",
      cuisineType: "Interne", doucheType: "Interne", terrasse: true, carreaux: true,
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Bel appartement lumineux au 2e étage, proche des commerces et des transports. Cuisine équipée, carrelage au sol dans toutes les pièces et balcon avec vue dégagée sur le quartier.",
      equipements: ["Climatisé", "Fibre optique", "Interphone"],
      statut: "disponible", lat: 0.3912, lng: 9.4580, photos: photo("apartment,livingroom", 201)
    },
    // ── STUDIO — Particulier ────────────────────────────────
    {
      ...VENDEUR_PARTICULIER_1,
      titre: "Studio meublé et climatisé à Akébé-Ville",
      type: "Studio", commune: "Libreville", arrondissement: "3e arrondissement", quartier: "Akébé-Ville",
      pointRepere: "Près du carrefour Akébé-Ville, à côté de l'école primaire",
      zoneCaractere: "Résidentiel calme",
      prix: 95000, surface: 28, chambres: 1, salons: 0, sdb: 1, douches: 1,
      cloture: false, materiau: "Semi-dur", couleurMurale: "Beige",
      cuisineType: "Interne", doucheType: "Interne", terrasse: false, carreaux: true,
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Commun",
      description: "Studio compact et fonctionnel, parfait pour un étudiant ou une personne seule. Coin cuisine intégré, sol carrelé, quartier calme et bien desservi par les taxis.",
      equipements: ["Meublé", "Climatisé", "Interphone"],
      statut: "disponible", lat: 0.3830, lng: 9.4650, photos: photo("studio,apartment,interior", 301)
    },
    // ── CHAMBRE — Particulier ───────────────────────────────
    {
      ...VENDEUR_PARTICULIER_2,
      titre: "Chambre meublée à Glass, salle d'eau partagée",
      type: "Chambre", commune: "Libreville", arrondissement: "4e arrondissement", quartier: "Glass",
      pointRepere: "Résidence Bord-Mer, en face de l'ancien cinéma de Glass",
      zoneCaractere: "Bord de mer / lagune",
      prix: 60000, surface: 18, chambres: 1, salons: 0, sdb: 1, douches: 1,
      cloture: false, materiau: "Semi-dur", couleurMurale: "Jaune",
      cuisineType: "Externe", doucheType: "Externe", terrasse: false, carreaux: false,
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Commun",
      description: "Chambre meublée avec cuisine et douche communes, dans une résidence sécurisée en bord de mer. Idéal petit budget, à deux pas du marché de Glass.",
      equipements: ["Meublé", "Gardiennage"],
      statut: "disponible", lat: 0.3980, lng: 9.4470, photos: photo("bedroom,interior", 401)
    },
    // ── MAISON — Agence immobilière (même agence que la villa) ─────
    {
      ...VENDEUR_AGENCE,
      titre: "Maison familiale clôturée à Angondjé",
      type: "Maison", commune: "Akanda", arrondissement: "2e arrondissement", quartier: "Angondjé",
      pointRepere: "Lot 34, non loin du temple d'Angondjé",
      zoneCaractere: "Périphérie / semi-rural",
      prix: 300000, surface: 140, chambres: 3, salons: 1, sdb: 2, douches: 2,
      cloture: true, materiau: "Dur (parpaing / béton)", couleurMurale: "Vert",
      cuisineType: "Interne", doucheType: "Interne", terrasse: true, carreaux: true,
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Maison spacieuse dans un quartier résidentiel calme, cour clôturée avec espace pour jardin potager et terrasse couverte. Proche des écoles et d'un forage de secours.",
      equipements: ["Clôturé", "Parking", "Forage", "Gardiennage"],
      statut: "disponible", lat: 0.4790, lng: 9.4240, photos: photo("house,home,exterior", 501)
    },
    // ── BUREAU — Société privée (même société que l'appartement) ───
    {
      ...VENDEUR_SOCIETE_1,
      titre: "Bureau climatisé open-space à Charbonnages",
      type: "Bureau", commune: "Libreville", arrondissement: "1er arrondissement", quartier: "Charbonnages",
      pointRepere: "Immeuble Étoile, 1er étage, face à l'agence BICIG Charbonnages",
      zoneCaractere: "Zone commerciale",
      prix: 350000, surface: 100, chambres: 0, salons: 1, sdb: 1, douches: 1,
      cloture: false, materiau: "Dur (parpaing / béton)", couleurMurale: "Gris",
      cuisineType: "Externe", doucheType: "Interne", terrasse: false, carreaux: true,
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Espace de bureau climatisé, open-space modulable avec salle de réunion, idéal pour une PME. Parking visiteurs et connexion fibre optique disponibles.",
      equipements: ["Climatisé", "Parking", "Fibre optique"],
      statut: "disponible", lat: 0.4210, lng: 9.4390, photos: photo("office,workspace,interior", 601)
    },
    // ── LOCAL COMMERCIAL — Société privée (différente, vérifiée) ───
    {
      ...VENDEUR_SOCIETE_2,
      titre: "Local commercial clôturé au port d'Owendo",
      type: "Local commercial", commune: "Owendo", arrondissement: "1er arrondissement", quartier: "Owendo Port",
      pointRepere: "Le long de la route du port, entrepôt B12",
      zoneCaractere: "Zone industrielle",
      prix: 400000, surface: 120, chambres: 0, salons: 0, sdb: 1, douches: 1,
      cloture: true, materiau: "Dur (parpaing / béton)", couleurMurale: "Autre",
      cuisineType: "Externe", doucheType: "Externe", terrasse: false, carreaux: false,
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Local commercial bien situé à proximité immédiate du port, forte visibilité et passage. Grand espace de stockage, cour clôturée et gardiennée. Idéal commerce ou entrepôt.",
      equipements: ["Clôturé", "Parking", "Gardiennage"],
      statut: "disponible", lat: 0.2940, lng: 9.5050, photos: photo("shop,storefront,warehouse", 701)
    }
  ];
}

function semerAnnoncesDemo() {
  if (!window.dbAdmin) { toast('❌ Firebase non initialisé'); return; }
  const lot = annoncesDemoData();
  if (!confirm(`Ajouter ${lot.length} annonces de démonstration (agences, sociétés privées et particuliers mélangés) dans Firestore ? Elles seront visibles sur le site public et modifiables/supprimables ici.`)) return;

  const batch = window.dbAdmin.batch();
  const maintenant = firebase.firestore.FieldValue.serverTimestamp();

  lot.forEach((item) => {
    const ref = window.dbAdmin.collection('annonces').doc();
    batch.set(ref, {
      ...item,
      video: null,
      proprietaireNom: item.proprietaireNom || "MALAGA Démo",
      proprietaireTel: item.proprietaireTel || "+241 60 14 19 24",
      whatsapp: item.whatsapp || item.proprietaireTel || "+241 60 14 19 24",
      vues: Math.floor(Math.random() * 40),
      demo: true,
      dateCreation: maintenant,
      dateModification: maintenant
    });
  });

  batch.commit()
    .then(() => toast(`✅ ${lot.length} annonces démo ajoutées`))
    .catch((err) => { console.error(err); toast('❌ Erreur lors de l\'ajout des démos'); });
}

/* ══════════════════════════════════════════════════════════
   CHAMBRES D'HÔTEL/MOTEL DÉMO — même logique que semerAnnoncesDemo()
   3 établissements fictifs (2 hôtels + 1 motel), 8 chambres au total.
   proprietaireCompteType: "hotel" pour matcher le filtre dédié.
   demo:true → supprimable via supprimerAnnoncesDemo() sans dupliquer
   le filtre.
══════════════════════════════════════════════════════════ */
function annoncesHotelsDemoData() {
  const photo = (seed, n) => [0, 1].map(k => `https://picsum.photos/seed/${seed}${n + k}/800/600`);

  const HOTEL_LAGON_BLEU = {
    proprietaireCompteType: "hotel", proprietaireStatutEntreprise: "verifie",
    proprietaireNom: "Hôtel Le Lagon Bleu", proprietaireTel: "+241 74 90 10 20", whatsapp: "+241 74 90 10 20",
    nomEtablissement: "Hôtel Le Lagon Bleu", typeEtablissement: "Hôtel", standing: "4 étoiles"
  };
  const HOTEL_AKANDA_PALACE = {
    proprietaireCompteType: "hotel", proprietaireStatutEntreprise: "verifie",
    proprietaireNom: "Hôtel Akanda Palace", proprietaireTel: "+241 66 40 55 60", whatsapp: "+241 66 40 55 60",
    nomEtablissement: "Hôtel Akanda Palace", typeEtablissement: "Hôtel", standing: "3 étoiles"
  };
  const MOTEL_CONFORT_OWENDO = {
    proprietaireCompteType: "hotel", proprietaireStatutEntreprise: "attente",
    proprietaireNom: "Motel Confort Owendo", proprietaireTel: "+241 62 70 80 90", whatsapp: "+241 62 70 80 90",
    nomEtablissement: "Motel Confort Owendo", typeEtablissement: "Motel", standing: "Non classé"
  };

  return [
    // ── Hôtel Le Lagon Bleu — Glass, Libreville (standing) ──
    {
      ...HOTEL_LAGON_BLEU,
      titre: "Chambre Deluxe vue mer — Hôtel Le Lagon Bleu",
      type: "Chambre d'hôtel", typeLit: "King size", capacite: 2,
      prix: 65000, surface: 32, etat: "Excellent état",
      commune: "Libreville", arrondissement: "1er arrondissement", quartier: "Glass",
      pointRepere: "Bord de mer, à côté du phare de Glass",
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Chambre Deluxe climatisée avec vue dégagée sur l'océan, literie haut de gamme et salle de bain privative. Petit-déjeuner buffet inclus, accès direct à la piscine et à la plage privée de l'hôtel.",
      equipements: ["Wifi gratuit", "Climatisé", "Petit-déjeuner inclus", "Piscine", "Restaurant sur place", "Room service", "Ascenseur", "Coffre-fort", "Groupe électrogène", "Gardiennage"],
      statut: "disponible", lat: 0.3841, lng: 9.4392, photos: photo("hotel1", 100)
    },
    {
      ...HOTEL_LAGON_BLEU,
      titre: "Chambre Standard twin — Hôtel Le Lagon Bleu",
      type: "Chambre d'hôtel", typeLit: "Twin (2 lits simples)", capacite: 2,
      prix: 42000, surface: 24, etat: "Excellent état",
      commune: "Libreville", arrondissement: "1er arrondissement", quartier: "Glass",
      pointRepere: "Bord de mer, à côté du phare de Glass",
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Chambre confortable avec deux lits simples, idéale pour un séjour professionnel ou entre amis. Climatisation, bureau de travail, wifi haut débit et petit-déjeuner inclus.",
      equipements: ["Wifi gratuit", "Climatisé", "Petit-déjeuner inclus", "Restaurant sur place", "Ascenseur", "Groupe électrogène", "Gardiennage"],
      statut: "disponible", lat: 0.3841, lng: 9.4392, photos: photo("hotel2", 100)
    },
    {
      ...HOTEL_LAGON_BLEU,
      titre: "Suite junior avec salon — Hôtel Le Lagon Bleu",
      type: "Chambre d'hôtel", typeLit: "King size", capacite: 3,
      prix: 110000, surface: 55, etat: "Excellent état",
      commune: "Libreville", arrondissement: "1er arrondissement", quartier: "Glass",
      pointRepere: "Bord de mer, à côté du phare de Glass",
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Suite spacieuse composée d'une chambre et d'un coin salon séparé, parfaite pour un séjour prolongé ou en famille. Vue mer, baignoire, room service et accès prioritaire à la piscine.",
      equipements: ["Wifi gratuit", "Climatisé", "Petit-déjeuner inclus", "Piscine", "Restaurant sur place", "Bar", "Room service", "Ascenseur", "Coffre-fort", "Groupe électrogène"],
      statut: "disponible", lat: 0.3841, lng: 9.4392, photos: photo("hotel3", 100)
    },
    // ── Hôtel Akanda Palace — Angondjé (business) ──
    {
      ...HOTEL_AKANDA_PALACE,
      titre: "Chambre Affaires — Hôtel Akanda Palace",
      type: "Chambre d'hôtel", typeLit: "Double", capacite: 2,
      prix: 55000, surface: 28, etat: "Bon état",
      commune: "Akanda", arrondissement: "1er arrondissement", quartier: "Angondjé",
      pointRepere: "Face à la station-service d'Angondjé",
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Chambre pensée pour les voyageurs d'affaires, avec bureau ergonomique, wifi rapide et accès à la salle de sport de l'hôtel. Quartier calme et sécurisé, proche des administrations d'Akanda.",
      equipements: ["Wifi gratuit", "Climatisé", "Petit-déjeuner inclus", "Parking", "Salle de sport", "Ascenseur", "Groupe électrogène", "Gardiennage"],
      statut: "disponible", lat: 0.4728, lng: 9.4671, photos: photo("hotel4", 100)
    },
    {
      ...HOTEL_AKANDA_PALACE,
      titre: "Chambre Familiale — Hôtel Akanda Palace",
      type: "Chambre d'hôtel", typeLit: "Plusieurs lits", capacite: 4,
      prix: 70000, surface: 38, etat: "Bon état",
      commune: "Akanda", arrondissement: "1er arrondissement", quartier: "Angondjé",
      pointRepere: "Face à la station-service d'Angondjé",
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Grande chambre pouvant accueillir une famille avec enfants, plusieurs lits et espace de rangement. Petit-déjeuner inclus, parking gratuit et accès PMR disponible.",
      equipements: ["Wifi gratuit", "Climatisé", "Petit-déjeuner inclus", "Parking", "Accès PMR", "Ascenseur", "Groupe électrogène", "Gardiennage"],
      statut: "disponible", lat: 0.4728, lng: 9.4671, photos: photo("hotel5", 100)
    },
    // ── Motel Confort Owendo — économique ──
    {
      ...MOTEL_CONFORT_OWENDO,
      titre: "Chambre simple économique — Motel Confort Owendo",
      type: "Chambre de motel", typeLit: "Simple", capacite: 1,
      prix: 18000, surface: 16, etat: "Bon état",
      commune: "Owendo", arrondissement: "Owendo centre", quartier: "Owendo centre",
      pointRepere: "À 200 m du rond-point du port d'Owendo",
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Chambre simple propre et bien entretenue, idéale pour une étape ou un court séjour près du port d'Owendo. Ventilateur, sanitaires privatifs, accès facile depuis l'axe principal.",
      equipements: ["Wifi gratuit", "Parking", "Gardiennage"],
      statut: "disponible", lat: 0.2931, lng: 9.5027, photos: photo("hotel6", 100)
    },
    {
      ...MOTEL_CONFORT_OWENDO,
      titre: "Chambre double climatisée — Motel Confort Owendo",
      type: "Chambre de motel", typeLit: "Double", capacite: 2,
      prix: 25000, surface: 20, etat: "Bon état",
      commune: "Owendo", arrondissement: "Owendo centre", quartier: "Owendo centre",
      pointRepere: "À 200 m du rond-point du port d'Owendo",
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Chambre double avec climatisation et petit coin bureau, parfaite pour un déplacement professionnel court à Owendo. Parking sécurisé disponible sur place.",
      equipements: ["Wifi gratuit", "Climatisé", "Parking", "Gardiennage"],
      statut: "disponible", lat: 0.2931, lng: 9.5027, photos: photo("hotel7", 100)
    },
    {
      ...MOTEL_CONFORT_OWENDO,
      titre: "Chambre twin avec balcon — Motel Confort Owendo",
      type: "Chambre de motel", typeLit: "Twin (2 lits simples)", capacite: 2,
      prix: 30000, surface: 22, etat: "Bon état",
      commune: "Owendo", arrondissement: "Owendo centre", quartier: "Owendo centre",
      pointRepere: "À 200 m du rond-point du port d'Owendo",
      eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel",
      description: "Chambre à deux lits simples avec petit balcon donnant sur la cour intérieure, calme malgré la proximité du port. Bon rapport qualité-prix pour un séjour à Owendo.",
      equipements: ["Wifi gratuit", "Climatisé", "Parking", "Gardiennage"],
      statut: "disponible", lat: 0.2931, lng: 9.5027, photos: photo("hotel8", 100)
    }
  ];
}

function semerAnnoncesHotelsDemo() {
  if (!window.dbAdmin) { toast('❌ Firebase non initialisé'); return; }
  const lot = annoncesHotelsDemoData();
  if (!confirm(`Ajouter ${lot.length} chambres de démonstration (2 hôtels + 1 motel) dans Firestore ? Elles seront visibles dans le filtre "Hôtels & Motels" et modifiables/supprimables ici.`)) return;

  const batch = window.dbAdmin.batch();
  const maintenant = firebase.firestore.FieldValue.serverTimestamp();

  lot.forEach((item) => {
    const ref = window.dbAdmin.collection('annonces').doc();
    batch.set(ref, {
      ...item,
      video: null,
      vues: Math.floor(Math.random() * 40),
      demo: true,
      dateCreation: maintenant,
      dateModification: maintenant
    });
  });

  batch.commit()
    .then(() => toast(`✅ ${lot.length} chambres démo ajoutées`))
    .catch((err) => { console.error(err); toast('❌ Erreur lors de l\'ajout des démos'); });
}

function supprimerAnnoncesDemo() {
  if (!window.dbAdmin) { toast('❌ Firebase non initialisé'); return; }
  const demos = annoncesData.filter(a => a.demo === true);
  if (demos.length === 0) { toast('ℹ️ Aucune annonce démo à supprimer'); return; }
  if (!confirm(`Supprimer définitivement les ${demos.length} annonce(s) démo ?`)) return;

  const batch = window.dbAdmin.batch();
  demos.forEach(a => batch.delete(window.dbAdmin.collection('annonces').doc(a.id)));

  batch.commit()
    .then(() => toast(`✅ ${demos.length} annonce(s) démo supprimée(s)`))
    .catch((err) => { console.error(err); toast('❌ Erreur lors de la suppression'); });
}

/* ══════════════════════════════════════════════════════════
   IMPORT D'ÉTABLISSEMENTS DEPUIS OPENSTREETMAP (Overpass + Nominatim)
   100% gratuit, sans clé API ni facturation — inspiré du moteur OSM
   utilisé dans l'app AMBI241 (import "Google Maps" qui utilisait déjà
   en réalité Overpass/Nominatim en coulisse).

   L'admin coche des catégories (Hôtels/Motels/Auberges), l'outil
   interroge d'abord Overpass (tags OSM structurés) puis Nominatim
   (recherche texte, en complément) sur la zone Libreville/Akanda/
   Owendo, déduplique avec les annonces déjà en base (par osmPlaceId
   ou nom), puis importe la sélection dans Firestore avec
   statut "disponible" : visible tout de suite sur le site public (qui
   charge tout statut === "disponible", voir app.js), même incomplet.
   Le champ "aCompleter: true" sert seulement de pense-bête admin (voir
   rendreImportsEnAttente) pour retrouver plus tard les fiches auxquelles
   il manque encore le prix, le type de chambre, etc. — il ne masque
   rien côté public.

   OSM ne fournissant ni prix, ni note, ni photo, tout import démarre
   avec une image par défaut et un standing "à définir".
══════════════════════════════════════════════════════════ */
let resultatsRechercheOSM = [];

// Bbox Libreville/Akanda/Owendo (sud,ouest,nord,est) — même zone que l'app AMBI241
const OSM_BBOX = '0.20,9.30,0.55,9.60';

const OSM_CAT_CONFIG = {
  hotel:   { checkbox: 'osmCatHotel',   typeEtablissement: 'Hôtel',
    overpassTags: [['tourism', 'hotel']], queries: ['hotel Libreville', 'hotel Akanda', 'hotel Owendo'] },
  motel:   { checkbox: 'osmCatMotel',   typeEtablissement: 'Motel',
    overpassTags: [['tourism', 'motel']], queries: ['motel Libreville', 'motel Owendo'] },
  auberge: { checkbox: 'osmCatAuberge', typeEtablissement: 'Auberge',
    overpassTags: [['tourism', 'guest_house'], ['tourism', 'hostel']], queries: ['auberge Libreville', 'guest house Libreville', 'résidence Libreville'] }
};

function ouvrirModalImportOSM() {
  document.getElementById('importOSMResultats').innerHTML = '';
  document.getElementById('importOSMLog').innerHTML = '';
  document.getElementById('importOSMErreur').classList.remove('visible');
  resultatsRechercheOSM = [];
  majBoutonImporterSelectionOSM();
  document.getElementById('modalImportOSM').classList.remove('hidden');
}
window.ouvrirModalImportOSM = ouvrirModalImportOSM;

function fermerModalImportOSM() {
  document.getElementById('modalImportOSM').classList.add('hidden');
}
window.fermerModalImportOSM = fermerModalImportOSM;

function majBoutonImporterSelectionOSM() {
  const n = resultatsRechercheOSM.filter(r => r.selectionne).length;
  const btn = document.getElementById('btnImporterSelectionOSM');
  btn.textContent = `📥 Importer la sélection (${n})`;
  btn.disabled = n === 0;
}

function toggleSelectionResultatOSM(index) {
  resultatsRechercheOSM[index].selectionne = !resultatsRechercheOSM[index].selectionne;
  majBoutonImporterSelectionOSM();
}
window.toggleSelectionResultatOSM = toggleSelectionResultatOSM;

function osmLog(msg) {
  const wrap = document.getElementById('importOSMLog');
  if (!wrap) return;
  const line = document.createElement('div');
  line.textContent = new Date().toLocaleTimeString('fr') + ' — ' + msg;
  wrap.appendChild(line);
  wrap.scrollTop = wrap.scrollHeight;
}

/* ── Requête Overpass (tags OSM structurés), avec 2 miroirs de secours ── */
function osmSearchOverpass(tagPairs) {
  const nodeQ = tagPairs.map(([k, v]) => `node["${k}"="${v}"](${OSM_BBOX});`).join('\n');
  const wayQ = tagPairs.map(([k, v]) => `way["${k}"="${v}"](${OSM_BBOX});`).join('\n');
  const query = `[out:json][timeout:25];\n(\n${nodeQ}\n${wayQ}\n);\nout center;`;
  const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

  function essayer(idx) {
    return fetch(ENDPOINTS[idx], {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(query)
    })
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(data => (data.elements || []).map(el => {
        const tags = el.tags || {};
        const lat = el.lat || (el.center && el.center.lat) || 0;
        const lng = el.lon || (el.center && el.center.lon) || 0;
        const adresse = [tags['addr:street'], tags['addr:suburb'], tags['addr:city'] || 'Libreville'].filter(Boolean).join(', ');
        return {
          osmPlaceId: 'osm_' + el.type + '_' + el.id,
          nom: tags.name || tags['name:fr'] || null,
          adresse: adresse || 'Libreville, Gabon',
          tel: tags.phone || tags['contact:phone'] || '',
          // Classement officiel du mappeur OSM, quand renseigné (tag `stars`,
          // ex. "4" ou "4.5") — voir standingDepuisStars() plus bas.
          stars: tags.stars || null,
          lat, lng
        };
      }).filter(p => p.nom))
      .catch(err => {
        if (idx + 1 < ENDPOINTS.length) return essayer(idx + 1);
        throw err;
      });
  }
  return essayer(0);
}

/* ── Recherche texte libre Nominatim, en complément d'Overpass ── */
function osmSearchNominatim(requete) {
  const url = 'https://nominatim.openstreetmap.org/search'
    + '?q=' + encodeURIComponent(requete + ' Gabon')
    + '&format=json&limit=15&addressdetails=1&extratags=1&bounded=1'
    + '&viewbox=9.30,0.55,9.60,0.20&accept-language=fr';
  return fetch(url, { headers: { Accept: 'application/json' } })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(data => (data || []).map(el => ({
      osmPlaceId: 'nom_' + el.osm_type + '_' + el.osm_id,
      nom: el.namedetails?.name || (el.display_name || '').split(',')[0],
      adresse: el.display_name || 'Libreville, Gabon',
      tel: '',
      stars: el.extratags?.stars || null,
      lat: parseFloat(el.lat), lng: parseFloat(el.lon)
    })));
}

/* ── Table de secours pour les grandes chaînes internationales bien connues,
   quand OSM n'a pas (ou plus) le tag `stars` pour l'établissement importé.
   Classement officiel de la chaîne, vérifié manuellement — à compléter au
   besoin. Comparaison sur le nom en minuscules, sans accents, tolérante à
   une correspondance partielle (ex. "Radisson Blu Okoume Palace" contient
   "radisson blu"). Reste modifiable par l'admin dans tous les cas. */
const STANDING_CHAINES_CONNUES = [
  { motCle: 'radisson blu', etoiles: 5 },
  { motCle: 'pullman', etoiles: 5 },
  { motCle: 'sofitel', etoiles: 5 },
  { motCle: 'ibis', etoiles: 3 },
  { motCle: 'novotel', etoiles: 4 },
  { motCle: 'mercure', etoiles: 4 }
];

function normaliserNom(nom) {
  return (nom || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/* Convertit un nombre d'étoiles brut (tag OSM `stars`, ou table de chaînes
   connues) en la chaîne exacte attendue par le champ standing (voir
   STANDING_HOTEL dans malaga-reference.js : "1 étoile".."5 étoiles"). Renvoie
   null si aucune source fiable n'a de valeur pour cet établissement — dans ce
   cas standing retombe sur 'Non classé (à définir)' comme avant. */
function standingDepuisEtoiles(nom, starsOSM) {
  let n = starsOSM ? parseFloat(String(starsOSM).replace(',', '.')) : null;
  if (!n) {
    const nomNorm = normaliserNom(nom);
    const chaine = STANDING_CHAINES_CONNUES.find(c => nomNorm.includes(c.motCle));
    if (chaine) n = chaine.etoiles;
  }
  if (!n) return null;
  const arrondi = Math.max(1, Math.min(5, Math.round(n)));
  return `${arrondi} étoile${arrondi > 1 ? 's' : ''}`;
}

function osmEstDejaPresent(osmPlaceId, nom) {
  return annoncesData.some(a =>
    a.osmPlaceId === osmPlaceId ||
    (a.nomEtablissement || '').toLowerCase().trim() === (nom || '').toLowerCase().trim()
  );
}

function osmTraiterResultats(bruts, catKey, vus) {
  let nouveaux = 0;
  bruts.forEach(p => {
    if (!p.osmPlaceId || vus.has(p.osmPlaceId)) return;
    vus.add(p.osmPlaceId);
    const dejaPresent = osmEstDejaPresent(p.osmPlaceId, p.nom);
    resultatsRechercheOSM.push({
      osmPlaceId: p.osmPlaceId,
      nom: p.nom,
      adresse: p.adresse,
      tel: p.tel || '',
      stars: p.stars || null,
      lat: p.lat || null,
      lng: p.lng || null,
      catKey,
      dejaPresent,
      selectionne: !dejaPresent
    });
    if (!dejaPresent) nouveaux++;
  });
  return nouveaux;
}

async function rechercherOSM() {
  const erreurEl = document.getElementById('importOSMErreur');
  const resultatsEl = document.getElementById('importOSMResultats');
  erreurEl.classList.remove('visible');
  resultatsEl.innerHTML = '';
  document.getElementById('importOSMLog').innerHTML = '';
  resultatsRechercheOSM = [];
  majBoutonImporterSelectionOSM();

  const cats = Object.keys(OSM_CAT_CONFIG).filter(k => document.getElementById(OSM_CAT_CONFIG[k].checkbox)?.checked);
  if (cats.length === 0) {
    erreurEl.textContent = '❌ Sélectionnez au moins une catégorie (Hôtels, Motels ou Auberges).';
    erreurEl.classList.add('visible');
    return;
  }

  const btn = document.getElementById('btnRechercherOSM');
  btn.disabled = true; btn.textContent = '⏳ Recherche...';
  const vus = new Set();

  try {
    osmLog('🗺️ Recherche via OpenStreetMap (gratuit, sans clé API)...');
    for (const catKey of cats) {
      const cfg = OSM_CAT_CONFIG[catKey];
      osmLog(`📂 ${cfg.typeEtablissement} — Overpass...`);
      try {
        const resOverpass = await osmSearchOverpass(cfg.overpassTags);
        const nv = osmTraiterResultats(resOverpass, catKey, vus);
        osmLog(`  ✓ Overpass : ${resOverpass.length} trouvé(s), ${nv} nouveau(x)`);
      } catch (err) {
        osmLog(`  ⚠️ Overpass indisponible (${err.message}) → Nominatim...`);
      }

      for (const q of cfg.queries) {
        osmLog(`  → Nominatim "${q}"...`);
        try {
          const resNom = await osmSearchNominatim(q);
          const nv = osmTraiterResultats(resNom, catKey, vus);
          osmLog(`  ✓ ${resNom.length} résultat(s), ${nv} nouveau(x)`);
        } catch (err) {
          osmLog(`  ⚠️ Erreur "${q}" : ${err.message}`);
        }
        // Politique Nominatim : 1 requête/seconde maximum
        await new Promise(r => setTimeout(r, 1100));
      }
    }

    osmLog(`🎉 Total : ${resultatsRechercheOSM.length} établissement(s), ${resultatsRechercheOSM.filter(r => !r.dejaPresent).length} nouveau(x)`);

    if (resultatsRechercheOSM.length === 0) {
      resultatsEl.innerHTML = '<p class="table-empty">Aucun établissement trouvé. Les données OSM sur Libreville sont parfois incomplètes — vous pouvez publier une annonce manuellement.</p>';
      return;
    }

    rendreResultatsOSM();
    majBoutonImporterSelectionOSM();
  } catch (err) {
    console.error('Erreur recherche OSM :', err);
    erreurEl.textContent = `❌ Échec de la recherche (${err.message}).`;
    erreurEl.classList.add('visible');
  } finally {
    btn.disabled = false; btn.textContent = '🔍 Rechercher sur OpenStreetMap';
  }
}
window.rechercherOSM = rechercherOSM;

function rendreResultatsOSM() {
  const resultatsEl = document.getElementById('importOSMResultats');
  resultatsEl.innerHTML = `
    <p style="font-size:12px;color:#5B6472;margin-bottom:8px;">${resultatsRechercheOSM.length} résultat(s) — les doublons déjà en base sont décochés automatiquement :</p>
    ${resultatsRechercheOSM.map((r, i) => {
      const icone = OSM_CAT_CONFIG[r.catKey].typeEtablissement === 'Motel' ? '🅿️' : OSM_CAT_CONFIG[r.catKey].typeEtablissement === 'Auberge' ? '🏠' : '🏨';
      const standingAuto = standingDepuisEtoiles(r.nom, r.stars);
      return `
        <label style="display:flex;gap:10px;align-items:center;padding:8px;border:1px solid ${r.dejaPresent ? '#FDE68A' : '#E5E7EB'};background:${r.dejaPresent ? '#FFFBEB' : '#fff'};border-radius:8px;margin-bottom:6px;cursor:pointer;">
          <input type="checkbox" ${r.selectionne ? 'checked' : ''} onchange="toggleSelectionResultatOSM(${i})" style="width:18px;height:18px;flex-shrink:0;">
          <span style="font-size:22px;flex-shrink:0;">${icone}</span>
          <span style="flex:1;min-width:0;">
            <strong style="display:block;font-size:13px;">${escapeHTML(r.nom)}</strong>
            <span style="display:block;font-size:11.5px;color:#5B6472;">${escapeHTML(r.adresse)}</span>
            ${r.dejaPresent ? '<span style="font-size:11px;color:#92400E;">⚠️ Déjà présent en base</span>' : ''}
            ${standingAuto ? `<span style="font-size:11px;color:#B45309;font-weight:600;">⭐ ${standingAuto} détecté${r.stars ? ' (OSM)' : ' (chaîne connue)'} — vérifiable ensuite</span>` : '<span style="font-size:11px;color:#9CA3AF;">Standing non trouvé — à renseigner après import</span>'}
          </span>
        </label>
      `;
    }).join('')}
  `;
}

function deviner_typeChambre(typeEtablissement) {
  return typeEtablissement === 'Motel' ? 'Chambre de motel' : "Chambre d'hôtel";
}

function deviner_commune(adresse) {
  const communes = window.MALAGA_REF?.COMMUNES || ['Libreville', 'Akanda', 'Owendo'];
  return communes.find(c => (adresse || '').toLowerCase().includes(c.toLowerCase())) || 'Libreville';
}

async function importerSelectionOSM() {
  if (!window.dbAdmin) { toast('❌ Firebase non initialisé'); return; }
  const selection = resultatsRechercheOSM.filter(r => r.selectionne);
  if (selection.length === 0) return;
  if (!confirm(`Importer ${selection.length} établissement(s) ? Ils seront tout de suite visibles sur le site public, même incomplets (prix, type de chambre... à ajouter plus tard depuis « ✏️ Compléter »).`)) return;

  const btn = document.getElementById('btnImporterSelectionOSM');
  btn.disabled = true; btn.textContent = '⏳ Import...';
  // S'assure d'avoir les photos par défaut par type (voir plus bas dans ce
  // fichier) chargées avant de construire les fiches, pour ne PAS écrire un
  // simple texte "Photo à ajouter" dans le champ `photos` — le site public
  // affiche telle quelle la 1ʳᵉ photo du tableau, il faut donc y mettre la
  // vraie image dès l'écriture en base.
  await chargerPhotosDefaut();
  const PHOTO_GENERIQUE = 'https://placehold.co/800x600?text=Photo+%C3%A0+ajouter';

  // Les photos par défaut sont maintenant hébergées sur Cloudinary (URL
  // légère), donc plus de risque de faire exploser la taille d'un batch en
  // les recopiant dans plusieurs dizaines de nouvelles fiches d'un coup. On
  // garde quand même le découpage en petits lots ci-dessous par sécurité
  // (limite Firestore de 500 écritures par batch, et pour afficher une
  // progression sur les gros imports).
  const TAILLE_LOT = 10;
  const lots = [];
  for (let i = 0; i < selection.length; i += TAILLE_LOT) lots.push(selection.slice(i, i + TAILLE_LOT));

  let importes = 0;
  try {
    const maintenant = firebase.firestore.FieldValue.serverTimestamp();

    for (const lot of lots) {
    const batch = window.dbAdmin.batch();
    lot.forEach(r => {
      const typeEtablissement = OSM_CAT_CONFIG[r.catKey].typeEtablissement;
      const ref = window.dbAdmin.collection('annonces').doc();
      // Standing pré-rempli automatiquement quand une source fiable est
      // disponible (tag `stars` OSM, ou grande chaîne internationale connue) —
      // voir standingDepuisEtoiles() ci-dessus. Reste modifiable ensuite par
      // l'admin ou le propriétaire depuis "✏️ Compléter" ; à défaut de source,
      // retombe sur "Non classé (à définir)" comme avant.
      const standingAuto = standingDepuisEtoiles(r.nom, r.stars);
      batch.set(ref, {
        titre: `${r.nom} — à compléter`,
        type: deviner_typeChambre(typeEtablissement),
        proprietaireCompteType: 'hotel',
        nomEtablissement: r.nom,
        typeEtablissement,
        standing: standingAuto || 'Non classé (à définir)',
        standingSource: standingAuto ? (r.stars ? 'osm' : 'chaine_connue') : null,
        commune: deviner_commune(r.adresse),
        arrondissement: '',
        quartier: r.adresse || '',
        pointRepere: '',
        lat: r.lat,
        lng: r.lng,
        prix: 0,
        surface: null,
        capacite: null,
        typeLit: '',
        etat: '',
        description: `Établissement importé depuis OpenStreetMap. À compléter avant publication : prix par nuit, type de chambre, description, équipements, photos et standing.`,
        equipements: [],
        proprietaireNom: r.nom,
        proprietaireTel: r.tel || '',
        whatsapp: r.tel || '',
        photos: [window.MALAGA_PHOTOS_DEFAUT?.obtenir(typeEtablissement) || PHOTO_GENERIQUE],
        video: null,
        vues: 0,
        // Visible tout de suite sur le site public (annuaire, catalogues,
        // bouton Hôtels & Motels, liste des annonces), même incomplet.
        // `aCompleter` sert juste de pense-bête admin (voir
        // rendreImportsEnAttente) et ne masque rien côté public.
        statut: 'disponible',
        aCompleter: true,
        source: 'osm',
        osmPlaceId: r.osmPlaceId,
        demo: false,
        dateCreation: maintenant,
        dateModification: maintenant
      });
    });

    await batch.commit();
    importes += lot.length;
    if (lots.length > 1) btn.textContent = `⏳ Import... (${importes}/${selection.length})`;
    }

    toast(`✅ ${importes} établissement(s) importé(s) et déjà visible(s) sur le site`);
    fermerModalImportOSM();
    showPage('annonces');
  } catch (err) {
    console.error('Erreur import OSM :', err);
    if (importes > 0) {
      // Certains lots sont déjà passés (chaque lot est un batch indépendant) :
      // on le dit clairement pour éviter de ré-importer les mêmes fiches en double.
      toast(`⚠️ ${importes}/${selection.length} importé(s), puis erreur : ${err.message || err.code || 'inconnue'}`);
      rendreImportsEnAttente();
    } else {
      toast(`❌ Erreur lors de l'import : ${err.message || err.code || 'inconnue'}`);
    }
  } finally {
    btn.disabled = false; majBoutonImporterSelectionOSM();
  }
}
window.importerSelectionOSM = importerSelectionOSM;

/* ══════════════════════════════════════════════════════════
   RÉTRO-REMPLISSAGE DU STANDING pour les établissements déjà
   importés (avant l'ajout de la capture du tag OSM `stars`).
   Ne touche QUE les fiches encore marquées aCompleter avec un
   standing par défaut ("Non classé (à définir)" ou vide) — une
   fiche déjà éditée manuellement par l'admin/le propriétaire
   n'est jamais écrasée. Interroge Overpass par identifiant OSM
   exact (rapide, un seul appel par lot) pour les établissements
   importés via Overpass (osmPlaceId "osm_..."), et Nominatim
   /lookup pour ceux importés via la recherche libre ("nom_...").
══════════════════════════════════════════════════════════ */
function standingEstParDefaut(standing) {
  const v = (standing || '').trim();
  return v === '' || v === 'Non classé (à définir)' || v === 'Non classé';
}

async function osmRecupererStarsParIds(nodeIds, wayIds) {
  if (nodeIds.length === 0 && wayIds.length === 0) return {};
  const nodeQ = nodeIds.length ? `node(id:${nodeIds.join(',')});` : '';
  const wayQ = wayIds.length ? `way(id:${wayIds.join(',')});` : '';
  const query = `[out:json][timeout:25];(${nodeQ}${wayQ});out tags;`;
  const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

  async function essayer(idx) {
    const r = await fetch(ENDPOINTS[idx], {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(query)
    });
    if (!r.ok) {
      if (idx + 1 < ENDPOINTS.length) return essayer(idx + 1);
      throw new Error('HTTP ' + r.status);
    }
    const data = await r.json();
    const parStars = {};
    (data.elements || []).forEach(el => {
      if (el.tags && el.tags.stars) parStars['osm_' + el.type + '_' + el.id] = el.tags.stars;
    });
    return parStars;
  }
  try { return await essayer(0); } catch { return {}; }
}

async function osmRecupererStarsParLookupNominatim(osmIdsCourts) {
  // osmIdsCourts : ex. ["N123456", "W98765"]
  const parStars = {};
  const TAILLE_LOT = 40; // limite raisonnable pour un seul appel /lookup
  for (let i = 0; i < osmIdsCourts.length; i += TAILLE_LOT) {
    const lot = osmIdsCourts.slice(i, i + TAILLE_LOT);
    const url = 'https://nominatim.openstreetmap.org/lookup?osm_ids=' + lot.join(',') + '&format=json&extratags=1';
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!r.ok) continue;
      const data = await r.json();
      (data || []).forEach(el => {
        if (el.extratags && el.extratags.stars) parStars['nom_' + el.osm_type + '_' + el.osm_id] = el.extratags.stars;
      });
    } catch { /* on continue avec les lots suivants */ }
  }
  return parStars;
}

async function actualiserStandingsDepuisOSM() {
  const btn = document.getElementById('btnActualiserStandings');
  const candidats = annoncesData.filter(a =>
    a.source === 'osm' && a.osmPlaceId && standingEstParDefaut(a.standing)
  );
  if (candidats.length === 0) {
    toast('✅ Rien à faire : aucun établissement en attente de standing.');
    return;
  }

  if (btn) { btn.disabled = true; btn.textContent = `⏳ Recherche en cours... (0/${candidats.length})`; }

  try {
    // D'abord, une éventuelle correspondance directe avec une chaîne connue
    // (ne nécessite aucun appel réseau) — voir STANDING_CHAINES_CONNUES.
    const parIdOSM = {}; // osmPlaceId -> stars bruts (texte)
    candidats.forEach(a => {
      const chaine = standingDepuisEtoiles(a.nomEtablissement || a.titre, null);
      if (chaine) parIdOSM[a.osmPlaceId] = { sourceType: 'chaine_connue', standing: chaine };
    });

    // Puis complète via OSM pour tous les autres (tag `stars` réel).
    const restants = candidats.filter(a => !parIdOSM[a.osmPlaceId]);
    const nodeIds = [], wayIds = [], nominatimIds = [];
    restants.forEach(a => {
      const m = /^osm_(node|way)_(\d+)$/.exec(a.osmPlaceId);
      if (m) { (m[1] === 'node' ? nodeIds : wayIds).push(m[2]); return; }
      const m2 = /^nom_(node|way|relation)_(\d+)$/.exec(a.osmPlaceId);
      if (m2) nominatimIds.push((m2[1] === 'node' ? 'N' : m2[1] === 'way' ? 'W' : 'R') + m2[2]);
    });

    const [starsOverpass, starsNominatim] = await Promise.all([
      osmRecupererStarsParIds(nodeIds, wayIds),
      osmRecupererStarsParLookupNominatim(nominatimIds)
    ]);

    // TAILLE_LOT Firestore : on regroupe les mises à jour par petits lots.
    const TAILLE_LOT_ECRITURE = 20;
    let traites = 0, misAJour = 0;
    for (let i = 0; i < candidats.length; i += TAILLE_LOT_ECRITURE) {
      const lot = candidats.slice(i, i + TAILLE_LOT_ECRITURE);
      const batch = window.dbAdmin.batch();
      let ecrituresDansLot = 0;
      lot.forEach(a => {
        let standingTrouve = null, source = null;
        if (parIdOSM[a.osmPlaceId]) {
          standingTrouve = parIdOSM[a.osmPlaceId].standing;
          source = 'chaine_connue';
        } else {
          const starsBrut = starsOverpass[a.osmPlaceId] || starsNominatim[a.osmPlaceId];
          if (starsBrut) {
            standingTrouve = standingDepuisEtoiles(a.nomEtablissement || a.titre, starsBrut);
            source = 'osm';
          }
        }
        if (standingTrouve) {
          batch.update(window.dbAdmin.collection('annonces').doc(a.id), {
            standing: standingTrouve,
            standingSource: source,
            dateModification: firebase.firestore.FieldValue.serverTimestamp()
          });
          ecrituresDansLot++;
          misAJour++;
        }
      });
      if (ecrituresDansLot > 0) await batch.commit();
      traites += lot.length;
      if (btn) btn.textContent = `⏳ Recherche en cours... (${traites}/${candidats.length})`;
    }

    toast(misAJour > 0
      ? `✅ Standing trouvé et enregistré pour ${misAJour}/${candidats.length} établissement(s). Les autres restent "Non classé" — à compléter manuellement si tu connais l'info.`
      : `ℹ️ Aucun standing trouvé sur OSM pour ces ${candidats.length} établissement(s) — probablement de petits établissements non classés officiellement. À renseigner manuellement si tu connais l'info.`);
  } catch (err) {
    console.error('Erreur actualisation standings OSM :', err);
    toast(`❌ Erreur pendant la recherche : ${err.message || err}`);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '⭐ Rechercher automatiquement le standing (étoiles) de ces établissements'; }
  }
}
window.actualiserStandingsDepuisOSM = actualiserStandingsDepuisOSM;

/* ══════════════════════════════════════════════════════════
   PHOTOS PAR DÉFAUT PAR TYPE DE LOGEMENT
   Un cadre d'import par type (Maison, Villa, Hôtel, Motel...),
   photo choisie depuis le stockage du téléphone de l'admin.
   Stockées dans Firestore (doc "parametres/photosDefaut", un
   champ par type) — utilisées comme visuel de repli partout où
   une annonce n'a pas encore de photo (import OpenStreetMap,
   propriétaire qui n'a pas encore uploadé), pour que les annonces
   restent visuellement cohérentes sur le site.
══════════════════════════════════════════════════════════ */
const TYPES_PHOTOS_DEFAUT = [
  { slug: 'maison', label: 'Maison', icone: '🏠' },
  { slug: 'appartement', label: 'Appartement', icone: '🏢' },
  { slug: 'studio', label: 'Studio', icone: '🛏️' },
  { slug: 'villa', label: 'Villa', icone: '🏡' },
  { slug: 'chambre', label: 'Chambre', icone: '🚪' },
  { slug: 'bureau', label: 'Bureau', icone: '🏬' },
  { slug: 'local_commercial', label: 'Local commercial', icone: '🏪' },
  { slug: 'box', label: 'Box', icone: '📦' },
  { slug: 'hotel', label: 'Hôtel', icone: '🏨' },
  { slug: 'motel', label: 'Motel', icone: '🅿️' },
  { slug: 'auberge', label: 'Auberge', icone: '🏘️' },
  { slug: 'residence_meublee', label: 'Résidence meublée', icone: '🛋️' }
];
let photosDefautCache = {};
let photosDefautChargees = false;

function slugPhotoDefaut(typeBrut) {
  return String(typeBrut || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

async function chargerPhotosDefaut() {
  if (photosDefautChargees) { rendrePhotosDefaut(); return; }
  photosDefautChargees = true;
  try {
    const doc = await window.dbAdmin.collection('parametres').doc('photosDefaut').get();
    photosDefautCache = doc.exists ? (doc.data() || {}) : {};
  } catch (err) {
    console.error('Erreur chargement des photos par défaut :', err);
    photosDefautCache = {};
  }
  rendrePhotosDefaut();
}

function rendrePhotosDefaut() {
  const grille = document.getElementById('grillePhotosDefaut');
  if (!grille) return;
  grille.innerHTML = TYPES_PHOTOS_DEFAUT.map(t => {
    const url = photosDefautCache[t.slug];
    return `
      <div class="photo-defaut-cadre">
        <div class="photo-defaut-apercu" id="apercuPhotoDefaut_${t.slug}">
          ${url ? `<img src="${escapeHTML(url)}" alt="${escapeHTML(t.label)}">` : `<span class="photo-defaut-icone">${t.icone}</span>`}
        </div>
        <div class="photo-defaut-nom">${t.icone} ${escapeHTML(t.label)}</div>
        <input type="file" accept="image/*" id="filePhotoDefaut_${t.slug}" style="display:none;" onchange="importerPhotoDefaut('${t.slug}', this)">
        <div class="photo-defaut-actions">
          <button type="button" class="btn-outline-sm" onclick="document.getElementById('filePhotoDefaut_${t.slug}').click()">📤 ${url ? 'Changer' : 'Choisir'}</button>
          ${url ? `<button type="button" class="btn-outline-sm" onclick="supprimerPhotoDefaut('${t.slug}')">🗑️</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

/* Photos par défaut hébergées sur Cloudinary (même compte/preset que les
   photos d'annonces — voir connexion.html/publier.html) au lieu d'un base64
   stocké en dur dans Firestore : ça évite de faire retélécharger cette même
   grosse chaîne à chaque chargement du site public pour CHAQUE annonce qui
   l'utilise en repli, et ça supprime le risque de dépasser la taille max
   d'un batch lors des imports OSM en masse. */
const CLOUDINARY_CLOUD_NAME = 'enpphgwu';
const CLOUDINARY_UPLOAD_PRESET = 'malaga_photos';
async function uploaderVersCloudinary(fichier) {
  const url = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`;
  const formData = new FormData();
  formData.append('file', fichier);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  const reponse = await fetch(url, { method: 'POST', body: formData });
  if (!reponse.ok) throw new Error("Échec de l'envoi vers Cloudinary");
  return (await reponse.json()).secure_url;
}

/* Redimensionne/compresse côté client avant l'envoi vers Cloudinary. Rend un
   fichier JPEG (et non plus une dataURL base64) : c'est ce fichier léger qui
   part vers Cloudinary, seule l'URL renvoyée est ensuite stockée en base. */
function compresserImage(fichier, largeurMax = 900, qualite = 0.72) {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onerror = () => reject(new Error('Lecture du fichier impossible'));
    lecteur.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide'));
      img.onload = () => {
        const ratio = Math.min(1, largeurMax / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * ratio);
        canvas.height = Math.round(img.height * ratio);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(blob => {
          if (!blob) { reject(new Error('Compression impossible')); return; }
          resolve(new File([blob], fichier.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }));
        }, 'image/jpeg', qualite);
      };
      img.src = lecteur.result;
    };
    lecteur.readAsDataURL(fichier);
  });
}

async function importerPhotoDefaut(slug, input) {
  const fichier = input.files && input.files[0];
  if (!fichier) return;
  const cadre = document.getElementById(`apercuPhotoDefaut_${slug}`);
  if (cadre) cadre.innerHTML = '<span class="photo-defaut-icone">⏳</span>';
  try {
    const optimisee = await compresserImage(fichier);
    const url = await uploaderVersCloudinary(optimisee);
    await window.dbAdmin.collection('parametres').doc('photosDefaut').set({ [slug]: url }, { merge: true });
    photosDefautCache[slug] = url;
    rendrePhotosDefaut();
    rendreImportsEnAttente();
    appliquerPhotosDefautAuxAnnonces(); // corrige tout de suite les fiches déjà importées avec la photo générique
    toast('✅ Photo par défaut enregistrée');
  } catch (err) {
    console.error('Erreur import photo par défaut :', err);
    alert(`Impossible d'importer cette photo (${err.message || 'connexion instable'}). Réessaie.`);
    rendrePhotosDefaut();
  } finally {
    input.value = '';
  }
}
window.importerPhotoDefaut = importerPhotoDefaut;

async function supprimerPhotoDefaut(slug) {
  if (!confirm('Retirer la photo par défaut de ce type de logement ?')) return;
  try {
    await window.dbAdmin.collection('parametres').doc('photosDefaut').set({ [slug]: firebase.firestore.FieldValue.delete() }, { merge: true });
    delete photosDefautCache[slug];
    rendrePhotosDefaut();
    rendreImportsEnAttente();
  } catch (err) {
    console.error('Erreur suppression photo par défaut :', err);
  }
}
window.supprimerPhotoDefaut = supprimerPhotoDefaut;

/* Exposée pour réutilisation future par d'autres pages (app.js côté site
   public, entreprise.html côté profil des comptes pro) qui voudraient elles
   aussi afficher cette photo de repli cohérente par type de logement. */
window.MALAGA_PHOTOS_DEFAUT = {
  obtenir(typeBrut) { return photosDefautCache[slugPhotoDefaut(typeBrut)] || null; }
};

/* ══════════════════════════════════════════════════════════
   SÉLECTION INDIVIDUELLE : PHOTO D'UNE ANNONCE PRÉCISE
   Liste "annonces" filtrée par catégorie (type de bien), regroupée par
   nom de propriétaire dans des blocs déployables (<details>). L'admin
   déplie un nom puis choisit l'annonce voulue, ce qui ouvre un cadre de
   téléchargement dédié à cette seule annonce (upload direct depuis le
   stockage du téléphone vers Cloudinary, enregistrement immédiat sur le
   document Firestore — même logique que les photos par défaut / la photo
   de profil d'un compte pro, plus haut dans ce fichier).
══════════════════════════════════════════════════════════ */
function rendreListePhotoParProprietaire() {
  const conteneur = document.getElementById('listePhotoParProprietaire');
  if (!conteneur) return;

  const categorie = document.getElementById('filtrePhotoCategorie')?.value || '';
  const recherche = (document.getElementById('filtrePhotoRechercheProprio')?.value || '').toLowerCase().trim();

  const filtrees = annoncesData.filter(a => !categorie || champ(a, 'type') === categorie);

  // Regroupement par nom de propriétaire (mêmes champs de repli que modifierAnnonce)
  const groupes = {};
  filtrees.forEach(a => {
    const nomBrut = texte(a, 'proprietaireNom', 'proprio', 'nomProprietaire');
    const cle = nomBrut === '—' ? 'Propriétaire non renseigné' : nomBrut;
    (groupes[cle] = groupes[cle] || []).push(a);
  });

  let noms = Object.keys(groupes);
  if (recherche) noms = noms.filter(n => n.toLowerCase().includes(recherche));
  noms.sort((a, b) => a.localeCompare(b, 'fr'));

  if (noms.length === 0) {
    conteneur.innerHTML = '<p class="photos-empty">Aucun propriétaire ne correspond à ces critères.</p>';
    return;
  }

  conteneur.innerHTML = noms.map(nom => {
    const annonces = groupes[nom].slice()
      .sort((a, b) => texte(a, 'titre', 'title').localeCompare(texte(b, 'titre', 'title'), 'fr'));
    return `
      <details class="proprio-groupe">
        <summary class="proprio-groupe-entete">
          <span class="proprio-nom">👤 ${escapeHTML(nom)}</span>
          <span class="proprio-compte">${annonces.length} annonce${annonces.length > 1 ? 's' : ''}</span>
        </summary>
        <div class="proprio-annonces-liste">
          ${annonces.map(a => `
            <button type="button" class="proprio-annonce-item" onclick="ouvrirPhotoAnnonceIndividuelle('${idSur(a.id)}')">
              <span class="proprio-annonce-vignette">
                ${a.photos && a.photos[0] ? `<img src="${escapeHTML(a.photos[0])}" alt="">` : '<span class="photo-defaut-icone" style="font-size:16px;">🖼️</span>'}
              </span>
              <span class="proprio-annonce-infos">
                <span class="proprio-annonce-titre">${escapeHTML(texte(a, 'titre', 'title'))}</span>
                <span class="proprio-annonce-type">${escapeHTML(champ(a, 'type') || '')} · ${a.photos ? a.photos.length : 0} photo${(a.photos && a.photos.length > 1) ? 's' : ''}</span>
              </span>
              <span class="proprio-annonce-fleche">›</span>
            </button>
          `).join('')}
        </div>
      </details>
    `;
  }).join('');
}
window.rendreListePhotoParProprietaire = rendreListePhotoParProprietaire;

let photoAnnonceIndividuelleId = null;
let photoAnnonceIndividuellePhotos = [];

function ouvrirPhotoAnnonceIndividuelle(id) {
  const a = annoncesData.find(x => x.id === id);
  if (!a) return;
  photoAnnonceIndividuelleId = id;
  photoAnnonceIndividuellePhotos = Array.isArray(a.photos) ? [...a.photos] : [];

  document.getElementById('titrePhotoAnnonceIndividuelle').textContent = texte(a, 'titre', 'title');
  document.getElementById('sousTitrePhotoAnnonceIndividuelle').textContent =
    `👤 ${texte(a, 'proprietaireNom', 'proprio', 'nomProprietaire')} · ${champ(a, 'type') || ''}`;

  rendrePhotosAnnonceIndividuelle();
  document.getElementById('modalPhotoAnnonceIndividuelle').classList.remove('hidden');
}
window.ouvrirPhotoAnnonceIndividuelle = ouvrirPhotoAnnonceIndividuelle;

function fermerModalPhotoAnnonceIndividuelle() {
  document.getElementById('modalPhotoAnnonceIndividuelle').classList.add('hidden');
  photoAnnonceIndividuelleId = null;
  photoAnnonceIndividuellePhotos = [];
}
window.fermerModalPhotoAnnonceIndividuelle = fermerModalPhotoAnnonceIndividuelle;

function rendrePhotosAnnonceIndividuelle() {
  const grille = document.getElementById('grillePhotoAnnonceIndividuelle');
  if (!grille) return;
  const photos = photoAnnonceIndividuellePhotos;

  grille.innerHTML = photos.map((url, i) => `
      <div class="photo-defaut-cadre">
        <div class="photo-defaut-apercu photo-annonce-indiv-apercu">
          ${i === 0 ? '<span class="photo-annonce-indiv-badge">★ Principale</span>' : ''}
          <img src="${escapeHTML(url)}" alt="Photo ${i + 1}" onclick="ouvrirLightbox(photoAnnonceIndividuellePhotos, ${i})">
        </div>
        <div class="photo-defaut-actions">
          ${i !== 0 ? `<button type="button" class="btn-outline-sm" onclick="definirPhotoPrincipaleIndividuelle(${i})">⭐</button>` : ''}
          <button type="button" class="btn-outline-sm" onclick="supprimerPhotoAnnonceIndividuelle(${i})">🗑️</button>
        </div>
      </div>
    `).join('') + `
      <div class="photo-defaut-cadre photo-annonce-indiv-ajout" onclick="document.getElementById('filePhotoAnnonceIndividuelle').click()">
        <div class="photo-defaut-apercu"><span class="photo-defaut-icone">➕</span></div>
        <div class="photo-defaut-nom">Ajouter une photo</div>
      </div>
    `;
}

async function sauvegarderPhotosAnnonceIndividuelle(nouvellesPhotos) {
  if (!photoAnnonceIndividuelleId) return;
  try {
    await window.dbAdmin.collection('annonces').doc(photoAnnonceIndividuelleId).update({
      photos: nouvellesPhotos,
      dateModification: firebase.firestore.FieldValue.serverTimestamp()
    });
    photoAnnonceIndividuellePhotos = nouvellesPhotos;
    rendrePhotosAnnonceIndividuelle();
    rendreListePhotoParProprietaire(); // vignette + compteur de photos à jour dans la liste déployable
  } catch (err) {
    console.error('Erreur mise à jour des photos de l\'annonce :', err);
    alert(`Impossible d'enregistrer (${err.message || 'connexion instable'}). Réessaie.`);
  }
}

function supprimerPhotoAnnonceIndividuelle(i) {
  const nouvelles = photoAnnonceIndividuellePhotos.slice();
  nouvelles.splice(i, 1);
  sauvegarderPhotosAnnonceIndividuelle(nouvelles);
}
window.supprimerPhotoAnnonceIndividuelle = supprimerPhotoAnnonceIndividuelle;

function definirPhotoPrincipaleIndividuelle(i) {
  const nouvelles = photoAnnonceIndividuellePhotos.slice();
  const [choisie] = nouvelles.splice(i, 1);
  nouvelles.unshift(choisie);
  sauvegarderPhotosAnnonceIndividuelle(nouvelles);
}
window.definirPhotoPrincipaleIndividuelle = definirPhotoPrincipaleIndividuelle;

async function televerserPhotoAnnonceIndividuelle(input) {
  const fichier = input.files && input.files[0];
  if (!fichier || !photoAnnonceIndividuelleId) return;
  const grille = document.getElementById('grillePhotoAnnonceIndividuelle');
  try {
    if (grille) grille.style.opacity = '0.55';
    const optimisee = await compresserImage(fichier);
    const url = await uploaderVersCloudinary(optimisee);
    await sauvegarderPhotosAnnonceIndividuelle([...photoAnnonceIndividuellePhotos, url]);
    toast('✅ Photo ajoutée à l\'annonce');
  } catch (err) {
    console.error('Erreur import photo annonce individuelle :', err);
    alert(`Impossible d'importer cette photo (${err.message || 'connexion instable'}). Réessaie.`);
  } finally {
    input.value = '';
    if (grille) grille.style.opacity = '';
  }
}
window.televerserPhotoAnnonceIndividuelle = televerserPhotoAnnonceIndividuelle;

async function marquerCompletOSM(id) {
  try {
    await window.dbAdmin.collection('annonces').doc(id).update({
      aCompleter: firebase.firestore.FieldValue.delete()
    });
    toast('✅ Marqué comme complet');
  } catch (err) {
    console.error('Erreur marquerCompletOSM :', err);
  }
}
window.marquerCompletOSM = marquerCompletOSM;

/* ══════════════════════════════════════════════════════════
   MIGRATION DES ANCIENS IMPORTS OSM
   Avant cette mise à jour, l'import OSM créait les fiches en statut
   "en_attente_validation" (invisibles du site public). On les
   détecte (source === 'osm' && statut === 'en_attente_validation')
   pour proposer de les publier toutes en une fois.
══════════════════════════════════════════════════════════ */
function verifierAnciensImportsOSM() {
  const card = document.getElementById('cardMigrationOSM');
  if (!card) return;
  const anciens = annoncesData.filter(a => a.source === 'osm' && a.statut === 'en_attente_validation');
  document.getElementById('compteMigrationOSM').textContent = anciens.length;
  card.style.display = anciens.length === 0 ? 'none' : 'block';
}

async function migrerAnciensImportsOSM() {
  const anciens = annoncesData.filter(a => a.source === 'osm' && a.statut === 'en_attente_validation');
  if (anciens.length === 0) return;
  if (!confirm(`Publier ${anciens.length} ancien(s) import(s) OSM sur le site public, même incomplet(s) ?`)) return;

  const btn = document.getElementById('btnMigrerImportsOSM');
  btn.disabled = true; btn.textContent = '⏳ Publication...';
  try {
    const batch = window.dbAdmin.batch();
    const maintenant = firebase.firestore.FieldValue.serverTimestamp();
    anciens.forEach(a => {
      batch.update(window.dbAdmin.collection('annonces').doc(a.id), {
        statut: 'disponible',
        aCompleter: true,
        dateModification: maintenant
      });
    });
    await batch.commit();
    toast(`✅ ${anciens.length} ancien(s) import(s) publié(s)`);
  } catch (err) {
    console.error('Erreur migration anciens imports OSM :', err);
    toast('❌ Erreur lors de la publication');
  } finally {
    btn.disabled = false; btn.textContent = '🔄 Publier les anciens imports OSM';
  }
}
window.migrerAnciensImportsOSM = migrerAnciensImportsOSM;

/* Corrige rétroactivement les annonces OSM déjà importées qui ont encore
   soit la photo générique "Photo à ajouter" (écrite en dur en base avant
   l'ajout des photos par défaut par type), soit une ancienne photo par
   défaut en base64 (avant le passage à Cloudinary — ce sont ces grosses
   chaînes qui ralentissaient le chargement du site), en la remplaçant par
   la vraie photo Cloudinary du type si une a été définie depuis. */
async function appliquerPhotosDefautAuxAnnonces() {
  const PHOTO_GENERIQUE = 'https://placehold.co/800x600?text=Photo+%C3%A0+ajouter';
  const enPhotoGenerique = annoncesData.filter(a =>
    a.source === 'osm' &&
    Array.isArray(a.photos) && a.photos.length === 1 &&
    (a.photos[0] === PHOTO_GENERIQUE || (typeof a.photos[0] === 'string' && a.photos[0].startsWith('data:image')))
  );
  const aCorriger = enPhotoGenerique.filter(a => window.MALAGA_PHOTOS_DEFAUT?.obtenir(a.typeEtablissement || a.type));

  // Certaines fiches restent en photo générique simplement parce qu'aucune
  // photo par défaut n'a encore été enregistrée pour LEUR type précis
  // (Hôtel / Motel / Auberge...) : on le signale explicitement au lieu de
  // les ignorer silencieusement, sinon ça ressemble à un bug côté admin.
  const typesManquants = [...new Set(
    enPhotoGenerique
      .filter(a => !window.MALAGA_PHOTOS_DEFAUT?.obtenir(a.typeEtablissement || a.type))
      .map(a => a.typeEtablissement || a.type || '—')
  )];

  if (aCorriger.length === 0) {
    toast(typesManquants.length
      ? `Aucune photo par défaut définie pour : ${typesManquants.join(', ')}`
      : 'Aucune annonce à corriger pour l\'instant');
    return;
  }
  const btn = document.getElementById('btnAppliquerPhotosDefaut');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Application...'; }

  // Même risque de dépassement de taille de batch que pour l'import OSM
  // (photos par défaut en base64) si beaucoup de fiches sont corrigées d'un
  // coup : on découpe en petits lots successifs.
  const TAILLE_LOT = 10;
  const lots = [];
  for (let i = 0; i < aCorriger.length; i += TAILLE_LOT) lots.push(aCorriger.slice(i, i + TAILLE_LOT));

  try {
    for (const lot of lots) {
      const batch = window.dbAdmin.batch();
      lot.forEach(a => {
        batch.update(window.dbAdmin.collection('annonces').doc(a.id), {
          photos: [window.MALAGA_PHOTOS_DEFAUT.obtenir(a.typeEtablissement || a.type)],
          dateModification: firebase.firestore.FieldValue.serverTimestamp()
        });
      });
      await batch.commit();
    }
    const suffixe = typesManquants.length ? ` (toujours en photo générique pour : ${typesManquants.join(', ')})` : '';
    toast(`✅ Photo par défaut appliquée à ${aCorriger.length} annonce(s)${suffixe}`);
  } catch (err) {
    console.error('Erreur appliquerPhotosDefautAuxAnnonces :', err);
    toast(`❌ Erreur lors de la mise à jour : ${err.message || err.code || 'inconnue'}`);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔄 Appliquer aux annonces déjà importées'; }
  }
}
window.appliquerPhotosDefautAuxAnnonces = appliquerPhotosDefautAuxAnnonces;

function rendreImportsEnAttente() {
  const card = document.getElementById('cardImportsEnAttente');
  const tbody = document.getElementById('importsOSMTableBody');
  if (!card || !tbody) return;

  // Ne sert plus à masquer les fiches (elles sont visibles dès l'import) :
  // c'est juste un pense-bête pour retrouver les établissements OSM encore
  // à compléter (prix, type de chambre, photos...).
  const aCompleter = annoncesData.filter(a => a.aCompleter === true);
  document.getElementById('badgeImportsEnAttente').textContent = aCompleter.length;
  card.style.display = aCompleter.length === 0 ? 'none' : 'block';
  if (aCompleter.length === 0) return;

  tbody.innerHTML = aCompleter.map(a => {
    const typePourPhoto = texte(a, 'typeEtablissement', 'type');
    const photo = (Array.isArray(a.photos) && a.photos[0])
      || window.MALAGA_PHOTOS_DEFAUT?.obtenir(typePourPhoto)
      || 'https://placehold.co/60x60?text=%F0%9F%8F%A8';
    return `
      <tr>
        <td><img src="${escapeHTML(photo)}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:6px;"></td>
        <td style="font-weight:600;">${escapeHTML(texte(a, 'nomEtablissement', 'titre'))}</td>
        <td style="font-size:12px;">${escapeHTML(texte(a, 'quartier', 'adresse'))}</td>
        <td style="font-size:12px;">${escapeHTML(texte(a, 'typeEtablissement') || '—')}</td>
        <td>
          <button onclick="modifierAnnonce('${idSur(a.id)}')" style="padding:4px 8px;background:#F59E0B;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;margin-right:4px;">✏️ Compléter</button>
          <button onclick="marquerCompletOSM('${idSur(a.id)}')" style="padding:4px 8px;background:#009E60;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;margin-right:4px;">✅ C'est complet</button>
          <button onclick="supprimerAnnonce('${idSur(a.id)}')" style="padding:4px 8px;background:#EF4444;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;">🗑️ Rejeter</button>
        </td>
      </tr>
    `;
  }).join('');
}

/* ══════════════════════════════════════════════════════════
   UTILISATEURS (temps réel Firestore)
══════════════════════════════════════════════════════════ */
function loadUsers(liste) {
  const tbody = document.getElementById('usersTableBody');
  const data = liste || usersData;

  if (data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Aucun utilisateur ne correspond</td></tr>';
    return;
  }

  tbody.innerHTML = data.map(u => {
    const role = u.email === ADMIN_EMAIL ? 'admin' : texte(u, 'role');
    const date = formaterDate(champ(u, 'dateCreation', 'date'));
    return `
      <tr>
        <td style="font-size:11px;color:#0A7A45;font-family:'Courier New',monospace;font-weight:700;" title="${idSur(u.id)}">${(window.MALAGA_ID?.numeroMembre(u.id, u)) || u.id}</td>
        <td style="font-weight:600;">${escapeHTML(texte(u, 'nom'))}</td>
        <td>${escapeHTML(texte(u, 'email'))}</td>
        <td>${escapeHTML(texte(u, 'tel'))}</td>
        <td><span style="background:#DBEAFE;padding:2px 8px;border-radius:6px;font-size:11px;color:#1E40AF;">${escapeHTML(role)}</span></td>
        <td>${escapeHTML(date)}</td>
        <td><button onclick="supprimerUtilisateur('${idSur(u.id)}')" style="padding:4px 8px;background:#EF4444;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;">Supprimer</button></td>
      </tr>
    `;
  }).join('');
}

function filtrerUsers() {
  const texteRecherche = (document.getElementById('filterUser')?.value || '').toLowerCase().trim();
  const role = document.getElementById('filterRole')?.value || '';

  const filtres = usersData.filter(u => {
    const nom = String(texte(u, 'nom')).toLowerCase();
    const email = String(texte(u, 'email')).toLowerCase();
    const roleUser = u.email === ADMIN_EMAIL ? 'admin' : champ(u, 'role');

    const correspondTexte = !texteRecherche || nom.includes(texteRecherche) || email.includes(texteRecherche);
    const correspondRole = !role || roleUser === role;

    return correspondTexte && correspondRole;
  });

  loadUsers(filtres);
}

function supprimerUtilisateur(id) {
  const u = usersData.find(x => x.id === id);
  if (!u) return;
  if (u.email === ADMIN_EMAIL) { toast('⚠️ Impossible de supprimer le compte administrateur'); return; }
  document.getElementById('modalTitle').textContent = 'Supprimer cet utilisateur ?';
  document.getElementById('modalMsg').textContent = `Le profil de « ${texte(u, 'nom')} » sera supprimé de Firestore. Son compte de connexion (Firebase Auth) devra être supprimé séparément.`;
  const btn = document.getElementById('modalConfirmBtn');
  btn.textContent = 'Supprimer';
  btn.onclick = () => {
    window.dbAdmin.collection('users').doc(id).delete()
      .then(() => toast('✅ Utilisateur supprimé'))
      .catch((err) => { console.error(err); toast('❌ Erreur lors de la suppression'); });
    fermerModal();
  };
  document.getElementById('modalConfirm').classList.remove('hidden');
}

/* ══════════════════════════════════════════════════════════
   ENTREPRISES (comptes professionnels : agences, sociétés, hôtels/motels)
   Dérivé de usersData (pas de nouvelle écoute Firestore requise) :
   un compte professionnel est un document "users" avec compteType
   === 'entreprise' ou 'hotel'. Le nombre de biens publiés est calculé
   depuis annoncesData (proprietaireId === uid du compte).
══════════════════════════════════════════════════════════ */
const LABEL_STATUT_ENTREPRISE = {
  attente: { texte: '⏳ En attente', classe: 'badge-yellow' },
  verifie: { texte: '✅ Certifié', classe: 'badge-green' },
  suspendu: { texte: '⛔ Suspendu', classe: 'badge-red' }
};

function entreprisesData() {
  return usersData.filter(u => u.compteType === 'entreprise' || u.compteType === 'hotel');
}

function nbBiensEntreprise(uid) {
  return annoncesData.filter(a => champ(a, 'proprietaireId') === uid).length;
}

function loadEntreprises(liste) {
  injecterToolbarEntreprisesDemo();
  const tbody = document.getElementById('entreprisesTableBody');
  const data = liste || entreprisesData();

  const tous = entreprisesData();
  document.getElementById('kpiEntreprisesTotal').textContent = tous.length;
  document.getElementById('kpiEntreprisesAttente').textContent = tous.filter(u => u.statutEntreprise === 'attente').length;
  document.getElementById('kpiEntreprisesVerifiees').textContent = tous.filter(u => u.statutEntreprise === 'verifie').length;
  document.getElementById('kpiEntreprisesSuspendues').textContent = tous.filter(u => u.statutEntreprise === 'suspendu').length;
  const elHotels = document.getElementById('kpiEntreprisesHotels');
  if (elHotels) elHotels.textContent = tous.filter(u => u.compteType === 'hotel').length;

  if (data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Aucun compte professionnel ne correspond</td></tr>';
    return;
  }

  tbody.innerHTML = data.map(u => {
    const statut = LABEL_STATUT_ENTREPRISE[u.statutEntreprise] || LABEL_STATUT_ENTREPRISE.attente;
    const date = formaterDate(champ(u, 'dateCreation'));
    const nbBiens = nbBiensEntreprise(u.id);
    const estHotel = u.compteType === 'hotel';

    let actions = '';
    actions += `<a href="entreprise.html?id=${idSur(u.id)}" style="padding:4px 8px;background:#009E60;color:#fff;border-radius:5px;font-size:11px;margin-right:4px;text-decoration:none;display:inline-block;">📋 Catalogue</a>`;
    if (typeof u.entrepriseLat === 'number' && typeof u.entrepriseLng === 'number') {
      actions += `<a href="https://www.google.com/maps?q=${u.entrepriseLat},${u.entrepriseLng}" target="_blank" rel="noopener" style="padding:4px 8px;background:#3B82F6;color:#fff;border-radius:5px;font-size:11px;margin-right:4px;text-decoration:none;display:inline-block;">📍 Carte</a>`;
    }
    if (u.statutEntreprise !== 'verifie') {
      actions += `<button onclick="verifierEntreprise('${idSur(u.id)}')" style="padding:4px 8px;background:#009E60;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;margin-right:4px;">✅ Vérifier</button>`;
    }
    if (u.statutEntreprise !== 'suspendu') {
      actions += `<button onclick="suspendreEntreprise('${idSur(u.id)}')" style="padding:4px 8px;background:#EF4444;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;margin-right:4px;">⛔ Suspendre</button>`;
    } else {
      actions += `<button onclick="reactiverEntreprise('${idSur(u.id)}')" style="padding:4px 8px;background:#3B82F6;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;margin-right:4px;">↩️ Réactiver</button>`;
    }
    actions += `<button onclick="ouvrirImportPhotoCompte('${idSur(u.id)}')" style="padding:4px 8px;background:#8B5CF6;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;margin-right:4px;">📷 Photo</button>`;

    return `
      <tr>
        <td style="font-weight:700;display:flex;align-items:center;gap:8px;">
          ${u.logoUrl ? `<img src="${escapeHTML(u.logoUrl)}" alt="" style="width:26px;height:26px;border-radius:6px;object-fit:cover;">` : (estHotel ? '🏨' : '🏢')}
          ${escapeHTML(texte(u, 'raisonSociale', 'nom'))}
        </td>
        <td>${escapeHTML(texte(u, 'typeEntreprise'))}${estHotel ? `<br><span style="color:#888;font-size:11px;">${escapeHTML(texte(u, 'standing') || 'Standing non précisé')} · ${u.nombreChambresTotal || '?'} chambres</span>` : ''}</td>
        <td>${escapeHTML(texte(u, 'entrepriseTel', 'tel'))}${u.entrepriseEmail ? '<br><span style="color:#888;font-size:11px;">' + escapeHTML(u.entrepriseEmail) + '</span>' : ''}</td>
        <td style="text-align:center;font-weight:700;">${nbBiens}</td>
        <td><span class="badge ${statut.classe}">${statut.texte}</span></td>
        <td>${escapeHTML(date)}</td>
        <td>${actions}</td>
      </tr>
    `;
  }).join('');
}

/* ══════════════════════════════════════════════════════════
   IMPORT PHOTO DE PROFIL D'UN COMPTE PRO (depuis le panneau admin)
   L'admin choisit une photo depuis le stockage du téléphone pour
   le compte sélectionné (hôtel, motel, agence, entreprise) ; elle
   est enregistrée dans "users/{id}.logoUrl" et s'affiche ensuite
   sur le profil du compte (entreprise.html) et sur ses annonces,
   au même titre qu'un logo choisi par le propriétaire lui-même.
══════════════════════════════════════════════════════════ */
let compteImportPhotoId = null;

function ouvrirImportPhotoCompte(id) {
  compteImportPhotoId = id;
  document.getElementById('fileImportPhotoCompte')?.click();
}
window.ouvrirImportPhotoCompte = ouvrirImportPhotoCompte;

async function onFichierImportPhotoCompte(input) {
  const fichier = input.files && input.files[0];
  const id = compteImportPhotoId;
  if (!fichier || !id) return;
  try {
    const optimisee = await compresserImage(fichier, 500, 0.75);
    const url = await uploaderVersCloudinary(optimisee);
    await window.dbAdmin.collection('users').doc(id).update({ logoUrl: url });
    toast('✅ Photo du compte mise à jour');
  } catch (err) {
    console.error('Erreur import photo du compte :', err);
    alert(`Impossible d'importer cette photo (${err.message || 'connexion instable'}). Réessaie.`);
  } finally {
    input.value = '';
    compteImportPhotoId = null;
  }
}
window.onFichierImportPhotoCompte = onFichierImportPhotoCompte;

function filtrerEntreprises() {
  const texteRecherche = (document.getElementById('filterEntreprise')?.value || '').toLowerCase().trim();
  const statut = document.getElementById('filterStatutEntreprise')?.value || '';
  const typeCompte = document.getElementById('filterTypeCompteEntreprise')?.value || '';

  const filtres = entreprisesData().filter(u => {
    const raison = String(texte(u, 'raisonSociale', 'nom')).toLowerCase();
    const correspondTexte = !texteRecherche || raison.includes(texteRecherche);
    const correspondStatut = !statut || u.statutEntreprise === statut;
    const correspondType = !typeCompte || u.compteType === typeCompte;
    return correspondTexte && correspondStatut && correspondType;
  });

  loadEntreprises(filtres);
}

/* Les annonces stockent une copie (dénormalisée) du statut de vérification de
   l'entreprise (proprietaireStatutEntreprise) pour afficher le badge "Agence
   vérifiée" sans lecture supplémentaire côté public. Il faut donc la resynchroniser
   sur toutes les annonces de ce compte à chaque changement de statut admin —
   sinon le badge public ne bouge jamais après une vérification/suspension. */
function synchroniserStatutAnnoncesEntreprise(uid, nouveauStatut) {
  const biens = annoncesData.filter(a => champ(a, 'proprietaireId') === uid);
  if (biens.length === 0) return Promise.resolve();
  const lot = window.dbAdmin.batch();
  biens.forEach(a => lot.update(window.dbAdmin.collection('annonces').doc(a.id), { proprietaireStatutEntreprise: nouveauStatut }));
  return lot.commit();
}

function verifierEntreprise(id) {
  const u = usersData.find(x => x.id === id);
  if (!u) return;
  const badge = u.compteType === 'hotel' ? '🏨 Hôtel/Motel certifié' : '🏢 Professionnel certifié';
  document.getElementById('modalTitle').textContent = 'Vérifier ce compte professionnel ?';
  document.getElementById('modalMsg').textContent = `« ${texte(u, 'raisonSociale', 'nom')} » obtiendra le badge « ${badge} » et son logo s'affichera sur ses annonces.`;
  const btn = document.getElementById('modalConfirmBtn');
  btn.textContent = 'Vérifier';
  btn.onclick = () => {
    window.dbAdmin.collection('users').doc(id).update({ statutEntreprise: 'verifie' })
      .then(() => synchroniserStatutAnnoncesEntreprise(id, 'verifie'))
      .then(() => toast('✅ Compte professionnel certifié'))
      .catch((err) => { console.error(err); toast('❌ Erreur lors de la vérification'); });
    fermerModal();
  };
  document.getElementById('modalConfirm').classList.remove('hidden');
}

function suspendreEntreprise(id) {
  const u = usersData.find(x => x.id === id);
  if (!u) return;
  document.getElementById('modalTitle').textContent = 'Suspendre ce compte professionnel ?';
  document.getElementById('modalMsg').textContent = `« ${texte(u, 'raisonSociale', 'nom')} » perdra son badge professionnel. Ses annonces restent visibles mais sans mise en avant.`;
  const btn = document.getElementById('modalConfirmBtn');
  btn.textContent = 'Suspendre';
  btn.onclick = () => {
    const motif = window.prompt('Motif de la suspension (optionnel, visible en interne uniquement) :', '') || '';
    window.dbAdmin.collection('users').doc(id).update({ statutEntreprise: 'suspendu', motifSuspension: motif })
      .then(() => synchroniserStatutAnnoncesEntreprise(id, 'suspendu'))
      .then(() => toast('⛔ Compte professionnel suspendu'))
      .catch((err) => { console.error(err); toast('❌ Erreur lors de la suspension'); });
    fermerModal();
  };
  document.getElementById('modalConfirm').classList.remove('hidden');
}

function reactiverEntreprise(id) {
  const u = usersData.find(x => x.id === id);
  if (!u) return;
  window.dbAdmin.collection('users').doc(id).update({ statutEntreprise: 'attente', motifSuspension: '' })
    .then(() => synchroniserStatutAnnoncesEntreprise(id, 'attente'))
    .then(() => toast('↩️ Compte réactivé — en attente de nouvelle vérification'))
    .catch((err) => { console.error(err); toast('❌ Erreur lors de la réactivation'); });
}

/* ══════════════════════════════════════════════════════════
   ENTREPRISES DÉMO — génération et nettoyage en un clic
   Même logique que semerAnnoncesDemo()/supprimerAnnoncesDemo()
   (annonces démo), mais ici on crée de VRAIS comptes "users"
   (compteType: 'entreprise', demo: true) avec leur catalogue de
   biens réellement lié (proprietaireId), pour visualiser en
   conditions réelles la page publique entreprise.html?id=...
   depuis l'admin. Tout porte demo:true → supprimable d'un clic
   sans toucher aux vrais comptes professionnels.
══════════════════════════════════════════════════════════ */
function entreprisesDemoData() {
  const photo = (mots, lock) => [0, 1, 2].map(n =>
    `https://loremflickr.com/800/600/${encodeURIComponent(mots)}?lock=${lock + n}`
  );
  const T = (dateStr) => firebase.firestore.Timestamp.fromDate(new Date(dateStr));
  const recent = (joursAvant) => firebase.firestore.Timestamp.fromDate(new Date(Date.now() - joursAvant * 86400000));

  return [
    // ── Agence immobilière vérifiée, catalogue fourni, tous contacts renseignés ──
    {
      entreprise: {
        raisonSociale: "Gabon Immo Services", typeEntreprise: "Agence immobilière",
        statutEntreprise: "verifie", slogan: "Votre partenaire immobilier de confiance à Libreville",
        entrepriseTel: "+241 74 12 34 56", entrepriseEmail: "contact@gabonimmo.ga",
        entrepriseAdresse: "Immeuble Horizon, Boulevard Triomphal, Libreville",
        entrepriseLat: 0.3924, entrepriseLng: 9.4536, dateCreation: T("2023-03-10")
      },
      biens: [
        { titre: "Villa de standing avec piscine à Cap Estérias", type: "Villa", commune: "Akanda", arrondissement: "1er arrondissement", quartier: "Cap Estérias", pointRepere: "À 200 m de la plage, après le carrefour Cap Estérias", zoneCaractere: "Bord de mer / lagune", prix: 550000, surface: 220, chambres: 4, salons: 2, sdb: 3, douches: 3, cloture: true, materiau: "Dur (parpaing / béton)", couleurMurale: "Bleu ciel", cuisineType: "Interne", doucheType: "Interne", terrasse: true, carreaux: true, eau: "Forage", electricite: "SEEG (réseau)", compteur: "Individuel", vue: "Vue mer", description: "Villa de standing en bord de mer avec piscine privée, grand jardin arboré, terrasse donnant sur la lagune, parking pour 2 véhicules et groupe électrogène de secours.", equipements: ["Meublé", "Climatisé", "Piscine", "Jardin", "Parking", "Groupe électrogène", "Gardiennage"], statut: "disponible", lat: 0.5320, lng: 9.3650, photos: photo("villa,house,exterior", 111), dateCreation: recent(2) },
        { titre: "Maison familiale clôturée à Angondjé", type: "Maison", commune: "Akanda", arrondissement: "2e arrondissement", quartier: "Angondjé", pointRepere: "Lot 34, non loin du temple d'Angondjé", zoneCaractere: "Périphérie / semi-rural", prix: 300000, surface: 140, chambres: 3, salons: 1, sdb: 2, douches: 2, cloture: true, materiau: "Dur (parpaing / béton)", couleurMurale: "Vert", cuisineType: "Interne", doucheType: "Interne", terrasse: true, carreaux: true, eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel", description: "Maison spacieuse dans un quartier résidentiel calme, cour clôturée avec espace pour jardin potager et terrasse couverte.", equipements: ["Clôturé", "Parking", "Forage", "Gardiennage"], statut: "disponible", lat: 0.4790, lng: 9.4240, photos: photo("house,home,exterior", 121), dateCreation: T("2024-06-20") },
        { titre: "Appartement moderne 2 chambres aux Cocotiers", type: "Appartement", commune: "Libreville", arrondissement: "2e arrondissement", quartier: "Cocotiers", pointRepere: "Immeuble Le Baobab, près de la pharmacie des Cocotiers", zoneCaractere: "Centre-ville", prix: 220000, surface: 85, chambres: 2, salons: 1, sdb: 1, douches: 1, cloture: false, materiau: "Dur (parpaing / béton)", couleurMurale: "Crème / Ivoire", cuisineType: "Interne", doucheType: "Interne", terrasse: true, carreaux: true, eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel", etage: "2e étage", description: "Bel appartement lumineux, proche des commerces et des transports. Cuisine équipée, carrelage au sol dans toutes les pièces et balcon avec vue dégagée.", equipements: ["Climatisé", "Fibre optique", "Interphone"], statut: "disponible", lat: 0.3912, lng: 9.4580, photos: photo("apartment,livingroom", 131), dateCreation: recent(5) },
        { titre: "Studio meublé et climatisé à Akébé-Ville", type: "Studio", commune: "Libreville", arrondissement: "3e arrondissement", quartier: "Akébé-Ville", pointRepere: "Près du carrefour Akébé-Ville, à côté de l'école primaire", zoneCaractere: "Résidentiel calme", prix: 95000, surface: 28, chambres: 1, salons: 0, sdb: 1, douches: 1, cloture: false, materiau: "Semi-dur", couleurMurale: "Beige", cuisineType: "Interne", doucheType: "Interne", terrasse: false, carreaux: true, eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Commun", description: "Studio compact et fonctionnel, parfait pour un étudiant ou une personne seule. Coin cuisine intégré, quartier calme et bien desservi.", equipements: ["Meublé", "Climatisé", "Interphone"], statut: "occupé", lat: 0.3830, lng: 9.4650, photos: photo("studio,apartment,interior", 141), dateCreation: T("2024-09-15") }
      ]
    },
    // ── Société privée en attente de vérification, catalogue réduit, pas de téléphone public ──
    {
      entreprise: {
        raisonSociale: "SOGACI Patrimoine", typeEntreprise: "Société privée",
        statutEntreprise: "attente", entrepriseEmail: "info@sogaci.ga"
      },
      biens: [
        { titre: "Bureau climatisé open-space à Charbonnages", type: "Bureau", commune: "Libreville", arrondissement: "1er arrondissement", quartier: "Charbonnages", pointRepere: "Immeuble Étoile, 1er étage, face à l'agence BICIG Charbonnages", zoneCaractere: "Zone commerciale", prix: 350000, surface: 100, chambres: 0, salons: 1, sdb: 1, douches: 1, cloture: false, materiau: "Dur (parpaing / béton)", couleurMurale: "Gris", cuisineType: "Externe", doucheType: "Interne", terrasse: false, carreaux: true, eau: "SEEG (réseau)", electricite: "SEEG (réseau)", compteur: "Individuel", description: "Espace de bureau climatisé, open-space modulable avec salle de réunion, idéal pour une PME. Parking visiteurs et fibre optique disponibles.", equipements: ["Climatisé", "Parking", "Fibre optique"], statut: "disponible", lat: 0.4210, lng: 9.4390, photos: photo("office,workspace,interior", 151), dateCreation: T("2024-04-18") },
        { titre: "Box de stockage sécurisé à Oloumi", type: "Box", commune: "Libreville", arrondissement: "5e arrondissement", quartier: "Zone Industrielle d'Oloumi", zoneCaractere: "Zone industrielle", prix: 90000, surface: 20, cloture: true, materiau: "Dur (parpaing / béton)", description: "Box de stockage sécurisé et gardienné, accès facile pour véhicule utilitaire.", equipements: ["Clôturé", "Gardiennage"], statut: "occupé", lat: 0.3980, lng: 9.4780, photos: [], dateCreation: T("2024-07-11") }
      ]
    },
    // ── Société privée vérifiée, mais catalogue vide (pour tester l'état "aucun bien publié") ──
    {
      entreprise: {
        raisonSociale: "AtlanticBiz Gabon", typeEntreprise: "Société privée",
        statutEntreprise: "verifie", entrepriseTel: "+241 62 45 67 89", dateCreation: T("2025-01-05")
      },
      biens: []
    }
  ];
}

function semerEntreprisesDemo() {
  if (!window.dbAdmin) { toast('❌ Firebase non initialisé'); return; }
  const profils = entreprisesDemoData();
  const totalBiens = profils.reduce((n, p) => n + p.biens.length, 0);
  if (!confirm(`Ajouter ${profils.length} entreprises démo (agence + sociétés) et ${totalBiens} biens liés à leur catalogue ? Elles seront visibles sur le site public et gérables ici comme un vrai compte professionnel.`)) return;

  const batch = window.dbAdmin.batch();
  const maintenant = firebase.firestore.FieldValue.serverTimestamp();

  profils.forEach((p) => {
    const refEntreprise = window.dbAdmin.collection('users').doc();
    batch.set(refEntreprise, {
      ...p.entreprise,
      compteType: 'entreprise',
      demo: true,
      dateCreation: p.entreprise.dateCreation || maintenant
    });

    p.biens.forEach((b) => {
      const refAnnonce = window.dbAdmin.collection('annonces').doc();
      batch.set(refAnnonce, {
        ...b,
        video: null,
        proprietaireId: refEntreprise.id,
        proprietaireCompteType: 'entreprise',
        proprietaireTypeEntreprise: p.entreprise.typeEntreprise,
        proprietaireStatutEntreprise: p.entreprise.statutEntreprise,
        proprietaireRaisonSociale: p.entreprise.raisonSociale,
        proprietaireNom: p.entreprise.raisonSociale,
        proprietaireTel: p.entreprise.entrepriseTel || '',
        whatsapp: p.entreprise.entrepriseTel || '',
        vues: Math.floor(Math.random() * 40),
        demo: true,
        dateCreation: b.dateCreation || maintenant,
        dateModification: maintenant
      });
    });
  });

  batch.commit()
    .then(() => toast(`✅ ${profils.length} entreprises démo + ${totalBiens} biens ajoutés`))
    .catch((err) => { console.error(err); toast('❌ Erreur lors de l\'ajout des entreprises démo'); });
}

function supprimerEntreprisesDemo() {
  if (!window.dbAdmin) { toast('❌ Firebase non initialisé'); return; }
  const demosEnt = usersData.filter(u => u.demo === true && u.compteType === 'entreprise');
  if (demosEnt.length === 0) { toast('ℹ️ Aucune entreprise démo à supprimer'); return; }

  const idsEnt = demosEnt.map(u => u.id);
  const biensLies = annoncesData.filter(a => idsEnt.includes(champ(a, 'proprietaireId')));
  if (!confirm(`Supprimer définitivement ${demosEnt.length} entreprise(s) démo et les ${biensLies.length} bien(s) de leur catalogue ?`)) return;

  const batch = window.dbAdmin.batch();
  demosEnt.forEach(u => batch.delete(window.dbAdmin.collection('users').doc(u.id)));
  biensLies.forEach(a => batch.delete(window.dbAdmin.collection('annonces').doc(a.id)));

  batch.commit()
    .then(() => toast(`✅ ${demosEnt.length} entreprise(s) et ${biensLies.length} bien(s) supprimés`))
    .catch((err) => { console.error(err); toast('❌ Erreur lors de la suppression'); });
}

// Injecte la barre "Générer / Supprimer entreprises démo" au-dessus du tableau,
// sans dépendre de admin.html (fonctionne même si le bouton n'y a pas été ajouté à la main).
function injecterToolbarEntreprisesDemo() {
  if (document.getElementById('entreprisesDemoToolbar')) return;
  const tbody = document.getElementById('entreprisesTableBody');
  if (!tbody) return;
  const cible = tbody.closest('table') || tbody;

  cible.insertAdjacentHTML('beforebegin', `
    <div id="entreprisesDemoToolbar" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
      <button id="btnSemerEntreprisesDemo" style="padding:8px 14px;background:#7C3AED;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:12.5px;font-weight:700;">🧪 Générer 3 entreprises démo (avec catalogue)</button>
      <button id="btnSupprimerEntreprisesDemo" style="padding:8px 14px;background:#fff;color:#EF4444;border:1.5px solid #EF4444;border-radius:8px;cursor:pointer;font-size:12.5px;font-weight:700;">🗑️ Supprimer les entreprises démo</button>
    </div>
  `);
  document.getElementById('btnSemerEntreprisesDemo').addEventListener('click', semerEntreprisesDemo);
  document.getElementById('btnSupprimerEntreprisesDemo').addEventListener('click', supprimerEntreprisesDemo);
}

window.filtrerEntreprises = filtrerEntreprises;
window.verifierEntreprise = verifierEntreprise;
window.suspendreEntreprise = suspendreEntreprise;
window.reactiverEntreprise = reactiverEntreprise;
window.semerEntreprisesDemo = semerEntreprisesDemo;
window.supprimerEntreprisesDemo = supprimerEntreprisesDemo;

function formaterDate(valeur) {
  if (!valeur) return '—';
  if (valeur.toDate) return valeur.toDate().toLocaleDateString('fr-FR');
  if (typeof valeur === 'string') return valeur;
  return '—';
}

/* ══════════════════════════════════════════════════════════
   VÉRIFICATION & ARCHIVES (dossiers d'identité + anti-fraude)
   Chaque dossier (collection "verificationsIdentite", doc id = uid) est
   joint au profil correspondant dans usersData (même id) pour afficher
   nom/email/tel — ces derniers restent dans "users" (déjà en place),
   seules les données sensibles (pièce, photos, adresse) vivent ici.
══════════════════════════════════════════════════════════ */
const LABEL_STATUT_VERIF = {
  attente:  { texte: '⏳ En attente', classe: 'badge-yellow' },
  verifie:  { texte: '✅ Certifié',    classe: 'badge-green' },
  signale:  { texte: '🚩 Signalé',    classe: 'badge-red' },
  suspendu: { texte: '⛔ Suspendu',   classe: 'badge-red' }
};
const LABEL_TYPE_ALERTE = {
  doublon_piece:  'Pièce déjà utilisée',
  doublon_tel:    'Téléphone partagé, nom différent',
  age_incoherent: 'Âge incohérent (< 18 ans)',
  nom_suspect:    'Nom déjà signalé'
};

function normaliserNomAdmin(nom) {
  return String(nom || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
}

function verifJointeAUser(v) {
  const u = usersData.find(x => x.id === v.id) || {};
  return { ...v, _nom: texte(u, 'nom'), _email: texte(u, 'email'), _tel: texte(u, 'tel'), _role: texte(u, 'role'), _user: u };
}

function calculerKpiVerif() {
  const total = verificationsData.length;
  const attente = verificationsData.filter(v => v.statut === 'attente').length;
  const verifie = verificationsData.filter(v => v.statut === 'verifie').length;
  const signale = verificationsData.filter(v => v.statut === 'signale' || v.statut === 'suspendu').length;
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  set('kpiVerifTotal', total);
  set('kpiVerifAttente', attente);
  set('kpiVerifOk', verifie);
  set('kpiVerifSignal', signale);
}

function filtrerVerif() {
  const texteRecherche = (document.getElementById('filterVerif')?.value || '').toLowerCase().trim();
  const statut = document.getElementById('filterStatutVerif')?.value || '';
  const jointes = verificationsData.map(verifJointeAUser);
  const filtres = jointes.filter(v => {
    const correspondTexte = !texteRecherche ||
      v._nom.toLowerCase().includes(texteRecherche) ||
      v._email.toLowerCase().includes(texteRecherche) ||
      String(v.nomLegal || '').toLowerCase().includes(texteRecherche);
    const correspondStatut = !statut || v.statut === statut;
    return correspondTexte && correspondStatut;
  });
  loadVerif(filtres);
}

function filtrerVerifParStatut(statut) {
  showPage('verification');
  const sel = document.getElementById('filterStatutVerif');
  if (sel) sel.value = statut;
  filtrerVerif();
}

function masquerNumeroPiece(numero) {
  const n = String(numero || '');
  if (n.length <= 4) return n;
  return '•••• ' + n.slice(-4);
}

function loadVerif(liste) {
  const tbody = document.getElementById('verifTableBody');
  if (!liste || liste.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Aucun dossier ne correspond</td></tr>';
    return;
  }
  tbody.innerHTML = liste.map(v => {
    const label = LABEL_STATUT_VERIF[v.statut] || LABEL_STATUT_VERIF.attente;
    const nbAlertes = alertesFraudeData.filter(a => a.uid === v.id).length;
    const coche = selectionVerif.has(v.id) ? 'checked' : '';
    return `
      <tr>
        <td><input type="checkbox" data-uid="${idSur(v.id)}" ${coche} onchange="toggleSelectionVerif('${idSur(v.id)}', this.checked)"></td>
        <td>
          <div style="font-weight:600;">${escapeHTML(v._nom)}</div>
          <div style="font-size:11px;color:#888;">${escapeHTML(v._email)}</div>
        </td>
        <td>${escapeHTML(v.typePiece || '—')}<br><span style="font-size:11px;color:#888;">${escapeHTML(masquerNumeroPiece(v.numeroPiece))}</span></td>
        <td><span class="${label.classe}" style="padding:2px 8px;border-radius:6px;font-size:11px;">${label.texte}</span></td>
        <td>${nbAlertes ? `<span class="badge-red" style="padding:2px 8px;border-radius:6px;font-size:11px;">🚩 ${nbAlertes}</span>` : '—'}</td>
        <td>${escapeHTML(formaterDate(v.dateCreation))}</td>
        <td style="white-space:nowrap;">
          <button onclick="ouvrirFicheVerif('${idSur(v.id)}')" style="padding:4px 8px;background:#3B82F6;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;margin-right:4px;">👁️ Fiche</button>
          ${v.statut !== 'verifie' ? `<button onclick="marquerStatutVerif('${idSur(v.id)}','verifie')" style="padding:4px 8px;background:#22C55E;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;margin-right:4px;">✅</button>` : ''}
          ${v.statut !== 'suspendu' ? `<button onclick="marquerStatutVerif('${idSur(v.id)}','suspendu')" style="padding:4px 8px;background:#EF4444;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;">⛔</button>` : ''}
        </td>
      </tr>
    `;
  }).join('');
}

/* Marque le dossier avec un nouveau statut. Si "signale"/"suspendu", alimente
   aussi identiteNomSuspect pour que les futures inscriptions au même nom
   soient automatiquement signalées (voir enregistrerVerificationIdentite
   dans auth.js). */
function marquerStatutVerif(uid, nouveauStatut) {
  const v = verificationsData.find(x => x.id === uid);
  if (!v) return;
  window.dbAdmin.collection('verificationsIdentite').doc(uid).update({ statut: nouveauStatut })
    .then(() => {
      if (nouveauStatut === 'suspendu' || nouveauStatut === 'signale') {
        const nomNormalise = normaliserNomAdmin(v.nomLegal);
        if (nomNormalise) {
          window.dbAdmin.collection('identiteNomSuspect').doc(nomNormalise).set({
            motif: nouveauStatut === 'suspendu' ? 'Compte suspendu par l\'admin' : 'Compte signalé par l\'admin',
            uid, dateCreation: firebase.firestore.FieldValue.serverTimestamp()
          });
        }
      }
      toast('✅ Statut mis à jour');
    })
    .catch((err) => { console.error(err); toast('❌ Erreur lors de la mise à jour du statut'); });
}

function toggleSelectionVerif(uid, coche) {
  if (coche) selectionVerif.add(uid); else selectionVerif.delete(uid);
}

function toggleToutSelectionVerif(checkbox) {
  document.querySelectorAll('#verifTableBody input[type="checkbox"]').forEach(c => {
    c.checked = checkbox.checked;
    if (checkbox.checked) selectionVerif.add(c.dataset.uid); else selectionVerif.delete(c.dataset.uid);
  });
}

/* Construit le HTML d'une fiche imprimable pour un dossier donné. */
function ficheVerifHTML(uid) {
  const v = verifJointeAUser(verificationsData.find(x => x.id === uid) || {});
  const label = LABEL_STATUT_VERIF[v.statut] || LABEL_STATUT_VERIF.attente;
  const alertes = alertesFraudeData.filter(a => a.uid === uid);
  const numMembre = window.MALAGA_ID?.numeroMembre(uid, v._user) || '';
  const biens = annoncesData.filter(a => a.proprietaireId === uid);
  return `
    <div class="fiche-print">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
        <div>
          <h2 style="margin:0 0 4px;">${escapeHTML(v._nom)}</h2>
          <p style="margin:0 0 2px;font-family:'Courier New',monospace;font-weight:700;color:#0A7A45;font-size:13px;">${numMembre}</p>
          <p style="margin:0 0 14px;color:#666;">Statut : ${label.texte}</p>
        </div>
        <canvas class="fiche-qr-canvas" data-fiche-qr="${escapeHTML(numMembre)}" width="90" height="90" style="flex-shrink:0;"></canvas>
      </div>
      <div style="display:flex;gap:16px;margin-bottom:14px;flex-wrap:wrap;">
        ${photoSure(v.selfieUrl) ? `<div><div style="font-size:11px;color:#888;margin-bottom:4px;">Selfie</div><img src="${photoSure(v.selfieUrl)}"></div>` : ''}
        ${photoSure(v.pieceRectoUrl) ? `<div><div style="font-size:11px;color:#888;margin-bottom:4px;">Pièce (recto)</div><img src="${photoSure(v.pieceRectoUrl)}"></div>` : ''}
        ${photoSure(v.pieceVersoUrl) ? `<div><div style="font-size:11px;color:#888;margin-bottom:4px;">Pièce (verso)</div><img src="${photoSure(v.pieceVersoUrl)}"></div>` : ''}
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <tr><td style="padding:4px 8px 4px 0;color:#888;">Nom légal</td><td style="padding:4px 0;font-weight:600;">${escapeHTML(v.nomLegal)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0;color:#888;">Date de naissance</td><td style="padding:4px 0;">${escapeHTML(v.dateNaissance)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0;color:#888;">Type de pièce</td><td style="padding:4px 0;">${escapeHTML(v.typePiece)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0;color:#888;">Numéro de pièce</td><td style="padding:4px 0;">${escapeHTML(v.numeroPiece)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0;color:#888;">Adresse</td><td style="padding:4px 0;">${escapeHTML(v.adresseResidence)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0;color:#888;">Téléphone</td><td style="padding:4px 0;">${escapeHTML(v._tel)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0;color:#888;">Email</td><td style="padding:4px 0;">${escapeHTML(v._email)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0;color:#888;">Soumis le</td><td style="padding:4px 0;">${escapeHTML(formaterDate(v.dateCreation))}</td></tr>
      </table>
      ${biens.length ? `
        <h3 style="font-size:13px;margin:14px 0 6px;">🏠 Biens publiés sur MALAGA (${biens.length})</h3>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          ${biens.map(b => `
            <tr>
              <td style="padding:3px 8px 3px 0;font-family:'Courier New',monospace;color:#0A7A45;font-weight:700;">${window.MALAGA_ID?.numeroAnnonce(b.id) || ''}</td>
              <td style="padding:3px 0;">${escapeHTML(String(texte(b, 'titre', 'title')).substring(0, 40))}</td>
            </tr>
          `).join('')}
        </table>
      ` : ''}
      ${alertes.length ? `
        <h3 style="font-size:13px;margin:14px 0 6px;color:#EF4444;">🚩 Alertes (${alertes.length})</h3>
        <ul style="font-size:12.5px;padding-left:18px;margin:0;">
          ${alertes.map(a => `<li>${escapeHTML(LABEL_TYPE_ALERTE[a.type] || a.type)} — ${escapeHTML(a.details)}</li>`).join('')}
        </ul>
      ` : ''}
    </div>
  `;
}

/* Dessine les QR codes des fiches actuellement affichées (fiche unique ou
   impression groupée), et ATTEND que ce soit fait (retourne une Promise) —
   important pour l'impression groupée : sans ce await, le tout premier clic
   déclencherait window.print() avant que la librairie QR (chargée à la
   demande) ait eu le temps de dessiner quoi que ce soit, laissant les QR
   vides sur cette première impression. Best-effort malgré tout : si la lib
   échoue, la fiche reste simplement sans QR plutôt que de bloquer l'impression. */
async function dessinerQRCodesFiches(conteneur) {
  const canvases = [...conteneur.querySelectorAll('[data-fiche-qr]')];
  await Promise.all(canvases.map((canvas) => {
    const texte = canvas.dataset.ficheQr;
    if (!texte || !window.MALAGA_ID?.dessinerQRCode) return Promise.resolve();
    return window.MALAGA_ID.dessinerQRCode(canvas, texte, 90)
      .catch((err) => console.error("Dessin du QR (fiche admin) impossible :", err));
  }));
}

function ouvrirFicheVerif(uid) {
  const contenu = document.getElementById('ficheVerifContenu');
  contenu.innerHTML = ficheVerifHTML(uid);
  dessinerQRCodesFiches(contenu);
  const modal = document.getElementById('modalFicheVerif');
  modal.classList.remove('hidden');
  modal.classList.add('impression-active');
}
function fermerFicheVerif() {
  const modal = document.getElementById('modalFicheVerif');
  modal.classList.add('hidden');
  modal.classList.remove('impression-active');
}

async function imprimerSelectionVerif() {
  if (selectionVerif.size === 0) { toast('⚠️ Sélectionnez au moins un membre'); return; }
  const zone = document.getElementById('zoneImpressionGroupee');
  zone.innerHTML = Array.from(selectionVerif).map(uid => ficheVerifHTML(uid)).join('');
  await dessinerQRCodesFiches(zone);
  zone.classList.add('impression-active');
  window.print();
  setTimeout(() => zone.classList.remove('impression-active'), 500);
}

/* ══════════════════════════════════════════════════════════
   ALERTES ANTI-FRAUDE (brutes, avant tri par dossier)
══════════════════════════════════════════════════════════ */
function loadAlertesFraude() {
  const tbody = document.getElementById('alertesFraudeBody');
  if (!tbody) return;
  if (alertesFraudeData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Aucune alerte</td></tr>';
    return;
  }
  tbody.innerHTML = alertesFraudeData.map(a => `
    <tr>
      <td>${escapeHTML(formaterDate(a.dateCreation))}</td>
      <td>${escapeHTML(LABEL_TYPE_ALERTE[a.type] || a.type)}</td>
      <td>${escapeHTML(a.nom)}</td>
      <td>${escapeHTML(a.details)}</td>
      <td>${a.traite ? '✅' : '⏳'}</td>
      <td>
        <button onclick="ouvrirFicheVerif('${idSur(a.uid)}')" style="padding:4px 8px;background:#3B82F6;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;margin-right:4px;">👁️ Fiche</button>
        ${!a.traite ? `<button onclick="marquerAlerteTraitee('${idSur(a.id)}')" style="padding:4px 8px;background:#22C55E;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;">✅ Traiter</button>` : ''}
      </td>
    </tr>
  `).join('');
}

function marquerAlerteTraitee(id) {
  window.dbAdmin.collection('alertesFraude').doc(id).update({ traite: true })
    .then(() => toast('✅ Alerte marquée comme traitée'))
    .catch((err) => { console.error(err); toast('❌ Erreur'); });
}

window.filtrerVerif = filtrerVerif;
window.filtrerVerifParStatut = filtrerVerifParStatut;
window.marquerStatutVerif = marquerStatutVerif;
window.toggleSelectionVerif = toggleSelectionVerif;
window.toggleToutSelectionVerif = toggleToutSelectionVerif;
window.ouvrirFicheVerif = ouvrirFicheVerif;
window.fermerFicheVerif = fermerFicheVerif;
window.imprimerSelectionVerif = imprimerSelectionVerif;
window.marquerAlerteTraitee = marquerAlerteTraitee;

/* ══════════════════════════════════════════════════════════
   SIGNALEMENTS (temps réel Firestore)
══════════════════════════════════════════════════════════ */
function loadSignalements() {
  const tbody = document.getElementById('signalementsBody');
  if (signalementsData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Aucun signalement</td></tr>';
    return;
  }
  tbody.innerHTML = filtrerSignalements(tbody).map(s => `
    <tr>
      <td style="font-size:12px;">${escapeHTML(formaterDate(champ(s, 'dateCreation', 'date')))}</td>
      <td style="font-weight:600;">${escapeHTML(texte(s, 'type'))}</td>
      <td>${escapeHTML(texte(s, 'annonceTitre', 'annonce'))}</td>
      <td>${escapeHTML(texte(s, 'signalePar'))}</td>
      <td style="font-size:12px;">${escapeHTML(texte(s, 'desc', 'description'))}</td>
      <td>
        ${actionsSignalement(s)}
      </td>
    </tr>
  `).join('');
}

function actionsSignalement(s) {
  const noms = { loue: '🔴 Confirmé loué', disponible: '🟢 Disponible', rejete: '✖ Rejeté', fonde: '⚠️ Fondé' };
  if (s.traite) return (noms[s.decision] || '✓ Traité') + (s.decisionDate?.toDate ? '<br><small>le ' + s.decisionDate.toDate().toLocaleDateString('fr-FR') + ' (admin)</small>' : '');
  const id = idSur(s.id);
  const b = (action, texte, fond) => `<button onclick="${action}" style="display:block;width:100%;margin-bottom:4px;padding:5px 8px;background:${fond};color:#fff;border:none;border-radius:5px;font-size:11px;">${texte}</button>`;
  if (!s.annonceId) return b(`marquerTraite('${id}')`, 'Traiter', '#009E60');
  if (s.type !== 'Bien déjà loué') return '⏳ À vérifier' +
    b(`deciderSignalement('${id}','fonde')`, 'Fondé', '#d93025') +
    b(`deciderSignalement('${id}','rejete')`, 'Rejeté', '#6B7280');
  return '⏳ À vérifier' +
    b(`contacterProprietaireSignalement('${id}')`, '💬 Demander au propriétaire', '#3A75C4') +
    b(`deciderSignalement('${id}','loue')`, 'Confirmé loué', '#d93025') +
    b(`deciderSignalement('${id}','disponible')`, 'Disponible', '#009E60') +
    b(`deciderSignalement('${id}','rejete')`, 'Rejeté', '#6B7280');
}

async function deciderSignalement(id, decision) {
  const s = signalementsData.find(x => idSur(x.id) === id);
  if (!s) return;
  if (decision === 'loue' && !confirm('Marquer cette annonce comme déjà louée ?')) return;
  try {
    if (decision === 'loue') await window.dbAdmin.collection('annonces').doc(s.annonceId).update({ statut: 'occupe' });
    await window.dbAdmin.collection('signalements').doc(s.id).update({
      traite: true, decision: decision, decisionDate: new Date(), decisionPar: 'admin'
    });
    toast('✅ Décision enregistrée');
  } catch (err) { console.error(err); toast('❌ Erreur'); }
}

async function contacterProprietaireSignalement(id) {
  const s = signalementsData.find(x => idSur(x.id) === id);
  if (!s) return;
  const fenetre = window.open('about:blank', '_blank');
  try {
    const doc = await window.dbAdmin.collection('annonces').doc(s.annonceId).get();
    const a = doc.data() || {};
    let n = String(a.whatsapp || a.proprietaireTel || a.tel || '').replace(/\D/g, '');
    if (n.length === 9 && n.startsWith('0')) n = '241' + n.slice(1);
    else if (n.length === 8) n = '241' + n;
    if (!n) { if (fenetre) fenetre.close(); toast('❌ Aucun numéro sur cette annonce'); return; }
    const url = 'https://wa.me/' + n + '?text=' + encodeURIComponent('Bonjour, votre annonce « ' + (a.titre || '') + ' » sur MALAGA a été signalée comme déjà louée. Est-elle toujours disponible ?');
    if (fenetre) fenetre.location = url; else location.href = url;
  } catch (err) { console.error(err); if (fenetre) fenetre.close(); toast('❌ Erreur'); }
}

function filtrerSignalements(tbody) {
  let barre = document.getElementById('filtresSignalements');
  if (!barre) {
    barre = document.createElement('div');
    barre.id = 'filtresSignalements';
    barre.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin:8px 0';
    barre.innerHTML = '<select id="fsStatut"><option value="">Tous les statuts</option><option value="ouvert">À vérifier</option><option value="traite">Traités</option></select>' +
      '<select id="fsMotif"><option value="">Tous les motifs</option>' + ['Fausse annonce', 'Numéro frauduleux', 'Bien déjà loué', 'Photos trompeuses', 'Faux propriétaire', 'Prix suspect', 'Contenu inapproprié', 'Autre'].map(x => '<option>' + x + '</option>').join('') + '</select>' +
      '<select id="fsDate"><option value="">Toutes les dates</option><option value="7">7 derniers jours</option><option value="30">30 derniers jours</option></select><span id="fsTotal"></span>';
    const table = tbody.closest('table');
    table.parentNode.insertBefore(barre, table);
    barre.addEventListener('change', loadSignalements);
  }
  const statut = document.getElementById('fsStatut').value;
  const motif = document.getElementById('fsMotif').value;
  const jours = Number(document.getElementById('fsDate').value);
  const liste = signalementsData.filter(s =>
    (!statut || (statut === 'traite') === !!s.traite) &&
    (!motif || s.type === motif) &&
    (!jours || (s.dateCreation?.toMillis?.() || 0) > Date.now() - jours * 86400000));
  document.getElementById('fsTotal').textContent = liste.length + ' signalement(s)';
  return liste;
}

function marquerTraite(id) {
  window.dbAdmin.collection('signalements').doc(id).update({ traite: true })
    .then(() => toast('✅ Signalement marqué comme traité'))
    .catch((err) => { console.error(err); toast('❌ Erreur'); });
}

/* ══════════════════════════════════════════════════════════
   MESSAGES (temps réel Firestore)
══════════════════════════════════════════════════════════ */
function loadMessages() {
  const tbody = document.getElementById('messagesBody');
  if (messagesData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Aucun message</td></tr>';
    return;
  }
  tbody.innerHTML = messagesData.map(m => {
    const msg = texte(m, 'msg', 'message');
    return `
      <tr style="${m.lu ? '' : 'font-weight:600;'}">
        <td style="font-size:12px;">${escapeHTML(formaterDate(champ(m, 'dateCreation', 'date')))}</td>
        <td>${escapeHTML(texte(m, 'nom'))}</td>
        <td>${escapeHTML(texte(m, 'tel'))}</td>
        <td>${escapeHTML(texte(m, 'sujet'))}</td>
        <td style="font-size:12px;max-width:200px;">${escapeHTML(String(msg).substring(0, 50) + (msg.length > 50 ? '...' : ''))}</td>
        <td><button onclick="lireMessage('${idSur(m.id)}')" style="padding:4px 8px;background:#3A75C4;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;">Lire</button></td>
      </tr>
    `;
  }).join('');
}

function lireMessage(id) {
  const m = messagesData.find(x => x.id === id);
  if (!m) return;
  alert(`De : ${texte(m, 'nom')} (${texte(m, 'tel')})\nSujet : ${texte(m, 'sujet')}\n\n${texte(m, 'msg', 'message')}`);
  if (!m.lu) window.dbAdmin.collection('messages').doc(id).update({ lu: true }).catch(() => {});
}

/* ══════════════════════════════════════════════════════════
   STATISTIQUES
══════════════════════════════════════════════════════════ */
function loadStats() {
  alert('📊 Statistiques:\n- Total annonces: ' + annoncesData.length + '\n- Total utilisateurs: ' + usersData.length + '\n- Signalements non traités: ' + signalementsData.filter(s => !s.traite).length);
}

/* ══════════════════════════════════════════════════════════
   PUBLICATION ANNONCE — écrit réellement dans Firestore
══════════════════════════════════════════════════════════ */
// Types "à vivre" : seuls ceux-ci ont des chambres / salles de bain à renseigner.
const TYPES_RESIDENTIELS_ADMIN = ['Maison', 'Appartement', 'Studio', 'Villa', 'Chambre', 'Résidence meublée'];
// Types d'hébergement hôtelier (hôtels/motels/résidences/auberges importés OSM ou
// publiés par un compte "hotel") : seuls ceux-ci affichent le champ Standing/étoiles.
const TYPES_HEBERGEMENT_ADMIN = ["Résidence meublée", "Chambre d'hôtel", "Chambre de motel", "Chambre d'auberge", "Studio meublé (résidence)", "F2 meublé (résidence)", "F3 meublé (résidence)", "F4 meublé (résidence)"];
function adapterPubFormulaireAuType() {
  const residentiel = TYPES_RESIDENTIELS_ADMIN.includes(document.getElementById('pubType').value);
  const gChambres = document.getElementById('pubGroupeChambres');
  const gSdb = document.getElementById('pubGroupeSdb');
  if (gChambres) gChambres.style.display = residentiel ? '' : 'none';
  if (gSdb) gSdb.style.display = residentiel ? '' : 'none';
  const gRes = document.getElementById('pubGroupeResidence');
  if (gRes) gRes.style.display = document.getElementById('pubType').value === 'Résidence meublée' ? '' : 'none';
  if (!residentiel) {
    if (document.getElementById('pubChambres')) document.getElementById('pubChambres').value = '';
    if (document.getElementById('pubSdb')) document.getElementById('pubSdb').value = '';
  }
}
window.adapterPubFormulaireAuType = adapterPubFormulaireAuType;

async function ajouterSansDoublon(a) {
  const { verifier } = await import('./doublons.js?v=1798865752');
  const res = await verifier({ ...a, liens: [a.lienFacebook] });
  if (res.annuler) throw new Error('Publication annulée (doublon)');
  return window.dbAdmin.collection('annonces').add({ ...a, titre: res.titre });
}

function publierAnnonce() {
  if (window.fbPhotosEnCours) { alert('⏳ Des photos sont encore en cours d\'envoi, patientez quelques secondes.'); return; }
  const titre = document.getElementById('pubTitre').value.trim();
  const type = document.getElementById('pubType').value;
  const commune = document.getElementById('pubVille').value;
  const quartier = document.getElementById('pubQuartier').value.trim();
  const arrondissement = document.getElementById('pubArrondissement').value.trim();
  const prix = document.getElementById('pubPrix').value;
  const tel = document.getElementById('pubTel').value.trim();
  const lat = parseFloat(document.getElementById('pubLat').value);
  const lng = parseFloat(document.getElementById('pubLng').value);

  if (!titre || !type || !commune || !quartier || !prix || !tel) {
    alert('⚠️ Remplissez tous les champs obligatoires (*)');
    return;
  }
  if (isNaN(lat) || isNaN(lng)) {
    alert('📍 Placez la position exacte du bien sur la carte : chaque annonce doit être géolocalisée.');
    return;
  }

  if (!window.dbAdmin) { toast('❌ Firebase non initialisé'); return; }

  const equipements = Array.from(document.querySelectorAll('#tagsPicker input:checked')).map(el => el.value);
  const btn = document.getElementById('pubBtnText');
  btn.textContent = '⏳ Publication...';

  const residentiel = TYPES_RESIDENTIELS_ADMIN.includes(type);
  const nouvelleAnnonce = {
    titre, type, commune, quartier, arrondissement,
    ...(type === 'Résidence meublée' ? {
      modele: document.getElementById('pubResModele').value,
      uniteTarif: document.getElementById('pubResUnite').value,
      caution: parseInt(document.getElementById('pubResCaution').value) || null,
      dureeMin: parseInt(document.getElementById('pubResDureeMin').value) || null
    } : {}),
    prix: parseInt(prix) || 0,
    surface: parseInt(document.getElementById('pubSurface').value) || 0,
    chambres: residentiel ? (parseInt(document.getElementById('pubChambres').value) || 0) : 0,
    sdb: residentiel ? (parseInt(document.getElementById('pubSdb').value) || 0) : 0,
    numeroBien: document.getElementById('pubNumeroBien').value.trim(),
    etage: document.getElementById('pubEtage').value,
    vue: document.getElementById('pubVue').value,
    description: document.getElementById('pubDesc').value.trim(),
    equipements,
    statut: document.getElementById('pubStatut').value || 'disponible',
    proprietaireNom: document.getElementById('pubProprioNom').value.trim() || 'Admin',
    proprietaireTel: tel,
    proprietaireEmail: document.getElementById('pubProprioEmail').value.trim() || null,
    whatsapp: tel,
    lat, lng,
    photos: (typeof window.fbPhotosCourantes === 'function' ? window.fbPhotosCourantes() : []),
    lienFacebook: (typeof window.fbLienCourant === 'function' ? window.fbLienCourant() : null),
    vues: 0,
    dateCreation: firebase.firestore.FieldValue.serverTimestamp()
  };

  ajouterSansDoublon(nouvelleAnnonce)
    .then(() => {
      toast('✅ Annonce publiée avec succès !');
      resetForm();
      showPage('annonces');
    })
    .catch((err) => {
      console.error(err);
      toast('❌ Erreur lors de la publication');
    })
    .finally(() => { btn.textContent = '📤 Publier l\'annonce'; });
}

function resetForm() {
  document.getElementById('pubTitre').value = '';
  document.getElementById('pubType').value = '';
  document.getElementById('pubVille').value = '';
  document.getElementById('pubQuartier').value = '';
  document.getElementById('pubArrondissement').value = '';
  document.getElementById('pubPrix').value = '';
  document.getElementById('pubTel').value = '';
  document.getElementById('pubDesc').value = '';
  document.getElementById('pubSurface').value = '';
  document.getElementById('pubChambres').value = '';
  document.getElementById('pubSdb').value = '';
  document.getElementById('pubResCaution').value = '';
  document.getElementById('pubResDureeMin').value = '';
  adapterPubFormulaireAuType();
  document.getElementById('pubProprioNom').value = '';
  document.getElementById('pubProprioEmail').value = '';
  document.getElementById('pubLat').value = '';
  document.getElementById('pubLng').value = '';
  document.getElementById('pubNumeroBien').value = '';
  document.getElementById('pubEtage').value = 'Non précisé';
  document.getElementById('pubVue').value = 'Non précisé';
  if (pubMarqueur && pubMiniMap) { pubMiniMap.removeLayer(pubMarqueur); pubMarqueur = null; }
  document.querySelectorAll('#tagsPicker input:checked').forEach(el => el.checked = false);
  if (typeof window.fbResetAnnonce === 'function') window.fbResetAnnonce();
}

function genererTitreIA() {
  alert('✨ Génération IA activée\n(Nécessite une API, configurez votre clé dans ia-helper.js)');
}

/* ══════════════════════════════════════════════════════════
   UTILITAIRES UI
══════════════════════════════════════════════════════════ */
function initTheme() {
  document.documentElement.setAttribute('data-theme', theme);
  const icone = document.getElementById('btnThemeAdminIcon');
  if (icone) icone.textContent = theme === 'dark' ? '☀️' : '🌙';
}

function toggleTheme() {
  theme = theme === 'light' ? 'dark' : 'light';
  localStorage.setItem('malaga_admin_theme', theme);
  location.reload();
}

function initTopbarDate() {
  const d = new Date();
  const options = { weekday: 'long', day: 'numeric', month: 'long' };
  document.getElementById('topbarDate').textContent = d.toLocaleDateString('fr-FR', options);
}

/* ══════════════════════════════════════════════════════════
   PARAMÈTRES DU SITE — appliqués en direct sur le site public
   (voir appliquerParametresSite() dans app.js). Document unique
   Firestore parametres/site, lecture publique / écriture admin.
══════════════════════════════════════════════════════════ */
const PARAMS_SITE_DEFAUT = {
  couleurPrincipale: '#009E60',
  couleurAccent: '#FCD116',
  couleurSecondaire: '#3A75C4',
  heroTitre: '',
  heroDescription: '',
  contactWhatsapp: '',
  contactTelephone: '',
  contactEmail: '',
  contactFacebook: '',
  contactInstagram: '',
  typesBienExtra: [],
  typesBienMasques: [],
  equipementsExtra: [],
  equipementsMasques: [],
  // Interrupteur général du module 🔑 Propriétaires — désactivé par défaut :
  // affichage gratuit et permanent tant qu'il n'est pas coché depuis
  // ⚙️ Paramètres du site → 🔑 Abonnements propriétaires.
  proprietairesAbonnementsActifs: false
};
let parametresSiteCourants = { ...PARAMS_SITE_DEFAUT };

function assombrirCouleur(hex, pourcentage) {
  const n = parseInt((hex || '').replace('#', ''), 16);
  if (isNaN(n)) return hex;
  const r = Math.max(0, Math.round(((n >> 16) & 255) * (1 - pourcentage)));
  const g = Math.max(0, Math.round(((n >> 8) & 255) * (1 - pourcentage)));
  const b = Math.max(0, Math.round((n & 255) * (1 - pourcentage)));
  return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
}

// Applique les mêmes couleurs choisies pour le site public aux variables de
// admin.css (--green/--yellow/--blue...), pour que l'admin reste cohérent
// visuellement avec le site public qu'il pilote. N'affecte pas les couleurs
// fixes des 4 cartes de la page Paramètres (repères volontairement stables).
function appliquerCouleursAdmin(p) {
  const vert = p.couleurPrincipale || '#009E60';
  const jaune = p.couleurAccent || '#FCD116';
  const bleu = p.couleurSecondaire || '#3A75C4';
  const racine = document.documentElement.style;
  racine.setProperty('--green', vert);
  racine.setProperty('--green-d', assombrirCouleur(vert, 0.2));
  // --green-dark alimente le dégradé (sombre → normal) de l'en-tête du menu
  // latéral admin — sans ce recalcul, il resterait fixé sur l'ancien vert
  // même si l'admin choisit une tout autre couleur principale.
  racine.setProperty('--green-dark', assombrirCouleur(vert, 0.55));
  racine.setProperty('--yellow', jaune);
  racine.setProperty('--yellow-d', assombrirCouleur(jaune, 0.15));
  racine.setProperty('--blue', bleu);
  racine.setProperty('--blue-d', assombrirCouleur(bleu, 0.2));
}

function majApercuTheme() {
  const p = document.getElementById('paramCouleurPrincipale').value;
  const a = document.getElementById('paramCouleurAccent').value;
  const b = document.getElementById('paramCouleurSecondaire').value;
  document.getElementById('paramApercuHeader').style.background = p;
  document.getElementById('paramApercuBtnVert').style.background = p;
  document.getElementById('paramApercuBtnJaune').style.background = a;
  document.getElementById('paramApercuBtnBleu').style.background = b;
}

function reinitialiserCouleursSite() {
  document.getElementById('paramCouleurPrincipale').value = PARAMS_SITE_DEFAUT.couleurPrincipale;
  document.getElementById('paramCouleurAccent').value = PARAMS_SITE_DEFAUT.couleurAccent;
  document.getElementById('paramCouleurSecondaire').value = PARAMS_SITE_DEFAUT.couleurSecondaire;
  majApercuTheme();
}
window.reinitialiserCouleursSite = reinitialiserCouleursSite;

function rendreListeCategorieParam(conteneurId, standards, extra, masques) {
  const conteneur = document.getElementById(conteneurId);
  const chips = [];
  standards.forEach(nom => {
    const masque = masques.includes(nom);
    chips.push(`
      <label style="display:flex;align-items:center;gap:5px;font-size:12.5px;background:${masque ? '#FEF2F2' : '#F0FDF4'};padding:6px 10px;border-radius:8px;cursor:pointer;border:1px solid ${masque ? '#FCA5A5' : '#86EFAC'};">
        <input type="checkbox" data-nom="${escapeHTML(nom)}" data-standard="1" ${masque ? '' : 'checked'} onchange="majApercuListeCategorie(this)"> ${escapeHTML(nom)}
      </label>
    `);
  });
  extra.forEach(nom => {
    chips.push(`
      <label style="display:flex;align-items:center;gap:5px;font-size:12.5px;background:#EFF6FF;padding:6px 10px;border-radius:8px;border:1px solid #93C5FD;">
        ✨ ${escapeHTML(nom)}
        <button type="button" onclick="this.closest('label').remove()" style="border:none;background:none;color:#EF4444;cursor:pointer;font-weight:700;font-size:13px;line-height:1;" title="Retirer">✕</button>
      </label>
    `);
  });
  conteneur.innerHTML = chips.join('') || '<span style="font-size:12px;color:#9CA3AF;">Aucune valeur.</span>';
}

function majApercuListeCategorie(checkbox) {
  // Aucune donnée à charger : on ajuste juste la couleur du chip pour
  // refléter immédiatement l'état masqué/visible au clic, sans re-render.
  checkbox.closest('label').style.background = checkbox.checked ? '#F0FDF4' : '#FEF2F2';
  checkbox.closest('label').style.borderColor = checkbox.checked ? '#86EFAC' : '#FCA5A5';
}
window.majApercuListeCategorie = majApercuListeCategorie;

function ajouterTypeBienPersonnalise() {
  const input = document.getElementById('paramNouveauTypeBien');
  const nom = input.value.trim();
  if (!nom) return;
  const conteneur = document.getElementById('paramListeTypesBien');
  conteneur.insertAdjacentHTML('beforeend', `
    <label style="display:flex;align-items:center;gap:5px;font-size:12.5px;background:#EFF6FF;padding:6px 10px;border-radius:8px;border:1px solid #93C5FD;">
      ✨ ${escapeHTML(nom)}
      <button type="button" onclick="this.closest('label').remove()" style="border:none;background:none;color:#EF4444;cursor:pointer;font-weight:700;font-size:13px;line-height:1;" title="Retirer">✕</button>
    </label>
  `);
  input.value = '';
}
window.ajouterTypeBienPersonnalise = ajouterTypeBienPersonnalise;

function ajouterEquipementPersonnalise() {
  const input = document.getElementById('paramNouvelEquipement');
  const nom = input.value.trim();
  if (!nom) return;
  const conteneur = document.getElementById('paramListeEquipements');
  conteneur.insertAdjacentHTML('beforeend', `
    <label style="display:flex;align-items:center;gap:5px;font-size:12.5px;background:#EFF6FF;padding:6px 10px;border-radius:8px;border:1px solid #93C5FD;">
      ✨ ${escapeHTML(nom)}
      <button type="button" onclick="this.closest('label').remove()" style="border:none;background:none;color:#EF4444;cursor:pointer;font-weight:700;font-size:13px;line-height:1;" title="Retirer">✕</button>
    </label>
  `);
  input.value = '';
}
window.ajouterEquipementPersonnalise = ajouterEquipementPersonnalise;

async function chargerParametresSite() {
  if (!window.dbAdmin) { toast('❌ Firebase non initialisé'); return; }
  try {
    const snap = await window.dbAdmin.collection('parametres').doc('site').get();
    parametresSiteCourants = { ...PARAMS_SITE_DEFAUT, ...(snap.exists ? snap.data() : {}) };
  } catch (err) {
    console.error('Erreur chargement paramètres site :', err);
    toast('❌ Impossible de charger les paramètres actuels');
    parametresSiteCourants = { ...PARAMS_SITE_DEFAUT };
  }

  const p = parametresSiteCourants;
  appliquerCouleursAdmin(p);
  document.getElementById('paramCouleurPrincipale').value = p.couleurPrincipale;
  document.getElementById('paramCouleurAccent').value = p.couleurAccent;
  document.getElementById('paramCouleurSecondaire').value = p.couleurSecondaire;
  majApercuTheme();
  ['paramCouleurPrincipale', 'paramCouleurAccent', 'paramCouleurSecondaire'].forEach(id =>
    document.getElementById(id).oninput = majApercuTheme
  );

  document.getElementById('paramHeroTitre').value = p.heroTitre || '';
  document.getElementById('paramHeroDescription').value = p.heroDescription || '';
  document.getElementById('paramContactWhatsapp').value = p.contactWhatsapp || '';
  document.getElementById('paramContactTelephone').value = p.contactTelephone || '';
  document.getElementById('paramContactEmail').value = p.contactEmail || '';
  document.getElementById('paramContactFacebook').value = p.contactFacebook || '';
  document.getElementById('paramContactInstagram').value = p.contactInstagram || '';
  document.getElementById('paramAbonnementsProprioActifs').checked = !!p.proprietairesAbonnementsActifs;

  const ref = window.MALAGA_REF || {};
  rendreListeCategorieParam('paramListeTypesBien', ref.TYPES_BIEN || [], p.typesBienExtra || [], p.typesBienMasques || []);
  rendreListeCategorieParam('paramListeEquipements', ref.EQUIPEMENTS || [], p.equipementsExtra || [], p.equipementsMasques || []);
}
window.chargerParametresSite = chargerParametresSite;

function lireListeCategorieParam(conteneurId) {
  const conteneur = document.getElementById(conteneurId);
  const standardsMasques = [];
  const extra = [];
  conteneur.querySelectorAll('label').forEach(label => {
    const checkbox = label.querySelector('input[type="checkbox"]');
    if (checkbox) {
      if (!checkbox.checked) standardsMasques.push(checkbox.dataset.nom);
    } else {
      // Un chip "✨ ..." personnalisé : le nom est le texte du label sans le
      // "✨ " initial ni le bouton ✕ à la fin.
      const nom = label.textContent.replace('✨', '').replace('✕', '').trim();
      if (nom) extra.push(nom);
    }
  });
  return { standardsMasques, extra };
}

async function enregistrerParametresSite() {
  if (!window.dbAdmin) { toast('❌ Firebase non initialisé'); return; }
  const typesBien = lireListeCategorieParam('paramListeTypesBien');
  const equipements = lireListeCategorieParam('paramListeEquipements');

  const donnees = {
    couleurPrincipale: document.getElementById('paramCouleurPrincipale').value,
    couleurAccent: document.getElementById('paramCouleurAccent').value,
    couleurSecondaire: document.getElementById('paramCouleurSecondaire').value,
    heroTitre: document.getElementById('paramHeroTitre').value.trim(),
    heroDescription: document.getElementById('paramHeroDescription').value.trim(),
    contactWhatsapp: document.getElementById('paramContactWhatsapp').value.trim(),
    contactTelephone: document.getElementById('paramContactTelephone').value.trim(),
    contactEmail: document.getElementById('paramContactEmail').value.trim(),
    contactFacebook: document.getElementById('paramContactFacebook').value.trim(),
    contactInstagram: document.getElementById('paramContactInstagram').value.trim(),
    typesBienExtra: typesBien.extra,
    typesBienMasques: typesBien.standardsMasques,
    equipementsExtra: equipements.extra,
    equipementsMasques: equipements.standardsMasques,
    proprietairesAbonnementsActifs: document.getElementById('paramAbonnementsProprioActifs').checked,
    dateModification: firebase.firestore.FieldValue.serverTimestamp()
  };

  try {
    await window.dbAdmin.collection('parametres').doc('site').set(donnees, { merge: true });
    parametresSiteCourants = { ...parametresSiteCourants, ...donnees };
    appliquerCouleursAdmin(parametresSiteCourants);
    toast('✅ Paramètres enregistrés — visibles sur le site public en direct.');
  } catch (err) {
    console.error('Erreur enregistrement paramètres site :', err);
    toast('❌ Échec de l\'enregistrement : ' + (err.message || err));
  }
}
window.enregistrerParametresSite = enregistrerParametresSite;

// Applique la teinte déjà choisie dès l'ouverture de l'admin (avant même
// d'aller sur la page Paramètres) — best-effort : window.dbAdmin peut ne pas
// être encore prêt selon l'ordre de chargement, dans ce cas on abandonne
// silencieusement (chargerParametresSite() réappliquera de toute façon dès
// l'ouverture de la page Paramètres).
function preChargerCouleursAdmin() {
  if (!window.dbAdmin) return;
  window.dbAdmin.collection('parametres').doc('site').get()
    .then(snap => { if (snap.exists) appliquerCouleursAdmin({ ...PARAMS_SITE_DEFAUT, ...snap.data() }); })
    .catch(() => {});
}

function initSidebar() {
  const burger = document.getElementById('burgerAdmin');
  const sidebar = document.getElementById('sidebar');
  const close = document.getElementById('sidebarClose');

  if (burger) burger.onclick = () => sidebar.style.transform = 'translateX(0)';
  if (close) close.onclick = () => sidebar.style.transform = 'translateX(-100%)';
}

function fermerModal() {
  document.getElementById('modalConfirm').classList.add('hidden');
}

function toast(msg) {
  const el = document.getElementById('toast');
  if (el) {
    el.textContent = msg;
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 3000);
  }
}




/* ══════════ HISTORIQUE DES CONNEXIONS (depuis "visites") ══════════ */
function escConn(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
async function loadConnexions(force){
  var body=document.getElementById('connexionsBody'); if(!body||!window.dbAdmin) return;
  body.innerHTML='<tr><td colspan="6">Chargement…</td></tr>';
  try{
    var c=window._connCache;
    if(!c || force===true || Date.now()-c.t>600000){
      c=window._connCache={t:Date.now(), res:await Promise.all([
        window.dbAdmin.collection('visites').orderBy('dateCreation','desc').limit(1000).get(),
        window.dbAdmin.collection('users').get()
      ])};
    }
    var res=c.res;
    var noms={};
    res[1].forEach(function(d){var u=d.data();
      noms[d.id]=u.nom||u.displayName||u.pseudo||[u.prenom,u.nomFamille].filter(Boolean).join(' ')||u.email||'Membre';});
    var sess={};
    var eng={};
    res[0].forEach(function(d){var v=d.data(); if(v.type==='engagement'&&v.dateCreation){ try{ var j=JSON.parse(v.titre||'{}'); var ke=(v.session||d.id)+'|'+v.dateCreation.toDate().toLocaleDateString('fr-CA'); var e=eng[ke]||(eng[ke]={sec:0,pages:{},src:''}); e.sec+=j.d||0; e.pages[v.cible||'?']=1; if(j.r&&!e.src) e.src=j.r+(j.c?' · '+j.c:''); }catch(x){} return; }
      if(v.type!=='page'||!v.dateCreation) return;
      var t=v.dateCreation.toDate(); var jour=t.toLocaleDateString('fr-CA');
      var k=(v.session||d.id)+'|'+jour; var s=sess[k];
      if(!s){sess[k]={k:k,t:t,jour:jour,uid:v.uid||null,ville:v.ville,pays:v.pays,region:v.region,appareil:v.appareil||''};}
      else{ if(t<s.t) s.t=t; if(!s.uid&&v.uid) s.uid=v.uid; if(!s.ville&&v.ville) s.ville=v.ville; if(!s.pays&&v.pays) s.pays=v.pays; if(!s.region&&v.region) s.region=v.region; if(!s.appareil&&v.appareil) s.appareil=v.appareil; }
    });
    var liste=Object.keys(sess).map(function(k){return sess[k];}).sort(function(a,b){return a.t-b.t;});
    var cpt={};
    liste.forEach(function(s){ if(s.uid){s.nom=noms[s.uid]||'Membre';s.membre=true;}
      else{cpt[s.jour]=(cpt[s.jour]||0)+1; s.nom='Inconnu '+cpt[s.jour];} });
    liste.reverse();
    var engInfo=function(s){var e=eng[s.k]; if(!e) return ''; var h=''; if(e.src) h+='<div style="font-size:11px;opacity:.75">🚪 '+escConn(e.src)+'</div>'; if(e.sec&&window.engDureeHtml) h+=window.engDureeHtml(e); return h;};
    var html='',jourCourant='',tot=liste.length,mem=liste.filter(function(s){return s.membre;}).length;
    var parJour={}; liste.forEach(function(s){parJour[s.jour]=(parJour[s.jour]||0)+1;});
    liste.forEach(function(s){
      if(s.jour!==jourCourant){jourCourant=s.jour;
        html+='<tr><td colspan="6" style="background:#eef6f1;font-weight:800;">📅 '+escConn(s.t.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}))+' — '+parJour[s.jour]+' connexion(s)</td></tr>';}
      html+='<tr><td>'+escConn(s.t.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}))+'</td><td'+(s.membre?' data-uid="'+escConn(s.uid)+'" style="color:#0A7A45;text-decoration:underline;cursor:pointer"':'')+'>'+(s.membre?'👤 ':'❔ ')+escConn(s.nom)+'</td><td>'+escConn(s.pays||'—')+'</td><td>'+escConn(s.region||'—')+'</td><td>'+escConn(s.ville||'—')+'</td><td>'+escConn(s.appareil||'—')+engInfo(s)+'</td></tr>';
    });
    body.innerHTML=html||'<tr><td colspan="6">Aucune connexion enregistrée.</td></tr>';
    var r=document.getElementById('connexionsResume'); if(r) r.textContent=tot+' connexions · '+mem+' membres · '+(tot-mem)+' inconnus';
  }catch(e){console.error(e); body.innerHTML='<tr><td colspan="6">Erreur de chargement : '+escConn(e.message)+'</td></tr>';}
}


/* ══════════════════════════════════════════════════════════
   NOUVELLES CONNEXIONS dans la cloche 🔔 admin
   Compte les sessions apparues depuis la dernière ouverture de l'onglet
   « Connexions » (repère mémorisé dans localStorage). Temps réel.
══════════════════════════════════════════════════════════ */
var connSessions = [], connNouvelles = [], connEcouteOK = false;

function connVuTs() {
  try { var v = localStorage.getItem('malaga_conn_vu'); if (v) return +v; } catch (e) {}
  var d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime();
}
function connMarquerVu() {
  try { localStorage.setItem('malaga_conn_vu', String(Date.now())); } catch (e) {}
  connRecalc();
}
function connNomMembre(uid) {
  try {
    var u = (typeof usersData !== 'undefined' ? usersData : []).find(function (x) { return x.id === uid || x.uid === uid; });
    if (u) return u.nom || u.displayName || u.pseudo || [u.prenom, u.nomFamille].filter(Boolean).join(' ') || u.email || 'Membre';
  } catch (e) {}
  return 'Membre';
}
function connRecalc() {
  var vu = connVuTs(), cpt = {};
  var asc = connSessions.slice().sort(function (a, b) { return a.t - b.t; });
  asc.forEach(function (s) {
    if (s.uid) { s.nom = connNomMembre(s.uid); s.membre = true; }
    else { cpt[s.jour] = (cpt[s.jour] || 0) + 1; s.nom = 'Inconnu ' + cpt[s.jour]; s.membre = false; }
  });
  connNouvelles = asc.filter(function (s) { return s.t.getTime() > vu; }).reverse();
  try { rendreAlertesAdmin(); } catch (e) { console.warn('cloche connexions :', e); }
}
function demarrerEcouteConnexionsNotif() {
  if (connEcouteOK || !window.dbAdmin) return;
  connEcouteOK = true;
  var depuis = new Date(Date.now() - 2 * 864e5);
  window.dbAdmin.collection('visites').where('dateCreation', '>=', depuis).orderBy('dateCreation', 'desc').limit(300).onSnapshot(function (snap) {
    var S = {};
    snap.forEach(function (d) {
      var v = d.data(); if (!v.dateCreation) return;
      if (v.type !== 'page' && v.type !== 'engagement') return;
      var t = v.dateCreation.toDate(), jour = t.toLocaleDateString('fr-CA');
      var k = (v.session || d.id) + '|' + jour;
      var s = S[k] || (S[k] = { t: null, jour: jour, uid: null, ville: '', src: '' });
      if (v.uid && !s.uid) s.uid = v.uid;
      if (v.ville && !s.ville) s.ville = v.ville;
      if (v.type === 'page') { if (!s.t || t < s.t) s.t = t; }
      else { try { var j = JSON.parse(v.titre || '{}'); if (j.r && !s.src) s.src = j.r + (j.c ? ' · ' + j.c : ''); } catch (e) {} }
    });
    connSessions = Object.keys(S).map(function (k) { return S[k]; }).filter(function (s) { return s.t; });
    connRecalc();
  }, function (err) { console.warn('écoute connexions :', err); });
  var pg = document.getElementById('page-connexions');
  if (pg && window.MutationObserver) {
    new MutationObserver(function () { if (pg.classList.contains('active')) connMarquerVu(); })
      .observe(pg, { attributes: true, attributeFilter: ['class'] });
  }
}
function connDetailsPanneau() {
  var panel = document.getElementById('alertesPanelAdmin');
  if (!panel || !connNouvelles.length) return;
  var btn = panel.querySelector('button[data-page="connexions"]'); if (!btn) return;
  var old = panel.querySelector('.alertes-conn-liste'); if (old) old.remove();
  var box = document.createElement('div');
  box.className = 'alertes-conn-liste';
  box.style.cssText = 'margin:2px 0 8px 28px;display:flex;flex-direction:column;gap:2px;max-height:220px;overflow:auto';
  function ligne(txt) {
    var b = document.createElement('button');
    b.type = 'button';
    b.style.cssText = 'text-align:left;background:none;border:0;padding:4px 6px;font-size:12px;color:inherit;cursor:pointer;border-radius:6px';
    b.textContent = txt;
    b.addEventListener('click', function (ev) { ev.stopPropagation(); panel.classList.remove('ouvert'); showPage('connexions'); });
    box.appendChild(b);
  }
  connNouvelles.slice(0, 10).forEach(function (s) {
    ligne(s.t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + ' · ' + (s.membre ? '👤 ' : '❔ ') + s.nom + (s.src ? ' · 🚪 ' + s.src : '') + (s.ville ? ' · ' + s.ville : ''));
  });
  if (connNouvelles.length > 10) ligne('+ ' + (connNouvelles.length - 10) + ' autre(s) → voir le tableau');
  btn.insertAdjacentElement('afterend', box);
}

window.rendreAlertesAdmin = rendreAlertesAdmin;

/* Cloche admin : le clic est capté avant les scripts de notifications du site public */
(function malagaCloche() {
  if (window.__malagaCloche) return; window.__malagaCloche = true;
  window.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('#btnAlertesAdmin');
    if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    try { rendreAlertesAdmin(); } catch (x) {}
    var p = document.getElementById('alertesPanelAdmin');
    if (p) p.classList.toggle('ouvert');
  }, true);
})();

/* PIÈCES D'IDENTITÉ : lien temporaire demandé au relais, réservé à l'admin. */
(function () {
  const RELAIS = 'https://malaga-push-relais.malagagabon.workers.dev';
  async function proteger(img) {
    const reference = img.getAttribute('src') || '';
    if (!reference.startsWith('https://res.cloudinary.com/enpphgwu/image/authenticated/')) return;
    img.removeAttribute('src');
    img.alt = 'Chargement de la pièce…';
    try {
      const idToken = await window.dbAdmin.app.auth().currentUser.getIdToken();
      const r = await fetch(RELAIS, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'piece', url: reference, idToken }) });
      if (!r.ok) throw new Error('code ' + r.status);
      img.onerror = () => { img.alt = 'Pièce indisponible (Cloudinary)'; };
      img.src = (await r.json()).url;
    } catch (e) {
      console.error(e);
      img.alt = 'Pièce indisponible (' + e.message + ')';
    }
  }
  new MutationObserver((changements) => {
    changements.forEach((c) => c.addedNodes.forEach((n) => {
      if (n.nodeType !== 1) return;
      if (n.tagName === 'IMG') proteger(n);
      n.querySelectorAll('img').forEach(proteger);
    }));
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
