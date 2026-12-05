(function(){
if(window.__malagaGuide)return;window.__malagaGuide=true;
var isAdmin=/admin\.html/.test(location.pathname);
var isHome=!isAdmin&&/(\/|index\.html)$/.test(location.pathname);
var ROLES=[
{id:"cher",label:"🔍 Chercheur",intro:"Je cherche un logement à louer.",secs:[
{t:"✅ Ce que je peux faire",p:[
"Voir la carte et les annonces sans compte.",
"Filtrer par commune, arrondissement, type, budget, prix exact ou type d'annonceur (agence, société, particulier).",
"Voir les logements les plus proches avec « Près de chez moi ».",
"Garder mes annonces préférées en ❤️ Favoris (gardés sur cet appareil).",
"Contacter le propriétaire par appel ou WhatsApp.",
"Demander une visite gratuite (connexion requise).",
"Suivre mes demandes dans mon profil.",
"Signaler une annonce suspecte."]},
{t:"⚠️ Ce que je dois faire",p:[
"Donner une date et une heure de visite réelles.",
"Rester poli et clair dans mes messages.",
"Signaler toute fausse annonce ou tout numéro frauduleux."]},
{t:"🔧 Comment faire",p:[
"Accueil : choisissez vos filtres puis regardez la carte ou la liste.",
"Touchez une annonce : photos pièce par pièce, prix, détails.",
"Touchez ❤️ pour la garder.",
"Touchez « Réserver une visite » (connexion requise), choisissez la date et l'heure, puis envoyez : WhatsApp s'ouvre pour prévenir le propriétaire.",
"Suivez la réponse dans votre profil : En attente, Programmées, Refusées, Expirées.",
"Touchez 🚩 Signaler sur la fiche, ou Menu ☰ → « Signaler un problème » en cas de doute."]},
{t:"⭐ Points importants",p:[
"Ne payez jamais avant d'avoir visité le logement.",
"Vérifiez le bien sur place avant de vous engager.",
"Les prix sont en FCFA : par mois pour un logement, par nuit pour une chambre d'hôtel."]}]},
{id:"prop",label:"🏠 Propriétaire",intro:"Je publie et je gère mes logements (particulier, agence, société ou hôtelier).",secs:[
{t:"✅ Ce que je peux faire",p:[
"Publier des annonces de logements ou de services hôteliers.",
"Ajouter des photos par pièce : façade, salon, chambre, cuisine, douche, terrasse.",
"Choisir les moyens de paiement que j'accepte.",
"Modifier, masquer ou supprimer mes annonces.",
"Recevoir les demandes de visite par notification et sur WhatsApp."]},
{t:"⚠️ Ce que je dois faire",p:[
"Donner des informations exactes : prix, zone, caractéristiques.",
"Publier de vraies photos de mon bien.",
"Indiquer un numéro WhatsApp valide (le +241 est ajouté automatiquement).",
"Répondre vite aux demandes de visite.",
"Masquer l'annonce dès que le bien est loué."]},
{t:"🔧 Comment faire",p:[
"Créez un compte avec le rôle « Propriétaire ».",
"Touchez ➕ puis remplissez le formulaire de publication.",
"Ajoutez les photos de chaque pièce puis publiez.",
"Suivez vos annonces dans « Gérer mes annonces ».",
"À chaque demande de visite, ouvrez le lien reçu (notification ou WhatsApp) pour accepter ou refuser depuis votre profil.",
"Avec ce lien, vous pouvez aussi masquer l'annonce temporairement ou la supprimer."]},
{t:"⭐ Points importants",p:[
"Des photos réelles et un bon prix attirent plus de visites.",
"Une réponse rapide évite de perdre un locataire.",
"Un bien loué doit être masqué tout de suite pour garder la confiance."]}]},
{id:"admin",label:"🛠️ Admin",intro:"Je supervise la plateforme (accès réservé).",secs:[
{t:"✅ Ce que je peux faire",p:[
"Voir toutes les annonces et les filtrer.",
"Voir la visibilité de chaque annonce.",
"Masquer, réafficher ou supprimer une annonce.",
"Suivre les réponses des propriétaires et les demandes de visite."]},
{t:"⚠️ Ce que je dois faire",p:[
"Vérifier que les annonces sont vraies (pas de doublon, pas de faux numéro).",
"Traiter vite les signalements reçus.",
"Garder l'accès admin strictement confidentiel."]},
{t:"🔧 Comment faire",p:[
"Menu ☰ → « Panneau admin ».",
"Utilisez les filtres pour retrouver une annonce.",
"Lisez la colonne « Visibilité » : visible, masquée ou supprimée.",
"Utilisez les boutons d'action sur la ligne de l'annonce."]},
{t:"⭐ Points importants",p:[
"La suppression est définitive : vérifiez avant de confirmer.",
"Ne partagez jamais votre accès admin.",
"Une annonce douteuse se masque d'abord, elle se supprime ensuite."]}]}];
if(!isAdmin)ROLES=ROLES.filter(function(r){return r.id!=="admin"});
var css=".mg-g-modal{position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.6);padding:16px}.mg-g-modal.on{display:flex}.mg-g-card{background:#1b2030;color:#fff;max-width:440px;width:100%;max-height:85vh;overflow:auto;border-radius:16px;padding:18px;border:1px solid #009E60}.mg-g-card h3{margin:0 0 12px;color:#35d08a;font-size:18px}.mg-g-card h4{margin:14px 0 6px;color:#ffd24d;font-size:14px}.mg-g-card ol{margin:0;padding-left:20px;line-height:1.5;font-size:14px}.mg-g-card li{margin-bottom:5px}.mg-g-x{float:right;background:#009E60;color:#fff;border:0;border-radius:50%;width:32px;height:32px;font-size:16px;cursor:pointer}.mg-g-tabs{display:flex;gap:6px;margin:0 0 12px}.mg-g-tab{flex:1;background:#2a3147;color:#fff;border:0;border-radius:10px;padding:8px 4px;font-size:12px;cursor:pointer}.mg-g-tab.on{background:#009E60;font-weight:700}.mg-g-intro{margin:0;color:#ccc;font-size:13px}.mg-g-toast{position:fixed;left:12px;right:12px;bottom:84px;z-index:99998;max-width:360px;margin:auto;background:#009E60;color:#fff;border-radius:14px;padding:12px 14px;display:flex;gap:10px;align-items:center;box-shadow:0 6px 20px rgba(0,0,0,.4);transition:opacity .4s,transform .4s;cursor:pointer;font-size:14px}.mg-g-toast.off{opacity:0;transform:translateY(10px)}.mg-g-toast b{flex:1}.mg-g-toast button{background:rgba(0,0,0,.25);color:#fff;border:0;border-radius:50%;width:26px;height:26px;cursor:pointer}.mg-g-fab{position:fixed;left:12px;bottom:16px;z-index:99997;background:#009E60;color:#fff;border:0;border-radius:999px;padding:10px 16px;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.4);cursor:pointer}";
var st=document.createElement("style");st.textContent=css;document.head.appendChild(st);
var modal,body,tabs;
function render(id){
var r=ROLES.filter(function(x){return x.id===id})[0]||ROLES[0];
tabs.innerHTML=ROLES.map(function(x){return "<button class='mg-g-tab"+(x.id===r.id?" on":"")+"' data-r='"+x.id+"'>"+x.label+"</button>"}).join("");
body.innerHTML="<p class='mg-g-intro'>"+r.intro+"</p>"+parBtn(r.id)+r.secs.map(function(s){return "<h4>"+s.t+"</h4><ol>"+s.p.map(function(x){return "<li>"+x+"</li>"}).join("")+"</ol>"}).join("");
modal.querySelector(".mg-g-card").scrollTop=0;}
var PARC={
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
var st3=document.createElement("style");st3.textContent=".mg-g-card h3{text-align:center;padding:0 56px}.mg-g-body h4{text-align:center;margin:18px 0 10px}.mg-g-intro{text-align:center;text-wrap:balance}.mg-g-body ol{padding-left:26px;margin:0 0 6px}.mg-g-body li{text-align:justify;text-justify:inter-word;hyphens:auto;-webkit-hyphens:auto;line-height:1.5;margin-bottom:7px}.mg-g-step{align-items:center}.mg-g-step>div{flex:1;min-width:0}.mg-g-step b{text-align:center;margin-bottom:4px}.mg-g-step small{text-align:justify;text-justify:inter-word;hyphens:auto;-webkit-hyphens:auto;line-height:1.45}.mg-g-fork{text-align:center}.mg-g-back{display:block;text-align:left}.mg-g-body>h4:first-of-type{margin-top:6px}";document.head.appendChild(st3);
function openGuide(){
if(!modal){modal=document.createElement("div");modal.className="mg-g-modal";modal.setAttribute("lang","fr");
modal.innerHTML="<div class='mg-g-card'><button class='mg-g-x' aria-label='Fermer'>✕</button><h3>❓ Comment ça marche</h3><div class='mg-g-tabs'></div><div class='mg-g-body'></div></div>";
tabs=modal.querySelector(".mg-g-tabs");body=modal.querySelector(".mg-g-body");
modal.addEventListener("click",function(e){var t=e.target;
if(t===modal||t.className==="mg-g-x")modal.classList.remove("on");
else if(t.getAttribute&&t.getAttribute("data-r"))render(t.getAttribute("data-r"));else if(t.getAttribute&&t.getAttribute("data-par"))showPar(t.getAttribute("data-par"));else if(t.getAttribute&&t.getAttribute("data-back"))render(t.getAttribute("data-back"));});
document.body.appendChild(modal);}
render(isAdmin?"admin":"cher");modal.classList.add("on");}
function addMenu(){
if(document.getElementById("mgGuideMenu"))return;
var ref=[].slice.call(document.querySelectorAll("a")).filter(function(a){return /Paramètres/.test(a.textContent)&&(a.getAttribute("href")||"").indexOf("parametres")>-1})[0];
if(!ref)return;
var a=ref.cloneNode(false);a.removeAttribute("onclick");a.id="mgGuideMenu";a.setAttribute("href","#");a.textContent="❓ Comment ça marche";
a.addEventListener("click",function(e){e.preventDefault();e.stopPropagation();openGuide()});
ref.parentNode.insertBefore(a,ref.nextSibling);}
function toast(){
try{if(sessionStorage.getItem("mgGuideSeen"))return;sessionStorage.setItem("mgGuideSeen","1")}catch(e){}
var t=document.createElement("div");t.className="mg-g-toast";
t.innerHTML="<span>❓</span><b>Comment ça marche ?</b><button aria-label='Fermer'>✕</button>";
function hide(){t.classList.add("off");setTimeout(function(){t.remove()},500)}
t.addEventListener("click",function(e){if(e.target.tagName==="BUTTON"){hide()}else{hide();openGuide()}});
document.body.appendChild(t);setTimeout(hide,7000);}
function fab(){var b=document.createElement("button");b.className="mg-g-fab";b.textContent="❓ Comment ça marche";b.addEventListener("click",openGuide);document.body.appendChild(b);var off=false;try{off=localStorage.getItem("mg-fab-off")==="1";}catch(e){}if(off){b.style.display="none";return;}var x=document.createElement("button");x.type="button";x.setAttribute("aria-label","Masquer");x.textContent="✕";x.style.cssText="position:fixed;z-index:2147483647;width:28px;height:28px;border-radius:50%;border:2px solid #fff;background:#333;color:#fff;font-size:14px;line-height:1;padding:0;cursor:pointer;display:flex;align-items:center;justify-content:center";function pl(){var r=b.getBoundingClientRect();x.style.top=(r.top-12)+"px";x.style.left=(r.right-18)+"px";}var tm=setInterval(pl,500);x.addEventListener("click",function(e){e.stopPropagation();clearInterval(tm);b.style.display="none";x.remove();try{localStorage.setItem("mg-fab-off","1");}catch(_){}});document.body.appendChild(x);pl();addEventListener("resize",pl);}
function init(){addMenu();var tm;new MutationObserver(function(){clearTimeout(tm);tm=setTimeout(addMenu,300)}).observe(document.body,{childList:true,subtree:true});
if(isAdmin)fab();if(isHome)setTimeout(toast,1500);}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
