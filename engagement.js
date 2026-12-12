/* MALAGA — engagement.js
   Mesure l'engagement : temps actif, défilement, boutons utilisés, étapes des
   formulaires, erreurs vues et porte d'entrée (source de trafic).
   Écrit dans "visites" (type "engagement") avec les mêmes champs que tracking.js ;
   le détail est dans "titre" (JSON). Aucune saisie du visiteur n'est enregistrée. */
import { db, auth, addDoc, collection, serverTimestamp } from "./firebase-config.js";
import * as CFG from "./firebase-config.js";
(function () {
  var page = (location.pathname.split("/").pop() || "index").replace(/\.html$/i, "") || "index";
  if (page === "admin" || window.__malagaEng) return;
  window.__malagaEng = true;

  function sid() {
    try { var id = sessionStorage.getItem("malaga_session");
      if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem("malaga_session", id); }
      return id; } catch (e) { return "s" + Date.now().toString(36); }
  }
  function vid() {
    try { var v = localStorage.getItem("malaga_vid");
      if (!v) { v = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem("malaga_vid", v); }
      return v; } catch (e) { return null; }
  }
  function appareil() {
    try {
      var ua = navigator.userAgent || "";
      var type = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? "Tablette" : /Mobi|Android|iPhone|iPod/i.test(ua) ? "Mobile" : "Ordinateur";
      var os = /Android/i.test(ua) ? "Android" : /iPhone|iPad|iPod/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "macOS" : /Linux/i.test(ua) ? "Linux" : "Autre";
      var nav = /Edg\//i.test(ua) ? "Edge" : /OPR|Opera/i.test(ua) ? "Opera" : /SamsungBrowser/i.test(ua) ? "Samsung Internet" : /Firefox|FxiOS/i.test(ua) ? "Firefox" : /Chrome|CriOS/i.test(ua) ? "Chrome" : /Safari/i.test(ua) ? "Safari" : "Autre";
      return type + " · " + os + " · " + nav;
    } catch (e) { return null; }
  }
  sid(); vid();

  /* Porte d'entrée : lue une seule fois, à la première page de la session */
  function source() {
    try {
      var k = sessionStorage.getItem("malaga_src");
      if (k) return JSON.parse(k);
      var q = new URLSearchParams(location.search);
      var us = q.get("utm_source") || q.get("src") || q.get("ref");
      var camp = q.get("utm_campaign") || q.get("camp") || "";
      var ref = document.referrer || "";
      var host = ""; try { host = new URL(ref).hostname.replace(/^www\./, ""); } catch (e) {}
      var app = /^android-app:\/\/([^\/]+)/i.exec(ref);
      var apps = { "com.facebook.katana": "Facebook", "com.facebook.lite": "Facebook", "com.facebook.orca": "Messenger", "com.instagram.android": "Instagram", "com.zhiliaoapp.musically": "TikTok", "com.ss.android.ugc.trill": "TikTok", "com.whatsapp": "WhatsApp", "com.whatsapp.w4b": "WhatsApp", "org.telegram.messenger": "Telegram", "com.google.android.gm": "Gmail", "com.google.android.googlequicksearchbox": "Google", "com.twitter.android": "X", "com.linkedin.android": "LinkedIn" };
      var sites = [[/facebook|fb\.me|fb\.com/, "Facebook"], [/instagram/, "Instagram"], [/tiktok/, "TikTok"], [/whatsapp|wa\.me/, "WhatsApp"], [/google\./, "Google"], [/bing\.|duckduckgo|yahoo\./, "Moteur de recherche"], [/youtube|youtu\.be/, "YouTube"], [/(^|\.)t\.co$|twitter|(^|\.)x\.com$/, "X"], [/t\.me|telegram/, "Telegram"], [/linkedin/, "LinkedIn"]];
      var label = "";
      if (us) label = us.toLowerCase().slice(0, 24);
      else if (app) label = apps[app[1]] || ("App " + app[1].split(".").slice(-1)[0]);
      else if (window.matchMedia && matchMedia("(display-mode: standalone)").matches) label = "App installée";
      else if (host && host !== location.hostname) {
        for (var i = 0; i < sites.length; i++) { if (sites[i][0].test(host)) { label = sites[i][1]; break; } }
        if (!label) label = host.slice(0, 30);
      } else label = "Direct";
      var r = { r: label, c: camp.slice(0, 24) };
      sessionStorage.setItem("malaga_src", JSON.stringify(r));
      return r;
    } catch (e) { return {}; }
  }
  source();

  /* Blocage : appareil ou compte bloqué par l'admin (onglet Sécurité) */
  function verrou() {
    try {
      if (document.getElementById("malagaVerrou")) return;
      var d = document.createElement("div"); d.id = "malagaVerrou";
      d.style.cssText = "position:fixed;inset:0;z-index:2147483600;background:#111;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;font-family:system-ui,sans-serif";
      d.innerHTML = '<div style="font-size:54px">🚫</div><h2 style="margin:12px 0 6px">Accès suspendu</h2><p style="max-width:320px;opacity:.8">Votre accès à MALAGA a été suspendu pour des raisons de sécurité. Contactez l\'administrateur si vous pensez à une erreur.</p>';
      document.body.appendChild(d);
    } catch (e) {}
  }
  (async function () {
    try {
      if (!CFG.getDoc || !CFG.doc) return;
      var v0 = vid();
      if (v0) { var s0 = await CFG.getDoc(CFG.doc(db, "appareilsBloques", v0)); if (s0.exists()) { verrou(); return; } }
      if (CFG.onAuthStateChanged) CFG.onAuthStateChanged(auth, async function (u) {
        if (!u) return;
        try { var s1 = await CFG.getDoc(CFG.doc(db, "comptesBloques", u.uid)); if (s1.exists()) verrou(); } catch (e) {}
      });
    } catch (e) {}
  })();

  var sec = 0, lastSent = 0, lastAct = Date.now(), scrollMax = 0, actions = {}, etapes = [], dirty = false, mort = false;

  ["click", "touchstart", "keydown", "scroll", "mousemove"].forEach(function (ev) {
    window.addEventListener(ev, function () { lastAct = Date.now(); }, { passive: true, capture: true });
  });
  setInterval(function () { if (document.visibilityState === "visible" && Date.now() - lastAct < 60000) sec++; }, 1000);
  window.addEventListener("scroll", function () {
    var h = document.documentElement.scrollHeight - window.innerHeight;
    if (h > 0) { var p = Math.min(100, Math.round(window.scrollY * 100 / h)); if (p > scrollMax) scrollMax = p; }
  }, { passive: true });

  function libelle(el) {
    var href = (el.getAttribute && el.getAttribute("href")) || "";
    if (/^tel:/i.test(href)) return "Appel";
    if (/wa\.me|whatsapp/i.test(href)) return "WhatsApp";
    if (/^mailto:/i.test(href)) return "Email";
    var l = el.getAttribute("data-track") || el.getAttribute("aria-label") || (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!l) l = el.id || el.tagName.toLowerCase();
    if (/@|\d{5,}/.test(l)) return "(contact)";
    if (l.length > 30 && !el.getAttribute("data-track")) return "Carte / lien long";
    return l.slice(0, 24);
  }
  document.addEventListener("click", function (ev) {
    try {
      var el = ev.target && ev.target.closest && ev.target.closest("button,a,[role=button],[data-track],summary,.btn");
      if (!el) return;
      var l = libelle(el); if (!l) return;
      if (!(l in actions) && Object.keys(actions).length >= 12) return;
      actions[l] = (actions[l] || 0) + 1; dirty = true;
    } catch (e) {}
  }, true);

  function etape(n) { if (etapes.indexOf(n) < 0 && etapes.length < 8) { etapes.push(n); dirty = true; } }
  document.addEventListener("focusin", function (ev) { var t = ev.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== "search") etape("saisie"); }, true);
  document.addEventListener("change", function (ev) { var t = ev.target; if (t && t.type === "file" && t.files && t.files.length) etape("photos"); }, true);
  document.addEventListener("submit", function () { etape("envoi"); }, true);

  if (/publier|connexion|reinitialiser|entreprise/.test(page)) {
    try {
      new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          var txt = "";
          m.addedNodes && m.addedNodes.forEach(function (n) { txt += " " + (n.textContent || n.nodeValue || ""); });
          txt = txt.trim();
          if (!txt || txt.length > 240) return;
          if (!/erreur|échec|echec|invalide|incorrect|impossible|failed/i.test(txt)) return;
          var code = (txt.match(/\[([^\]]{3,90})\]/) || [])[1];
          etape(code ? "erreur:" + code.slice(0, 60) : "erreur");
        });
      }).observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }

  function flush(final) {
    if (mort) return;
    var delta = sec - lastSent;
    if (delta < 1 && !dirty) return;
    if (!final && delta < 5 && !dirty) return;
    var j = { d: delta, s: scrollMax };
    var v = vid(); if (v) j.v = v;
    var sc = source(); if (sc.r) j.r = sc.r; if (sc.c) j.c = sc.c;
    if (Object.keys(actions).length) j.a = actions;
    if (etapes.length) j.e = etapes;
    var txt = JSON.stringify(j);
    if (txt.length > 900) { delete j.a; txt = JSON.stringify(j); }
    lastSent = sec; actions = {}; etapes = []; dirty = false;
    try {
      addDoc(collection(db, "visites"), {
        type: "engagement", cible: page, titre: txt,
        uid: (auth.currentUser && auth.currentUser.uid) || null,
        session: sid(), ville: null, pays: null, region: null,
        appareil: appareil(), dateCreation: serverTimestamp()
      }).catch(function (e) { if (e && e.code === "permission-denied") mort = true; console.warn("engagement :", (e && e.code) || e); });
    } catch (e) {}
  }
  setInterval(function () { flush(false); }, 45000);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(true); });
  window.addEventListener("pagehide", function () { flush(true); });
})();
