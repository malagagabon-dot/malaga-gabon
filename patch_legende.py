p = "legende-types.js"
s = open(p, encoding="utf-8").read()
if "legendeAstuce" in s:
    print("Déjà appliqué"); raise SystemExit
old = "  carte.parentNode.parentNode.insertBefore(lp, carte.parentNode);\n"
new = old + '''  const astuce = document.createElement("div");
  astuce.id = "legendeAstuce";
  astuce.textContent = "Cliquez sur le type d'appartement recherché";
  astuce.style.cssText = "margin:8px 14px -4px;text-align:center;font-size:11px;font-weight:600;line-height:1.2;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
  lp.parentNode.insertBefore(astuce, lp);
'''
assert s.count(old) == 1
open(p, "w", encoding="utf-8").write(s.replace(old, new, 1))
print("OK")
