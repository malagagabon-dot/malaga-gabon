(function () {
  const LIBELLES = { demandee: "Demandée", acceptee: "Acceptée, attente du paiement", paiement_declare: "Paiement déclaré" };
  const TARIFS = { 1: ["24 h", 1000], 7: ["7 jours", 5000], 30: ["30 jours", 50000] };
  const tarif = d => TARIFS[d][0] + " : " + TARIFS[d][1].toLocaleString("fr-FR") + " FCFA";
  let demandes = [];
  const norm = v => String(v || "").replace(/\s/g, "").toUpperCase();

  function demarrer() {
    const page = document.getElementById("page-alune");
    if (!page || !window.dbAdmin || !window.firebase || !firebase.auth().currentUser) return setTimeout(demarrer, 800);
    const boite = document.createElement("div");
    page.insertBefore(boite, page.children[2] || null);
    window.dbAdmin.collection("demandesPaiement").onSnapshot(s => {
      demandes = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
      afficher(boite);
    }, e => { boite.textContent = "Demandes illisibles : " + e.code; });
  }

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

  async function activer(d) {
    const db = window.dbAdmin;
    if (demandes.some(x => x.id !== d.id && norm(x.transactionId) === norm(d.transactionId) && x.statut === "active"))
      return alert("Cet ID de transaction a déjà servi.");
    if (!confirm("Avez-vous vérifié la réception dans VOTRE SMS ou solde ?\nID : " + d.transactionId)) return;
    const refA = db.collection("annonces").doc(d.annonceId);
    const refD = db.collection("demandesPaiement").doc(d.id);
    await db.runTransaction(async t => {
      const a = await t.get(refA), dem = await t.get(refD);
      if (!a.exists) throw new Error("Annonce introuvable");
      if (dem.data().statut !== "paiement_declare") throw new Error("Demande déjà traitée");
      const actuelle = a.data().miseEnAvantJusqua;
      const base = Math.max(Date.now(), actuelle ? actuelle.toMillis() : 0);
      const fin = firebase.firestore.Timestamp.fromMillis(base + (d.duree || 7) * 86400000);
      t.update(refA, { miseEnAvantJusqua: fin });
      t.update(refD, { statut: "active", dateActivation: firebase.firestore.FieldValue.serverTimestamp(), dateFin: fin });
    });
    alert("⭐ Annonce à la une : " + TARIFS[d.duree || 7][0]);
  }

  function afficher(boite) {
    const enCours = demandes.filter(d => d.option === "alaune" && LIBELLES[d.statut]);
    boite.replaceChildren(el("h3", "Demandes payantes (" + enCours.length + ")", "margin:16px 0 8px;"));
    enCours.forEach(d => {
      const c = el("div", "", "border:1px solid #999;border-radius:10px;padding:10px;margin-bottom:8px;font-size:13px;");
      const titre = el("div", "Annonce " + d.annonceId);
      window.dbAdmin.collection("annonces").doc(d.annonceId).get()
        .then(a => { if (a.exists) titre.textContent = a.data().titre; });
      c.append(el("b", d.id.slice(0, 6) + " · " + LIBELLES[d.statut]), titre, el("div", tarif(d.duree || 7)));
      const statut = s => window.dbAdmin.collection("demandesPaiement").doc(d.id).update({ statut: s });
      if (d.statut === "demandee") c.append(bouton("Accepter", () => statut("acceptee")));
      if (d.statut === "paiement_declare") {
        c.append(el("div", (d.operateur === "moov" ? "Moov" : "Airtel") + " · ID : " + d.transactionId),
          bouton("Activer", () => activer(d)));
      }
      c.append(bouton("Refuser", async () => { if (confirm("Refuser cette demande ?")) await statut("refusee"); }));
      boite.append(c);
    });
  }
  demarrer();
})();
