"use strict";

/* ================= ÉTAT & STOCKAGE ================= */
const STORE_KEY = "mdp-v1";
const defaultState = {
  accepte: false,
  favoris: [],          // "mal:id" | "plante:id" | "tech:id"
  pharmacie: [],        // ids de plantes en stock
  journal: [],          // {id, date, mal, remede, intensite, note}
  cures: [],            // {id, plante, titre, debut, jours, coches:[]}
  notes: {},            // "mal:id" -> texte
  profil: { grossesse: false, enfant: false },
  theme: "auto",
  taille: 100
};
let S = load();
function load() {
  try { return Object.assign({}, defaultState, JSON.parse(localStorage.getItem(STORE_KEY)) || {}); }
  catch { return { ...defaultState }; }
}
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch {} }
function askConfirm(msg, fn) {
  const m = $("#modal");
  m.innerHTML = `<div class="modal-box"><p>${msg}</p><div class="actions" style="justify-content:center">
    <button class="btn ghost" id="cNo">Annuler</button><button class="btn" id="cYes">Confirmer</button></div></div>`;
  m.hidden = false;
  $("#cNo").onclick = () => { m.hidden = true; };
  $("#cYes").onclick = () => { m.hidden = true; fn(); };
}

/* ================= UTILITAIRES ================= */
const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const plante = id => PLANTES.find(p => p.id === id);
const mal = id => MAUX.find(m => m.id === id);
const tech = id => TECHNIQUES.find(t => t.id === id);
const cat = id => CATEGORIES.find(c => c.id === id);
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const isFav = k => S.favoris.includes(k);
const inLivre = p => LIVRE_IDS.includes(p.id);
const malLivre = m => !!(LIVRE_MAUX[m.id] || m.livre);
function toggleFav(k) {
  S.favoris = isFav(k) ? S.favoris.filter(f => f !== k) : [...S.favoris, k];
  save(); toast(isFav(k) ? "Ajouté aux favoris" : "Retiré des favoris"); render();
}
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2000);
}
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = d => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/* Avertissements selon le profil */
function alertesPlante(p) {
  const out = [];
  if (S.profil.grossesse && p.flags.includes("g")) out.push("Déconseillée pendant la grossesse et l’allaitement");
  if (S.profil.enfant && p.flags.includes("e")) out.push("Prudence ou contre-indication chez l’enfant");
  return out;
}
const flagBadges = p => [
  inLivre(p) ? `<span class="badge b-livre">📖 Livre</span>` : "",
  p.flags.includes("x") ? `<span class="badge b-ext">Externe</span>` : "",
  p.flags.includes("g") ? `<span class="badge b-warn">Grossesse ⚠</span>` : "",
  p.flags.includes("e") ? `<span class="badge b-warn">Enfant ⚠</span>` : ""
].join("");

/* ================= ROUTEUR ================= */
const routes = {
  "": vAccueil, maux: vMaux, mal: vMal, plantes: vPlantes, plante: vPlante,
  techniques: vTechniques, technique: vTechnique, hygiene: vHygiene, urgences: vUrgences,
  outils: vOutils, favoris: vFavoris, journal: vJournal, pharmacie: vPharmacie, cures: vCures,
  recherche: vRecherche, calendrier: vCalendrier, mesures: vMesures, reglages: vReglages,
  apropos: vApropos, plus: vPlus, dangers: vDangers, anciennes: vAnciennes, maison: vMaison, livre: vLivre
};
function parse() {
  const h = location.hash.replace(/^#\/?/, "");
  const [path, qs] = h.split("?");
  const [name, id] = path.split("/");
  return { name: name || "", id: id ? decodeURIComponent(id) : null, q: new URLSearchParams(qs || "") };
}
function render() {
  const r = parse();
  const view = routes[r.name] || vAccueil;
  const main = $("#main");
  const res = view(r);
  main.innerHTML = res.html;
  $("#title").textContent = res.title || "Le Médecin des pauvres";
  $("#back").hidden = !res.back;
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === (res.tab || r.name)));
  if (res.after) res.after(main);
  if (r._scroll !== false) window.scrollTo(0, 0);
}
window.addEventListener("hashchange", render);

/* ================= VUES ================= */
function vAccueil() {
  const h = new Date().getHours();
  const salut = h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
  const saison = PLANTES.filter(p => p.recolte.includes(new Date().getMonth() + 1)).slice(0, 8);
  const astuce = PRINCIPES[new Date().getDate() % PRINCIPES.length];
  const curesActives = S.cures.filter(c => c.coches.length < c.jours);
  return {
    title: "Le Médecin des pauvres", tab: "",
    html: `
    <section class="hero">
      <p class="muted">${salut}</p>
      <h2>Se soigner simplement, avec ce que l’on a sous la main.</h2>
      <form class="search" onsubmit="event.preventDefault();location.hash='#/recherche?q='+encodeURIComponent(this.q.value)">
        <input name="q" type="search" placeholder="Un mal, une plante, un remède…" aria-label="Rechercher">
        <button aria-label="Chercher">🔍</button>
      </form>
    </section>
    <a class="urgence-bar" href="#/urgences">🚨 Urgence ? Signes d’alerte & numéros utiles</a>
    <h3 class="sec">J’ai…</h3>
    <div class="grid cats">
      ${CATEGORIES.map(c => `<a class="cat-card" href="#/maux?cat=${c.id}"><span>${c.icone}</span>${c.nom}</a>`).join("")}
    </div>
    ${curesActives.length ? `<h3 class="sec">Mes cures en cours</h3>${curesActives.map(cureCard).join("")}` : ""}
    <h3 class="sec">Conseil du jour</h3>
    <a class="card principe" href="#/hygiene"><div class="big">${astuce.icone}</div><div><strong>${astuce.titre}</strong><p>${astuce.texte}</p></div></a>
    <h3 class="sec">Cueillette du mois · ${MOIS[new Date().getMonth()]}</h3>
    <div class="hscroll">${saison.map(p => `<a class="chip-card" href="#/plante/${p.id}"><span>${p.emoji}</span>${p.nom}</a>`).join("") || `<p class="muted">Peu de cueillette ce mois-ci.</p>`}</div>
    <h3 class="sec">Raccourcis</h3>
    <div class="grid two">
      <a class="tile" href="#/outils">⏱️<span>Minuteur d’infusion</span></a>
      <a class="tile" href="#/pharmacie">🧺<span>Ma pharmacie</span></a>
      <a class="tile" href="#/journal">📓<span>Journal de santé</span></a>
      <a class="tile" href="#/cures">📅<span>Mes cures</span></a>
      <a class="tile" href="#/livre">📖<span>Le livre</span></a>
      <a class="tile" href="#/dangers">☠️<span>Plantes dangereuses</span></a>
    </div>`
  };
}

function vMaux(r) {
  const c = r.q.get("cat");
  const list = c ? MAUX.filter(m => m.cat === c) : MAUX;
  return {
    title: c ? cat(c).nom : "Les maux", tab: "maux", back: !!c,
    html: `
    <div class="chips">
      <a class="chip ${!c ? "on" : ""}" href="#/maux">Tous</a>
      ${CATEGORIES.map(x => `<a class="chip ${c === x.id ? "on" : ""}" href="#/maux?cat=${x.id}">${x.icone} ${x.nom}</a>`).join("")}
    </div>
    <div class="list">
      ${list.map(m => `<a class="row" href="#/mal/${m.id}">
        <span class="ico">${cat(m.cat).icone}</span>
        <span class="grow"><strong>${m.nom}</strong><small>${malLivre(m) ? "📖 " : ""}${m.remedes.length} remèdes · ${cat(m.cat).nom}</small></span>
        <span class="chev">›</span></a>`).join("")}
    </div>`
  };
}

function remedeCard(rm, malId, i) {
  const t = tech(rm.t);
  const pl = rm.plantes.map(plante).filter(Boolean);
  const warn = pl.flatMap(alertesPlante);
  return `<div class="card remede">
    <div class="rhead"><span class="badge">${t.icone} ${t.nom}</span>${warn.length ? `<span class="badge b-warn">⚠ Profil</span>` : ""}</div>
    <h4>${rm.titre}</h4>
    ${pl.length ? `<div class="pl">${pl.map(p => `<a href="#/plante/${p.id}" class="mini ${S.pharmacie.includes(p.id) ? "stock" : ""}">${p.emoji} ${p.nom}</a>`).join("")}</div>` : ""}
    <p><b>Préparation :</b> ${rm.recette}</p>
    <p><b>Posologie :</b> ${rm.poso}</p>
    ${warn.length ? `<p class="warn">⚠ ${[...new Set(warn)].join(" · ")}</p>` : ""}
    <div class="actions">
      <a class="btn sm ghost" href="#/technique/${t.id}">Comment faire</a>
      ${t.duree ? `<button class="btn sm ghost" onclick="remTimer('${malId}',${i})">⏱️ ${t.duree} min</button>` : ""}
      <button class="btn sm ghost" onclick="logRemede('${malId}',${i})">📓 Noter</button>
      ${pl.length ? `<button class="btn sm ghost" onclick="remCure('${malId}',${i})">📅 Cure</button>` : ""}
    </div>
  </div>`;
}

function livreCard(m) {
  const l = LIVRE_MAUX[m.id];
  if (!l && !m.livre) return "";
  const prudence = (l && l.prudence) || m.prudenceLivre;
  return `<div class="card livre"><strong>📖 Dans le livre du Dr Beauvillard</strong>
    ${l ? `<p>${l.texte}</p>` : `<p>Ce mal est traité dans le livre ; les remèdes ci-dessous en reprennent l’esprit avec les précautions actuelles.</p>`}
    ${prudence ? `<p class="warn">⚠ ${prudence}</p>` : ""}</div>`;
}
function vMal(r) {
  const m = mal(r.id); if (!m) return vMaux(r);
  const k = "mal:" + m.id;
  return {
    title: m.nom, tab: "maux", back: true,
    html: `
    <div class="head">
      <span class="badge">${cat(m.cat).icone} ${cat(m.cat).nom}</span>
      <button class="fav ${isFav(k) ? "on" : ""}" onclick="toggleFav('${k}')" aria-label="Favori">${isFav(k) ? "★" : "☆"}</button>
    </div>
    <p class="lead">${m.description}</p>
    <div class="alert"><strong>🚩 Consulter un médecin si :</strong><p>${m.alerte}</p></div>
    ${livreCard(m)}
    <h3 class="sec">Remèdes</h3>
    ${m.remedes.map((rm, i) => remedeCard(rm, m.id, i)).join("")}
    <h3 class="sec">Hygiène & conseils</h3>
    <ul class="check">${m.hygiene.map(x => `<li>${x}</li>`).join("")}</ul>
    <h3 class="sec">Mes notes</h3>
    <textarea class="notes" placeholder="Ce qui marche pour moi, dosages, observations…" oninput="S.notes['${k}']=this.value;save()">${esc(S.notes[k] || "")}</textarea>`
  };
}

function vPlantes(r) {
  const f = r.q.get("f") || "tout";
  const q = r.q.get("q") || "";
  let list = PLANTES;
  if (f === "plante") list = list.filter(p => p.type === "plante");
  if (f === "foyer") list = list.filter(p => p.type === "foyer");
  if (f === "livre") list = list.filter(inLivre);
  if (f === "stock") list = list.filter(p => S.pharmacie.includes(p.id));
  if (q) list = list.filter(p => norm(p.nom + p.latin + p.usages + p.proprietes.join()).includes(norm(q)));
  list = [...list].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const fl = (id, lb) => `<a class="chip ${f === id ? "on" : ""}" href="#/plantes?f=${id}">${lb}</a>`;
  return {
    title: "Plantes & remèdes du foyer", tab: "plantes",
    html: `
    <input class="filter" type="search" placeholder="Filtrer : nom, propriété, usage…" value="${esc(q)}"
      oninput="clearTimeout(window._fq);window._fq=setTimeout(()=>{history.replaceState(null,'','#/plantes?f=${f}&q='+encodeURIComponent(this.value));renderPlantList(this.value)},200)">
    <div class="chips">${fl("tout", "Toutes")}${fl("plante", "🌿 Plantes")}${fl("foyer", "🏠 Du foyer")}${fl("livre", "📖 Du livre")}${fl("stock", "🧺 En stock")}</div>
    <div class="list" id="plist">${plantRows(list)}</div>`
  };
}
function plantRows(list) {
  return list.map(p => `<a class="row" href="#/plante/${p.id}">
    <span class="ico">${p.emoji}</span>
    <span class="grow"><strong>${p.nom}</strong><small><i>${p.latin}</i> · ${p.proprietes.slice(0, 2).join(", ")}</small></span>
    ${S.pharmacie.includes(p.id) ? `<span class="badge b-ok">En stock</span>` : ""}
    <span class="chev">›</span></a>`).join("") || `<p class="empty">Aucun résultat.</p>`;
}
window.renderPlantList = q => {
  const r = parse();
  const f = r.q.get("f") || "tout";
  let list = PLANTES;
  if (f === "plante") list = list.filter(p => p.type === "plante");
  if (f === "foyer") list = list.filter(p => p.type === "foyer");
  if (f === "livre") list = list.filter(inLivre);
  if (f === "stock") list = list.filter(p => S.pharmacie.includes(p.id));
  if (q) list = list.filter(p => norm(p.nom + p.latin + p.usages + p.proprietes.join()).includes(norm(q)));
  $("#plist").innerHTML = plantRows([...list].sort((a, b) => a.nom.localeCompare(b.nom, "fr")));
};

function vPlante(r) {
  const p = plante(r.id); if (!p) return vPlantes(r);
  const k = "plante:" + p.id;
  const lies = MAUX.filter(m => m.remedes.some(rm => rm.plantes.includes(p.id)));
  const warn = alertesPlante(p);
  const stock = S.pharmacie.includes(p.id);
  return {
    title: p.nom, tab: "plantes", back: true,
    html: `
    <div class="plant-hero"><div class="emoji">${p.emoji}</div>
      <div><h2>${p.nom}</h2><p class="muted"><i>${p.latin}</i></p><div>${flagBadges(p)}</div></div>
      <button class="fav ${isFav(k) ? "on" : ""}" onclick="toggleFav('${k}')" aria-label="Favori">${isFav(k) ? "★" : "☆"}</button>
    </div>
    ${warn.length ? `<div class="alert">⚠ ${warn.join("<br>")}</div>` : ""}
    <button class="btn ${stock ? "ghost" : ""} full" onclick="toggleStock('${p.id}')">${stock ? "✓ Dans ma pharmacie — retirer" : "🧺 Ajouter à ma pharmacie"}</button>
    <dl class="facts">
      <dt>Parties utilisées</dt><dd>${p.parties}</dd>
      <dt>Propriétés</dt><dd>${p.proprietes.map(x => `<span class="tag">${x}</span>`).join("")}</dd>
      <dt>Usages traditionnels</dt><dd>${p.usages}</dd>
      <dt>Préparation</dt><dd>${p.preparation}</dd>
      ${p.recolte.length ? `<dt>Récolte</dt><dd>${monthBar(p.recolte)}</dd>` : ""}
    </dl>
    <div class="alert soft"><strong>Précautions</strong><p>${p.precautions}</p></div>
    ${lies.length ? `<h3 class="sec">Utilisée contre</h3><div class="list">${lies.map(m => `<a class="row" href="#/mal/${m.id}"><span class="ico">${cat(m.cat).icone}</span><span class="grow"><strong>${m.nom}</strong></span><span class="chev">›</span></a>`).join("")}</div>` : ""}`
  };
}
function monthBar(months) {
  return `<div class="months">${MOIS.map((m, i) => `<span class="${months.includes(i + 1) ? "on" : ""}" title="${m}">${m[0].toUpperCase()}</span>`).join("")}</div>`;
}
window.toggleStock = id => {
  S.pharmacie = S.pharmacie.includes(id) ? S.pharmacie.filter(x => x !== id) : [...S.pharmacie, id];
  save(); render();
};

function vTechniques() {
  return {
    title: "Techniques de soin", tab: "techniques",
    html: `<p class="lead">Les gestes de base de la médecine familiale : savoir les faire correctement, c’est déjà soigner.</p>
    <div class="grid two">${TECHNIQUES.map(t => `<a class="tech-card" href="#/technique/${t.id}"><span>${t.icone}</span><strong>${t.nom}</strong><small>${t.resume}</small></a>`).join("")}</div>`
  };
}
function vTechnique(r) {
  const t = tech(r.id); if (!t) return vTechniques();
  const k = "tech:" + t.id;
  const usages = MAUX.filter(m => m.remedes.some(rm => rm.t === t.id));
  return {
    title: t.nom, tab: "techniques", back: true,
    html: `
    <div class="head"><span class="big">${t.icone}</span>
      <button class="fav ${isFav(k) ? "on" : ""}" onclick="toggleFav('${k}')" aria-label="Favori">${isFav(k) ? "★" : "☆"}</button></div>
    <p class="lead">${t.resume}</p>
    ${t.duree ? `<button class="btn full" onclick="startTimer(${t.duree},'${t.nom}')">⏱️ Lancer le minuteur (${t.duree} min)</button>` : ""}
    <h3 class="sec">Matériel</h3>
    <ul class="check">${t.materiel.map(x => `<li>${x}</li>`).join("")}</ul>
    <h3 class="sec">Étapes</h3>
    <ol class="steps">${t.etapes.map(x => `<li>${x}</li>`).join("")}</ol>
    <div class="alert soft"><strong>💡 Bon à savoir</strong><p>${t.conseils}</p></div>
    ${usages.length ? `<h3 class="sec">Utilisée pour</h3><div class="chips wrap">${usages.map(m => `<a class="chip" href="#/mal/${m.id}">${m.nom}</a>`).join("")}</div>` : ""}`
  };
}

function vHygiene() {
  return {
    title: "Hygiène de vie", back: true, tab: "plus",
    html: `<p class="lead">Avant les remèdes, la santé se construit chaque jour. Les principes de la médecine familiale ; ceux marqués 📖 viennent directement du livre.</p>
    ${PRINCIPES.map(p => `<details class="card principe-d"><summary><span class="big">${p.icone}</span><strong>${p.titre}</strong>${p.livre ? `<span class="badge b-livre">📖</span>` : ""}</summary>
      <p>${p.texte}</p><ul class="check">${p.points.map(x => `<li>${x}</li>`).join("")}</ul></details>`).join("")}`
  };
}

function vUrgences() {
  return {
    title: "Urgences", back: true, tab: "plus",
    html: `
    <div class="alert"><strong>Ces signes imposent d’appeler immédiatement :</strong></div>
    <ul class="redflags">${URGENCES.signes.map(s => `<li>${s}</li>`).join("")}</ul>
    <h3 class="sec">Numéros utiles (France)</h3>
    <div class="list">${URGENCES.numeros.map(n => `<a class="row call" href="tel:${n.num}">
      <span class="num">${n.num}</span><span class="grow"><strong>${n.nom}</strong><small>${n.desc}</small></span><span>📞</span></a>`).join("")}</div>
    <p class="muted small">En cas d’intoxication par une plante ou un produit : appeler le 15 ou le centre antipoison de sa région. Garder l’emballage ou un échantillon de la plante.</p>`
  };
}

/* ---------- OUTILS ---------- */
function vOutils() {
  return {
    title: "Outils", back: true, tab: "plus",
    html: `
    <h3 class="sec">⏱️ Minuteur</h3>
    <div class="card">
      <div class="grid three">
        ${[3, 5, 7, 10, 15, 20].map(n => `<button class="btn ghost" onclick="startTimer(${n},'Minuteur ${n} min')">${n} min</button>`).join("")}
      </div>
      <div class="row-inline"><input id="tmin" type="number" min="1" max="180" value="12" aria-label="Minutes"><button class="btn" onclick="startTimer(+$('#tmin').value,'Minuteur')">Démarrer</button></div>
    </div>
    <h3 class="sec">⚖️ Calcul de dose selon l’âge</h3>
    <div class="card">
      <label>Dose adulte (grammes de plante par tasse)<input id="dose" type="number" step="0.5" value="2"></label>
      <label>Âge<select id="age">${AGES.map((a, i) => `<option value="${i}">${a.label}</option>`).join("")}</select></label>
      <p id="doseRes" class="result"></p>
      <p class="muted small">Règle traditionnelle indicative. Certaines plantes sont interdites à l’enfant : vérifier la fiche.</p>
    </div>
    <div class="grid two">
      <a class="tile" href="#/mesures">🥄<span>Équivalences de mesures</span></a>
      <a class="tile" href="#/calendrier">🗓️<span>Calendrier de cueillette</span></a>
    </div>`,
    after: el => {
      const calc = () => {
        const a = AGES[+$("#age", el).value], d = +$("#dose", el).value || 0;
        $("#doseRes", el).innerHTML = a.coef === 0
          ? "⚠ Avant 3 ans : uniquement sur avis médical."
          : `Dose : <b>${(d * a.coef).toFixed(1)} g</b> par tasse`;
      };
      $("#dose", el).oninput = calc; $("#age", el).onchange = calc; calc();
    }
  };
}
function vMesures() {
  return {
    title: "Équivalences", back: true, tab: "plus",
    html: `<table class="tbl">${MESURES.map(m => `<tr><td>${m.label}</td><td><b>${m.val}</b></td></tr>`).join("")}</table>
    <p class="muted small">Valeurs approximatives : le poids varie selon la plante (fleurs légères, racines denses).</p>`
  };
}
function vCalendrier(r) {
  const m = +(r.q.get("m") || new Date().getMonth() + 1);
  const list = PLANTES.filter(p => p.recolte.includes(m));
  return {
    title: "Calendrier de cueillette", back: true, tab: "plus",
    html: `<div class="chips">${MOIS.map((x, i) => `<a class="chip ${m === i + 1 ? "on" : ""}" href="#/calendrier?m=${i + 1}">${x}</a>`).join("")}</div>
    <div class="list">${list.map(p => `<a class="row" href="#/plante/${p.id}"><span class="ico">${p.emoji}</span><span class="grow"><strong>${p.nom}</strong><small>${p.parties}</small></span><span class="chev">›</span></a>`).join("") || `<p class="empty">Rien à cueillir ce mois-ci.</p>`}</div>
    <div class="alert soft"><strong>Règles du cueilleur</strong><p>Ne cueillir que ce que l’on identifie avec certitude · loin des routes, champs traités et zones polluées · par temps sec, après la rosée · prélever avec modération · respecter les espèces protégées · sécher à l’ombre, dans un lieu aéré, puis conserver en bocal fermé à l’abri de la lumière (1 an).</p></div>`
  };
}

/* ---------- MINUTEUR GLOBAL ---------- */
let timer = null;
window.startTimer = (min, label) => {
  if (!min || min <= 0) return;
  stopTimer(true);
  const end = Date.now() + min * 60000;
  timer = { end, label, h: setInterval(tick, 250) };
  if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
  $("#timer").hidden = false; document.body.classList.add("has-timer"); tick();
};
function tick() {
  if (!timer) return;
  const left = Math.max(0, timer.end - Date.now());
  const s = Math.ceil(left / 1000);
  $("#timer-label").textContent = timer.label;
  $("#timer-time").textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  if (left <= 0) {
    const lb = timer.label; stopTimer(true); ring();
    if ("Notification" in window && Notification.permission === "granted") {
      try { new Notification("C’est prêt !", { body: lb, icon: "icons/icon-192.png" }); } catch {}
    }
    toast("⏰ " + lb + " : c’est prêt !");
  }
}
window.stopTimer = silent => {
  if (timer) clearInterval(timer.h);
  timer = null; $("#timer").hidden = true; document.body.classList.remove("has-timer");
  if (silent !== true) toast("Minuteur arrêté");
};
function ring() {
  if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]);
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach(t => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.3, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.3);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.3);
    });
  } catch {}
}

/* ---------- FAVORIS ---------- */
function vFavoris() {
  const items = S.favoris.map(f => {
    const [type, id] = f.split(":");
    if (type === "mal" && mal(id)) return { href: `#/mal/${id}`, ico: cat(mal(id).cat).icone, nom: mal(id).nom, sub: "Mal" };
    if (type === "plante" && plante(id)) return { href: `#/plante/${id}`, ico: plante(id).emoji, nom: plante(id).nom, sub: "Plante" };
    if (type === "tech" && tech(id)) return { href: `#/technique/${id}`, ico: tech(id).icone, nom: tech(id).nom, sub: "Technique" };
  }).filter(Boolean);
  return {
    title: "Favoris", tab: "plus", back: true,
    html: items.length ? `<div class="list">${items.map(i => `<a class="row" href="${i.href}"><span class="ico">${i.ico}</span><span class="grow"><strong>${i.nom}</strong><small>${i.sub}</small></span><span class="chev">›</span></a>`).join("")}</div>`
      : `<p class="empty">Touchez ☆ sur une fiche pour la retrouver ici.</p>`
  };
}

/* ---------- PHARMACIE ---------- */
function vPharmacie() {
  const stock = PLANTES.filter(p => S.pharmacie.includes(p.id));
  const faisables = MAUX.map(m => ({ m, rs: m.remedes.filter(r => r.plantes.length && r.plantes.every(id => S.pharmacie.includes(id))) })).filter(x => x.rs.length);
  return {
    title: "Ma pharmacie familiale", tab: "plus", back: true,
    html: `
    <p class="lead">Cochez ce que vous avez à la maison : l’application vous dit ce que vous pouvez préparer.</p>
    <details class="card" ${stock.length ? "" : "open"}><summary><strong>🧺 Mon stock (${stock.length}/${PLANTES.length})</strong></summary>
      <div class="checklist">${[...PLANTES].sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map(p => `<label><input type="checkbox" ${S.pharmacie.includes(p.id) ? "checked" : ""} onchange="toggleStock('${p.id}')"> ${p.emoji} ${p.nom}</label>`).join("")}</div>
    </details>
    <h3 class="sec">Je peux préparer (${faisables.reduce((n, x) => n + x.rs.length, 0)})</h3>
    ${faisables.length ? faisables.map(({ m, rs }) => `<a class="card link" href="#/mal/${m.id}"><strong>${cat(m.cat).icone} ${m.nom}</strong><ul>${rs.map(r => `<li>${tech(r.t).icone} ${r.titre}</li>`).join("")}</ul></a>`).join("")
      : `<p class="empty">Ajoutez des plantes à votre stock pour voir les remèdes réalisables.</p>`}
    <h3 class="sec">Trousse de base conseillée</h3>
    <p class="muted">Camomille, tilleul, thym, menthe, sureau, miel, sel, argile verte, graines de lin, huile de souci.</p>
    <button class="btn ghost full" onclick="kitBase()">Ajouter la trousse de base</button>`
  };
}
window.kitBase = () => {
  ["camomille", "tilleul", "thym", "menthe", "sureau", "miel", "sel", "argile", "lin", "souci"].forEach(id => { if (!S.pharmacie.includes(id)) S.pharmacie.push(id); });
  save(); toast("Trousse de base ajoutée"); render();
};

/* ---------- JOURNAL ---------- */
function vJournal() {
  const j = [...S.journal].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  return {
    title: "Journal de santé", tab: "plus", back: true,
    html: `
    <form class="card form" onsubmit="addJournal(event)">
      <label>Date<input name="date" type="date" value="${today()}" required></label>
      <label>Symptôme / mal<select name="mal"><option value="">— Autre —</option>${MAUX.map(m => `<option value="${m.id}">${m.nom}</option>`).join("")}</select></label>
      <label>Remède pris<input name="remede" placeholder="Ex. : tisane de thym, 3 tasses"></label>
      <label>Intensité de la gêne : <output id="iv">5</output>/10<input name="intensite" type="range" min="0" max="10" value="5" oninput="$('#iv').textContent=this.value"></label>
      <label>Note<textarea name="note" placeholder="Évolution, sommeil, température…"></textarea></label>
      <button class="btn full">Enregistrer</button>
    </form>
    ${j.length ? `<h3 class="sec">Évolution de l’intensité</h3>${sparkline(j.slice(0, 20).reverse())}` : ""}
    <h3 class="sec">Historique</h3>
    ${j.length ? j.map(e => `<div class="card entry">
      <div class="entry-h"><strong>${fmtDate(e.date)}</strong><span class="int i${Math.round(e.intensite / 3.4)}">${e.intensite}/10</span></div>
      <div>${e.mal && mal(e.mal) ? `<a href="#/mal/${e.mal}">${mal(e.mal).nom}</a>` : ""} ${e.remede ? "· " + esc(e.remede) : ""}</div>
      ${e.note ? `<p class="muted">${esc(e.note)}</p>` : ""}
      <button class="link-btn" onclick="delJournal('${e.id}')">Supprimer</button></div>`).join("")
      : `<p class="empty">Aucune entrée. Notez vos symptômes et remèdes pour suivre ce qui fonctionne.</p>`}`
  };
}
function sparkline(entries) {
  const w = 320, h = 80, n = entries.length;
  if (n < 2) return "";
  const pts = entries.map((e, i) => `${(i / (n - 1)) * (w - 20) + 10},${h - 10 - (e.intensite / 10) * (h - 20)}`).join(" ");
  return `<div class="card"><svg viewBox="0 0 ${w} ${h}" class="spark" role="img" aria-label="Évolution de l’intensité">
    <polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
    ${entries.map((e, i) => `<circle cx="${(i / (n - 1)) * (w - 20) + 10}" cy="${h - 10 - (e.intensite / 10) * (h - 20)}" r="3.5"><title>${fmtDate(e.date)} : ${e.intensite}/10</title></circle>`).join("")}
  </svg></div>`;
}
window.addJournal = ev => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  S.journal.push({ id: uid(), date: f.get("date"), mal: f.get("mal"), remede: f.get("remede").trim(), intensite: +f.get("intensite"), note: f.get("note").trim() });
  save(); toast("Entrée enregistrée"); render();
};
window.delJournal = id => askConfirm("Supprimer cette entrée ?", () => { S.journal = S.journal.filter(e => e.id !== id); save(); render(); });
window.logRemede = (malId, i) => {
  const rm = mal(malId).remedes[i];
  S.journal.push({ id: uid(), date: today(), mal: malId, remede: rm.titre, intensite: 5, note: "" });
  save(); toast("Ajouté au journal");
};

/* ---------- CURES ---------- */
function cureCard(c) {
  const p = plante(c.plante);
  const done = c.coches.length, pct = Math.round(done / c.jours * 100);
  const dayIdx = Math.floor((new Date(today()) - new Date(c.debut)) / 864e5);
  const todayDone = c.coches.includes(today());
  return `<div class="card cure">
    <div class="entry-h"><strong>${p ? p.emoji : "🌿"} ${esc(c.titre)}</strong><span class="muted small">Jour ${Math.min(dayIdx + 1, c.jours)}/${c.jours}</span></div>
    <div class="progress"><span style="width:${pct}%"></span></div>
    <div class="actions">
      <button class="btn sm ${todayDone ? "ghost" : ""}" onclick="checkCure('${c.id}')">${todayDone ? "✓ Pris aujourd’hui" : "Cocher aujourd’hui"}</button>
      <button class="link-btn" onclick="delCure('${c.id}')">Supprimer</button>
    </div></div>`;
}
function vCures() {
  return {
    title: "Mes cures", tab: "plus", back: true,
    html: `
    <form class="card form" onsubmit="addCure(event)">
      <label>Plante<select name="plante">${[...PLANTES].sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map(p => `<option value="${p.id}">${p.emoji} ${p.nom}</option>`).join("")}</select></label>
      <label>Intitulé<input name="titre" placeholder="Ex. : Cure d’ortie de printemps" required></label>
      <label>Durée (jours)<input name="jours" type="number" min="1" max="90" value="21"></label>
      <button class="btn full">Commencer la cure</button>
    </form>
    <p class="muted small">Une cure de plantes dure en général 3 semaines, suivie d’une pause d’une semaine.</p>
    ${S.cures.length ? S.cures.map(cureCard).join("") : `<p class="empty">Aucune cure en cours.</p>`}`
  };
}
window.addCure = ev => {
  ev.preventDefault(); const f = new FormData(ev.target);
  S.cures.push({ id: uid(), plante: f.get("plante"), titre: f.get("titre").trim(), debut: today(), jours: +f.get("jours") || 21, coches: [] });
  save(); toast("Cure commencée"); render();
};
window.remTimer = (malId, i) => { const rm = mal(malId).remedes[i]; startTimer(tech(rm.t).duree, rm.titre); };
window.remCure = (malId, i) => { const rm = mal(malId).remedes[i]; newCure(rm.plantes[0], rm.titre); };
window.newCure = (pid, titre) => {
  S.cures.push({ id: uid(), plante: pid, titre, debut: today(), jours: 21, coches: [] });
  save(); toast("Cure de 21 jours créée"); location.hash = "#/cures";
};
window.checkCure = id => {
  const c = S.cures.find(x => x.id === id); const d = today();
  c.coches = c.coches.includes(d) ? c.coches.filter(x => x !== d) : [...c.coches, d];
  save(); render();
};
window.delCure = id => askConfirm("Supprimer cette cure ?", () => { S.cures = S.cures.filter(c => c.id !== id); save(); render(); });

/* ---------- RECHERCHE ---------- */
function vRecherche(r) {
  const q = r.q.get("q") || "";
  const n = norm(q).trim();
  const words = n.split(/\s+/).filter(Boolean);
  const match = txt => words.length && words.every(w => norm(txt).includes(w));
  const mx = n ? MAUX.filter(m => match(m.nom + " " + m.description + " " + m.remedes.map(x => x.titre).join(" "))) : [];
  const px = n ? PLANTES.filter(p => match(p.nom + " " + p.latin + " " + p.usages + " " + p.proprietes.join(" "))) : [];
  const tx = n ? TECHNIQUES.filter(t => match(t.nom + " " + t.resume)) : [];
  const dx = n ? DANGEREUSES.filter(d => match(d.nom + " " + d.latin)) : [];
  const sec = (t, arr, f) => arr.length ? `<h3 class="sec">${t} (${arr.length})</h3><div class="list">${arr.map(f).join("")}</div>` : "";
  return {
    title: "Recherche", back: true,
    html: `
    <form class="search" onsubmit="event.preventDefault();location.hash='#/recherche?q='+encodeURIComponent(this.q.value)">
      <input name="q" type="search" value="${esc(q)}" placeholder="toux, ventre, camomille…" autofocus><button>🔍</button></form>
    ${sec("Maux", mx, m => `<a class="row" href="#/mal/${m.id}"><span class="ico">${cat(m.cat).icone}</span><span class="grow"><strong>${m.nom}</strong><small>${cat(m.cat).nom}</small></span><span class="chev">›</span></a>`)}
    ${sec("Plantes", px, p => `<a class="row" href="#/plante/${p.id}"><span class="ico">${p.emoji}</span><span class="grow"><strong>${p.nom}</strong><small>${p.proprietes.slice(0, 3).join(", ")}</small></span><span class="chev">›</span></a>`)}
    ${sec("Techniques", tx, t => `<a class="row" href="#/technique/${t.id}"><span class="ico">${t.icone}</span><span class="grow"><strong>${t.nom}</strong></span><span class="chev">›</span></a>`)}
    ${sec("Plantes dangereuses", dx, d => `<a class="row" href="#/dangers"><span class="ico">☠️</span><span class="grow"><strong>${d.nom}</strong><small>${d.risque}</small></span><span class="chev">›</span></a>`)}
    ${n && !mx.length && !px.length && !tx.length && !dx.length ? `<p class="empty">Aucun résultat pour « ${esc(q)} ».</p>` : ""}`
  };
}

/* ---------- LIVRE ---------- */
function vLivre() {
  const nm = MAUX.filter(malLivre).length, np = PLANTES.filter(inLivre).length;
  const L = (h, i, t, s) => `<a class="row" href="${h}"><span class="ico">${i}</span><span class="grow"><strong>${t}</strong><small>${s}</small></span><span class="chev">›</span></a>`;
  return {
    title: "Le livre", back: true, tab: "plus",
    html: `<div class="card livre">
      <strong>📖 Le Médecin des pauvres — Dr Beauvillard</strong>
      <p>Un guide de médecine familiale du début du XXe siècle, maintes fois réédité, qui voulait mettre la santé à la portée de tous avec les herbes des champs et des jardins et une bonne hygiène de vie.</p>
      <p>Il se compose d’une introduction illustrée de planches de plantes et de champignons, d’une partie sur l’hygiène, d’un herbier d’environ 80 plantes, d’un dictionnaire des maladies, de remèdes pour les animaux domestiques et de recettes utiles pour la maison.</p>
    </div>
    <h3 class="sec">Dans l’application</h3>
    <div class="list">
      ${L("#/maux", "🩺", nm + " maux", "avec le résumé de ce que dit le livre")}
      ${L("#/plantes?f=livre", "🌿", np + " plantes du livre", "monographies avec précautions actuelles")}
      ${L("#/hygiene", "🌞", "Hygiène de vie", "les principes du livre et d’aujourd’hui")}
      ${L("#/maison", "🏠", "Recettes de la maison", MAISON.length + " astuces")}
      ${L("#/dangers", "☠️", "Plantes dangereuses", DANGEREUSES.length + " plantes illustrées ou citées")}
      ${L("#/anciennes", "🚫", "Remèdes d’autrefois à éviter", ANCIENNES.length + " pratiques dépassées")}
    </div>
    <div class="alert soft"><strong>Ce qui n’est pas repris</strong><p>Les remèdes pour les animaux (à voir avec un vétérinaire), les produits commerciaux vantés par les éditeurs, et les plantes toxiques que le livre employait encore.</p></div>`
  };
}
function vDangers() {
  return {
    title: "Plantes dangereuses", back: true, tab: "plus",
    html: `<div class="alert"><strong>Ne jamais cueillir ni consommer ces plantes.</strong><p>Plusieurs figurent dans les planches du livre ou dans ses recettes d’époque. En cas d’ingestion, même minime : appeler le 15 ou le centre antipoison, ne pas faire vomir, garder un morceau de la plante.</p></div>
    <div class="list">${DANGEREUSES.map(d => `<div class="row"><span class="ico">☠️</span><span class="grow"><strong>${d.nom}</strong><small><i>${d.latin}</i></small><span class="desc">${d.risque}</span></span></div>`).join("")}</div>
    <a class="btn full" href="tel:15" style="margin-top:12px">📞 Appeler le 15</a>`
  };
}
function vAnciennes() {
  return {
    title: "Remèdes d’autrefois à éviter", back: true, tab: "plus",
    html: `<p class="lead">Le livre date d’une époque où l’on ignorait la toxicité de certains produits. Voici ce qu’il conseillait et qu’il ne faut plus faire.</p>
    ${ANCIENNES.map(a => `<div class="card"><strong>🚫 ${a.titre}</strong><p class="muted">${a.pourquoi}</p></div>`).join("")}`
  };
}
function vMaison() {
  return {
    title: "Recettes de la maison", back: true, tab: "plus",
    html: `<p class="lead">Les « recettes d’une véritable utilité journalière » de la fin du livre, choisies et mises à jour.</p>
    ${MAISON.map(m => `<details class="card principe-d"><summary><span class="big">${m.icone}</span><strong>${m.titre}</strong></summary><p>${m.texte}</p></details>`).join("")}`
  };
}

/* ---------- PLUS / RÉGLAGES ---------- */
function vPlus() {
  const L = (h, i, t, s) => `<a class="row" href="${h}"><span class="ico">${i}</span><span class="grow"><strong>${t}</strong><small>${s}</small></span><span class="chev">›</span></a>`;
  return {
    title: "Plus", tab: "plus",
    html: `<div class="list">
      ${L("#/urgences", "🚨", "Urgences", "Signes d’alerte, numéros")}
      ${L("#/livre", "📖", "Le livre du Dr Beauvillard", "Ce que l’application en reprend")}
      ${L("#/hygiene", "🌞", "Hygiène de vie", PRINCIPES.length + " principes")}
      ${L("#/dangers", "☠️", "Plantes dangereuses", "À reconnaître et ne jamais utiliser")}
      ${L("#/anciennes", "🚫", "Remèdes d’autrefois à éviter", "Ce que le livre conseillait, à ne plus faire")}
      ${L("#/maison", "🏠", "Recettes de la maison", "Astuces pratiques du livre")}
      ${L("#/favoris", "★", "Favoris", S.favoris.length + " élément(s)")}
      ${L("#/pharmacie", "🧺", "Ma pharmacie", S.pharmacie.length + " en stock")}
      ${L("#/journal", "📓", "Journal de santé", S.journal.length + " entrée(s)")}
      ${L("#/cures", "📅", "Mes cures", S.cures.length + " cure(s)")}
      ${L("#/outils", "⏱️", "Outils", "Minuteur, doses, mesures")}
      ${L("#/calendrier", "🗓️", "Calendrier de cueillette", "Mois par mois")}
      ${L("#/reglages", "⚙️", "Réglages", "Profil, thème, sauvegarde")}
      ${L("#/apropos", "ℹ️", "À propos", "Sources & avertissement")}
    </div>`
  };
}
function vReglages() {
  return {
    title: "Réglages", back: true, tab: "plus",
    html: `
    <h3 class="sec">Mon profil</h3>
    <div class="card">
      <label class="switch"><input type="checkbox" ${S.profil.grossesse ? "checked" : ""} onchange="S.profil.grossesse=this.checked;save()"> Enceinte ou allaitante</label>
      <label class="switch"><input type="checkbox" ${S.profil.enfant ? "checked" : ""} onchange="S.profil.enfant=this.checked;save()"> Je soigne un enfant</label>
      <p class="muted small">Les remèdes et plantes concernés seront signalés par ⚠.</p>
    </div>
    <h3 class="sec">Affichage</h3>
    <div class="card">
      <label>Thème<select onchange="S.theme=this.value;save();applyTheme()">
        ${[["auto", "Automatique"], ["light", "Clair"], ["dark", "Sombre"]].map(([v, l]) => `<option value="${v}" ${S.theme === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label>Taille du texte : <output id="tv">${S.taille}</output> %<input type="range" min="85" max="140" step="5" value="${S.taille}" oninput="S.taille=+this.value;$('#tv').textContent=this.value;save();applyTheme()"></label>
    </div>
    <h3 class="sec">Mes données</h3>
    <div class="card">
      <p class="muted small">Tout reste sur cet appareil. Exportez pour sauvegarder ou changer de téléphone.</p>
      <button class="btn ghost full" onclick="exportData()">⬇️ Exporter (fichier)</button>
      <button class="btn ghost full" onclick="copyData()">📋 Copier mes données</button>
      <label class="btn ghost full">⬆️ Importer<input type="file" accept="application/json" hidden onchange="importData(this.files[0])"></label>
      <button class="btn danger full" onclick="resetData()">Tout effacer</button>
    </div>`
  };
}
window.copyData = () => {
  const txt = JSON.stringify(S);
  navigator.clipboard.writeText(txt).then(() => toast("Données copiées"), () => toast("Copie refusée par le navigateur"));
};
window.exportData = () => {
  const blob = new Blob([JSON.stringify(S, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `medecin-des-pauvres-${today()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
window.importData = file => {
  if (!file) return;
  file.text().then(t => { S = Object.assign({}, defaultState, JSON.parse(t)); save(); applyTheme(); toast("Données importées"); render(); })
    .catch(() => toast("Fichier invalide"));
};
window.resetData = () => askConfirm("Effacer toutes vos données (favoris, journal, cures…) ?", () => { try { localStorage.removeItem(STORE_KEY); } catch {} S = { ...defaultState, profil: { grossesse: false, enfant: false }, accepte: true }; save(); render(); });
function vApropos() {
  return {
    title: "À propos", back: true, tab: "plus",
    html: `<div class="card">
      <h3>Le Médecin des pauvres</h3>
      <p>Application de médecine familiale inspirée de l’esprit de l’ouvrage du Dr Beauvillard : se soigner avec des ressources simples, naturelles et à la portée de tous, et accorder une place centrale à l’hygiène de vie.</p>
      <p>Les recettes du livre sont résumées et reformulées pour l’application, et complétées des précautions et contre-indications actuelles. Elles ne reproduisent pas le texte du livre. Les méthodes devenues dangereuses ne sont pas conseillées : elles sont listées à part pour information.</p>
      <p class="muted small">${MAUX.length} maux · ${PLANTES.length} plantes et remèdes · ${TECHNIQUES.length} techniques · ${PRINCIPES.length} principes</p>
    </div>
    <div class="alert"><strong>Avertissement</strong><p>${AVERTISSEMENT}</p></div>`
  };
}
const AVERTISSEMENT = "Ces informations relèvent de la tradition et de l’automédication familiale pour des troubles bénins. Elles ne remplacent ni un diagnostic ni un traitement médical. En cas de doute, de symptômes qui persistent ou s’aggravent, de grossesse, chez l’enfant, la personne âgée ou sous traitement, demandez conseil à un médecin ou un pharmacien. Les plantes peuvent avoir des effets indésirables et des interactions avec les médicaments.";

/* ================= THÈME & DÉMARRAGE ================= */
window.applyTheme = () => {
  const d = S.theme === "dark" || (S.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = d ? "dark" : "light";
  document.documentElement.style.fontSize = S.taille + "%";
};
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);

function showDisclaimer() {
  const m = $("#modal");
  m.innerHTML = `<div class="modal-box"><div class="big">🌿</div><h2>Bienvenue</h2>
    <p>${AVERTISSEMENT}</p>
    <p><b>En cas d’urgence, appelez le 15 ou le 112.</b></p>
    <button class="btn full" id="ok">J’ai compris</button></div>`;
  m.hidden = false;
  $("#ok").onclick = () => { S.accepte = true; save(); m.hidden = true; };
}

window.goBack = () => (history.length > 1 ? history.back() : (location.hash = "#/"));

applyTheme();
render();
if (!S.accepte) showDisclaimer();
try { if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {}); } catch {}
