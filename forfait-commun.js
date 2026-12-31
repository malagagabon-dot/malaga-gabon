/* MALAGA : calculs communs des abonnements Hôtel / Motel / Résidence */
export const FORMULES = { mensuel: ["Mensuel", 1], trimestriel: ["Trimestriel", 3], annuel: ["Annuel", 12] };
export const ALERTE_JOURS = 7;
export const ADMIN_TEL = "24160141924";
export const ADMIN_MAIL = "malagagabon@gmail.com";
export const finDe = (x) => x?.fin?.toMillis?.() || 0;
export const etat = (x, t) => !x ? "attente" : x.statut === "refuse" ? "refuse" : x.statut === "suspendu" ? "suspendu" : x.statut === "pause" ? "pause" : finDe(x) <= t ? "expire" : x.statut === "essai" ? "essai" : "actif";
export const LIBELLES = { attente: "⏳ En attente de validation", refuse: "❌ Demande refusée", suspendu: "⛔ Abonnement suspendu", pause: "⏸️ Abonnement en pause", expire: "⛔ Abonnement expiré", essai: "✅ Essai gratuit", actif: "✅ Abonnement actif" };
export function horloge(x, t) {
  const s = Math.max(0, Math.floor((finDe(x) - t) / 1000)), d = (n) => String(n).padStart(2, "0");
  return Math.floor(s / 86400) + " j " + d(Math.floor(s / 3600) % 24) + ":" + d(Math.floor(s / 60) % 60) + ":" + d(s % 60);
}
export const dateFr = (t) => new Date(t).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
export const fcfa = (n) => Number(n).toLocaleString("fr-FR") + " FCFA";
export const numeroWa = (tel) => { const n = String(tel || "").replace(/\D/g, ""); return !n ? "" : n.startsWith("241") ? n : "241" + n.replace(/^0/, ""); };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* Ajoute des mois à partir d'aujourd'hui, ou de l'échéance si elle n'est pas passée */
export function nouvelleFin(x, mois) {
  const f = new Date(Math.max(Date.now(), finDe(x))), jour = f.getDate();
  f.setMonth(f.getMonth() + mois);
  if (f.getDate() !== jour) f.setDate(0);
  return f;
}
