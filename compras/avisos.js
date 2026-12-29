/* CASYCO · Avisos (campanita). Se carga en el portal, en Compras, en Administración de obra y en Centro de costos.
   - Dirección y Contabilidad (Administración de obra «admin»): estimaciones que subieron los encargados de obra, por revisar.
   - Encargados de obra: sus estimaciones ya revisadas o firmadas (últimos 10 días).
   - Compras / Contabilidad: requisiciones nuevas que subieron los residentes.
   - Compras: OCs que Dirección regresó para corregir.
   - Compras / Contabilidad: comprobaciones de pago por lote que generó Dirección.
   - Dirección: OCs nuevas por autorizar.   · Contabilidad: OCs liberadas por pagar.
   «Nuevo» = llegó después de la última vez que abriste los avisos (se recuerda en este navegador). Se revisa cada minuto. */
(function () {
"use strict";
const C = window.CASYCO_CFG || {}; if (!window.supabase || !C.supabaseUrl) return;
const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
const raiz = /\/(compras|estimaciones|centro|rh|vehiculos)\//.test(location.pathname) ? "../" : "";
const base = raiz + "compras/";
const ahora = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19);
const ts = t => { t = String(t || ""); return t.length === 10 ? t + "T00:00:00" : t.slice(0, 19); };
const hace = t => { const m = Math.round((new Date(ahora()) - new Date(ts(t))) / 6e4); if (!(m >= 0)) return ""; if (m < 60) return "hace " + m + " min"; const h = Math.floor(m / 60); return h < 24 ? "hace " + h + " h" : "hace " + Math.floor(h / 24) + " d"; };
const M = v => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(v) || 0);
const el = (t, st, tx) => { const e = document.createElement(t); if (st) e.setAttribute("style", st); if (tx != null) e.textContent = tx; return e; };
let rolEst = "", rol = "", yo = "", items = [], visto = "", vistoLista = "", abierto = false, primero = true;
const KEY = () => "cy-avisos-visto-" + yo;
const leerVisto = () => { try { return localStorage.getItem(KEY()) || ""; } catch (e) { return ""; } };
const marcarVisto = () => { visto = ahora(); try { localStorage.setItem(KEY(), visto); } catch (e) {} pinta(); };
async function cargar() {
  const L = [];
  /* Administración de obra: estimaciones por revisar (admin) o ya revisadas (encargado de obra) */
  if (rolEst) { try {
    const q = await sb.from("est_estimaciones").select("id,obra,numero,residente,estado,total,created_at,updated_at,tipo_reg,subido_por").eq("tipo_reg", "estimacion");
    const urlE = raiz + "estimaciones/index.html";
    ((!q.error && q.data) || []).forEach(e => {
      if (rolEst === "admin" && e.estado === "Cargada") L.push({ k: "est", t: ts(e.created_at), titulo: "Estimación " + (e.numero ? "#" + e.numero + " " : "") + "de " + e.obra + " por revisar", sub: (e.residente || "Encargado de obra") + " · " + M(e.total), url: urlE + "?rev=1#registro" });
      if (rolEst === "residente" && ["Revisada", "Firmada"].includes(e.estado) && e.updated_at && (Date.now() - new Date(e.updated_at)) < 10 * 864e5) L.push({ k: "est", t: ts(new Date(new Date(e.updated_at) - new Date().getTimezoneOffset() * 6e4).toISOString()), titulo: "Tu estimación " + (e.numero ? "#" + e.numero + " " : "") + "de " + e.obra + " ya fue " + (e.estado === "Firmada" ? "firmada" : "revisada"), sub: M(e.total), url: urlE + "#registro" }); });
  } catch (e) {} }
  if (["compras", "contabilidad"].includes(rol)) {
    const r = await sb.rpc("req_lista");
    if (!r.error && r.data) (r.data.requisiciones || []).filter(x => x.estado === "NUEVA" && !(x.ocs || []).length).forEach(x => L.push({ k: "req", t: ts((x.tiempos || {}).subida), titulo: "Requisición " + x.id + " · " + x.obra,
      sub: (x.lineas || []).length + " renglones · " + (x.subio || x.solicita || "") + " · prioridad " + String(x.prioridad || "").split(" ")[0].toLowerCase(), url: base + "ordenes.html?req=" + encodeURIComponent(x.id) }));
  }
  /* Compras / Contabilidad: comprobaciones de pago por lote que generó Dirección (últimos 15 días) */
  if (["compras", "contabilidad"].includes(rol)) { try {
    const c = await sb.from("docs").select("data").eq("coleccion", "config").eq("id", "comprobaciones").maybeSingle(), lim = new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10);
    (((c.data && c.data.data) || {}).lista || []).filter(x => String(x.fecha || "") >= lim).forEach(x => L.push({ k: "comp", t: ts(x.fecha), titulo: "Comprobación del lote " + x.lote, sub: (x.n || "") + " OCs · " + M(x.total) + " · " + (x.cuenta || ""), url: base + "index.html#comprobaciones" }));
  } catch (e) {} }
  if (!rol) { items = ventana(L).sort((a, b) => String(b.t).localeCompare(String(a.t))); pinta(); return; }
  const q = await sb.from("docs").select("id,data").eq("coleccion", "ocs").in("data->>estatus", ["PENDIENTE", "REVISION", "AUTORIZADO"]);
  const ocs = (!q.error && q.data) || [];
  ocs.forEach(({ id, data: d }) => { const t = d.tiempos || {}, corr = d.corregir && !d.corregir.hecha;
    if (rol === "direccion" && d.estatus === "PENDIENTE" && !d.fechaPago) L.push({ k: "aut", t: ts(t.filtro || d.fechaCaptura), titulo: "OC " + id + " por autorizar", sub: (d.obra || "") + " · " + (d.proveedor || "") + " · " + M(d.monto), url: base + "index.html" });
    if (rol === "compras" && corr) L.push({ k: "cor", t: ts(d.corregir.fecha), titulo: "OC " + id + " regresada para corregir", sub: d.corregir.motivo || "Dirección pide cambios", url: base + "ordenes.html?oc=" + encodeURIComponent(id) });
    if (rol === "contabilidad" && d.estatus === "AUTORIZADO" && !d.fechaPago) L.push({ k: "pag", t: ts(t.autorizado || d.fechaLib || d.fechaAut), titulo: "OC " + id + " liberada · por pagar", sub: (d.proveedor || "") + " · " + M(d.monto), url: base + "index.html" }); });
  /* proveedor NUEVO (nunca se le ha pagado): a Dirección, Contabilidad y Compras, para darlo de alta en el banco a tiempo */
  try { const qa = await sb.from("docs").select("id,data").eq("coleccion", "ocs"); const all = (!qa.error && qa.data) || [];
    const np = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const pag = new Set(all.filter(x => x.data && x.data.fechaPago && x.data.proveedor).map(x => np(x.data.proveedor))), vistos = new Set();
    all.forEach(({ id, data: d }) => { if (!d || d.fechaPago || !d.proveedor || /^NAN\d/i.test(id) || !["PENDIENTE", "REVISION", "VALIDADO", "AUTORIZADO"].includes(d.estatus)) return; const k = np(d.proveedor); if (pag.has(k) || vistos.has(k)) return; vistos.add(k);
      const t = d.tiempos || {}; L.push({ k: "prov", t: ts(t.filtro || d.fechaCaptura), titulo: "Proveedor nuevo: " + d.proveedor, sub: "OC " + id + " · " + (d.obra || "") + " · " + M(d.monto) + " · darlo de alta en el banco antes de pagar (30–60 min)", url: base + "index.html" }); }); } catch (e) {}
  /* chat por OC: a Compras le avisa cuando Dirección pregunta; a Dirección cuando le contestan */
  const ch = await sb.from("docs").select("id,data").eq("coleccion", "chatoc");
  const ult = {};
  ((!ch.error && ch.data) || []).forEach(({ id, data: d }) => { const k = String(d.oc || "").toUpperCase(); if (!k) return; const prev = ult[k];
    if ((d.tipo || "msg") === "msg" || d.tipo === "cierre" || d.tipo === "reabrir") { if (!prev || String(d.t) + id > String(prev.t) + prev.id) ult[k] = Object.assign({ id }, d); } });
  const ultMsg = {};
  ((!ch.error && ch.data) || []).forEach(({ id, data: d }) => { const k = String(d.oc || "").toUpperCase(); if ((d.tipo || "msg") !== "msg") return; const p = ultMsg[k]; if (!p || String(d.t) + id > String(p.t) + p.id) ultMsg[k] = Object.assign({ id }, d); });
  const nom = n => { const p = String(n || "").replace(/\s*\(.*\)\s*$/, "").trim().split(/\s+/); return p[0] === "Luis" && p[1] ? p[1] : p[0] || "—"; };
  Object.keys(ult).forEach(k => { const u = ult[k], m = ultMsg[k]; if (!m || u.tipo === "cierre") return;
    const oc = m.oc || k, url = base + "index.html?chat=" + encodeURIComponent(oc), txt = (m.txt || (m.adj ? "📎 " + (m.adj.nombre || "archivo") : "")).slice(0, 90);
    if (m.rol === "direccion" && ["compras", "contabilidad"].includes(rol)) L.push({ k: "chat", t: ts(m.t), titulo: nom(m.nombre) + " preguntó sobre " + oc, sub: txt, url });
    if (m.rol !== "direccion" && rol === "direccion") L.push({ k: "chat", t: ts(m.t), titulo: nom(m.nombre) + " respondió sobre " + oc, sub: txt, url }); });
  items = ventana(L).sort((a, b) => String(b.t).localeCompare(String(a.t)));
  pinta();
}
/* Dirección: la campanita solo muestra lo de las últimas 24 horas (para no acumular cientos de avisos) */
const ventana = L => { if (rol !== "direccion") return L; const lim = new Date(Date.now() - 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19); return L.filter(x => String(x.t || "") >= lim); };
const ICO = { req: "📥", aut: "✅", cor: "↩️", pag: "💳", chat: "💬", est: "📑", comp: "🧾", prov: "🆕" };
let bot, cuenta, panel, toast;
function pinta() {
  const nuevos = items.filter(x => x.t > visto);
  if (!bot) return;
  bot.hidden = !items.length;
  cuenta.textContent = nuevos.length > 99 ? "99+" : String(nuevos.length); cuenta.style.display = nuevos.length ? "grid" : "none";
  bot.title = items.length + " pendientes" + (nuevos.length ? " · " + nuevos.length + " nuevos" : "");
  if (abierto) lista();
  /* sin ventana emergente: los avisos quedan en la campanita (y el chat tiene su propio número) */
  if (primero) primero = false;
}
function aviso(nuevos) {
  const n = { req: 0, aut: 0, cor: 0, pag: 0, chat: 0, est: 0, comp: 0, prov: 0 }; nuevos.forEach(x => n[x.k]++);
  const partes = [n.req && n.req + (n.req === 1 ? " requisición nueva" : " requisiciones nuevas") + " de obra", n.aut && n.aut + (n.aut === 1 ? " OC nueva" : " OCs nuevas") + " por autorizar", n.cor && n.cor + " OC regresada(s) para corregir", n.pag && n.pag + " OC liberada(s) por pagar", n.chat && n.chat + (n.chat === 1 ? " mensaje" : " mensajes") + " en el chat de OCs", n.est && n.est + (n.est === 1 ? " aviso" : " avisos") + " de estimaciones", n.comp && n.comp + (n.comp === 1 ? " comprobación" : " comprobaciones") + " de pago por lote", n.prov && n.prov + (n.prov === 1 ? " proveedor nuevo" : " proveedores nuevos") + " por dar de alta en el banco"].filter(Boolean);
  if (toast) toast.remove();
  toast = el("div", "position:fixed;top:84px;right:18px;z-index:2147483100;max-width:360px;background:#111;color:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 12px 30px rgba(0,0,0,.3);font:600 14px 'Source Sans 3',Arial,sans-serif;display:flex;gap:10px;align-items:flex-start");
  const t = el("div", "flex:1"); t.append(el("div", "font-size:12px;opacity:.7;font-weight:700;letter-spacing:.04em", "🔔 AVISOS"), el("div", "margin-top:2px", "Tienes " + partes.join(" y ") + "."));
  const ver = el("button", "background:#fff;color:#111;border:0;border-radius:7px;padding:6px 10px;font:inherit;cursor:pointer", "Ver"); ver.type = "button"; ver.onclick = () => { toast.remove(); abrir(); };
  const x = el("button", "background:transparent;color:#fff;border:0;font-size:18px;cursor:pointer;line-height:1", "×"); x.type = "button"; x.setAttribute("aria-label", "Cerrar aviso"); x.onclick = () => toast.remove();
  toast.className = "cy-avisos"; toast.append(t, ver, x); document.body.append(toast); setTimeout(() => toast && toast.remove(), 12000);
}
function lista() {
  panel.replaceChildren();
  const cab = el("div", "display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid #D6D6D3");
  cab.append(el("b", "font:700 15px Archivo,Arial,sans-serif", "🔔 Avisos"));
  const c = el("button", "background:none;border:0;font-size:20px;cursor:pointer", "×"); c.type = "button"; c.setAttribute("aria-label", "Cerrar"); c.onclick = cerrar; cab.append(c);
  panel.append(cab);
  const cuerpo = el("div", "max-height:60vh;overflow:auto");
  if (!items.length) cuerpo.append(el("p", "padding:18px;color:#5F5F5C;margin:0", "No hay pendientes."));
  items.slice(0, 40).forEach(x => { const nuevo = x.t > vistoLista, a = el("a", "display:flex;gap:10px;padding:10px 14px;border-bottom:1px solid #EEE;text-decoration:none;color:#151515;" + (nuevo ? "background:#FFF7E6" : ""));
    a.href = x.url; a.append(el("span", "font-size:18px;line-height:1.2", ICO[x.k]));
    const tx = el("span", "flex:1;min-width:0"); tx.append(el("span", "display:block;font-weight:700;font-size:14px", x.titulo + (nuevo ? " · nuevo" : "")), el("span", "display:block;font-size:12.5px;color:#5F5F5C;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", x.sub), el("span", "display:block;font-size:11.5px;color:#8A8A86", hace(x.t)));
    a.append(tx); cuerpo.append(a); });
  panel.append(cuerpo);
}
function abrir() { abierto = true; vistoLista = visto; panel.hidden = false; marcarVisto(); }
function cerrar() { abierto = false; panel.hidden = true; }
function montar() {
  bot = el("button", "position:fixed;right:18px;bottom:18px;z-index:2147483000;width:54px;height:54px;border-radius:50%;border:0;background:#111;color:#fff;font-size:24px;line-height:1;padding:0;display:grid;place-items:center;cursor:pointer;box-shadow:0 8px 22px rgba(0,0,0,.3)", "🔔");
  bot.type = "button"; bot.hidden = true; bot.setAttribute("aria-label", "Avisos"); bot.className = "cy-avisos";
  cuenta = el("span", "position:absolute;top:-4px;right:-4px;min-width:22px;height:22px;border-radius:11px;background:#C4281C;color:#fff;font:700 12px Arial,sans-serif;place-items:center;padding:0 5px;display:none");
  bot.append(cuenta); bot.onclick = () => abierto ? cerrar() : abrir();
  panel = el("div", "position:fixed;right:18px;bottom:82px;z-index:2147483001;width:min(380px,calc(100vw - 36px));background:#fff;border:1px solid #D6D6D3;border-radius:14px;box-shadow:0 18px 40px rgba(0,0,0,.25);overflow:hidden;font-family:'Source Sans 3',Arial,sans-serif");
  panel.hidden = true; panel.className = "cy-avisos";
  const st = el("style"); st.textContent = "@media print{.cy-avisos{display:none!important}}html.cy-prev .cy-avisos{display:none!important}";
  document.head.append(st); document.body.append(bot, panel);
}
(async () => {
  const { data } = await sb.auth.getSession(); const ses = data && data.session; if (!ses) return;
  const rr = await sb.rpc("mi_rol"); rol = (rr && rr.data) || ""; if (!["direccion", "compras", "contabilidad"].includes(rol)) rol = "";
  try { const u = await sb.from("app_usuarios").select("rol_est,modulos").eq("user_id", ses.user.id).maybeSingle(); if (u.data && (u.data.modulos || []).includes("estimaciones")) rolEst = u.data.rol_est || ""; } catch (e) {}
  if (!rol && !rolEst) return;
  yo = ses.user.email || ses.user.id; visto = leerVisto();
  if (!visto) { visto = new Date(Date.now() - 3 * 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19); }   // primera vez: lo de los últimos 3 días cuenta como nuevo
  montar(); await cargar(); setInterval(() => cargar().catch(() => {}), 60000);
})().catch(() => {});
})();
