const CHAMPS = ['compteType','statutEntreprise','typeEntreprise','raisonSociale','slogan','logoUrl','entrepriseTel','entrepriseEmail','entrepriseAdresse','entrepriseLat','entrepriseLng','checkIn','checkOut','nombreChambresTotal','equipementsHotel','standing','standingCertifie','dateCreation'];
function copiePublique(u) {
  const p = {};
  CHAMPS.forEach((c) => { if (u[c] !== undefined) p[c] = u[c]; });
  if (!p.raisonSociale) p.raisonSociale = u.nom || '';
  if (!p.entrepriseTel) p.entrepriseTel = u.tel || '';
  return p;
}

export async function publierProfil(uid, { db, doc, getDoc, setDoc }) {
  try {
    const s = await getDoc(doc(db, 'users', uid));
    const u = s.exists() ? s.data() : null;
    if (u && ['hotel', 'entreprise'].includes(u.compteType)) await setDoc(doc(db, 'profilsPublics', uid), copiePublique(u));
  } catch (e) { console.warn('Profil public non mis a jour :', e.code || e.message); }
}
