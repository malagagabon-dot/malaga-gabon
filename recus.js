// MALAGA : conditions, reçus imprimables et registre des transactions
export const VERSION = "v1";
const BENEFICIAIRE = "KOZANGUE ESSONO PATRICK BERTIN";
const CONDITIONS = [
  "Ne payez rien avant notre accord.",
  "Réponse et validation : de quelques minutes à quelques heures, 24 h maximum chacune.",
  "Après accord, vous avez 24 h pour payer, puis saisir l'ID de transaction.",
  "Des perturbations (réseau, Wi-Fi, forfait, connexion mobile, service Mobile Money) peuvent retarder le traitement.",
  "Vérifiez le nom du bénéficiaire, le numéro et le montant avant de confirmer le transfert.",
  "La durée commence à l'activation, ou à votre tour s'il y a une file d'attente (ordre des paiements vérifiés).",
  "Si nous ne pouvons pas activer l'option, remboursement sous 24 h.",
  "Après validation, imprimez ou enregistrez votre reçu : présentez-le en cas de réclamation, avec le SMS Mobile Money. Sans reçu, le SMS et l'ID de transaction font foi.",
  "Ne communiquez jamais votre code PIN.",
  "Aide : WhatsApp +241 60 14 19 24 ou malagagabon@gmail.com"
];
const coches = new Set();
export const estAccepte = id => coches.has(id);

const esc = v => String(v ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const date = t => t ? new Date(t.toMillis ? t.toMillis() : t).toLocaleString("fr-FR") : "-";
const argent = n => n ? Number(n).toLocaleString("fr-FR") + " FCFA" : "-";
export const numero = d => "MLG-" + d.id.slice(0, 8).toUpperCase();
const liste = () => "<ul>" + CONDITIONS.map(c => `<li>${esc(c)}</li>`).join("") + "</ul>";

export function avertir() {
  const b = document.createElement("div");
  b.style.cssText = "margin:10px 0;padding:10px;border:3px solid #b91c1c;border-radius:8px;background:#fff1f1;color:#7f1d1d;font-size:14px;line-height:1.5";
  b.innerHTML = "<strong style='font-size:16px'>⚠️ À lire avant toute transaction</strong>" + liste();
  return b;
}
export function blocConditions(id) {
  const b = avertir(), l = document.createElement("label");
  l.style.cssText = "display:flex;gap:10px;font-weight:700";
  l.innerHTML = "<input type='checkbox' style='width:22px;height:22px;flex:none'><span>J'ai lu et j'accepte ces conditions et ces délais.</span>";
  const c = l.querySelector("input");
  c.checked = coches.has(id);
  c.onchange = () => c.checked ? coches.add(id) : coches.delete(id);
  b.append(l);
  return b;
}

function page(html) {
  document.getElementById("recu-malaga")?.remove();
  const p = document.createElement("div");
  p.id = "recu-malaga";
  p.innerHTML = `<style>
    #recu-malaga{position:fixed;inset:0;z-index:99999;overflow:auto;background:#fff;color:#000;padding:16px;font:14px/1.5 sans-serif}
    #recu-malaga table{width:100%;border-collapse:collapse}
    #recu-malaga td,#recu-malaga th{border:1px solid #999;padding:4px;text-align:left;vertical-align:top;overflow-wrap:anywhere;color:#000}
    #recu-malaga button{padding:10px 14px;margin:0 8px 8px 0;color:#000}
    @media print{body>*:not(#recu-malaga){display:none!important}#recu-malaga{position:static;padding:0}#recu-malaga .np{display:none}}
  </style><div class="np"><button data-a="imp">Imprimer / PDF</button><button data-a="fin">Fermer</button></div>${html}`;
  p.querySelector('[data-a="imp"]').onclick = () => window.print();
  p.querySelector('[data-a="fin"]').onclick = () => p.remove();
  document.body.append(p);
  return p;
}

export function ouvrirRecu(d, extra = {}) {
  const r = { ...extra, ...d.recu };
  const lignes = [
    ["Client", r.nom], ["Téléphone", r.tel], ["E-mail", r.email], ["Annonce", r.titre || d.annonceId],
    ["Option", "À la une, " + d.duree + " jour(s)"], ["Montant", argent(d.montant)], ["Bénéficiaire", BENEFICIAIRE],
    ["Opérateur", d.operateur === "moov" ? "Moov Money" : "Airtel Money"], ["ID de transaction", d.transactionId],
    ["Demande", date(d.dateCreation)], ["Accord", date(d.dateAccord)], ["Validation", date(d.dateActivation)],
    ["Période", date(d.dateDebut) + " au " + date(d.dateFin)],
    ["État actuel", d.statut === "annulee" ? "Annulée après validation" : "Validée"]
  ];
  page(`<h2>MALAGA : reçu de transaction ${numero(d)}</h2>
    <table>${lignes.map(([k, v]) => `<tr><th>${k}</th><td>${esc(v || "-")}</td></tr>`).join("")}</table>
    ${d.conditions ? `<h3>Conditions acceptées le ${date(d.dateCreation)} (version ${esc(d.conditions)})</h3>${liste()}` : "<p>Demande antérieure à l'acceptation enregistrée des conditions.</p>"}`);
}

export function ouvrirRegistre(demandes) {
  const t = [...demandes].sort((a, b) => (b.dateCreation?.toMillis?.() || 0) - (a.dateCreation?.toMillis?.() || 0));
  const p = page(`<h2>MALAGA : registre des transactions (${t.length})</h2><p>Édité le ${date(Date.now())}</p>
    <table><tr><th>Réf. et date</th><th>Client</th><th>Montant et ID</th><th>État</th></tr>
    ${t.map((d, i) => `<tr><td>${numero(d)}<br>${date(d.dateCreation)}</td><td>${esc(d.recu?.nom || d.userId)}<br>${esc(d.recu?.tel || "")}</td>
      <td>${argent(d.montant)}<br>${esc(d.transactionId || "-")}</td>
      <td>${esc(d.statut)}${d.dateActivation ? `<br><button class="np" data-i="${i}">Reçu</button>` : ""}</td></tr>`).join("")}</table>`);
  p.querySelectorAll("[data-i]").forEach(b => b.onclick = () => ouvrirRecu(t[b.dataset.i]));
}
