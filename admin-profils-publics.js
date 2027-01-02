(function () {
'use strict';
const CHAMPS = ['compteType','statutEntreprise','typeEntreprise','raisonSociale','slogan','logoUrl','entrepriseTel','entrepriseEmail','entrepriseAdresse','entrepriseLat','entrepriseLng','checkIn','checkOut','nombreChambresTotal','equipementsHotel','standing','standingCertifie','dateCreation'];
function copiePublique(u) {
  const p = {};
  CHAMPS.forEach((c) => { if (u[c] !== undefined) p[c] = u[c]; });
  if (!p.raisonSociale) p.raisonSociale = u.nom || '';
  if (!p.entrepriseTel) p.entrepriseTel = u.tel || '';
  return p;
}

function dire(t) {
  const d = document.createElement('div');
  d.textContent = t;
  d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:90px;z-index:99999;background:#009E60;color:#fff;padding:12px;border-radius:12px;font-weight:700;text-align:center';
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 6000);
}
async function demarrer() {
  try {
    const q = window.dbAdmin.collection('users').where('compteType', 'in', ['hotel', 'entreprise']);
    await q.limit(1).get();
    let premier = true;
    q.onSnapshot(async (s) => {
      const annoncer = premier; premier = false;
      try {
        await Promise.all(s.docChanges().map((c) => {
          const ref = window.dbAdmin.collection('profilsPublics').doc(c.doc.id);
          return c.type === 'removed' ? ref.delete() : ref.set(copiePublique(c.doc.data()));
        }));
        if (annoncer) dire('Profils publics copiés : ' + s.size);
      } catch (e) { console.warn(e); dire('Profils publics : ' + (e.code || e.message)); }
    });
  } catch (e) { setTimeout(demarrer, 5000); }
}
demarrer();
})();
