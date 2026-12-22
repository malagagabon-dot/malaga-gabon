(function () {
  const TARIFS = { 1: ["24 h", 1000], 7: ["7 jours", 5000], 30: ["30 jours", 50000] };
  const tarif = d => TARIFS[d][0] + " : " + TARIFS[d][1].toLocaleString("fr-FR") + " FCFA";
  const prixDe = d => d.montant ? TARIFS[d.duree || 7][0] + " : " + d.montant.toLocaleString("fr-FR") + " FCFA" : tarif(d.duree || 7);
  const LIBELLES = { demandee: "Demandée", acceptee: "Acceptée, attente du paiement", paiement_declare: "Paiement déclaré" };
  const JOUR = 86400000;
  let demandes = [], occupants = [], boite = null, minuterie = null, chaine = Promise.resolve();
  const cible = new URLSearchParams(location.search).get("demande");
  let cibleVue = false;
  const norm = v => String(v || "").replace(/\s/g, "").toUpperCase();
  const ms = t => !t ? 0 : typeof t === "number" ? t : t.toMillis ? t.toMillis() : (t.seconds || 0) * 1000;
  const quand = t => new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const categorie = a => (a.sourceFacebook && !String(a.type || "").trim()) ? "Annonces Facebook" : String(a.type || "").trim() || "Autres";
  const enSerie = f => (chaine = chaine.then(f, f));
  const bdd = () => window.dbAdmin;
  const horo = t => firebase.firestore.Timestamp.fromMillis(t);
  const FV = () => firebase.firestore.FieldValue;
  const vivants = a => (a.uneCreneaux || []).filter(c => c.fin > Date.now());
  const champs = l => l.length
    ? { uneCreneaux: l, uneFin: horo(Math.max(...l.map(c => c.fin))) }
    : { uneCreneaux: FV().delete(), uneFin: FV().delete() };

  async function lireOccupants() {
    const col = bdd().collection("annonces"), maintenant = new Date();
    const res = await Promise.all(["uneFin", "miseEnAvantJusqua"].map(c => col.where(c, ">", maintenant).get()));
    const tout = new Map();
    res.forEach(s => s.docs.forEach(d => tout.set(d.id, Object.assign({ id: d.id }, d.data()))));
    return [...tout.values()];
  }

  // Resserre la file de chaque catégorie : ce qui a commencé ne bouge pas,
  // les réservations suivantes s'enchaînent sans trou ni chevauchement.
  async function recalculer() {
    const liste = await lireOccupants(), maintenant = Date.now(), cats = {};
    liste.forEach(a => (cats[categorie(a)] = cats[categorie(a)] || []).push(a));
    const lot = bdd().batch(), modifiees = new Map();
    Object.values(cats).forEach(groupe => {
      let curseur = maintenant;
      const attente = [];
      groupe.forEach(a => {
        curseur = Math.max(curseur, ms(a.miseEnAvantJusqua));
        vivants(a).forEach(c => {
          if (c.debut <= maintenant) curseur = Math.max(curseur, c.fin);
          else attente.push({ a, c });
        });
      });
      attente.sort((x, y) => x.c.debut - y.c.debut).forEach(({ a, c }) => {
        const duree = c.fin - c.debut;
        if (Math.abs(c.debut - curseur) > 60000) {
          c.debut = curseur; c.fin = curseur + duree;
          modifiees.set(a.id, a);
          if (demandes.some(d => d.id === c.id))
            lot.update(bdd().collection("demandesPaiement").doc(c.id), { dateDebut: horo(c.debut), dateFin: horo(c.fin) });
        }
        curseur = c.fin;
      });
    });
    if (!modifiees.size) return;
    modifiees.forEach(a => lot.update(bdd().collection("annonces").doc(a.id), champs(vivants(a))));
    await lot.commit();
  }

  async function activer(d) {
    if (demandes.some(x => x.id !== d.id && norm(x.transactionId) === norm(d.transactionId) && ["active", "annulee"].includes(x.statut)))
      return alert("Cet ID de transaction a déjà servi.");
    if (!confirm("Avez-vous vérifié la réception dans VOTRE SMS ou solde ?\n" + prixDe(d) + "\nID : " + d.transactionId)) return;
    const refA = bdd().collection("annonces").doc(d.annonceId);
    const refD = bdd().collection("demandesPaiement").doc(d.id);
    const autres = await lireOccupants();
    const u = (await bdd().collection("users").doc(d.userId).get()).data() || {};
    const an = (await refA.get()).data() || {};
    const recu = { nom: [u.prenom, u.nomFamille || u.nom].filter(Boolean).join(" ") || u.nomEntreprise || u.displayName || "", tel: u.whatsapp || u.telephone || u.tel || u.phone || "", email: u.email || "", titre: an.titre || "" };
    let message = "";
    await bdd().runTransaction(async t => {
      const a = await t.get(refA), dem = await t.get(refD);
      if (!a.exists) throw new Error("Annonce introuvable");
      if (dem.data().statut !== "paiement_declare") throw new Error("Demande déjà traitée");
      const cat = categorie(a.data());
      let debut = Date.now();
      autres.filter(x => categorie(x) === cat).forEach(x => {
        debut = Math.max(debut, ms(x.miseEnAvantJusqua), ...vivants(x).map(c => c.fin));
      });
      const fin = debut + (d.duree || 7) * JOUR;
      t.update(refA, champs(vivants(a.data()).concat({ id: d.id, debut, fin })));
      t.update(refD, { recu, statut: "active", categorie: cat, dateActivation: FV().serverTimestamp(), dateDebut: horo(debut), dateFin: horo(fin) });
      message = debut > Date.now() + 60000
        ? "🗓️ Placée en file (" + cat + ") : du " + quand(debut) + " au " + quand(fin)
        : "⭐ À la une (" + cat + ") jusqu'au " + quand(fin);
    });
    alert(message + "\nPrévenez le client sur WhatsApp.");
  }

  async function annulerReservation(d) {
    if (!confirm("Retirer cette réservation ? Pensez au remboursement ou à l'avoir.")) return;
    const refA = bdd().collection("annonces").doc(d.annonceId);
    const a = await refA.get();
    if (a.exists) await refA.update(champs(vivants(a.data()).filter(c => c.id !== d.id)));
    await bdd().collection("demandesPaiement").doc(d.id).update({ statut: "annulee", dateAnnulation: FV().serverTimestamp() });
    await recalculer();
  }

  // Utilisé aussi par le bouton « Retirer de la une » d'admin.js :
  // retire le passage en cours, conserve les réservations futures.
  window.retirerUne = id => enSerie(async () => {
    const refA = bdd().collection("annonces").doc(id);
    const a = await refA.get();
    if (!a.exists) return;
    const tous = vivants(a.data()), futurs = tous.filter(c => c.debut > Date.now());
    await refA.update(Object.assign({ miseEnAvantJusqua: FV().delete() }, champs(futurs)));
    for (const c of tous.filter(x => x.debut <= Date.now() && demandes.some(d => d.id === x.id)))
      await bdd().collection("demandesPaiement").doc(c.id).update({ statut: "annulee", dateAnnulation: FV().serverTimestamp() });
    await recalculer();
  });

  function el(tag, texte, style) {
    const e = document.createElement(tag);
    e.textContent = texte || "";
    if (style) e.style.cssText = style;
    return e;
  }
  function bouton(texte, action) {
    const b = el("button", texte, "margin:8px 8px 0 0;padding:8px 14px;border-radius:8px;border:1px solid #999;background:#FACC15;color:#1A2332;font-weight:700;");
    b.onclick = async () => {
      b.disabled = true;
      try { await action(); }
      catch (e) { console.error(e); alert("Erreur : " + (e.code || e.message)); }
      b.disabled = false;
    };
    return b;
  }
  function carte(...contenu) {
    const c = el("div", "", "border:1px solid #999;border-radius:10px;padding:10px;margin-bottom:8px;font-size:13px;");
    c.append(...contenu);
    boite.append(c);
    return c;
  }
  const titreSection = t => boite.append(el("h3", t, "margin:16px 0 8px;"));
  function titreDe(id) {
    const e = el("div", "Annonce " + id);
    bdd().collection("annonces").doc(id).get()
      .then(a => { e.textContent = a.exists ? a.data().titre : "⚠️ Annonce supprimée (" + id + ")"; });
    return e;
  }

  async function prevenir(d, etat) {
    const u = (await bdd().collection("users").doc(d.userId).get()).data() || {};
    let n = String(u.whatsapp || u.telephone || u.tel || u.phone || "").replace(/\D/g, "");
    if (n.length === 9 && n[0] === "0") n = "241" + n.slice(1);
    else if (n.length === 8) n = "241" + n;
    const t = {
      demandee: "nous avons bien reçu votre demande.",
      acceptee: "votre demande est acceptée. Montant : " + prixDe(d) + ". Ouvrez Mes annonces, payez sous 24 h avec le bouton Airtel Money ou Moov Money, puis saisissez l'ID de transaction.",
      paiement_declare: "votre paiement est en cours de vérification.",
      active: "votre annonce est validée à la une, du " + quand(ms(d.dateDebut)) + " au " + quand(ms(d.dateFin)) + ".",
      reportee: "l'option n'est pas disponible pour le moment." + (d.motifRefus ? " " + d.motifRefus : "") + " Vous pourrez renvoyer votre demande depuis Mes annonces. Ne payez rien.",
      refusee: "votre demande a été refusée." + (d.motifRefus ? " Motif : " + d.motifRefus : " Contactez-nous pour en savoir plus.")
    };
    location.href = "https://wa.me/" + n + "?text=" + encodeURIComponent("Bonjour, MALAGA « À la une » (réf. " + d.id.slice(0, 6) + ") : " + t[etat]);
  }

  function afficher() {
    const maintenant = Date.now(), ref = id => bdd().collection("demandesPaiement").doc(id);
    boite.replaceChildren();
    const aTraiter = demandes.filter(d => d.option === "alaune" && LIBELLES[d.statut]);
    boite.append(bouton("📁 Archive et reçus", async () => (await import("./recus.js")).ouvrirRegistre(demandes)));
    titreSection("Demandes à traiter (" + aTraiter.length + ")");
    aTraiter.forEach(d => {
      const expiree = d.statut === "acceptee" && ms(d.dateAccord) && maintenant - ms(d.dateAccord) > JOUR;
      const c = carte(el("b", d.id.slice(0, 6) + " · " + (expiree ? "Accord expiré" : LIBELLES[d.statut])), titreDe(d.annonceId), el("div", prixDe(d)));
      const qui = el("div", "Demandeur : …");
      c.insertBefore(qui, c.children[1]);
      bdd().collection("users").doc(d.userId).get().then(s => {
        const u = s.data() || {};
        qui.textContent = "Demandeur : " + ([u.prenom, u.nomFamille || u.nom].filter(Boolean).join(" ") || u.nomEntreprise || u.displayName || "?") + " · " + (u.whatsapp || u.telephone || u.tel || u.phone || "sans numéro");
      });
      if (d.id === cible) {
        c.style.border = "3px solid #FACC15";
        if (!cibleVue) { cibleVue = true; setTimeout(() => c.scrollIntoView({ behavior: "smooth", block: "center" }), 400); }
      }
      if (d.statut === "demandee") c.append(bouton("Accepter", async () => { await ref(d.id).update({ statut: "acceptee", dateAccord: FV().serverTimestamp() }); await prevenir(d, "acceptee"); }));
      if (d.statut === "paiement_declare")
        c.append(el("div", (d.operateur === "moov" ? "Moov" : "Airtel") + " · ID : " + d.transactionId), bouton("Activer", () => enSerie(() => activer(d))));
      if (d.statut === "demandee") c.append(bouton("Pas disponible", async () => { const motif = prompt("Pourquoi ? Quand renvoyer la demande ?"); if (motif === null) return; await ref(d.id).update({ statut: "reportee", motifRefus: motif.trim() }); await prevenir(Object.assign({}, d, { motifRefus: motif.trim() }), "reportee"); }));
      c.append(bouton("💬 WhatsApp", () => prevenir(d, d.statut)), bouton("Refuser", async () => { const motif = prompt("Motif du refus :"); if (motif === null) return; await ref(d.id).update({ statut: "refusee", motifRefus: motif.trim() }); await prevenir(Object.assign({}, d, { motifRefus: motif.trim() }), "refusee"); }));
    });

    if (cible && !cibleVue && demandes.length) {
      cibleVue = true;
      const x = demandes.find(d => d.id === cible);
      alert(x ? "Cette demande n'est plus à traiter (statut : " + x.statut + ")." : "Demande introuvable.");
    }

    const lignes = [];
    occupants.forEach(a => {
      if (ms(a.miseEnAvantJusqua) > maintenant) lignes.push({ a, c: { debut: 0, fin: ms(a.miseEnAvantJusqua) } });
      vivants(a).forEach(c => lignes.push({ a, c }));
    });
    titreSection("Places et file d'attente");
    if (!lignes.length) boite.append(el("div", "Toutes les places sont libres."));
    const cats = [...new Set(lignes.map(l => categorie(l.a)))].sort();
    cats.forEach(cat => {
      boite.append(el("b", cat, "display:block;margin:8px 0 4px;"));
      let rang = 0;
      lignes.filter(l => categorie(l.a) === cat).sort((x, y) => x.c.debut - y.c.debut).forEach(({ a, c }) => {
        const encours = c.debut <= maintenant;
        const indispo = (a.statut && a.statut !== "disponible") || a.masquee;
        const k = carte(el("b", (encours ? "⭐ En cours" : "⏳ N° " + (++rang)) + (c.id ? "" : " · manuel")),
          el("div", a.titre + (indispo ? " ⚠️ indisponible" : "")),
          el("div", (encours ? "" : "du " + quand(c.debut) + " ") + "jusqu'au " + quand(c.fin)));
        const d = demandes.find(x => x.id === c.id);
        if (d) k.append(bouton("💬 Prévenir", () => prevenir(d, "active")), bouton("Retirer", () => enSerie(() => annulerReservation(d))));
        else if (encours) k.append(bouton("Retirer", async () => { if (confirm("Retirer de la une ?")) await window.retirerUne(a.id); }));
      });
    });

    const presentes = new Set(occupants.map(a => a.id));
    const orphelines = demandes.filter(d => d.statut === "active" && ms(d.dateFin) > maintenant && !presentes.has(d.annonceId));
    if (orphelines.length) {
      titreSection("⚠️ Payées sans place (annonce supprimée ou retirée)");
      orphelines.forEach(d => carte(el("b", d.id.slice(0, 6) + " · " + prixDe(d)), titreDe(d.annonceId))
        .append(bouton("Clore (remboursé ou avoir)", () => enSerie(() => annulerReservation(d)))));
    }

    const passe = demandes.filter(d => ["refusee", "annulee", "reportee"].includes(d.statut) || (d.statut === "active" && ms(d.dateFin) <= maintenant))
      .sort((x, y) => ms(y.dateCreation) - ms(x.dateCreation)).slice(0, 10);
    if (passe.length) {
      titreSection("Historique (10 derniers)");
      passe.forEach(d => carte(el("div", d.id.slice(0, 6) + " · " + (d.statut === "active" ? "Terminée" : d.statut === "annulee" ? "Annulée" : d.statut === "reportee" ? "Pas disponible" : "Refusée") + " · " + prixDe(d)), titreDe(d.annonceId)));
    }
  }

  function rafraichir() {
    clearTimeout(minuterie);
    minuterie = setTimeout(() => enSerie(async () => {
      try { await recalculer(); occupants = await lireOccupants(); afficher(); }
      catch (e) { console.error(e); boite.textContent = "File illisible : " + (e.code || e.message); }
    }), 500);
  }

  function demarrer() {
    const page = document.getElementById("page-alune");
    if (!page || !window.dbAdmin || !window.firebase || firebase.auth().currentUser?.email !== "malagagabon@gmail.com") return setTimeout(demarrer, 800);
    if (cible) showPage("alune");
    boite = document.createElement("div");
    page.insertBefore(boite, page.children[2] || null);
    const erreur = e => { boite.textContent = "Données illisibles : " + e.code; };
    bdd().collection("demandesPaiement").onSnapshot(s => {
      demandes = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
      rafraichir();
    }, erreur);
    ["uneFin", "miseEnAvantJusqua"].forEach(c => bdd().collection("annonces").where(c, ">", new Date()).onSnapshot(rafraichir, erreur));
    setInterval(rafraichir, 60000);
  }
  demarrer();
})();
