p='guide.js'
s=open(p,encoding='utf-8').read()
css=""".mg-g-card h3{text-align:center;padding:0 56px}.mg-g-body h4{text-align:center;margin:18px 0 10px}.mg-g-intro{text-align:center;text-wrap:balance}.mg-g-body ol{padding-left:26px;margin:0 0 6px}.mg-g-body li{text-align:justify;text-justify:inter-word;hyphens:auto;-webkit-hyphens:auto;line-height:1.5;margin-bottom:7px}.mg-g-step{align-items:center}.mg-g-step>div{flex:1;min-width:0}.mg-g-step b{text-align:center;margin-bottom:4px}.mg-g-step small{text-align:justify;text-justify:inter-word;hyphens:auto;-webkit-hyphens:auto;line-height:1.45}.mg-g-fork{text-align:center}.mg-g-back{display:block;text-align:left}.mg-g-body>h4:first-of-type{margin-top:6px}"""
k='function openGuide(){'
a="var st3=document.createElement(\"style\");st3.textContent=\""+css+"\";document.head.appendChild(st3);\n"
print("insertion:",s.count(k))
s=s.replace(k,a+k,1)
m='modal.className="mg-g-modal";'
print("lang:",s.count(m))
s=s.replace(m,m+'modal.setAttribute("lang","fr");',1)
open(p,'w',encoding='utf-8').write(s)
