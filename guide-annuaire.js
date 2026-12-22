// Guide dépliable « Importer l’annuaire national » (admin)
(() => {
  const page = document.querySelector("#page-annonces .page-header");
  if (!page) return;
  const d = document.createElement("details");
  d.className = "guide-alaune"; // style fourni par guide-alaune.js
  d.innerHTML = `<summary>🇬🇦 Annuaire national : à quoi ça sert et comment ça marche ?</summary><div>
<p>Ce bouton ajoute en une fois les hôtels, motels, auberges et résidences hôtelières d’une liste tirée d’annuaires publics. Il n’ajoute pas de maisons à louer.</p>
<ol>
<li>Touchez « 🇬🇦 Importer l’annuaire national ».</li>
<li>Vérifiez le nombre annoncé, puis validez. Les établissements déjà présents sont ignorés.</li>
<li>Gardez la page ouverte jusqu’au message « ✅ … importé(s) ».</li>
<li>Complétez ensuite chaque fiche : prix, photos, détails, téléphone.</li>
</ol>
<p class="note">Les fiches sont visibles tout de suite sur le site public, sans prix et marquées « à compléter ». Les informations ne sont pas encore vérifiées.</p></div>`;
  page.after(d);
})();
