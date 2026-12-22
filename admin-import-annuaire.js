/* MALAGA — import de l'annuaire national (bouton dans le panneau admin) */
(function () {
const DATA = [["Radisson Blu Okoumé Palace","Hôtel","Libreville","Estuaire","Boulevard de Nice, Gué-Gué, BP 2254","+241 11 44 80 00"],
["Park Inn by Radisson Libreville","Hôtel","Libreville","Estuaire","7 Boulevard de Nice, BP 2254","+241 11 44 80 00"],
["Fly Hotel Gabon","Hôtel","Libreville","Estuaire","Aéroport international Léon Mba","+241 11 44 21 70"],
["Hôtel Le Cristal","Hôtel","Libreville","Estuaire","Centre-ville, Place de l’Indépendance, BP 1017","+241 01 72 27 78 / 062 44 50 07"],
["Hôtel Bantu","Hôtel","Libreville","Estuaire","Glass, entrée Michel Marine","+241 74 14 49 49 / 11 74 21 21"],
["Hotel Résidence Nomad","Résidence hôtelière","Libreville","Estuaire","Route L101, quartier de l'aéroport","+241 65 40 77 29"],
["Hôtel Boulevard","Hôtel","Libreville","Estuaire","Acaé, après Antarès, BP 18420","+241 04 07 10 65"],
["Hôtel Hibiscus Louis","Hôtel","Libreville","Estuaire","Boulevard Quaben","+241 74 70 76 76"],
["MINA Hotel Libreville","Hôtel","Libreville","Estuaire","BP 23791","+241 01 45 91 00"],
["Complexe Hôtelier de la Sablière","Hôtel","Libreville","Estuaire","La Sablière","+241 11 44 16 35"],
["Résidence Hôtelière du Phare","Résidence hôtelière","Libreville","Estuaire","La Sablière, BP 7972","+241 04 12 00 00 / 074 12 00 00"],
["Hôtel Impérial Libreville","Hôtel","Libreville","Estuaire","Rue d’Alsace Lorraine, face Polyclinique Chambrier","+241 11 72 21 44"],
["Résidence Hôtelière FLANA-B","Résidence hôtelière","Libreville","Estuaire","Bas de Gué-Gué / impasse Joachim Mahotes Magouindi","+241 11 73 44 33 / 076 40 40 01"],
["Résidence Palme d'Or","Résidence hôtelière","Libreville","Estuaire","Immeuble BKF, quartier ancienne Sobraga, BP 15135","+241 01 73 07 53"],
["Hôtel Résidence Le Jomonia","Résidence hôtelière","Libreville","Estuaire","Bas de Gué-Gué, av. Emma Adande Akéré Odidi, BP 5949","+241 07 06 40 00"],
["Les Résidences Malaïka","Résidence hôtelière","Akanda","Estuaire","Sherko, Angondjé","+241 77 26 79 19"],
["Dounia Park Eco Lodge","Résidence hôtelière","Akanda","Estuaire","Cap Estérias, à 100 m de l’ENEF, BP 6175","+241 66 83 86 86"],
["Hôtel Akewa","Hôtel","Libreville","Estuaire","Batterie IV, face École Gros Bouquet II, BP 4820","+241 01 44 68 28 / 065 20 22 00"],
["Hôtel Le Patio","Hôtel","Libreville","Estuaire","Quartier Louis, descente Jeanne Ebori, BP 12404","+241 01 73 47 16"],
["Le Méridien Re-Ndama","Hôtel","Libreville","Estuaire","Glass, bord de mer, BP 4064","+241 01 79 32 00"],
["Hôtel Le Lagon Bleu","Hôtel","Port-Gentil","Ogooué-Maritime","Boulevard Léon Mba","+241 01 56 06 61 / 065 50 32 10"],
["Hôtel Le Ranch","Hôtel","Port-Gentil","Ogooué-Maritime","Face à la zone industrielle OPRAG, BP 312","+241 077 37 21 11"],
["Hôtel Loisirs Mandji","Hôtel","Port-Gentil","Ogooué-Maritime","Centre-ville, carrefour BICIG, BP 682","+241 065 57 29 29"],
["Hôtel Mandji","Hôtel","Port-Gentil","Ogooué-Maritime","Centre-ville, bord de mer, face BEAC, BP 649","+241 01 55 21 03 / 065 05 03 60"],
["Hôtel Sicka","Hôtel","Port-Gentil","Ogooué-Maritime","Route de l’aéroport, BP 1032","+241 01 56 96 68 / 066 55 77 90"],
["Hôtel Tara-Mé","Hôtel","Port-Gentil","Ogooué-Maritime","Carrefour Léon Mba, BP 428","+241 01 56 85 06 / 074 17 09 00"],
["Ophelia Lodge","Auberge","Port-Gentil","Ogooué-Maritime","Centre-ville, BP 935","+241 01 56 87 89 / 065 99 97 97"],
["Résidence Yassmani","Résidence hôtelière","Port-Gentil","Ogooué-Maritime","Route de la Sogara, BP 704","+241 065 40 93 93 / 065 33 30 68"],
["Appart'Hôtel Libreloft","Résidence hôtelière","Port-Gentil","Ogooué-Maritime","Centre-ville, BP 1600","+241 011 53 16 39 / 065 30 39 00 / 077 54 56 17"],
["Hôtel Héliconia","Hôtel","Franceville","Haut-Ogooué","Franceville",""],
["Hôtel Buding","Hôtel","Moanda","Haut-Ogooué","Quartier Montagne Sainte, BP 625",""],
["Heliconia Stadium Moanda","Hôtel","Moanda","Haut-Ogooué","BP 114","+241 11 33 15 82"],
["Hôtel Le Minkébé","Hôtel","Oyem","Woleu-Ntem","Centre-ville",""],
["Hôtel Marguerite","Hôtel","Oyem","Woleu-Ntem","BP 1113","+241 011 98 60 70"],
["Motel Le Relais du Voyageur","Motel","Oyem","Woleu-Ntem","Quartier Mfoul, avant l’entrée du lycée","+241 066 34 91 29"],
["Hôtel Le Refuge Lambaréné","Hôtel","Lambaréné","Moyen-Ogooué","Route nationale, 400 m après l’aéroport","+241 074 75 48 40 / 066 30 74 14"],
["Ogooué Palace","Hôtel","Lambaréné","Moyen-Ogooué","Lambaréné","+241 011 58 18 64 / 077 16 28 02"],
["Abongo Hotel","Hôtel","Lambaréné","Moyen-Ogooué","Quartier Abongo","+241 05 17 75 24"],
["G'Avilo Village","Auberge","Lambaréné","Moyen-Ogooué","Province du Moyen-Ogooué","+241 05 00 10 11"],
["Hôtel Olako","Hôtel","Omboué","Ogooué-Maritime","BP 13","+241 074 41 20 23"],
["Motel Tsumbu","Motel","Mouila","Ngounié","Aéroport de Mouila","+241 66 30 12 85"],
["Motel La Banio","Motel","Mayumba","Nyanga","Mayumba","+241 07 58 04 70"],
["Auberge Ivumili","Auberge","Libreville","Estuaire","Unnamed Road","+241 06 44 73 06"],
["Assiga Village","Auberge","Pointe-Denis","Estuaire","Pointe Denis, BP 1912","+241 01 76 33 47 / 03 04 48 08"],
["Auberge d'Awendjé","Auberge","Libreville","Estuaire","Awendjé / Nombakélé, BP 236","+241 06 24 48 46 / 04 14 03 78"],
["Auberge de la Gare","Auberge","Owendo","Estuaire","Face gare d’Owendo","+241 06 97 78 87"],
["Azzelia’s Guest House","Auberge","Libreville","Estuaire","Akébé Ville","+241 04 55 66 24"],
["Hôtel Belinga","Hôtel","Makokou","Ogooué-Ivindo","Makokou",""]];
const CENTRES = {"Libreville":[0.3924,9.4536],"Akanda":[0.487,9.429],"Owendo":[0.287,9.501],"Pointe-Denis":[0.33,9.36],"Franceville":[-1.633,13.583],"Moanda":[-1.567,13.2],"Lambaréné":[-0.7,10.24],"Mouila":[-1.869,11.056],"Mayumba":[-3.432,10.655],"Makokou":[0.574,12.864],"Port-Gentil":[-0.719,8.781],"Omboué":[-1.575,9.263],"Oyem":[1.6,11.579],"Ntoum":[0.39,9.761],"Tchibanga":[-2.933,10.983],"Koulamoutou":[-1.137,12.464],"Lastoursville":[-0.817,12.72],"Bitam":[2.076,11.491]};
const AUTRES = ["Ntoum","Pointe-Denis","Franceville","Moanda","Lambaréné","Mouila","Tchibanga","Mayumba","Makokou","Koulamoutou","Lastoursville","Port-Gentil","Omboué","Oyem","Bitam"];
const cle = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/— a completer/g, '').replace(/\b(hotel|motel|auberge|residence|hoteliere|libreville|gabon|le|la|les|l)\b/g, '').replace(/[^a-z0-9]/g, '');
const pause = ms => new Promise(r => setTimeout(r, ms));

async function position(nom, ville) {
  try {
    const u = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ga&q=' + encodeURIComponent(nom + ', ' + ville);
    const j = await (await fetch(u)).json();
    const c = CENTRES[ville];
    if (j[0] && Math.abs(j[0].lat - c[0]) < 0.4 && Math.abs(j[0].lon - c[1]) < 0.4)
      return { lat: Number(j[0].lat), lng: Number(j[0].lon), positionApproximative: false };
  } catch (e) {}
  const d = () => (Math.random() - 0.5) * 0.006;
  return { lat: CENTRES[ville][0] + d(), lng: CENTRES[ville][1] + d(), positionApproximative: true };
}

async function importer(btn) {
  const db = window.dbAdmin;
  if (!db) { alert('Firebase non initialisé'); return; }
  btn.disabled = true;
  try {
    const snap = await db.collection('annonces').get();
    const vus = new Set(), ids = new Set();
    snap.forEach(d => { ids.add(d.id); const a = d.data(); [a.nomEtablissement, a.titre].forEach(n => cle(n) && vus.add(cle(n))); });
    const slug = n => 'annuaire_' + cle(n);
    const nouveaux = DATA.filter(r => !vus.has(cle(r[0])) && !ids.has(slug(r[0])));
    if (!nouveaux.length) { alert('Rien de nouveau à importer.'); return; }
    if (!confirm('Importer ' + nouveaux.length + ' établissement(s) ? (' + (DATA.length - nouveaux.length) + ' déjà présents). Ils seront visibles tout de suite sur le site public, à compléter.')) return;
    await chargerPhotosDefaut();
    let n = 0;
    for (const [nom, typeEtablissement, commune, province, adresse, tels] of nouveaux) {
      btn.textContent = '⏳ Import ' + (++n) + '/' + nouveaux.length;
      const liste = tels.split('/').map(t => t.trim()).filter(Boolean);
      const mobile = liste.find(t => /^0?[67]/.test(t.replace('+241', '').replace(/\s/g, ''))) || '';
      const pos = await position(nom, commune);
      const date = firebase.firestore.FieldValue.serverTimestamp();
      await db.collection('annonces').doc(slug(nom)).set({
        titre: nom + ' — à compléter',
        type: typeEtablissement === 'Motel' ? "Chambre de motel" : typeEtablissement === 'Auberge' ? "Chambre d'auberge" : "Chambre d'hôtel",
        proprietaireCompteType: 'hotel', nomEtablissement: nom, typeEtablissement,
        standing: 'Non classé (à définir)', standingSource: null,
        commune, province, arrondissement: '', quartier: adresse, pointRepere: '', ...pos,
        prix: 0, surface: null, capacite: null, typeLit: '', etat: '',
        description: 'Fiche issue d\'annuaires publics, en cours de vérification. Prix, photos et détails à compléter.',
        equipements: [], proprietaireNom: nom, proprietaireTel: liste[0] || '', whatsapp: mobile,
        photos: [window.MALAGA_PHOTOS_DEFAUT?.obtenir(typeEtablissement === 'Résidence hôtelière' ? 'Hôtel' : typeEtablissement) || 'https://placehold.co/800x600?text=Photo+%C3%A0+ajouter'],
        video: null, vues: 0, statut: 'disponible', aCompleter: true, source: 'annuaire', demo: false,
        dateCreation: date, dateModification: date
      });
      await pause(1100);
    }
    alert('✅ ' + n + ' établissement(s) importé(s).');
  } catch (e) { alert('Erreur : ' + e.message); }
  finally { btn.disabled = false; btn.textContent = '🇬🇦 Importer l\'annuaire national'; }
}

document.querySelectorAll('select').forEach(s => {
  if ([...s.options].some(o => o.text === 'Owendo')) AUTRES.forEach(v => { if (![...s.options].some(o => o.text === v)) s.add(new Option(v)); });
});
const repere = document.querySelector('[onclick="ouvrirModalImportOSM()"]');
if (repere) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn-outline'; b.textContent = '🇬🇦 Importer l\'annuaire national';
  b.onclick = () => importer(b);
  repere.after(b);
}
})();
