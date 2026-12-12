import re,sys
p='index.html'
s=open(p,encoding='utf-8').read()
if 'mgFb' in s:
    print("deja applique"); sys.exit(1)
FB='<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path fill="#1877F2" d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>'
GM='<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M3.5 19H7V10.6L2 6.9v10.6A1.5 1.5 0 0 0 3.5 19z"/><path fill="#34A853" d="M17 19h3.5a1.5 1.5 0 0 0 1.5-1.5V6.9l-5 3.7z"/><path fill="#FBBC04" d="M17 5.5v5.1l5-3.7V6c0-1.9-2.2-3-3.7-1.8z"/><path fill="#EA4335" d="M7 10.6V5.5L12 9.2l5-3.7v5.1L12 14.3z"/><path fill="#C5221F" d="M2 6v.9l5 3.7V5.5L5.7 4.5C4.2 3.4 2 4.5 2 6z"/></svg>'
WA='<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>'
bloc='''      <div>
        <a class="mg-ico" href="#" id="mgFb" aria-label="Facebook (bientôt disponible)">'''+FB+'''</a>
        <a class="mg-ico" href="mailto:malagagabon@gmail.com" aria-label="Écrire un e-mail (Gmail)">'''+GM+'''</a>
        <a class="mg-ico" href="https://wa.me/24160141924" target="_blank" rel="noopener" aria-label="WhatsApp">'''+WA+'''</a>
      </div>'''
m=re.search(r'      <div>\s*<a class="mg-ico" href="mailto:.*?</div>',s,re.S)
print("icones:",1 if m else 0)
if not m: sys.exit(1)
s=s[:m.start()]+bloc+s[m.end():]
old='<p>📞 +241 60 14 19 24 &nbsp;|&nbsp; ✉️ malagagabon@gmail.com</p>'
print("contact:",s.count(old))
s=s.replace(old,'<p>📞 +241 60 14 19 24</p>\n        <p style="margin-top:4px;">✉️ malagagabon@gmail.com</p>',1)
css='<style>/* mg-icones */.mg-ico svg{display:block}.mg-qr-box small{font-size:11.5px;word-break:normal;overflow-wrap:anywhere}.mg-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:96px;background:#1A2332;color:#fff;padding:10px 18px;border-radius:20px;font-size:14px;z-index:100002;box-shadow:0 2px 10px rgba(0,0,0,.35)}</style>\n'
print("head:",s.count('</head>')); s=s.replace('</head>',css+'</head>',1)
js='''<script>
document.getElementById("mgFb")?.addEventListener("click",function(e){e.preventDefault();var t=document.createElement("div");t.className="mg-toast";t.textContent="Page Facebook bientôt disponible";document.body.appendChild(t);setTimeout(function(){t.remove()},2500);});
</script>
'''
i=s.rfind('</body>'); print("body:",1 if i>-1 else 0)
s=s[:i]+js+s[i:]
open(p,'w',encoding='utf-8').write(s)
