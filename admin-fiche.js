(function(){
const db=()=>window.dbAdmin, $=(s,r)=>(r||document).querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const css=document.createElement('style');
css.textContent='#usersTableBody td:nth-child(2){color:#0A7A45;text-decoration:underline;cursor:pointer}#fm{position:fixed;inset:0;background:#f3f5f7;color:#111;z-index:99999;overflow:auto;padding:14px}#fm input,#fm textarea{width:100%;box-sizing:border-box;padding:9px;margin:3px 0 9px;border:1px solid #ccd;border-radius:8px;background:#fff;color:#111;font:inherit}#fm .c{background:#fff;border-radius:12px;padding:12px;margin:10px 0}#fm button,#fm .b{display:inline-block;padding:9px 12px;margin:3px;border:0;border-radius:8px;background:#0A7A45;color:#fff;cursor:pointer;text-decoration:none}#fm .p{display:inline-block;position:relative;margin:3px}#fm .p img{width:84px;height:84px;object-fit:cover;border-radius:8px}#fm .p button{position:absolute;top:0;right:0;margin:0;padding:2px 7px;background:#c22}';
document.head.appendChild(css);
const dire=m=>window.toast?window.toast(m):alert(m);
const erreur=e=>{console.error(e);alert('Échec : '+(e.code||e.message));};

async function envoyer(f){
  let blob=f;
  try{const b=await createImageBitmap(f),r=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement('canvas');
    c.width=Math.round(b.width*r);c.height=Math.round(b.height*r);c.getContext('2d').drawImage(b,0,0,c.width,c.height);
    blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',0.82))||f;}catch(e){}
  const fd=new FormData();fd.append('file',blob,'photo.jpg');fd.append('upload_preset','malaga_photos');
  const r=await fetch('https://api.cloudinary.com/v1_1/enpphgwu/image/upload',{method:'POST',body:fd});
  if(!r.ok)throw new Error('envoi photo '+r.status);
  return (await r.json()).secure_url;
}
const champ=(n,l,v)=>'<label>'+l+'<input name="'+n+'" value="'+esc(v)+'"></label>';

async function ouvrir(uid){
  try{
    const [d,q]=await Promise.all([db().collection('users').doc(uid).get(),db().collection('annonces').where('proprietaireId','==',uid).get()]);
    if(!d.exists)return dire('Profil introuvable');
    const u=d.data(), annonces=q.docs.map(x=>({id:x.id,...x.data()}));
    $('#fm')?.remove();
    const m=document.createElement('div');m.id='fm';
    m.innerHTML='<button data-x="fermer">← Retour</button><div class="c"><h3>Profil</h3><p>'+esc(u.email)+'</p>'
      +(u.logoUrl?'<span class="p"><img src="'+esc(u.logoUrl)+'"></span>':'')
      +'<label>Photo / logo<input type="file" accept="image/*" name="logo"></label>'
      +champ('nom','Nom',u.nom)+champ('tel','Téléphone',u.tel)+champ('raisonSociale','Raison sociale',u.raisonSociale)
      +'<button data-x="profil">Enregistrer le profil</button></div>'
      +'<h3>Annonces ('+annonces.length+')</h3><a class="b" target="_blank" href="publier.html?pour='+encodeURIComponent(uid)+'">➕ Nouvelle annonce pour ce membre</a>'
      +annonces.map(a=>'<div class="c" data-id="'+esc(a.id)+'">'+champ('titre','Titre',a.titre)+champ('prix','Prix (FCFA)',a.prix)+champ('quartier','Quartier',a.quartier)
        +'<label>Description<textarea name="description" rows="4">'+esc(a.description)+'</textarea></label>'
        +(a.photos||[]).map((p,i)=>'<span class="p"><img src="'+esc(p)+'"><button data-x="retirer" data-i="'+i+'">×</button></span>').join('')
        +'<label>Ajouter des images<input type="file" accept="image/*" multiple name="photos"></label><button data-x="annonce">Enregistrer l\'annonce</button></div>').join('');
    document.body.appendChild(m);
    m.onclick=async e=>{
      const b=e.target.closest('[data-x]');if(!b)return;
      const x=b.dataset.x, bloc=b.closest('.c'), val=n=>$('[name="'+n+'"]',bloc).value.trim();
      if(x==='fermer')return m.remove();
      b.disabled=true;
      try{
        if(x==='profil'){
          const maj={nom:val('nom'),tel:val('tel'),raisonSociale:val('raisonSociale')};
          const f=$('[name="logo"]',bloc).files[0];if(f)maj.logoUrl=await envoyer(f);
          await db().collection('users').doc(uid).update(maj);
          const copie={proprietaireNom:maj.nom,proprietaireTel:maj.tel,proprietaireRaisonSociale:maj.raisonSociale};
          if(maj.logoUrl)copie.proprietaireLogoUrl=maj.logoUrl;
          for(const a of annonces)await db().collection('annonces').doc(a.id).update(copie);
        }else{
          const a=annonces.find(y=>y.id===bloc.dataset.id), ref=db().collection('annonces').doc(a.id);
          if(x==='retirer'){
            if(!confirm('Retirer cette image ?'))return;
            await ref.update({photos:a.photos.filter((p,i)=>i!==+b.dataset.i)});
          }else{
            const maj={titre:val('titre'),quartier:val('quartier'),description:val('description')};
            if(val('prix')!=='')maj.prix=Number(val('prix').replace(/\s/g,''));
            if(Number.isNaN(maj.prix))throw new Error('prix invalide');
            const fs=[...$('[name="photos"]',bloc).files];
            if(fs.length){const urls=[];for(const f of fs)urls.push(await envoyer(f));maj.photos=[...(a.photos||[]),...urls];}
            await ref.update(maj);
          }
        }
        dire('✅ Enregistré');ouvrir(uid);
      }catch(err){erreur(err);}finally{b.disabled=false;}
    };
  }catch(e){erreur(e);}
}
document.addEventListener('click',e=>{
  const c=e.target.closest('#connexionsBody td[data-uid]');if(c)return ouvrir(c.dataset.uid);
  const t=e.target.closest('#usersTableBody td');if(t&&t.cellIndex===1)ouvrir(t.parentNode.cells[0].title);
});
})();
