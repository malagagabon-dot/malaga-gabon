import sys
p='index.html'
s=open(p,encoding='utf-8').read()
if 'mgBtnAnn' in s:
    print("deja applique"); sys.exit(1)
a='<div class="liste-col">'
print("liste-col:",s.count(a))
if s.count(a)!=1: sys.exit(1)
s=s.replace(a,'<div class="liste-col mg-repli">',1)
css='''<style>/* mgBtnAnn */
.liste-col.mg-repli>*:not(.section-header){display:none!important}
.liste-col>.section-header.mg-btn-ann{display:grid!important;grid-template-columns:1fr 38px;align-items:center;column-gap:8px;cursor:pointer;background:#1E40AF;border:2px solid #60A5FA;border-radius:18px;padding:16px 16px 16px 20px;margin:8px 0 14px;box-shadow:0 2px 10px rgba(0,0,0,.3);-webkit-tap-highlight-color:transparent}
.mg-btn-ann h2{grid-column:1;grid-row:1;margin:0;text-align:center;font-size:21px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#fff!important;line-height:1.2}
.mg-btn-ann #count-annonces{grid-column:1;grid-row:2;text-align:center;color:#BFDBFE!important;font-size:14px;margin-top:6px}
.mg-fleche{grid-column:2;grid-row:1/3;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.18);color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;transition:transform .25s}
.liste-col:not(.mg-repli) .mg-fleche{transform:rotate(180deg)}
</style>
'''
print("head:",s.count('</head>')); s=s.replace('</head>',css+'</head>',1)
js='''<script>
(function(){
var col=document.querySelector(".liste-col"),h2=document.getElementById("liste-annonces");
if(!col||!h2)return;
var bar=h2.parentElement;
bar.classList.add("mg-btn-ann");bar.setAttribute("role","button");bar.setAttribute("tabindex","0");bar.setAttribute("aria-expanded","false");
var f=document.createElement("span");f.className="mg-fleche";f.textContent="\\u25BC";f.setAttribute("aria-hidden","true");bar.appendChild(f);
function maj(){bar.setAttribute("aria-expanded",col.classList.contains("mg-repli")?"false":"true");}
function ouvrir(){col.classList.remove("mg-repli");maj();}
function basculer(){col.classList.toggle("mg-repli");maj();}
bar.addEventListener("click",basculer);
bar.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();basculer();}});
document.querySelectorAll('a[href="#liste-annonces"]').forEach(function(a){a.addEventListener("click",function(){ouvrir();setTimeout(function(){bar.scrollIntoView({behavior:"smooth",block:"start"});},60);});});
var g=document.getElementById("liste-annonces-grille");
if(g){var o=g.scrollIntoView;g.scrollIntoView=function(){ouvrir();return o.apply(this,arguments);};}
})();
</script>
'''
i=s.rfind('</body>'); print("body:",1 if i>-1 else 0)
if i<0: sys.exit(1)
s=s[:i]+js+s[i:]
open(p,'w',encoding='utf-8').write(s)
