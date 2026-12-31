/* MALAGA inscription : écran de verrou avant le formulaire Hôtel / Motel */
import { db, doc, getDoc } from "./firebase-config.js";
import { FORMULES, fcfa } from "./forfait-commun.js?v=2";
const cartes = document.querySelectorAll('.compte-type-carte[data-compte-type="hotel"], .compte-type-carte[data-compte-type="entreprise"]');
const voile = document.createElement("div");
voile.style.cssText = "display:none;position:fixed;inset:0;z-index:100000;background:rgba(11,18,32,.85);overflow:auto;padding:20px;";
voile.innerHTML = `<div role="dialog" aria-modal="true" style="max-width:420px;margin:8vh auto;background:#fff;color:#1A2332;border-radius:16px;padding:20px;text-align:center;">
  <div style="font-size:42px;">🔒</div>
  <h3 style="margin:6px 0;">Accès sur validation</h3>
  <p style="font-size:14px;">Les comptes Agence, Entreprise, Hôtel, Motel et Résidence sont soumis à la validation de l'administrateur et à un abonnement. La publication reste fermée jusqu'à l'activation.</p>
  <div data-tarifs style="font-weight:800;margin:10px 0;">${Object.values(FORMULES).map(([l]) => l).join(" · ")}</div>
  <button type="button" data-ok style="width:100%;padding:13px;border:0;border-radius:12px;background:#0A7A45;color:#fff;font-weight:800;">J'accepte, remplir le formulaire</button>
  <button type="button" data-non style="width:100%;padding:13px;margin-top:8px;border:0;border-radius:12px;background:#e2e8f0;font-weight:800;">Annuler</button></div>`;
document.body.appendChild(voile);
cartes.forEach((carte) => carte.addEventListener("click", () => {
  voile.style.display = "block";
  getDoc(doc(db, "parametres", "tarifsHotels")).then((s) => {
    const t = s.data() || {};
    voile.querySelector("[data-tarifs]").innerHTML = Object.entries(FORMULES).map(([k, [l]]) => "<div>" + l + (t[k] ? " : " + fcfa(t[k]) : "") + "</div>").join("");
  }).catch(() => {});
}));
voile.querySelector("[data-ok]").onclick = () => { voile.style.display = "none"; };
voile.querySelector("[data-non]").onclick = () => { voile.style.display = "none"; document.querySelector('.compte-type-carte[data-compte-type="particulier"]')?.click(); };
