/* MALAGA : durée de vie des annonces */
export const JOURS = 14, SEUIL_PARC = 5;
const tel = (a) => String(a.whatsapp || "").replace(/\D/g, "").slice(-8);
export function age(a) { const d = a.dateCreation?.toDate?.(); return d ? (Date.now() - d.getTime()) / 86400000 : 0; }
export function exempteur(liste) {
  const nb = {};
  liste.forEach(a => { const t = tel(a); if (t) nb[t] = (nb[t] || 0) + 1; });
  return (a) => /h[oô]tel|motel|auberge|r[ée]sidence/i.test(a.type || "") || !!a.nomEtablissement || !!a.residenceId
    || a.proprietaireCompteType === "entreprise" || (nb[tel(a)] || 0) >= SEUIL_PARC;
}
export function annoncesVisibles(liste) {
  const exempt = exempteur(liste);
  return liste.filter(a => exempt(a) || age(a) < JOURS);
}
