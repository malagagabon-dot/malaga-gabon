(function () {
  'use strict';
  var admin = /admin/.test(location.pathname), nonLus = [], bouton;

  function alerter(titre, corps) {
    nonLus.unshift(titre + ' : ' + corps);
    if (!bouton) {
      bouton = document.createElement('button');
      bouton.type = 'button';
      bouton.style.cssText = 'position:fixed;left:12px;bottom:90px;z-index:9999;padding:12px 16px;border:0;border-radius:30px;background:#009E60;color:#fff;font-weight:800;';
      bouton.onclick = function () { alert(nonLus.slice(0, 15).join('\n\n')); nonLus = []; bouton.style.display = 'none'; };
      document.body.appendChild(bouton);
    }
    bouton.style.display = '';
    bouton.textContent = '📬 ' + nonLus.length;
    if (window.malagaNotif) window.malagaNotif.afficher(titre, corps, admin ? './admin.html' : './profil.html');
  }

  // Compare avec la dernière visite, pour signaler aussi ce qui a été manqué
  function suivre(cle, brancher, nom, nouveau, modifie) {
    var vus = null;
    try { vus = JSON.parse(localStorage.getItem(cle)); } catch (e) {}
    function recu(snap) {
      var premier = !vus, liste = snap.docs || [snap];
      vus = vus || {};
      liste.forEach(function (d) {
        var x = d.data();
        if (!x) return;
        var sig = [x.statut, x.statutEntreprise, x.masquee, x.titre, x.prix].join('|');
        var avant = vus[d.id];
        vus[d.id] = sig;
        if (premier || avant === sig || d.metadata.hasPendingWrites) return;
        var detail = x.titre || x.raisonSociale || x.nom || x.type || '';
        if (x.statut || x.statutEntreprise) detail += ' (' + (x.statut || x.statutEntreprise) + ')';
        if (avant === undefined) { if (nouveau) alerter(nouveau, detail || nom); }
        else if (modifie) alerter(modifie, detail || nom);
      });
      try { localStorage.setItem(cle, JSON.stringify(vus)); } catch (e) {}
    }
    (function lancer() {
      brancher(recu, function () { setTimeout(lancer, 8000); });
    })();
  }

  var noms = {
    users: 'compte', annonces: 'annonce', residences: 'résidence', demandesVisite: 'demande de visite',
    demandesPaiement: 'paiement', demandesQR: 'demande de code QR', demandesRevendication: 'revendication',
    verificationsIdentite: 'vérification d’identité', signalements: 'signalement', messages: 'message'
  };

  if (admin) {
    var attente = setInterval(function () {
      if (!window.dbAdmin) return;
      clearInterval(attente);
      Object.keys(noms).forEach(function (c) {
        suivre('mnf_admin_' + c, function (ok, ko) { window.dbAdmin.collection(c).onSnapshot(ok, ko); },
          noms[c], 'Nouveau : ' + noms[c], 'Mise à jour : ' + noms[c]);
      });
    }, 1000);
    return;
  }

  import('./firebase-config.js').then(function (f) {
    var arrets = [];
    f.auth.onAuthStateChanged(function (u) {
      arrets.forEach(function (a) { a(); });
      arrets = [];
      if (!u) return;
      function liste(c, champ, nouveau, modifie) {
        suivre('mnf_' + u.uid + '_' + c + champ, function (ok, ko) {
          arrets.push(f.onSnapshot(f.query(f.collection(f.db, c), f.where(champ, '==', u.uid)), ok, ko));
        }, noms[c] || c, nouveau, modifie);
      }
      function fiche(c, modifie) {
        suivre('mnf_' + u.uid + '_fiche_' + c, function (ok, ko) {
          arrets.push(f.onSnapshot(f.doc(f.db, c, u.uid), ok, ko));
        }, noms[c], null, modifie);
      }
      liste('annonces', 'proprietaireId', 'Annonce ajoutée', 'Annonce mise à jour');
      liste('residences', 'proprietaireId', 'Résidence ajoutée', 'Résidence mise à jour');
      liste('demandesVisite', 'proprietaireId', 'Nouvelle demande de visite', null);
      liste('demandesVisite', 'chercheurId', null, 'Réponse à votre visite');
      liste('demandesPaiement', 'userId', null, 'Votre paiement');
      liste('demandesQR', 'proprietaireId', null, 'Votre code QR');
      liste('demandesRevendication', 'proprietaireId', null, 'Votre revendication');
      liste('likes', 'proprietaireId', 'Nouveau like', null);
      fiche('users', 'Votre compte a été mis à jour');
      fiche('verificationsIdentite', 'Votre vérification d’identité');
    });
  });
})();
