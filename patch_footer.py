import re,sys
p='index.html'
s=open(p,encoding='utf-8').read()
if 'mgQrPetit' in s:
    print("deja applique"); sys.exit(1)

css=r'''<style>/* mg-footer-qr */
.mg-qr-card{display:flex;gap:14px;align-items:center;background:#fff;color:#1A2332;border-radius:20px;margin:18px 14px;padding:14px;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.18)}
.mg-qr-card canvas{width:108px;height:108px;flex:none;border:1px solid #e5e7eb;border-radius:12px;padding:4px;background:#fff}
.mg-qr-card h3{margin:0 0 6px;font-size:18px;color:#1A2332}
.mg-qr-card p{margin:0;font-size:14px;line-height:1.45;color:#5b6472}
.mg-foot{background:#0b3d2e;border-radius:28px;margin:6px 6px 14px;padding:26px 20px;text-align:center;color:#fff}
.mg-foot h3{font-size:22px;margin:0 0 12px;color:#fff}
.mg-foot .mg-desc{text-align:justify;text-justify:inter-word;hyphens:auto;-webkit-hyphens:auto;line-height:1.55;font-size:15px;opacity:.93;margin:0 0 18px}
.mg-ico{width:48px;height:48px;border-radius:50%;background:#fff;display:inline-flex;align-items:center;justify-content:center;margin:0 8px;text-decoration:none;font-size:24px}
.mg-foot h4{letter-spacing:2px;font-size:17px;margin:24px 0 4px;color:#fff;text-transform:uppercase}
.mg-foot h4::after{content:"";display:block;width:56px;height:4px;border-radius:2px;background:#10b981;margin:8px auto 4px}
.mg-liens a{display:block;color:#fff;padding:12px 0;font-size:17px;text-decoration:none}
.mg-legal{margin-top:18px;padding-top:14px;border-top:1px solid rgba(255,255,255,.15)}
.mg-qr-ov{position:fixed;inset:0;z-index:100001;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px}
.mg-qr-box{background:#fff;color:#1A2332;border-radius:24px;padding:24px 20px;width:100%;max-width:340px;text-align:center}
.mg-qr-box h3{margin:0 0 14px;font-size:20px;color:#1A2332}
.mg-qr-box canvas{width:100%;max-width:260px;height:auto}
.mg-qr-box small{display:block;margin:12px 0 16px;color:#5b6472;word-break:break-all;font-size:13px}
.mg-qr-box button{border:0;border-radius:14px;padding:12px 22px;font-size:16px;font-weight:700;margin:0 5px;cursor:pointer}
.mg-b1{background:#0F6E56;color:#fff}.mg-b2{background:#eee;color:#1A2332}
</style>
'''
n=s.count('</head>'); print("head:",n)
s=s.replace('</head>',css+'</head>',1)

carte='''  <div class="mg-qr-card" id="mgQrCarte" role="button" tabindex="0" aria-label="Agrandir le QR code de MALAGA">
    <canvas id="mgQrPetit" width="220" height="220"></canvas>
    <div><h3>📲 QR code de MALAGA</h3><p>Touchez pour agrandir, scanner ou partager l'application.</p></div>
  </div>

'''
foot_new='''  <footer class="footer">
    <div class="mg-foot">
      <h3>MALAGA 🇬🇦</h3>
      <p class="mg-desc" lang="fr">Trouvez ou publiez un logement à louer au Gabon : parcourez la carte et les annonces, contactez directement les propriétaires par appel ou WhatsApp, et demandez une visite en toute simplicité.</p>
      <div>
        <a class="mg-ico" href="mailto:malagagabon@gmail.com" aria-label="Écrire un e-mail">✉️</a>
        <a class="mg-ico" href="https://wa.me/24160141924" target="_blank" rel="noopener" aria-label="WhatsApp">💬</a>
      </div>
      <h4>Liens rapides</h4>
      <div class="mg-liens">
        <a href="index.html">Accueil</a>
        <a href="#statsSection" data-clic="bnCarte">Carte</a>
        <a href="#liste-annonces">Toutes les annonces</a>
        <a href="#" data-clic="bnFavoris">Favoris</a>
        <a href="connexion.html?inscription=1&role=proprietaire">Publier une annonce</a>
      </div>
      <div class="mg-legal">
        <p>📞 +241 60 14 19 24 &nbsp;|&nbsp; ✉️ malagagabon@gmail.com</p>
        <p style="color:rgba(255,255,255,.5);font-size:11px;margin-top:8px;">MALAGA © 2026 — Libreville, Gabon</p>
        <p style="font-size:11px;margin-top:8px;">
          <a href="mentions-legales.html" style="color:rgba(255,255,255,.6);">Mentions légales</a> ·
          <a href="confidentialite.html" style="color:rgba(255,255,255,.6);">Confidentialité</a> ·
          <a href="cgu.html" style="color:rgba(255,255,255,.6);">CGU</a>
        </p>
        <p style="font-size:10.5px;color:rgba(255,255,255,.4);margin-top:4px;">
          Application développée par KOZANGUE ESSONO Patrick Bertin —
          <a href="mentions-legales.html" style="color:rgba(255,255,255,.55);">PC-INFORMATIQUE</a>
        </p>
      </div>
    </div>
  </footer>'''
m=re.search(r'  <footer class="footer">.*?</footer>',s,re.S)
print("footer:",1 if m else 0)
if not m: sys.exit(1)
s=s[:m.start()]+carte+foot_new+s[m.end():]

js=r'''<script type="module">
import { dessinerQRCode } from "./malaga-id.js";
const URL_APP = "https://malagagabon-dot.github.io/malaga-gabon/";
const petit = document.getElementById("mgQrPetit");
if (petit) dessinerQRCode(petit, URL_APP, 220).catch(function (e) { console.warn("QR indisponible", e); });
function ouvrirQR() {
  const ov = document.createElement("div");
  ov.className = "mg-qr-ov";
  ov.innerHTML = '<div class="mg-qr-box"><h3>MALAGA</h3><canvas id="mgQrGrand"></canvas><small>' + URL_APP + '</small><button class="mg-b1" id="mgQrPartager">Partager</button><button class="mg-b2" id="mgQrFermer">Fermer</button></div>';
  document.body.appendChild(ov);
  dessinerQRCode(document.getElementById("mgQrGrand"), URL_APP, 520).catch(function () {});
  function fermer() { ov.remove(); }
  ov.addEventListener("click", function (e) { if (e.target === ov) fermer(); });
  document.getElementById("mgQrFermer").addEventListener("click", fermer);
  document.getElementById("mgQrPartager").addEventListener("click", async function () {
    try {
      if (navigator.share) await navigator.share({ title: "MALAGA", text: "Trouvez un logement à louer au Gabon avec MALAGA", url: URL_APP });
      else { await navigator.clipboard.writeText(URL_APP); this.textContent = "Lien copié"; }
    } catch (e) {}
  });
}
const carte = document.getElementById("mgQrCarte");
if (carte) {
  carte.addEventListener("click", ouvrirQR);
  carte.addEventListener("keydown", function (e) { if (e.key === "Enter") ouvrirQR(); });
}
document.querySelectorAll("[data-clic]").forEach(function (a) {
  a.addEventListener("click", function (e) {
    const cible = document.getElementById(a.getAttribute("data-clic"));
    if (cible) { e.preventDefault(); cible.click(); }
  });
});
</script>
'''
print("body:",s.count('</body>'))
s=s.replace('</body>',js+'</body>',1)
open(p,'w',encoding='utf-8').write(s)
