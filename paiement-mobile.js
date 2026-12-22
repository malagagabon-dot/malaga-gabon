// MALAGA : boutons Moov Money / Airtel Money.
// À appeler uniquement quand la demande est acceptée par l'admin.
const BENEFICIAIRE = "KOZANGUE ESSONO PATRICK BERTIN";

const OPERATEURS = [
  { id: "moov",   nom: "Moov Money",   code: "*555#", numero: "060141924", fond: "#0057a8" },
  { id: "airtel", nom: "Airtel Money", code: "*150#", numero: "074450924", fond: "#c8102e" }
];

async function copier(texte) {
  try {
    await navigator.clipboard.writeText(texte);
    return true;
  } catch {
    return false;
  }
}

// zone : élément qui reçoit les boutons
// montant : nombre en FCFA
// surChoix : reçoit "moov" ou "airtel" (pour préremplir l'opérateur)
export function afficherPaiement(zone, montant, surChoix) {
  const prix = Number(montant).toLocaleString("fr-FR");
  zone.innerHTML = `
    <p style="margin:0 0 8px">Envoyez <strong>${prix} FCFA</strong> à
      <strong>${BENEFICIAIRE}</strong>.</p>
    ${OPERATEURS.map(o => `
      <button type="button" data-op="${o.id}" style="display:block;width:100%;
        margin:8px 0;padding:14px;border:0;border-radius:10px;background:${o.fond};
        color:#fff;font:inherit;text-align:left">
        <strong>Payer avec ${o.nom} (${o.code})</strong><br>
        Numéro : ${o.numero}
      </button>`).join("")}
    <p role="status" style="margin:8px 0 0"></p>`;

  const etat = zone.querySelector('[role="status"]');

  zone.querySelectorAll("button[data-op]").forEach(bouton => {
    bouton.addEventListener("click", async () => {
      const o = OPERATEURS.find(x => x.id === bouton.dataset.op);
      const copie = await copier(o.numero);
      etat.textContent =
        (copie ? `Numéro ${o.numero} copié. ` : `Notez le numéro ${o.numero}. `) +
        `Composez ${o.code}, envoyez ${prix} FCFA, vérifiez le nom ` +
        `${BENEFICIAIRE}, puis revenez saisir l'ID de transaction.`;
      if (surChoix) surChoix(o.id);
      // Le # doit être encodé, sinon le clavier le perd
      window.location.href = "tel:" + o.code.replace("#", "%23");
    });
  });
}
