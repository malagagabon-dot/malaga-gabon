import sys
p = sys.argv[1] if len(sys.argv) > 1 else "index.html"
s = open(p, encoding="utf-8").read()
if "apple-mobile-web-app-capable" in s:
    print("index.html : déjà appliqué")
else:
    old = '  <link rel="manifest" href="manifest.json">\n'
    new = old + '''  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="MALAGA">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="format-detection" content="telephone=no">
  <style>
    html{-webkit-text-size-adjust:100%;}
    /* iPhone uniquement : évite le zoom automatique de Safari sur les champs de saisie */
    @supports (-webkit-touch-callout:none){
      input,select,textarea{font-size:16px !important;}
    }
  </style>
'''
    assert s.count(old) == 1, "ligne manifest introuvable"
    open(p, "w", encoding="utf-8").write(s.replace(old, new, 1))
    print("index.html : OK")
try:
    w = open("sw.js", encoding="utf-8").read()
    if 'malaga-cache-v7"' in w:
        open("sw.js", "w", encoding="utf-8").write(w.replace('malaga-cache-v7"', 'malaga-cache-v8"', 1))
        print("sw.js : cache v8 OK")
    else:
        print("sw.js : version déjà changée ou introuvable")
except FileNotFoundError:
    print("sw.js introuvable")
