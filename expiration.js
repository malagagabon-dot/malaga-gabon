/* MALAGA : durée de vie des annonces. Au-delà de JOURS jours, une annonce
   n'est plus publique (elle apparaît dans Admin > Vérification & Archives).
   Permanents : hôtels, motels, auberges, résidences, établissements, entreprises/agences. */
export const JOURS = 7;
export function age(a) { const d = (a.dateConfirmation || a.dateCreation)?.toDate?.(); return d ? (Date.now() - d.getTime()) / 86400000 : 0; }
export function exempteur() {
  return (a) => /h[oô]tel|motel|auberge|r[ée]sidence/i.test(a.type || "") || !!a.nomEtablissement || !!a.residenceId
    || a.uneFin?.toMillis?.() > Date.now() || a.miseEnAvantJusqua?.toMillis?.() > Date.now()
    || a.proprietaireCompteType === "entreprise" || a.proprietaireCompteType === "hotel";
}
export function annoncesVisibles(liste) {
  const exempt = exempteur();
  return liste.filter(a => exempt(a) || age(a) < JOURS);
}
