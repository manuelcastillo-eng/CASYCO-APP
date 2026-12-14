/* CASYCO · Chat por orden de compra (Filtro de autorización).
   Dirección pregunta sobre una OC y Compras contesta ahí mismo, con adjuntos (PDF o foto).
   Los mensajes viven en docs (coleccion 'chatoc') y solo se mandan con la función chat_oc_enviar (SQL 22):
   la base pone la hora y quién lo mandó, y no se pueden editar ni borrar. */
(function () {
"use strict";
let sb = null, yo = { email: "", rol: "" }, porOc = {}, alCambiar = () => {}, ctxDe = () => null, abierta = null, enviando = false, pendienteUrl = "";
const ICO_ADJ = "📎";
const RAPIDAS = ["¿Por qué este proveedor?", "¿Hay otra cotización?", "El precio está alto vs. la última compra", "¿Para qué frente o casa es?", "Mándame la cotización del proveedor"];
const el = (t, st, tx) => { const e = document.createElement(t); if (st) e.setAttribute("style", st); if (tx != null) e.textContent = tx; return e; };
const limpia = oc => String(oc || "").split(" · ")[0].trim();
const norm = oc => limpia(oc).toUpperCase();
const ahoraLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19);
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function cuando(t) {
  t = String(t || ""); if (t.length < 16) return "";
  const hoy = ahoraLocal().slice(0, 10), ay = new Date(Date.now() - 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), d = t.slice(0, 10), h = t.slice(11, 16);
  return (d === hoy ? "hoy" : d === ay ? "ayer" : Number(d.slice(8, 10)) + " " + MESES[Number(d.slice(5, 7)) - 1]) + " " + h;
}
function hace(t) { const m = Math.round((new Date(ahoraLocal()) - new Date(String(t).slice(0, 19))) / 6e4); if (!(m >= 0)) return ""; if (m < 60) return "hace " + m + " min"; const h = Math.floor(m / 60); return h < 24 ? "hace " + h + " h" : "hace " + Math.floor(h / 24) + " d"; }
const corto = n => { n = String(n || "").replace(/\s*\(.*\)\s*$/, "").trim(); const p = n.split(/\s+/); return /^(arq|ing|lic|sra|sr|c)\.?$/i.test(p[0]) ? p.slice(0, 2).join(" ") : (p[0] === "Luis" && p[1] ? p[1] : p[0]) || "—"; };

/* ---------- estado de cada OC ---------- */
function info(oc) {
  const L = porOc[norm(oc)] || [];
  if (!L.length) return { n: 0, estado: "", label: "", style: "", btn: yo.rol === "direccion" ? "💬 Preguntar" : "💬 Comentar", sub: "" };
  const ult = L[L.length - 1], msgs = L.filter(m => (m.tipo || "msg") === "msg"), ultMsg = msgs[msgs.length - 1] || ult;
  const hayDir = msgs.some(m => m.rol === "direccion");
  let estado, label, bg, fg;
  if (ult.tipo === "cierre") { estado = "resuelta"; label = "✅ Resuelta"; bg = "#E6EEF5"; fg = "#3E4C5C"; }
  else if (ultMsg.rol === "direccion") { estado = "pregunta"; label = "💬 Con pregunta"; bg = "#FDE7C7"; fg = "#7A4A00"; }
  else if (hayDir) { estado = "respondida"; label = "💬 Respondida"; bg = "#DCF3E6"; fg = "#14532D"; }
  else { estado = "nota"; label = "💬 Nota de Compras"; bg = "#E6EEF5"; fg = "#24476B"; }
  return { n: msgs.length, estado, label, ult: ultMsg, btn: "💬 " + msgs.length,
    style: "display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;white-space:nowrap;background:" + bg + ";color:" + fg,
    sub: estado === "resuelta" ? "" : corto(ultMsg.nombre) + " · " + hace(ultMsg.t) };
}

/* ---------- datos ---------- */
function setDatos(lista) {
  const m = {};
  (lista || []).forEach(d => { const k = norm(d.oc); if (!k) return; (m[k] = m[k] || []).push(d); });
  Object.keys(m).forEach(k => m[k].sort((a, b) => String(a.t).localeCompare(String(b.t)) || String(a.id).localeCompare(String(b.id))));
  porOc = m;
  if (abierta) pintaMensajes();
  if (pendienteUrl) { const c = ctxDe(pendienteUrl); if (c) { const oc = pendienteUrl; pendienteUrl = ""; abrir(oc, c); } }
}
function agregarLocal(d) { const k = norm(d.oc); const L = porOc[k] = porOc[k] || []; if (!L.some(x => x.id === d.id)) { L.push(d); L.sort((a, b) => String(a.t).localeCompare(String(b.t))); } alCambiar(); if (abierta) pintaMensajes(); }

async function enviar(tipo, txt, adj) {
  if (!abierta || enviando) return false;
  enviando = true; estadoEnvio("Enviando…");
  try {
    const r = await sb.rpc("chat_oc_enviar", { p_oc: abierta.oc, p_txt: txt || "", p_tipo: tipo || "msg", p_adj: adj || null });
    if (r.error) { const e = r.error; estadoEnvio(e.code === "PGRST202" || /chat_oc_enviar/.test(e.message || "") && /function|funci/i.test(e.message || "") ? "Falta correr el SQL 22 en Supabase para usar el chat." : "No se pudo enviar: " + (e.message || "error"), true); return false; }
    if (r.data && r.data.id) agregarLocal(r.data);
    estadoEnvio(""); return true;
  } catch (e) { estadoEnvio("No se pudo enviar (revisa tu internet).", true); return false; }
  finally { enviando = false; }
}
/* Dirección resuelve sin esperar la respuesta escrita (p. ej. se lo explicaron por teléfono) */
async function resolver(oc, nota) {
  try {
    const r = await sb.rpc("chat_oc_enviar", { p_oc: limpia(oc), p_txt: nota || "", p_tipo: "cierre", p_adj: null });
    if (r.error) { alert("No se pudo cerrar la pregunta: " + (r.error.message || "error")); return false; }
    if (r.data && r.data.id) agregarLocal(r.data);
    return true;
  } catch (e) { alert("No se pudo cerrar la pregunta (revisa tu internet)."); return false; }
}
async function subir(file) {
  if (!file) return null;
  if (file.size > 10 * 1024 * 1024) { estadoEnvio("El archivo pesa más de 10 MB. Mándalo más ligero (foto o PDF).", true); return null; }
  const limpio = (file.name || "archivo").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.\-]+/g, "_").slice(-60);
  const ruta = norm(abierta.oc).replace(/[^\w\-]+/g, "_") + "/" + Date.now() + "-" + limpio;
  estadoEnvio("Subiendo " + file.name + "…");
  const up = await sb.storage.from("chat-oc").upload(ruta, file, { contentType: file.type || undefined, upsert: false });
  if (up.error) { estadoEnvio("No se pudo subir el archivo: " + (up.error.message || "error"), true); return null; }
  return { path: ruta, nombre: file.name || limpio, tipo: file.type || "" };
}
async function verAdjunto(adj) {
  const w = window.open("", "_blank");
  const r = await sb.storage.from("chat-oc").createSignedUrl(adj.path, 600);
  if (r.error || !r.data) { if (w) w.close(); alert("No se pudo abrir el archivo: " + ((r.error && r.error.message) || "")); return; }
  if (w) w.location = r.data.signedUrl; else location.assign(r.data.signedUrl);
}

/* ---------- panel ---------- */
let panel, lista, caja, input, aviso, btnRes, btnTel, tituloEl, subEl;
const NAVY = "var(--cy-negro,#15171C)";
function construir() {
  if (panel) return;
  const angosto = window.matchMedia("(max-width: 640px)").matches;
  panel = el("aside", "position:fixed;top:0;right:0;bottom:0;z-index:2147483200;width:" + (angosto ? "100vw" : "min(460px,100vw)") + ";background:#fff;box-shadow:-18px 0 40px rgba(20,30,45,.22);display:flex;flex-direction:column;font:15px 'Plus Jakarta Sans','Source Sans 3',system-ui,sans-serif;color:#16202B" + (angosto ? "" : ";border-radius:22px 0 0 22px;overflow:hidden"));
  panel.id = "cy-chat-oc"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Chat de la orden de compra");
  const cab = el("div", "background:" + NAVY + ";color:#fff;padding:14px 16px;display:flex;gap:10px;align-items:flex-start");
  const tt = el("div", "flex:1;min-width:0"); tituloEl = el("div", "font-weight:800;font-size:17px"); subEl = el("div", "font-size:12.5px;opacity:.8;margin-top:2px;overflow-wrap:anywhere");
  const ligas = el("div", "margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"); ligas.id = "cy-chat-ligas";
  tt.append(tituloEl, subEl, ligas);
  const x = el("button", "min-width:40px;min-height:40px;border-radius:999px;border:1px solid rgba(255,255,255,.4);background:transparent;color:#fff;font-size:18px;cursor:pointer", "✕"); x.type = "button"; x.setAttribute("aria-label", "Cerrar chat"); x.onclick = cerrar;
  cab.append(tt, x);
  lista = el("div", "flex:1;overflow-y:auto;padding:16px;background:#fff"); lista.setAttribute("aria-live", "polite");
  caja = el("div", "border-top:1px solid #E2E7EE;padding:10px 14px 14px;background:#fff");
  panel.append(cab, lista, caja);
  document.body.append(panel);
  document.addEventListener("keydown", tecla, true);
}
function tecla(e) { if (e.key === "Escape" && abierta && !document.querySelector("dialog[open]")) { e.preventDefault(); cerrar(); } }
function estadoEnvio(t, malo) { if (aviso) { aviso.textContent = t || ""; aviso.style.display = t ? "block" : "none"; aviso.style.color = malo ? "#9F1D12" : "#5A6573"; } }

function abrir(oc, ctx) {
  if (!sb) return;
  abierta = Object.assign({}, ctx || {}, { oc: limpia(oc) });
  construir();
  tituloEl.textContent = "💬 " + abierta.oc + (abierta.obra ? " · " + abierta.obra : "");
  subEl.textContent = [abierta.proveedor, abierta.montoTxt, abierta.solicita ? "solicita " + abierta.solicita : ""].filter(Boolean).join(" · ");
  const ligas = panel.querySelector("#cy-chat-ligas"); ligas.replaceChildren();
  if (abierta.pdf) { const a = el("a", "display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border-radius:999px;background:rgba(255,255,255,.14);color:#fff;font-size:13px;font-weight:700;text-decoration:none", "📄 Ver la OC"); a.href = abierta.pdf; ligas.append(a); }
  pintaCaja(); pintaMensajes();
  setTimeout(() => input && input.focus(), 50);
}
function cerrar() { abierta = null; if (panel) { panel.remove(); panel = null; document.removeEventListener("keydown", tecla, true); } }

function pintaMensajes() {
  if (!panel || !abierta) return;
  const L = porOc[norm(abierta.oc)] || [];
  lista.replaceChildren();
  if (!L.length) {
    const v = el("div", "text-align:center;color:#5A6573;padding:40px 10px;font-size:14px;line-height:1.5");
    v.append(el("div", "font-size:34px", "💬"), el("div", "font-weight:700;color:#16202B;margin-top:6px", "Todavía no hay mensajes de esta OC"),
      el("div", "", yo.rol === "direccion" ? "Escribe tu pregunta: le llega a Compras (o a Vehículos, si la OC es VEH) en su campanita." : "Si mandas un mensaje, le llega a Dirección en su campanita."));
    lista.append(v);
  }
  L.forEach(m => {
    if (m.tipo === "cierre" || m.tipo === "reabrir") {
      lista.append(el("div", "text-align:center;margin:10px 0 14px;font-size:12.5px;color:#3E4C5C", (m.tipo === "cierre" ? "✅ " + corto(m.nombre) + " marcó la pregunta como resuelta" : "↩ " + corto(m.nombre) + " reabrió la pregunta") + (m.txt ? " · " + m.txt : "") + " · " + cuando(m.t)));
      return;
    }
    const mio = m.de && yo.email && String(m.de).toLowerCase() === yo.email.toLowerCase();
    const b = el("div", "max-width:82%;padding:10px 14px;border-radius:18px;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;" + (mio ? "margin-left:auto;background:" + NAVY + ";color:#fff;border-bottom-right-radius:6px" : "background:#EEF2F7;color:#16202B;border-bottom-left-radius:6px"));
    if (m.txt) b.append(document.createTextNode(m.txt));
    if (m.adj && m.adj.path) {
      const a = el("button", "display:flex;gap:10px;align-items:center;width:100%;margin-top:" + (m.txt ? "8px" : "0") + ";padding:8px;border-radius:12px;border:1px solid " + (mio ? "rgba(255,255,255,.35)" : "#C9D3DF") + ";background:" + (mio ? "rgba(255,255,255,.12)" : "#fff") + ";color:inherit;font:inherit;text-align:left;cursor:pointer");
      a.type = "button"; a.onclick = () => verAdjunto(m.adj);
      const ic = el("span", "width:36px;height:44px;border-radius:8px;background:#fff;display:grid;place-items:center;flex:none;font-size:18px", /^image\//.test(m.adj.tipo || "") ? "🖼️" : "📄");
      const tx = el("span", "min-width:0"); tx.append(el("b", "display:block;font-size:13.5px;overflow-wrap:anywhere", m.adj.nombre || "Archivo"), el("span", "font-size:12px;opacity:.75", "Toca para verlo"));
      a.append(ic, tx); b.append(a);
    }
    lista.append(b, el("div", "font-size:11.5px;color:#5A6573;margin:3px 6px 12px;" + (mio ? "text-align:right" : ""), (mio ? "Tú" : corto(m.nombre) + (m.rol === "direccion" ? " · Dirección" : m.rol === "contabilidad" ? " · Contabilidad" : m.rol === "vehiculos" ? " · Vehículos" : " · Compras")) + " · " + cuando(m.t)));
  });
  lista.scrollTop = lista.scrollHeight;
  if (btnTel) { const st = info(abierta.oc).estado; btnTel.hidden = st !== "pregunta"; }
  if (btnRes) { const st = info(abierta.oc).estado; btnRes.hidden = !(st === "pregunta" || st === "respondida" || st === "resuelta"); btnRes.textContent = st === "resuelta" ? "↩ Reabrir pregunta" : "✅ Marcar como resuelta"; btnRes.dataset.t = st === "resuelta" ? "reabrir" : "cierre"; }
}
function pintaCaja() {
  caja.replaceChildren(); btnRes = null; btnTel = null;
  if (yo.rol === "direccion") {
    const r = el("div", "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px");
    RAPIDAS.forEach(q => { const c = el("button", "border:1px solid #C9D3DF;border-radius:999px;padding:6px 12px;font-family:inherit;font-size:12.5px;font-weight:600;color:#24476B;background:#fff;cursor:pointer", q); c.type = "button";
      c.onclick = () => { input.value = input.value ? input.value.replace(/\s*$/, " ") + q : q; input.focus(); }; r.append(c); });
    caja.append(r);
  }
  aviso = el("div", "display:none;font-size:12.5px;margin:0 2px 6px");
  const fila = el("div", "display:flex;gap:8px;align-items:flex-end");
  const fi = el("input"); fi.type = "file"; fi.accept = "application/pdf,image/*"; fi.hidden = true;
  const clip = el("button", "flex:none;width:44px;height:44px;border-radius:999px;border:1px solid #C9D3DF;background:#fff;font-size:18px;cursor:pointer", ICO_ADJ); clip.type = "button"; clip.title = "Adjuntar PDF o foto (cotización, ticket…)"; clip.setAttribute("aria-label", "Adjuntar archivo");
  clip.onclick = () => fi.click();
  fi.onchange = async () => { const f = fi.files && fi.files[0]; fi.value = ""; if (!f) return; const adj = await subir(f); if (adj && await enviar("msg", input.value.trim(), adj)) input.value = ""; };
  input = el("textarea", "flex:1;min-height:44px;max-height:140px;resize:vertical;border:1px solid #C9D3DF;border-radius:22px;padding:11px 14px;font:inherit;font-size:14.5px;outline-color:#8CC4EE");
  input.rows = 1; input.placeholder = yo.rol === "direccion" ? "Escribe tu pregunta…" : "Escribe tu respuesta…"; input.setAttribute("aria-label", "Mensaje");
  input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); mandar(); } });
  const env = el("button", "flex:none;min-height:44px;padding:0 18px;border-radius:999px;border:0;background:" + NAVY + ";color:#fff;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer", "Enviar"); env.type = "button"; env.onclick = mandar;
  fila.append(clip, fi, input, env);
  caja.append(aviso, fila);
  if (yo.rol === "direccion") {
    btnRes = el("button", "margin-top:8px;min-height:36px;padding:0 14px;border-radius:999px;border:1px solid #1F7A4D;background:#fff;color:#14532D;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer", "✅ Marcar como resuelta");
    btnRes.type = "button"; btnRes.hidden = true; btnRes.onclick = () => enviar(btnRes.dataset.t || "cierre", "");
    btnTel = el("button", "margin:8px 0 0 6px;min-height:36px;padding:0 14px;border-radius:999px;border:1px solid #C9D3DF;background:#fff;color:#24476B;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer", "📞 Me lo explicaron por teléfono");
    btnTel.type = "button"; btnTel.hidden = true; btnTel.title = "Cierra la pregunta y deja anotado que se aclaró por teléfono"; btnTel.onclick = () => enviar("cierre", "📞 Aclarado por teléfono");
    caja.append(btnRes, btnTel);
  }
  async function mandar() { const t = input.value.trim(); if (!t) return; if (await enviar("msg", t)) { input.value = ""; input.focus(); } }
}

/* ---------- arranque ---------- */
function init(o) {
  sb = o.sb; yo = { email: o.email || "", rol: o.rol || "" };
  if (o.alCambiar) alCambiar = o.alCambiar; if (o.ctxDe) ctxDe = o.ctxDe;
  const q = new URLSearchParams(location.search).get("chat"); if (q) pendienteUrl = q;
}
window.CyChat = { init, setDatos, info, abrir, cerrar, bloquea: oc => info(oc).estado === "pregunta", resolver, puede: () => ["direccion", "compras", "contabilidad", "vehiculos"].indexOf(yo.rol) >= 0 };
})();
