// Guide dépliable « À la une » : annonceurs (mes-annonces) et admin
(() => {
  const admin = /\/admin(\.html)?$/.test(location.pathname);
  const TITRE = "À quoi ça sert et comment ça marche ?";

  const BUT = admin
    ? "« À la une » met en avant une annonce pendant la durée choisie par l’annonceur. Vous validez chaque demande après avoir vérifié le paiement."
    : "« À la une » met votre annonce en avant pour la rendre plus visible, pendant 1, 7 ou 30 jours.";

  const ETAPES = admin ? [
    "La demande arrive dans « Demandes à traiter ».",
    "Acceptez-la, puis indiquez au client sur WhatsApp le montant et le numéro à payer.",
    "Le client paie et saisit l’ID de transaction.",
    "Vérifiez la réception dans votre propre SMS ou solde.",
    "Touchez « Activer ». Si les places sont occupées, l’annonce prend son tour à la suite."
  ] : [
    "Choisissez la durée et faites votre demande.",
    "Envoyez le message sur WhatsApp.",
    "Attendez l’acceptation, puis payez par Airtel Money ou Moov Money au numéro indiqué.",
    "Saisissez ici l’ID de transaction reçu.",
    "Après vérification, votre annonce passe à la une. Elle peut attendre son tour si les places sont occupées."
  ];

  const NOTE = admin
    ? "Ne validez jamais sur une capture d’écran ou un SMS transféré. Ne demandez jamais un code PIN."
    : "MALAGA ne vous demandera jamais votre code PIN. Vous pouvez annuler votre demande tant que vous n’avez pas déclaré de paiement.";

  const style = document.createElement("style");
  style.textContent = `
.guide-alaune{margin:10px 0;border:1px solid rgba(128,128,128,.35);border-left:4px solid #d99a00;border-radius:8px;background:rgba(217,154,0,.07);text-align:left;line-height:1.5}
.guide-alaune summary{cursor:pointer;padding:12px 14px;font-weight:700;display:flex;justify-content:space-between;gap:10px;list-style:none}
.guide-alaune summary::-webkit-details-marker{display:none}
.guide-alaune summary::after{content:"+";font-size:1.3em;line-height:1}
.guide-alaune[open] summary::after{content:"−"}
.guide-alaune summary:focus-visible{outline:2px solid #d99a00;outline-offset:2px}
.guide-alaune div{padding:0 14px 12px}
.guide-alaune p{margin:0 0 8px}
.guide-alaune ol{margin:0 0 10px;padding-left:20px;list-style:decimal}
.guide-alaune li{margin-bottom:4px}
.guide-alaune .note{font-size:.9em;opacity:.85;margin:0}`;
  document.head.append(style);

  let ouvert = false;
  function cadre() {
    const d = document.createElement("details");
    d.className = "guide-alaune";
    d.open = admin && ouvert;
    d.innerHTML = `<summary>${TITRE}</summary><div><p>${BUT}</p><ol>${ETAPES.map(e => `<li>${e}</li>`).join("")}</ol><p class="note">${NOTE}</p></div>`;
    if (admin) d.addEventListener("toggle", () => { if (d.isConnected) ouvert = d.open; });
    return d;
  }

  function cibles() {
    if (!admin) return [...document.querySelectorAll(".bloc-alaune")];
    return [...document.querySelectorAll("div,h2,h3,h4,h5,p,b,strong,span")]
      .filter(e => !e.childElementCount && e.textContent.includes("Demandes à traiter ("));
  }

  let attente;
  function poser() {
    attente = null;
    for (const c of cibles())
      if (!c.previousElementSibling?.classList.contains("guide-alaune")) c.before(cadre());
  }
  new MutationObserver(() => { attente ||= setTimeout(poser, 200); })
    .observe(document.body, { childList: true, subtree: true });
  poser();
})();
