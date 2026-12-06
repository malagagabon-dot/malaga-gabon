/* MALAGA — notifications PRO : sonnerie, vibration, volume, ne pas déranger (vibration : Android seulement) */
(function(){
  'use strict';
  var KEY='malaga_notif_pro';
  function load(){try{var s=JSON.parse(localStorage.getItem(KEY)||'{}');return{sound:s.sound!==false,vibration:s.vibration!==false,volume:typeof s.volume==='number'?s.volume:65,dnd:{on:!!(s.dnd&&s.dnd.on),from:(s.dnd&&s.dnd.from)||'22:00',to:(s.dnd&&s.dnd.to)||'07:00'}};}catch(e){return{sound:true,vibration:true,volume:65,dnd:{on:false,from:'22:00',to:'07:00'}};}}
  var S=load();
  function save(){
    try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}
    try{if('serviceWorker' in navigator&&window.caches){navigator.serviceWorker.ready.then(function(reg){return caches.open('malaga-notif-settings').then(function(c){return c.put(reg.scope+'__notif_settings__',new Response(JSON.stringify(S),{headers:{'Content-Type':'application/json'}}));});}).catch(function(){});}}catch(e){}
  }
  function mins(h){var p=String(h||'0:0').split(':');return (parseInt(p[0],10)||0)*60+(parseInt(p[1],10)||0);}
  function inDnd(){if(!S.dnd.on)return false;var d=new Date(),n=d.getHours()*60+d.getMinutes(),a=mins(S.dnd.from),b=mins(S.dnd.to);return a<=b?(n>=a&&n<b):(n>=a||n<b);}
  function vol(){return Math.max(0.02,Math.min(0.5,S.volume/100*0.35));}
  var VIB={like:[100,50,100,50,200],visite:[80,40,80,40,240],message:[120,60,120],alert:[300,100,300,100,300,100,500],'default':[200,100,200]};
  var NOTES={like:[[523,.1,0],[659,.1,.12],[784,.15,.25]],visite:[[440,.05,0],[880,.05,.07],[1320,.12,.15],[880,.08,.3]],message:[[880,.08,0],[1100,.1,.1],[880,.08,.22]],alert:[[330,.15,0],[330,.15,.18],[330,.15,.36],[523,.25,.55]],'default':[[660,.07,0],[880,.12,.1]]};
  function typeDe(t){t=String(t||'').toLowerCase();if(/urgent|alerte/.test(t))return'alert';if(/like|aim/.test(t))return'like';if(/visite|rdv|rendez|serv/.test(t))return'visite';if(/message/.test(t))return'message';return'default';}
  function mode(type){var calme=inDnd()&&type!=='alert';return{sound:S.sound&&!calme,vib:S.vibration&&!calme};}
  var ctx=null;
  function unlock(){try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume();}catch(e){}}
  document.addEventListener('touchstart',unlock,{passive:true});document.addEventListener('click',unlock);
  function jouer(type,sansVib){
    type=NOTES[type]?type:'default';var m=mode(type);
    if(m.vib&&!sansVib&&navigator.vibrate){try{navigator.vibrate(VIB[type]);}catch(e){}}
    if(!m.sound)return;
    try{unlock();if(!ctx)return;NOTES[type].forEach(function(n){var o=ctx.createOscillator(),g=ctx.createGain();o.connect(g);g.connect(ctx.destination);o.type=type==='alert'?'sawtooth':'sine';var t=ctx.currentTime+n[2];o.frequency.setValueAtTime(n[0],t);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol(),t+0.01);g.gain.exponentialRampToValueAtTime(0.001,t+n[1]);o.start(t);o.stop(t+n[1]+0.02);});}catch(e){}
  }
  function afficher(titre,corps,url){
    var type=typeDe(titre+' '+corps),m=mode(type);
    var ok=('Notification' in window)&&Notification.permission==='granted';
    if(!ok){jouer(type);return;}
    if(!('serviceWorker' in navigator)){try{new Notification(titre,{body:corps});}catch(e){}jouer(type);return;}
    var ready=Promise.race([navigator.serviceWorker.ready,new Promise(function(_,r){setTimeout(r,1500);})]);
    ready.then(function(reg){
      var o={body:corps,icon:'img/icon-192-v2.png',badge:'img/icon-192-v2.png',tag:'malaga-'+type,renotify:true,data:{url:url||'./index.html'}};
      if(m.vib)o.vibrate=VIB[type];
      if(!m.sound&&!m.vib)o.silent=true;
      return reg.showNotification(titre,o);
    }).then(function(){jouer(type,true);}).catch(function(){try{new Notification(titre,{body:corps});}catch(e){}jouer(type);});
  }
  window.malagaNotif={jouer:jouer,afficher:afficher,mode:mode,type:typeDe};
  /* ---------- Réglages dans la page Paramètres ---------- */
  var RS='display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-top:1px solid #f0f0f0;';
  function row(l,s,c){return '<div style="'+RS+'"><div><strong style="font-size:14px;">'+l+'</strong><div style="font-size:12px;color:#777;">'+s+'</div></div>'+c+'</div>';}
  function chk(id,on){return '<input type="checkbox" id="'+id+'"'+(on?' checked':'')+' style="transform:scale(1.4);accent-color:#009E60;">';}
  var BS='flex:1;padding:11px;border-radius:12px;border:none;background:#009E60;color:#fff;font-weight:700;font-size:13px;';
  function box(){
    var el=document.createElement('section');el.id='malagaNotifPro';
    el.style.cssText='margin:14px 0;padding:14px;border:1px solid #e5e7eb;border-radius:14px;background:#fff;color:#1A2332;';
    el.innerHTML='<div style="font-weight:800;font-size:15px;margin-bottom:6px;">⚙️ Son, vibration & silence</div><div id="mnPerm" style="font-size:12px;margin-bottom:6px;"></div>'
      +row('🔊 Sonnerie','Son quand le site est ouvert',chk('mnSound',S.sound))
      +row('📳 Vibration','Android uniquement',chk('mnVib',S.vibration))
      +row('🔉 Volume','<input type="range" id="mnVol" min="10" max="100" value="'+S.volume+'" style="width:150px;accent-color:#009E60;">','')
      +row('🌙 Ne pas déranger','Sauf alertes urgentes',chk('mnDnd',S.dnd.on))
      +row('De / À','<span><input type="time" id="mnFrom" value="'+S.dnd.from+'"> <input type="time" id="mnTo" value="'+S.dnd.to+'"></span>','')
      +'<div style="display:flex;gap:8px;margin-top:10px;"><button type="button" id="mnTest" style="'+BS+'">▶ Tester le son</button><button type="button" id="mnTestN" style="'+BS+'">🔔 Tester une notif</button></div>';
    el.addEventListener('change',function(e){var t=e.target.id;
      if(t==='mnSound')S.sound=e.target.checked;else if(t==='mnVib'){S.vibration=e.target.checked;if(S.vibration&&navigator.vibrate)try{navigator.vibrate(120);}catch(x){}}
      else if(t==='mnDnd')S.dnd.on=e.target.checked;else if(t==='mnFrom')S.dnd.from=e.target.value;else if(t==='mnTo')S.dnd.to=e.target.value;
      save();});
    el.addEventListener('input',function(e){if(e.target.id==='mnVol'){S.volume=parseInt(e.target.value,10)||65;save();}});
    el.addEventListener('click',function(e){
      if(e.target.id==='mnTest')jouer('default');
      if(e.target.id==='mnTestN'){if(!('Notification' in window)||Notification.permission!=='granted'){alert('Activez d\'abord les notifications ci-dessus.');return;}afficher('MALAGA 🔔','Test de notification — tout fonctionne !');}
    });
    return el;
  }
  function perm(){
    var d=document.getElementById('mnPerm');if(!d)return;
    if(!('Notification' in window)){d.style.color='#b45309';d.textContent='📱 iPhone : ajoutez d\'abord MALAGA à l\'écran d\'accueil (Partager → Sur l\'écran d\'accueil).';}
    else if(Notification.permission==='denied'){d.style.color='#b91c1c';d.textContent='🚫 Notifications bloquées : touchez le cadenas près de l\'adresse → Autorisations → Notifications → Autoriser.';}
    else if(Notification.permission==='default'){d.style.color='#b45309';d.textContent='🔔 Notifications pas encore activées (interrupteur ci-dessus).';}
    else{d.style.color='#047857';d.textContent='✅ Notifications autorisées.';}
  }
  function inserer(){
    var sw=document.getElementById('switchNotifs');if(!sw||document.getElementById('malagaNotifPro'))return perm();
    var n=sw;while(n.parentElement&&!n.parentElement.querySelector(':scope > h2'))n=n.parentElement;
    var sec=n.parentElement;if(!sec||!sec.parentNode)return;
    sec.parentNode.insertBefore(box(),sec.nextSibling);perm();
  }
  var essais=0;var iv=setInterval(function(){inserer();if(document.getElementById('malagaNotifPro')){perm();}if(++essais>40)clearInterval(iv);},700);
  document.addEventListener('change',function(e){if(e.target&&e.target.id==='switchNotifs'){setTimeout(function(){if('Notification' in window&&Notification.permission==='granted'&&window.malagaEnregistrerToken)window.malagaEnregistrerToken();},1500);}});
  save();
})();
