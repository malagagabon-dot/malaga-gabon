/* MALAGA — panneau « Choisissez ce que vous recevez » (interrupteurs par type) */
(function(){
  'use strict';
  var KEY='malaga_notif_types', bypass=false;
  var TYPES=[
    ['like','❤️','Likes sur vos annonces','Quand quelqu\'un aime une annonce'],
    ['visite','📅','Visites & rendez-vous','Demandes et confirmations'],
    ['message','💬','Messages','Réponses des propriétaires et chercheurs'],
    ['alert','🚨','Alertes importantes','Infos urgentes sur vos annonces'],
    ['default','📰','Actualités MALAGA','Nouveautés de la plateforme']
  ];
  function load(){try{return JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){return{};}}
  function on(t){return load()[t]!==false;}
  function save(o){try{localStorage.setItem(KEY,JSON.stringify(o));}catch(e){}}
  function granted(){return ('Notification' in window)&&Notification.permission==='granted';}

  /* filtre : les types désactivés ne sonnent / n'affichent plus */
  var n=0,iv=setInterval(function(){
    var m=window.malagaNotif;
    if(m&&!m.__p){var a=m.afficher;
      m.afficher=function(t,c,u){var ty=m.type(String(t||'')+' '+String(c||''));if(!on(ty))return;return a.apply(this,arguments);};
      m.__p=1;clearInterval(iv);}
    if(++n>40)clearInterval(iv);
  },500);

  function css(){
    if(document.getElementById('mnPanelCss'))return;
    var s=document.createElement('style');s.id='mnPanelCss';
    s.textContent='#mnPanel{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center}'
    +'#mnPanel .mnBox{width:100%;max-width:520px;max-height:92vh;overflow:auto;background:#0f1a2b;color:#fff;border-radius:22px 22px 0 0;padding:18px 14px calc(18px + env(safe-area-inset-bottom,0px))}'
    +'#mnPanel h3{margin:0 0 12px;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;color:#9fb3c8}'
    +'#mnPanel .mnRow{display:flex;align-items:center;gap:12px;padding:12px;margin-bottom:9px;border:1px solid #1f3350;border-radius:14px;background:#16253b}'
    +'#mnPanel .mnRow.on{border-color:#009E60;background:#0d2f2a}'
    +'#mnPanel .mnIco{font-size:24px;width:42px;height:42px;display:flex;align-items:center;justify-content:center;background:#1c2f4a;border-radius:12px}'
    +'#mnPanel .mnTxt{flex:1}#mnPanel .mnTxt b{display:block;font-size:15px}#mnPanel .mnTxt span{font-size:12px;color:#9fb3c8}'
    +'#mnPanel .mnSw{position:relative;width:50px;height:28px;flex:none}#mnPanel .mnSw input{opacity:0;width:100%;height:100%;margin:0;position:absolute;z-index:2}'
    +'#mnPanel .mnSw i{position:absolute;inset:0;background:#33445c;border-radius:20px;transition:.2s}'
    +'#mnPanel .mnSw i:after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;background:#fff;border-radius:50%;transition:.2s}'
    +'#mnPanel .mnSw input:checked+i{background:#009E60}#mnPanel .mnSw input:checked+i:after{left:25px}'
    +'#mnPanel .mnGo{width:100%;margin-top:6px;padding:15px;border:none;border-radius:16px;background:linear-gradient(90deg,#009E60,#FCD116);color:#0b1626;font-weight:800;font-size:16px}'
    +'#mnPanel .mnLater{display:block;width:100%;margin-top:10px;background:none;border:none;color:#9fb3c8;font-size:14px;padding:8px}'
    +'#mnPanel .mnWarn{font-size:12px;color:#ffb4a8;margin:0 0 10px}';
    document.head.appendChild(s);
  }
  function fermer(){var p=document.getElementById('mnPanel');if(p)p.remove();}
  function activer(){
    var d=document.getElementById('drawerNotifs');
    if(('Notification' in window)&&Notification.permission==='default'&&d&&/activer/i.test(d.textContent)){
      var al=window.alert;window.alert=function(){};bypass=true;d.click();bypass=false;
      setTimeout(function(){window.alert=al;},3000);
    }else if(('Notification' in window)&&Notification.permission==='default'){
      try{Notification.requestPermission();}catch(e){}
    }
    fermer();
  }
  function ouvrir(){
    fermer();css();
    var o=load(),denied=('Notification' in window)&&Notification.permission==='denied';
    var h='<div class="mnBox"><h3>Choisissez ce que vous recevez</h3>';
    if(denied)h+='<p class="mnWarn">Les notifications sont bloquées dans les réglages du navigateur. Autorisez-les pour ce site.</p>';
    TYPES.forEach(function(t){var c=o[t[0]]!==false;
      h+='<label class="mnRow'+(c?' on':'')+'"><div class="mnIco">'+t[1]+'</div><div class="mnTxt"><b>'+t[2]+'</b><span>'+t[3]+'</span></div>'
      +'<span class="mnSw"><input type="checkbox" data-t="'+t[0]+'"'+(c?' checked':'')+'><i></i></span></label>';});
    h+='<button type="button" class="mnGo" id="mnGo">'+(granted()?'✅ Enregistrer':'🔔 Activer mes notifications')+'</button>'
      +'<button type="button" class="mnLater" id="mnLater">Plus tard — ne pas activer</button></div>';
    var p=document.createElement('div');p.id='mnPanel';p.innerHTML=h;document.body.appendChild(p);
    p.addEventListener('click',function(e){if(e.target===p)fermer();});
    p.addEventListener('change',function(e){var t=e.target.getAttribute&&e.target.getAttribute('data-t');if(!t)return;
      var s=load();s[t]=e.target.checked;save(s);e.target.closest('.mnRow').classList.toggle('on',e.target.checked);});
    p.querySelector('#mnLater').onclick=fermer;
    p.querySelector('#mnGo').onclick=function(){granted()?fermer():activer();};
  }
  window.malagaNotifPanel={ouvrir:ouvrir};

  window.malagaPrefs=ouvrir;
  /* intercepte le lien du menu avant le code existant */
  document.addEventListener('click',function(e){
    if(bypass||!e.target.closest)return;
    if(e.target.closest('#mnPanel'))return;
    var el=e.target.closest('#drawerNotifs,button,a,[role="button"]');if(!el)return;
    var tx=(el.textContent||'').trim();
    if(el.id==='drawerNotifs'||(el.id!=='btnAlertes'&&tx.indexOf('🔔')===0&&tx.length<=3)){
      e.preventDefault();e.stopImmediatePropagation();ouvrir();
    }
  },true);
})();
