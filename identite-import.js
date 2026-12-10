(function () {
  [['btnChoisirSelfie','inputSelfie'],['btnChoisirPieceRecto','inputPieceRecto'],['btnChoisirPieceVerso','inputPieceVerso']].forEach(function (c) {
    var btn = document.getElementById(c[0]), input = document.getElementById(c[1]);
    if (!btn || !input) return;
    var camera = input.getAttribute('capture');
    btn.addEventListener('click', function () { if (camera) input.setAttribute('capture', camera); }, true);
    var imp = document.createElement('button');
    imp.type = 'button';
    imp.className = btn.className;
    imp.style.cssText = btn.style.cssText + ';display:block;margin-top:8px';
    imp.textContent = '🖼️ Importer du téléphone';
    imp.addEventListener('click', function () { input.removeAttribute('capture'); input.click(); });
    btn.insertAdjacentElement('afterend', imp);
  });
})();
