/* CASYCO · Alpha 🤖, asistente virtual de la app. Botón flotante en todos los módulos (junto a la campanita).
   Se carga después de config.js:  <script src="../alpha/alpha.js" charset="utf-8" defer></script>
   - Se prende con CASYCO_CFG.alpha = true (requiere SQL 27, la función «alpha» y ANTHROPIC_API_KEY en Supabase).
   - Contesta con base en alpha/conocimiento.md, el rol del usuario y lo que tiene abierto
     (cada pantalla puede dar contexto con window.CY_ALPHA_CTX = () => ({ ... })).
   - Solo explica: no cambia nada. La conversación vive mientras la página esté abierta. */
(function () {
"use strict";
const C = window.CASYCO_CFG || {}; if (!C.alpha || !window.supabase || !C.supabaseUrl) return;
const BASE = String((document.currentScript && document.currentScript.src) || "").replace(/alpha\.js(\?.*)?$/, "");
const AV = BASE + "alpha.jpg", AVG = BASE + "alpha-completa.jpg";
const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
const P = location.pathname;
const MOD = /\/rh\//.test(P) ? "rh" : /\/estimaciones\//.test(P) ? "est" : /\/vehiculos\//.test(P) ? "veh" : /\/centro\//.test(P) ? "cc" : /\/compras\//.test(P) ? "compras" : "portal";
const NOM = { rh: "Recursos Humanos", est: "Administración de obra", veh: "Vehículos", cc: "Centro de costos", compras: "Compras", portal: "Portal" }[MOD];
const SUG = {
  compras: ["¿Cómo obtengo la materialización de una OC?", "¿Por qué no puedo modificar esta orden?", "¿Cómo leo la cotización de un proveedor?", "¿Quién autoriza mi compra?"],
  rh: ["¿Cómo cargo un personal nuevo?", "¿Cómo paso la asistencia de la semana?", "¿Cómo registro un gasto de caja chica?"],
  est: ["¿Cómo registro una estimación?", "¿Qué pasa después de cargarla?", "¿Cómo registro el pago de una estimación?"],
  veh: ["¿Cómo registro una recarga de TAG?", "¿Cómo subo el estado de cuenta de Sí Vale?", "¿Cómo reporto una incidencia?"],
  cc: ["¿Qué muestra el estado de la obra?", "¿Cómo se calculan los indirectos?"],
  portal: ["¿Qué hace cada módulo?", "No veo mi obra, ¿qué hago?", "¿Cómo registro una estimación?"] }[MOD];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
/* markdown sencillo: **negritas**, listas y saltos de línea */
const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>")
  .split(/\n/).map(l => /^\s*([-*•]|\d+[.)])\s+/.test(l) ? '<div style="padding-left:14px;text-indent:-10px;margin:2px 0">' + l.replace(/^\s*[-*•]\s+/, "• ") + "</div>" : l ? "<div style=\"margin:2px 0\">" + l + "</div>" : '<div style="height:6px"></div>').join("");
const H = [];   // [{de:'yo'|'alpha', txt}]
let btn, pan, lista, inp, env, ocupado = false;

const css = document.createElement("style");
css.textContent = [
  "#cy-alpha-b{position:fixed;right:84px;bottom:18px;z-index:2147483002;height:54px;border-radius:27px;border:0;background:linear-gradient(135deg,#1E3A8A,#2563EB);color:#fff;font:700 15px Archivo,system-ui,sans-serif;padding:0 18px 0 12px;display:flex;align-items:center;gap:8px;cursor:pointer;box-shadow:0 8px 22px rgba(30,58,138,.4)}",
  "#cy-alpha-b .ic{flex:none;width:42px;height:42px;border-radius:50%;background:#fff;object-fit:cover;border:2px solid #fff;margin-left:-6px}",
  "#cy-alpha-p{position:fixed;right:18px;bottom:84px;z-index:2147483003;width:min(400px,calc(100vw - 24px));height:min(600px,calc(100vh - 110px));background:#fff;border:1px solid #D6D6D3;border-radius:16px;box-shadow:0 20px 50px rgba(0,0,0,.28);display:flex;flex-direction:column;overflow:hidden;font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;color:#151515}",
  "#cy-alpha-p[hidden]{display:none}",
  "#cy-alpha-p .hd{background:linear-gradient(135deg,#1E3A8A,#2563EB);color:#fff;padding:12px 14px;display:flex;align-items:center;gap:10px}",
  "#cy-alpha-p .hd .ic{flex:none;width:42px;height:42px;border-radius:50%;background:#fff;object-fit:cover;border:2px solid rgba(255,255,255,.8)}",
  "#cy-alpha-p .fila{display:flex;gap:7px;align-items:flex-end;align-self:flex-start;max-width:94%}#cy-alpha-p .fila img{width:28px;height:28px;border-radius:50%;object-fit:cover;flex:none;border:1px solid #E1E4EA;background:#fff}#cy-alpha-p .fila .m{max-width:none}",
  "#cy-alpha-p .bien{text-align:center;margin:4px 0 2px}#cy-alpha-p .bien img{width:170px;max-width:60%;border-radius:14px;background:#fff}",
  "#cy-alpha-p .hd b{font:700 16px Archivo,system-ui,sans-serif;display:block}#cy-alpha-p .hd small{opacity:.85}",
  "#cy-alpha-p .hd button{margin-left:auto;background:transparent;border:0;color:#fff;font-size:20px;cursor:pointer}",
  "#cy-alpha-p .ls{flex:1;overflow:auto;padding:12px;background:#F6F7FA;display:flex;flex-direction:column;gap:8px}",
  "#cy-alpha-p .m{max-width:88%;padding:8px 11px;border-radius:12px;white-space:normal;word-wrap:break-word}",
  "#cy-alpha-p .m.yo{align-self:flex-end;background:#1E3A8A;color:#fff;border-bottom-right-radius:4px}",
  "#cy-alpha-p .m.al{align-self:flex-start;background:#fff;border:1px solid #E1E4EA;border-bottom-left-radius:4px}",
  "#cy-alpha-p .m code{background:#EEF1F6;padding:0 4px;border-radius:4px}",
  "#cy-alpha-p .sg{display:flex;flex-wrap:wrap;gap:6px}#cy-alpha-p .sg button{background:#fff;border:1px solid #C9D3EA;color:#1E3A8A;border-radius:14px;padding:5px 10px;font:600 12px system-ui,sans-serif;cursor:pointer;text-align:left}",
  "#cy-alpha-p .ft{display:flex;gap:8px;padding:10px;border-top:1px solid #E1E4EA;background:#fff}",
  "#cy-alpha-p textarea{flex:1;resize:none;border:1px solid #D6D6D3;border-radius:10px;padding:8px 10px;font:14px system-ui,sans-serif;height:42px;max-height:120px}",
  "#cy-alpha-p .ft button{background:#1E3A8A;color:#fff;border:0;border-radius:10px;padding:0 14px;font-weight:700;cursor:pointer}#cy-alpha-p .ft button:disabled{opacity:.5}",
  "#cy-alpha-p .pie{font-size:11px;color:#6B7280;text-align:center;padding:0 10px 8px;background:#fff}",
  "@keyframes cyap{0%,80%,100%{opacity:.2}40%{opacity:1}}#cy-alpha-p .pt span{animation:cyap 1.2s infinite;font-size:20px;line-height:10px}#cy-alpha-p .pt span:nth-child(2){animation-delay:.2s}#cy-alpha-p .pt span:nth-child(3){animation-delay:.4s}",
  "@media (max-width:600px){#cy-alpha-b span.t{display:none}#cy-alpha-b{width:56px;height:56px;padding:0;justify-content:center;border-radius:50%;bottom:16px}#cy-alpha-b .ic{margin:0;width:46px;height:46px}#cy-alpha-p{right:8px;left:8px;width:auto;bottom:80px;height:calc(100vh - 100px)}}",
  "@media print{#cy-alpha-b,#cy-alpha-p{display:none!important}}"].join("");

function conAv(d) { const f = document.createElement("div"); f.className = "fila"; const i = document.createElement("img"); i.src = AV; i.alt = ""; f.append(i, d); return f; }
function pinta(pensando) {
  lista.innerHTML = "";
  if (!H.length) { const b = document.createElement("div"); b.className = "bien"; b.innerHTML = '<img src="' + AVG + '" alt="Alpha">'; lista.append(b); }
  const hola = document.createElement("div"); hola.className = "m al";
  hola.innerHTML = md("¡Hola" + (window.__cyAlphaNombre ? ", " + window.__cyAlphaNombre : "") + "! Soy **Alpha**, la asistente de la app CASYCO. Pregúntame cómo hacer cualquier paso en " + NOM + " o en cualquier módulo.");
  lista.append(conAv(hola));
  if (!H.length) { const s = document.createElement("div"); s.className = "sg"; SUG.forEach(q => { const b = document.createElement("button"); b.type = "button"; b.textContent = q; b.onclick = () => preguntar(q); s.append(b); }); lista.append(s); }
  H.forEach(m => { const d = document.createElement("div"); d.className = "m " + (m.de === "yo" ? "yo" : "al"); d.innerHTML = m.de === "yo" ? esc(m.txt) : md(m.txt); lista.append(m.de === "yo" ? d : conAv(d)); });
  if (pensando) { const d = document.createElement("div"); d.className = "m al pt"; d.innerHTML = "<span>•</span><span>•</span><span>•</span>"; lista.append(conAv(d)); }
  const ult = lista.lastElementChild; lista.scrollTop = !pensando && H.length && H[H.length - 1].de === "alpha" && ult ? ult.offsetTop - 60 : lista.scrollHeight;
}
function contexto() { try { return typeof window.CY_ALPHA_CTX === "function" ? window.CY_ALPHA_CTX() : null; } catch (e) { return null; } }
async function preguntar(q) {
  q = String(q || "").trim(); if (!q || ocupado) return;
  ocupado = true; env.disabled = true; inp.value = "";
  const historial = H.slice(-8); H.push({ de: "yo", txt: q }); pinta(true);
  let txt;
  try {
    const r = await sb.functions.invoke("alpha", { body: { pregunta: q, historial, modulo: NOM, contexto: Object.assign({ pantalla: location.pathname.split("/").slice(-2).join("/") + location.hash }, contexto() || {}) } });
    if (r.error) { let m = r.error.message || ""; try { const j = await r.error.context.json(); m = j.error || m; } catch (_) {} throw new Error(m); }
    txt = (r.data && (r.data.respuesta || r.data.error)) || "No pude contestar en este momento.";
  } catch (e) { txt = "⚠ No me pude conectar (" + (e.message || e) + "). Intenta de nuevo en un momento."; }
  H.push({ de: "alpha", txt }); ocupado = false; env.disabled = false; pinta(); inp.focus();
}
function arma() {
  document.head.append(css);
  btn = document.createElement("button"); btn.id = "cy-alpha-b"; btn.type = "button"; btn.title = "Pregúntale a Alpha cómo usar la app";
  btn.innerHTML = '<img class="ic" src="' + AV + '" alt=""><span class="t">Alpha</span>';
  pan = document.createElement("div"); pan.id = "cy-alpha-p"; pan.hidden = true; pan.setAttribute("role", "dialog"); pan.setAttribute("aria-label", "Alpha, asistente de la app");
  pan.innerHTML = '<div class="hd"><img class="ic" src="' + AV + '" alt="Alpha"><div><b>Alpha</b><small>Asistente de la app CASYCO</small></div><button type="button" aria-label="Cerrar">✕</button></div>' +
    '<div class="ls"></div><div class="ft"><textarea placeholder="Escribe tu pregunta…" aria-label="Pregunta para Alpha"></textarea><button type="button">Enviar</button></div>' +
    '<div class="pie">Alpha explica cómo usar la app; no hace cambios. Puede equivocarse: ante la duda, pregunta a Dirección.</div>';
  document.body.append(btn, pan);
  lista = pan.querySelector(".ls"); inp = pan.querySelector("textarea"); env = pan.querySelector(".ft button");
  btn.onclick = () => { pan.hidden = !pan.hidden; if (!pan.hidden) { pinta(); inp.focus(); } };
  pan.querySelector(".hd button").onclick = () => { pan.hidden = true; };
  env.onclick = () => preguntar(inp.value);
  inp.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); preguntar(inp.value); } });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !pan.hidden) pan.hidden = true; });
}
async function inicia() {
  const { data } = await sb.auth.getSession(); if (!data || !data.session) return;   // solo con sesión
  try { const q = await sb.from("app_usuarios").select("saludo,nombre").eq("user_id", data.session.user.id).maybeSingle(); const u = q && q.data;
    if (u) window.__cyAlphaNombre = u.saludo || String(u.nombre || "").split(" ")[0]; } catch (e) {}
  arma();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", inicia); else inicia();
})();
