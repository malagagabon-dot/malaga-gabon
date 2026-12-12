p='guide.js'
s=open(p,encoding='utf-8').read()
rep=[
('"Garder mes annonces préférées en ❤️ Favoris."','"Garder mes annonces préférées en ❤️ Favoris (gardés sur cet appareil)."'),
('"Réserver une visite gratuite.",\n"Signaler une annonce suspecte."]}','"Demander une visite gratuite (connexion requise).",\n"Suivre mes demandes dans mon profil.",\n"Signaler une annonce suspecte."]}'),
('"Touchez « Réserver une visite », choisissez la date et l\'heure, puis envoyez par WhatsApp.",','"Touchez « Réserver une visite » (connexion requise), choisissez la date et l\'heure, puis envoyez : WhatsApp s\'ouvre pour prévenir le propriétaire.",\n"Suivez la réponse dans votre profil : En attente, Programmées, Refusées, Expirées.",'),
('"Menu ☰ → « Signaler un problème » en cas de doute."','"Touchez 🚩 Signaler sur la fiche, ou Menu ☰ → « Signaler un problème » en cas de doute."'),
('"Les prix sont en FCFA par mois."','"Les prix sont en FCFA : par mois pour un logement, par nuit pour une chambre d\'hôtel."'),
('"Recevoir les demandes de visite sur WhatsApp."','"Recevoir les demandes de visite par notification et sur WhatsApp."'),
('"Indiquer un numéro WhatsApp valide."','"Indiquer un numéro WhatsApp valide (le +241 est ajouté automatiquement)."'),
('"À chaque demande de visite, ouvrez le lien WhatsApp reçu pour accepter ou refuser."','"À chaque demande de visite, ouvrez le lien reçu (notification ou WhatsApp) pour accepter ou refuser depuis votre profil."'),
]
for a,b in rep:
    c=s.count(a); print(c, a[:45].replace("\n"," "))
    if c==1: s=s.replace(a,b)
PARC='''var PARC={
cher:{bouton:"🗺️ Voir le parcours chercheur",titre:"Parcours du chercheur",st:[
["1","Chercher","Filtres, « Près de chez moi », carte ou liste. Sans compte.","g","↓"],
["2","Ouvrir une annonce","Photos, prix, détails. ❤️ pour garder, 🚩 pour signaler.","g","↓"],
["fork","Contacter, au choix"],
["A","Appel ou WhatsApp","Sans compte. Vous échangez directement. Pas de suivi dans le profil.","t","ou"],
["B","Réserver une visite","Connexion requise. Date et heure, puis envoi : WhatsApp prévient le propriétaire.","t","↓"],
["3","Réponse du propriétaire","Il accepte ou refuse depuis son profil.","p","↓"],
["4","Suivi dans le profil","Onglets : En attente, Programmées, Refusées, Expirées.","p","↓"],
["5","Visite sur place","Ne payez jamais avant d'avoir visité le logement.","g",""]]},
prop:{bouton:"🗺️ Voir en tant que propriétaire",titre:"Parcours du propriétaire",st:[
["1","Créer un compte","Choisissez le rôle « Propriétaire ».","g","↓"],
["2","Publier une annonce","Touchez ➕. Prix, zone, caractéristiques, numéro WhatsApp, photos par pièce, paiements acceptés.","t","↓"],
["3","Annonce visible","Les chercheurs la trouvent par filtres, carte ou « Près de chez moi ».","t","↓"],
["4","Demande de visite reçue","Notification, puis message WhatsApp avec un lien vers la demande.","p","↓"],
["5","Répondre","Depuis votre profil : accepter (Programmée) ou refuser.","p","↓"],
["6","Gérer mes annonces","Modifier, masquer ou supprimer. Masquez dès que le bien est loué.","g",""]]}};
function parBtn(id){return PARC[id]?"<button class='mg-g-par' data-par='"+id+"'>"+PARC[id].bouton+"</button>":"";}
function parHTML(id){var P=PARC[id];return "<button class='mg-g-back' data-back='"+id+"'>← Retour</button><h4>"+P.titre+"</h4>"+P.st.map(function(x){if(x[0]==="fork")return "<div class='mg-g-fork'>"+x[1]+"</div>";return "<div class='mg-g-step mg-c-"+x[3]+"'><span class='mg-g-n'>"+x[0]+"</span><div><b>"+x[1]+"</b><small>"+x[2]+"</small></div></div>"+(x[4]?"<div class='mg-g-arr'>"+x[4]+"</div>":"");}).join("");}
function showPar(id){body.innerHTML=parHTML(id);modal.querySelector(".mg-g-card").scrollTop=0;}
var st2=document.createElement("style");st2.textContent=".mg-g-par{display:block;width:100%;margin:10px 0;padding:11px;border:0;border-radius:12px;background:#10b981;color:#fff;font-weight:700;font-size:15px}.mg-g-back{background:none;border:0;color:#6ee7b7;font-size:15px;padding:4px 0;margin-bottom:6px}.mg-g-step{display:flex;gap:10px;align-items:flex-start;padding:11px;border-radius:12px;border:1px solid}.mg-c-g{background:rgba(148,163,184,.14);border-color:rgba(148,163,184,.5)}.mg-c-t{background:rgba(16,185,129,.16);border-color:#10b981}.mg-c-p{background:rgba(129,140,248,.18);border-color:#818cf8}.mg-g-n{flex:none;min-width:26px;height:26px;border-radius:50%;background:rgba(255,255,255,.18);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px}.mg-g-step b{display:block;font-size:15px}.mg-g-step small{display:block;font-size:13px;opacity:.85;margin-top:2px;line-height:1.4}.mg-g-arr{text-align:center;opacity:.7;padding:3px 0;font-size:14px}.mg-g-fork{margin:10px 0 6px;font-weight:700;color:#fcd34d;font-size:14px}";document.head.appendChild(st2);
'''
k='function openGuide(){'
print(s.count(k)); s=s.replace(k,PARC+k,1)
a='''"<p class='mg-g-intro'>"+r.intro+"</p>"+r.secs.map('''
print(s.count(a)); s=s.replace(a,'''"<p class='mg-g-intro'>"+r.intro+"</p>"+parBtn(r.id)+r.secs.map(''',1)
h='else if(t.getAttribute&&t.getAttribute("data-r"))render(t.getAttribute("data-r"));});'
print(s.count(h)); s=s.replace(h,'else if(t.getAttribute&&t.getAttribute("data-r"))render(t.getAttribute("data-r"));else if(t.getAttribute&&t.getAttribute("data-par"))showPar(t.getAttribute("data-par"));else if(t.getAttribute&&t.getAttribute("data-back"))render(t.getAttribute("data-back"));});',1)
open(p,'w',encoding='utf-8').write(s)
