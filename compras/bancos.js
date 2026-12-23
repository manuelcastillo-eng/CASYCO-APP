/* CASYCO · Estado de cuenta por banco y por LOTE de pago (Santander ····8024 / ····3952, Banorte, cuentas personales).
   CyBancos.montar(el, { sb, clave, titulo, cuentas:[{k,label,match(r)}], rows, depositos:bool, puedeEditar, upd(id, patch), fd, money, abrirOrden(lote) })
   - Saldo inicial por cuenta (docs config/bancos) · depósitos de clientes (pagos de estimaciones) · pagos agrupados por lote.
   - Por lote: «Generar comprobación» (solo Dirección/dueño: relación + comprobantes en un PDF, se guarda para Compras) y comprobante único del lote.
   CyBancos.recibidas(el, o): lista para Compras/Contabilidad de las comprobaciones ya generadas. */
(function () {
"use strict";
const ST = {};            // estado por pestaña: cuenta elegida, lotes abiertos
let CFG = null, DEPS = null, cargando = null;
const h = (t, a, ...ch) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue; if (k === "style") e.setAttribute("style", v); else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "text") e.textContent = v; else e.setAttribute(k, v === true ? "" : v); } for (const c of ch.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); return e; };
const N = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
const r2 = v => Math.round((Number(v) || 0) * 100) / 100;
const BTN = "border:1px solid #24456E;color:#24456E;background:#fff;border-radius:6px;padding:4px 9px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap";
const BTNG = BTN.replace(/#24456E/g, "#1F6B3F"), BTNP = BTN + ";background:#24456E;color:#fff";

async function cargar(sb, forzar) {
  if (cargando && !forzar) return cargando;
  cargando = (async () => {
    try { const c = await sb.from("docs").select("data").eq("coleccion", "config").eq("id", "bancos").maybeSingle(); CFG = (c.data && c.data.data) || {}; } catch (e) { CFG = {}; }
    try {
      const [p, e] = await Promise.all([sb.from("est_pagos").select("*"), sb.from("est_estimaciones").select("id,obra,descripcion,numero,tipo")]);
      const E = {}; (e.data || []).forEach(x => E[x.id] = x);
      DEPS = (p.data || []).filter(x => x.fecha && Number(x.monto)).map(x => { const es = E[x.estimacion_id] || {}; return { fecha: String(x.fecha).slice(0, 10), monto: Number(x.monto), banco: N(x.banco || (x.forma === "Efectivo" ? "EFECTIVO" : "")), factura: x.factura || "", obra: es.obra || "", desc: es.descripcion || ("ESTIMACION " + (es.numero || "")) }; });
    } catch (e) { DEPS = []; }
  })();
  return cargando;
}
async function guardarCfg(sb, k, patch) {
  const c = await sb.from("docs").select("data").eq("coleccion", "config").eq("id", "bancos").maybeSingle();
  const d = (c.data && c.data.data) || {}; d.cuentas = d.cuentas || {}; d.cuentas[k] = Object.assign({}, d.cuentas[k] || {}, patch);
  const { error } = await sb.from("docs").upsert({ coleccion: "config", id: "bancos", data: d }, { onConflict: "coleccion,id" }); if (error) throw error; CFG = d;
}
/* depósitos que caen en una cuenta (el banco del pago de la estimación) */
const depDe = (cta, d) => { const b = d.banco; if (cta.k === "SANTANDER 3952") return /SANTANDER/.test(b) && /3952/.test(b); if (cta.k === "SANTANDER") return /SANTANDER/.test(b) && !/3952/.test(b); return b === N(cta.k); };

async function pdfLib() { if (window.PDFLib) return window.PDFLib; await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"; s.onload = ok; s.onerror = () => no(new Error("No cargó el generador de PDF")); document.head.append(s); }); return window.PDFLib; }
/* ===== Comprobación de pago por lote (formato DIC): hoja 1 = relación de pagos; hojas 2… = comprobante de cada OC con encabezado de anexo.
   Solo la genera Dirección (dueño). Al generarse se guarda en el bucket «pagos» y queda en docs config/comprobaciones para que Compras y Contabilidad la vean. */
const bancoLargo = b => b === "SANTANDER" ? "Santander ····8024" : b === "SANTANDER 3952" ? "Santander ····3952" : String(b || "");
async function pdfComprobacion(o, lote, L) {
  const { PDFDocument, StandardFonts, rgb, degrees } = await pdfLib();
  const doc = await PDFDocument.create(), F = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold), CO = await doc.embedFont(StandardFonts.Courier);
  const T = s => [...String(s ?? "")].map(c => c === "·" ? "·" : c).filter(c => c.charCodeAt(0) >= 32 && c.charCodeAt(0) <= 255).join("");
  const fit = (s, w, f, z) => { let t = T(s); while (t && f.widthOfTextAtSize(t, z) > w) t = t.slice(0, -1); return t; };
  const W = 612, H = 792, M = 40, ink = rgb(.08, .08, .08), mut = rgb(.4, .4, .4), navy = rgb(.11, .17, .43), lin = rgb(.79, .81, .85), verde = rgb(.12, .42, .25), rojo = rgb(.7, .1, .1);
  const Ls = L.slice().sort((a, b) => String(a.oc).localeCompare(String(b.oc)));
  const total = r2(Ls.reduce((a, r) => a + r.monto, 0)), conC = Ls.filter(r => r.comprobante && r.comprobante.path);
  const fPago = Ls.map(r => r.fechaPago).sort()[0] || "", cuentas = Array.from(new Set(Ls.map(r => bancoLargo(r.banco)))).map((c, i) => i ? c.replace(/^Santander /, "") : c).join(" y ");
  /* páginas de anexos: un comprobante por OC (si varias OCs comparten el comprobante del lote, se anexa una vez) */
  const anexos = [], hojaDe = {}, vistos = {};
  for (const r of Ls) { const c = r.comprobante; if (!c || !c.path) continue; if (vistos[c.path]) { hojaDe[r.oc] = vistos[c.path]; continue; }
    try { const b = await window.CyPago.blob(o.sb, c); let pages;
      if (/pdf/i.test(b.type || "") || /\.pdf$/i.test(c.nombre || c.path)) { const src = await PDFDocument.load(await b.arrayBuffer(), { ignoreEncryption: true }); pages = await doc.copyPages(src, src.getPageIndices()); }
      else { const img = /png/i.test(b.type) ? await doc.embedPng(await b.arrayBuffer()) : await doc.embedJpg(await b.arrayBuffer()); pages = [{ img }]; }
      anexos.push({ r, pages, comp: c.deLote ? "lote" : "oc" }); }
    catch (e) { anexos.push({ r, pages: [], err: e.message || String(e) }); } }
  let hoja = 2; anexos.forEach(a => { const n = Math.max(1, a.pages.length); vistos[a.r.comprobante.path] = hojaDe[a.r.oc] = n > 1 ? `Hojas ${hoja}-${hoja + n - 1}` : `Hoja ${hoja}`; hoja += n; });
  const totalHojas = hoja - 1;
  const pie = (pg, n) => { pg.drawLine({ start: { x: M, y: 34 }, end: { x: W - M, y: 34 }, thickness: .5, color: lin });
    pg.drawText(T(`App CASYCO · Compras · Comprobacion del lote ${lote} · generada ${o.fd(new Date().toISOString().slice(0, 10))} por ${o.quien || "Direccion"}`), { x: M, y: 24, size: 7, font: F, color: mut });
    const t = `Hoja ${n} de ${totalHojas}`; pg.drawText(t, { x: W - M - F.widthOfTextAtSize(t, 7), y: 24, size: 7, font: F, color: mut }); };
  /* --- hoja 1 --- */
  const pg = doc.addPage([W, H]); let y = H - 44;
  try { const lb = await fetch("../logo-dic.png").then(r => r.arrayBuffer()); const lg = await doc.embedPng(lb); const lh = 38; pg.drawImage(lg, { x: M, y: y - lh + 8, width: lh * lg.width / lg.height, height: lh }); } catch (e) {}
  pg.drawText("DESARROLLO E INGENIERIA CASYCO S. DE R.L. DE C.V.", { x: 150, y: y, size: 7.5, font: B, color: mut });
  { const tt = T("Comprobacion de pago · Lote " + lote), lim = W - M - 150 - 85; let sz = 15; while (sz > 9 && B.widthOfTextAtSize(tt, sz) > lim) sz -= 0.5;
    pg.drawText(tt, { x: 150, y: y - 20, size: sz, font: B, color: navy }); }
  const fp = "Fecha de pago", fv = o.fd(fPago); pg.drawText(fp, { x: W - M - F.widthOfTextAtSize(fp, 7.5), y, size: 7.5, font: F, color: mut }); pg.drawText(T(fv), { x: W - M - B.widthOfTextAtSize(T(fv), 11), y: y - 16, size: 11, font: B, color: ink });
  y -= 36; pg.drawRectangle({ x: M, y: y - 2, width: W - 2 * M, height: 2.5, color: navy }); y -= 14;
  /* cajas de datos */
  const cajas = [["CUENTA", cuentas], [Array.from(new Set(Ls.map(r => r.obra))).length === 1 ? "OBRA · OCS" : "OCS EN EL LOTE", (Array.from(new Set(Ls.map(r => r.obra))).length === 1 ? (Ls[0].obra || "") + " · " : "") + Ls.length], ["TOTAL DEL LOTE", o.money(total)], ["COMPROBANTES", `${conC.length} de ${Ls.length}` + (conC.length === Ls.length ? "  OK" : "")]];
  const cw = (W - 2 * M) / 4; pg.drawRectangle({ x: M, y: y - 34, width: W - 2 * M, height: 34, borderColor: lin, borderWidth: .8 });
  cajas.forEach(([k, v], i) => { const x = M + i * cw; if (i) pg.drawLine({ start: { x, y }, end: { x, y: y - 34 }, thickness: .5, color: lin });
    pg.drawText(k, { x: x + 6, y: y - 11, size: 6.5, font: F, color: mut }); const zz = B.widthOfTextAtSize(T(v), 10) > cw - 10 ? 8.5 : 10; pg.drawText(fit(v, cw - 10, B, zz), { x: x + 6, y: y - 26, size: zz, font: B, color: i === 3 && conC.length < Ls.length ? rojo : ink }); });
  y -= 52;
  const sec = t => { pg.drawRectangle({ x: M, y: y - 2, width: 3, height: 12, color: navy }); pg.drawText(T(t), { x: M + 8, y, size: 10, font: B, color: navy }); y -= 16; };
  sec("Relacion de pagos");
  const cols = [["OC", 58], ["OBRA", 82], ["PROVEEDOR · CONCEPTO", 178], ["FACTURA", 58], ["IMPORTE", 80], ["COMPROBANTE", 76]];
  pg.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: 16, color: navy }); let x = M + 5;
  cols.forEach(([t, w], j) => { const tt = T(t); pg.drawText(tt, { x: j === 4 ? x + w - 10 - B.widthOfTextAtSize(tt, 7) : x, y, size: 7, font: B, color: rgb(1, 1, 1) }); x += w; }); y -= 18;
  Ls.forEach((r, i) => { const con = r.concepto || r.notas || "";
    if (i % 2) pg.drawRectangle({ x: M, y: y - 13, width: W - 2 * M, height: 24, color: rgb(.96, .97, .98) });
    x = M + 5; const vals = [r.oc, r.obra, r.proveedor, r.factura || "-", o.money(r.monto), r.comprobante && r.comprobante.path ? (hojaDe[r.oc] || "") : "FALTA"];
    vals.forEach((v, j) => { const w = cols[j][1], f = j === 0 || j === 4 ? CO : (j === 5 && v === "FALTA" ? B : F), z = 8.5, t = fit(v, w - 8, f, z);
      pg.drawText(t, { x: j === 4 ? x + w - 10 - f.widthOfTextAtSize(t, z) : x, y, size: z, font: f, color: j === 5 ? (v === "FALTA" ? rojo : verde) : ink }); x += w; });
    if (con) pg.drawText(fit(con, cols[2][1] - 8, F, 6.8), { x: M + 5 + cols[0][1] + cols[1][1], y: y - 9, size: 6.8, font: F, color: mut });
    y -= 24; });
  pg.drawLine({ start: { x: M, y: y + 9 }, end: { x: W - M, y: y + 9 }, thickness: 1.2, color: ink });
  pg.drawText("TOTAL DEL LOTE", { x: M + 5, y: y - 3, size: 9, font: B }); const tt = o.money(total);
  const xImp = M + 5 + cols.slice(0, 5).reduce((a, c) => a + c[1], 0) - 10; pg.drawText(T(tt), { x: xImp - CO.widthOfTextAtSize(T(tt), 9), y: y - 3, size: 9, font: CO, color: ink });
  y -= 30; sec("Anexos");
  const txt = conC.length === Ls.length ? "A partir de la hoja 2 se anexan los comprobantes de transferencia de cada OC, en el mismo orden de la tabla. Si se subio un solo comprobante para todo el lote, se anexa una sola vez."
    : `Atencion: ${Ls.length - conC.length} OC(s) no tienen comprobante de pago en la app (marcadas FALTA). Los demas se anexan a partir de la hoja 2.`;
  const words = T(txt).split(" "); let line = ""; words.forEach(wd => { if (F.widthOfTextAtSize(line + " " + wd, 8.5) > W - 2 * M) { pg.drawText(line, { x: M, y, size: 8.5, font: F, color: conC.length === Ls.length ? ink : rojo }); y -= 12; line = wd; } else line = line ? line + " " + wd : wd; });
  if (line) { pg.drawText(line, { x: M, y, size: 8.5, font: F, color: conC.length === Ls.length ? ink : rojo }); y -= 12; }
  y -= 50; const fw = (W - 2 * M - 40) / 3;
  [["Pago", o.quien || "Direccion"], ["Verifico", "Contabilidad"], ["Archivo", "Compras"]].forEach(([a, b], i) => { const fx = M + i * (fw + 20);
    pg.drawLine({ start: { x: fx, y }, end: { x: fx + fw, y }, thickness: .8, color: ink });
    pg.drawText(T(a), { x: fx + fw / 2 - F.widthOfTextAtSize(T(a), 8) / 2, y: y - 11, size: 8, font: F, color: mut }); pg.drawText(T(b), { x: fx + fw / 2 - B.widthOfTextAtSize(T(b), 8.5) / 2, y: y - 22, size: 8.5, font: B }); });
  pie(pg, 1);
  /* --- anexos --- */
  let n = 2; const nAx = anexos.length;
  anexos.forEach((a, i) => { const lista = a.pages.length ? a.pages : [null];
    lista.forEach(p0 => { let p;
      if (p0 && p0.img) { p = doc.addPage([W, H]); const im = p0.img, k = Math.min((W - 2 * M) / im.width, (H - 120) / im.height); p.drawImage(im, { x: (W - im.width * k) / 2, y: H - 70 - im.height * k, width: im.width * k, height: im.height * k }); }
      else if (p0) { p = doc.addPage(p0); }
      else { p = doc.addPage([W, H]); p.drawText(T(`No se pudo anexar el comprobante de ${a.r.oc}: ${a.err || ""}`), { x: M, y: H - 90, size: 10, font: F, color: rojo }); }
      const { width: pw, height: ph } = p.getSize();
      p.drawRectangle({ x: 0, y: ph - 22, width: pw, height: 22, color: rgb(1, 1, 1), opacity: .92 });
      const ocs = a.comp === "lote" ? Ls.filter(r => r.comprobante && r.comprobante.path === a.r.comprobante.path).map(r => r.oc).join(", ") : a.r.oc;
      p.drawText(T(`Anexo ${i + 1} de ${nAx} · Lote ${lote} · OC ${ocs} · ${a.comp === "lote" ? "comprobante del lote" : a.r.obra}`), { x: 24, y: ph - 15, size: 8, font: B, color: navy });
      const mt = o.money(a.comp === "lote" ? total : a.r.monto); p.drawText(T(mt), { x: pw - 24 - B.widthOfTextAtSize(T(mt), 8), y: ph - 15, size: 8, font: B, color: navy });
      p.drawLine({ start: { x: 24, y: ph - 21 }, end: { x: pw - 24, y: ph - 21 }, thickness: .5, color: lin });
      if (pw === W && ph === H) pie(p, n); else { const t = `Hoja ${n} de ${totalHojas}`; p.drawText(t, { x: pw - 24 - F.widthOfTextAtSize(t, 7), y: 10, size: 7, font: F, color: mut }); }
      n++; }); });
  return new Blob([await doc.save()], { type: "application/pdf" });
}
/* índice de comprobaciones enviadas (docs config/comprobaciones) */
async function leerComp(sb) { try { const c = await sb.from("docs").select("data").eq("coleccion", "config").eq("id", "comprobaciones").maybeSingle(); return ((c.data && c.data.data) || {}).lista || []; } catch (e) { return []; } }
let COMP = null;
/* clave de obra para el nombre del lote (igual que en el Filtro): L261218-1206-GP42 */
const codObra = o => String(o || "SIN OBRA").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) || "OBRA";
/* la comprobación siempre sale POR OBRA: si un lote viejo mezcla obras, se genera una por cada obra */
const partesLote = (lote, L) => { const obras = Array.from(new Set(L.map(r => r.obra || ""))).sort();
  return obras.length <= 1 ? [{ lote, obra: obras[0] || "", L }] : obras.map(ob => ({ lote: lote + "-" + codObra(ob), obra: ob, L: L.filter(r => (r.obra || "") === ob) })); };
const envDe = lote => (COMP || []).filter(c => c.lote === lote || String(c.lote || "").indexOf(lote + "-") === 0);
async function generarUno(o, lote, L) {
  const blob = await pdfComprobacion(o, lote, L), nombre = "Comprobacion_" + lote + ".pdf";
  const meta = await window.CyPago.subir(o.sb, "COMPROBACIONES-" + lote, new File([blob], nombre, { type: "application/pdf" }));
  const ahora = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19);
  const reg = Object.assign(meta, { lote, fecha: ahora, por: o.quien || "", cuenta: Array.from(new Set(L.map(r => bancoLargo(r.banco)))).join(" / "), fechaPago: L.map(r => r.fechaPago).sort()[0] || "", n: L.length, total: r2(L.reduce((a, r) => a + r.monto, 0)), obras: Array.from(new Set(L.map(r => r.obra))) });
  const lista = (await leerComp(o.sb)).filter(x => x.lote !== lote); lista.unshift(reg);
  const { error } = await o.sb.from("docs").upsert({ coleccion: "config", id: "comprobaciones", data: { lista: lista.slice(0, 300) } }, { onConflict: "coleccion,id" }); if (error) throw error;
  COMP = lista; return { blob, nombre, lote };
}
async function generar(o, lote, L, btn) {
  const t0 = btn ? btn.textContent : ""; if (btn) { btn.disabled = true; btn.textContent = "Generando…"; }
  try { const P = partesLote(lote, L), hechos = [];
    for (const x of P) hechos.push(await generarUno(o, x.lote, x.L));
    if (hechos.length > 1) alert("Este lote tenía " + hechos.length + " obras: se generó una comprobación por obra (" + hechos.map(x => x.lote).join(", ") + "). Se abre la primera; las demás están en «Lotes pagados».");
    await window.CyPago.ver(hechos[0].blob, hechos[0].nombre);
  } finally { if (btn) { btn.disabled = false; btn.textContent = t0; } }
}
/* ===== Filtro de autorización (Dirección): lotes pagados, del más reciente al más viejo, con su comprobación por obra ===== */
function lotesPagados(el, o) {
  if (!el) return;
  if (!COMP) { el.replaceChildren(h("p", { style: "color:#5B5F68" }, "Cargando lotes…")); leerComp(o.sb).then(l => { COMP = l; lotesPagados(el, o); }); return; }
  const s = ST.__lp = ST.__lp || { todos: false };
  const lim = new Date(Date.now() - (s.todos ? 3650 : 30) * 864e5).toISOString().slice(0, 10);
  const G = {}; (o.rows || []).filter(r => r.lote).forEach(r => { (G[r.lote] = G[r.lote] || []).push(r); });
  const filas = [];
  Object.entries(G).forEach(([lote, Lall]) => { partesLote(lote, Lall).forEach(x => {
    const pag = x.L.filter(r => r.fechaPago), f = pag.map(r => r.fechaPago).sort().pop() || "";
    if (!pag.length || f < lim) return;
    filas.push({ lote: x.lote, base: lote, obra: x.obra, L: x.L, pag, f, nComp: pag.filter(r => r.comprobante).length, completo: pag.length === x.L.length, env: (COMP || []).find(c => c.lote === x.lote) }); }); });
  filas.sort((a, b) => b.f.localeCompare(a.f) || b.lote.localeCompare(a.lote));
  const M = o.money, cuerpo = filas.length ? filas.map(x => {
    const subir = h("input", { type: "file", accept: ".pdf,application/pdf,image/*", hidden: true, onchange: async e => { const fl = e.target.files[0]; if (!fl) return;
      try { const meta = Object.assign(await window.CyPago.subir(o.sb, x.lote, fl), { fecha: new Date().toISOString().slice(0, 10), deLote: x.base }); for (const r of x.pag) if (!r.comprobante) await o.upd(r.id, { comprobante: meta }); }
      catch (err) { alert("No se pudo subir: " + (err.message || err)); } } });
    const acc = [];
    if (x.completo && x.nComp === x.pag.length) acc.push(h("button", { type: "button", style: x.env ? BTN : BTNG, onclick: ev => generar(o, x.lote, x.pag, ev.currentTarget).then(() => lotesPagados(el, o)).catch(er => alert("No se pudo generar: " + (er.message || er))) }, x.env ? "🔄 Regenerar" : "🧾 Generar comprobación"), " ");
    if (x.env) acc.push(h("button", { type: "button", style: BTN, onclick: () => window.CyPago.abrir(o.sb, x.env).catch(er => alert(er.message || er)) }, "👁 Ver"), " ", h("span", { style: "font-size:11px;color:#14532D;font-weight:700", text: "✔ enviada " + o.fd(String(x.env.fecha).slice(0, 10)) }));
    if (x.nComp < x.pag.length && o.puedeEditar) acc.push(h("button", { type: "button", style: BTN, title: "Un solo comprobante del banco para las OCs que no lo tienen", onclick: () => subir.click() }, "⬆ Comprobante del lote"), subir);
    if (!x.completo) acc.push(h("span", { style: "font-size:12px;color:#7A4A00", text: "Faltan " + (x.L.length - x.pag.length) + " OC por pagar" }));
    return h("tr", {}, h("td", {}, h("b", { style: "font-family:'IBM Plex Mono',monospace;white-space:nowrap", text: x.lote })), h("td", { text: x.obra }), h("td", { style: "white-space:nowrap", text: o.fd(x.f) }),
      h("td", { class: "n", text: x.pag.length + (x.completo ? "" : " de " + x.L.length) }), h("td", { class: "n", text: M(r2(x.pag.reduce((a, r) => a + r.monto, 0))) }),
      h("td", {}, h("span", { style: "display:inline-block;border-radius:10px;padding:1px 8px;font-size:11px;font-weight:700;" + (x.nComp === x.pag.length ? "background:#E0EEE5;color:#14532D" : "background:#FFF3D6;color:#7A4A00"), text: x.nComp + "/" + x.pag.length })),
      h("td", { style: "white-space:nowrap" }, ...acc)); }) : [h("tr", {}, h("td", { colspan: "7", style: "color:#5B5F68", text: "Sin lotes pagados en los últimos 30 días." }))];
  el.replaceChildren(h("div", { style: "display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px" }, h("h3", { style: "margin:0;font-size:17px", text: "🧾 Lotes pagados · comprobación por obra" }),
      h("span", { style: "font-size:13px;color:#5B5F68", text: "Lo más reciente arriba. Al generarla, Compras la recibe sola." }),
      h("button", { type: "button", style: BTN, onclick: () => { s.todos = !s.todos; lotesPagados(el, o); } }, s.todos ? "Ver solo 30 días" : "Ver todos")),
    h("div", { style: "background:#fff;border:1px solid #DDDBD4;border-radius:8px;overflow:auto;max-height:420px" }, h("table", { class: "t tc" },
      h("thead", {}, h("tr", {}, ...["Lote", "Obra", "Pagado", "OCs", "Total", "Comprob.", ""].map((t, i) => h("th", { style: i === 3 || i === 4 ? "text-align:right" : "", text: t })))),
      h("tbody", {}, ...cuerpo))));
}
/* desde el aviso al terminar de pagar un lote */
async function generarLote(o, lote, L) { try { await generar(o, lote, L.filter(r => r.fechaPago), null); return true; } catch (e) { alert("No se pudo generar: " + (e.message || e)); return false; } }
/* Compras / Contabilidad: comprobaciones que Dirección ya generó */
function recibidas(el, o) {
  if (!el) return;
  if (!COMP) { el.replaceChildren(h("p", { style: "color:#5B5F68" }, "Cargando comprobaciones…")); leerComp(o.sb).then(l => { COMP = l; recibidas(el, o); }); return; }
  const hace15 = new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10), s = ST.__rec = ST.__rec || { todas: false };
  const L = COMP.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))), vis = s.todas ? L : L.slice(0, 10);
  el.replaceChildren(h("div", { id: "comprobaciones", style: "display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px" }, h("h3", { style: "margin:0;font-size:17px", text: "🧾 Comprobaciones de pago por lote" }),
      h("span", { style: "font-size:13px;color:#5B5F68", text: "Las genera Dirección. Ábrelas para ver o descargar el PDF con todos los comprobantes." })),
    h("div", { style: "background:#fff;border:1px solid #DDDBD4;border-radius:8px;overflow:auto" }, h("table", { class: "t tc" },
      h("thead", {}, h("tr", {}, ...["Lote", "Fecha de pago", "Cuenta", "Obras", "OCs", "Total", "Enviada", ""].map((t, i) => h("th", { style: i === 5 ? "text-align:right" : "", text: t })))),
      h("tbody", {}, ...(vis.length ? vis.map(c => h("tr", {},
        h("td", {}, h("b", { style: "font-family:'IBM Plex Mono',monospace", text: c.lote }), String(c.fecha).slice(0, 10) >= hace15 ? h("span", { style: "margin-left:6px;background:#DCEFE4;color:#14532D;border-radius:10px;padding:1px 7px;font-size:11px;font-weight:700", text: "nueva" }) : null),
        h("td", { text: o.fd(c.fechaPago) }), h("td", { text: c.cuenta || "" }), h("td", { text: (c.obras || []).join(", ") }), h("td", { text: String(c.n || "") }), h("td", { class: "n", text: o.money(c.total) }),
        h("td", { style: "font-size:12px;color:#5B5F68", text: o.fd(String(c.fecha).slice(0, 10)) + " " + String(c.fecha).slice(11, 16) }),
        h("td", {}, h("button", { type: "button", style: BTNP, onclick: () => window.CyPago.abrir(o.sb, c).catch(e => alert(e.message || e)) }, "👁 Ver / descargar"))))
        : [h("tr", {}, h("td", { colspan: "8", style: "color:#5B5F68", text: "Todavía no hay comprobaciones enviadas." }))])))),
    L.length > 10 ? h("button", { type: "button", style: BTN + ";margin-top:8px", onclick: () => { s.todas = !s.todas; recibidas(el, o); } }, s.todas ? "Ver solo las últimas 10" : "Ver las " + L.length) : null);
}

function montar(el, o) {
  if (!el) return;
  const s = ST[o.clave] = ST[o.clave] || { cta: o.cuentas.length > 1 ? "__todas" : o.cuentas[0].k, abiertos: {} };
  if (!CFG || !DEPS || !COMP) { el.replaceChildren(h("p", { style: "color:#5B5F68" }, "Cargando estado de cuenta…")); Promise.all([cargar(o.sb), leerComp(o.sb).then(l => { COMP = l; })]).then(() => montar(el, o)); return; }
  const ctas = s.cta === "__todas" ? o.cuentas : o.cuentas.filter(c => c.k === s.cta);
  const cuentaUna = ctas.length === 1 ? ctas[0] : null, cfg = cuentaUna ? ((CFG.cuentas || {})[cuentaUna.k] || {}) : {};
  const ini = cfg.fechaIni || "2026-12-15", saldoIni = cuentaUna ? Number(cfg.saldoIni || 0) : ctas.reduce((a, c) => a + Number(((CFG.cuentas || {})[c.k] || {}).saldoIni || 0), 0);
  const pagos = o.rows.filter(r => r.fechaPago && ctas.some(c => c.match(r)));
  const deps = o.depositos ? DEPS.filter(d => ctas.some(c => depDe(c, d))) : [];
  const pagosD = pagos.filter(r => r.fechaPago >= ini), depsD = deps.filter(d => d.fecha >= ini);
  const totP = r2(pagosD.reduce((a, r) => a + r.monto, 0)), totD = r2(depsD.reduce((a, d) => a + d.monto, 0)), saldo = r2(saldoIni + totD - totP);
  const M = o.money;
  /* --- encabezado: cuentas --- */
  const chips = o.cuentas.length > 1 ? h("div", { style: "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px" },
    ...[...o.cuentas, { k: "__todas", label: "Todas" }].map(c => h("button", { type: "button", style: "min-height:36px;padding:0 12px;border-radius:18px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;" + (s.cta === c.k ? "background:#15171C;color:#fff;border:1px solid #15171C" : "background:#fff;color:#15171C;border:1px solid #B9B7AF"), onclick: () => { s.cta = c.k; montar(el, o); } }, c.label))) : null;
  /* --- indicadores --- */
  const K = (t, v, sub, color) => h("div", { style: "background:#fff;border:1px solid #DDDBD4;border-radius:8px;padding:12px 14px" }, h("div", { style: "font-size:12px;color:#5B5F68;font-weight:700", text: t }), h("div", { style: "font-family:'IBM Plex Mono',monospace;font-size:20px;font-weight:600;margin-top:4px;" + (color ? "color:" + color : ""), text: v }), sub ? h("div", { style: "font-size:12px;color:#5B5F68", text: sub }) : null);
  const banco = cuentaUna && cfg.saldoBanco != null && cfg.saldoBanco !== "" ? Number(cfg.saldoBanco) : null, dif = banco != null ? r2(banco - saldo) : null;
  const kpis = o.depositos ? h("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:12px" },
    K("Saldo inicial " + o.fd(ini), M(saldoIni), cuentaUna ? (cfg.saldoIni != null ? "del estado de cuenta del banco" : "falta capturarlo") : "suma de las cuentas"),
    K("Depósitos de clientes", "+" + M(totD), depsD.length + " depósitos", "#1F6B3F"),
    K("Pagos (lotes y OCs)", "−" + M(totP), pagosD.length + " pagos", "#9F1D12"),
    K("Saldo según la app", M(saldo), "al " + o.fd(new Date().toISOString().slice(0, 10))),
    cuentaUna ? K("Saldo según el banco", banco != null ? M(banco) : "—", banco == null ? "captúralo para conciliar" : Math.abs(dif) < 0.5 ? "✔ cuadra · " + o.fd(cfg.fechaBanco) : "✖ diferencia " + M(dif) + " · " + o.fd(cfg.fechaBanco), banco == null ? null : Math.abs(dif) < 0.5 ? "#1F6B3F" : "#9F1D12") : null) : null;
  /* --- captura de saldos (Dirección / Contabilidad) --- */
  let edit = null;
  if (o.depositos && cuentaUna && o.puedeEditar) {
    const i1 = h("input", { type: "number", step: "0.01", value: cfg.saldoIni ?? "", placeholder: "Saldo inicial", style: "width:140px" }), f1 = h("input", { type: "date", value: ini });
    const i2 = h("input", { type: "number", step: "0.01", value: cfg.saldoBanco ?? "", placeholder: "Saldo del banco hoy", style: "width:140px" }), f2 = h("input", { type: "date", value: cfg.fechaBanco || new Date().toISOString().slice(0, 10) });
    const msg = h("span", { style: "font-size:12px;color:#5B5F68" });
    edit = h("details", { style: "margin:0 0 12px;background:#FFF8E8;border:1px solid #E5C77A;border-radius:8px;padding:8px 12px" }, h("summary", { style: "cursor:pointer;font-weight:700;font-size:13px", text: "✏️ Saldo inicial y conciliación con el banco · " + cuentaUna.label }),
      h("div", { style: "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px;font-size:13px" }, "Saldo inicial", i1, "al", f1, h("span", { style: "width:14px" }), "Saldo del banco", i2, "al", f2,
        h("button", { type: "button", style: BTNP, onclick: async () => { try { await guardarCfg(o.sb, cuentaUna.k, { saldoIni: i1.value === "" ? null : Number(i1.value), fechaIni: f1.value || "2026-12-15", saldoBanco: i2.value === "" ? null : Number(i2.value), fechaBanco: f2.value }); montar(el, o); } catch (e) { msg.textContent = "No se guardó: " + (e.message || e); } } }, "Guardar"), msg));
  }
  /* --- movimientos: depósitos y pagos agrupados por lote, en orden de fecha --- */
  const grupos = {}; pagos.forEach(r => { const k = r.lote || ("·" + r.oc); (grupos[k] = grupos[k] || []).push(r); });
  const items = [...Object.entries(grupos).map(([k, L]) => ({ t: "lote", k, L, fecha: L.map(r => r.fechaPago).sort()[0], monto: r2(L.reduce((a, r) => a + r.monto, 0)) })),
    ...deps.map(d => ({ t: "dep", d, fecha: d.fecha, monto: d.monto }))].sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.t === "dep" ? -1 : 1));
  const nAnt = items.filter(it => it.fecha < ini).length;
  const vis = s.verAnt ? items : items.filter(it => it.fecha >= ini);
  let run = saldoIni; const ini0 = [];
  if (o.depositos) ini0.push(h("tr", {}, h("td", { text: o.fd(ini) }), h("td", {}, h("b", { text: "Saldo inicial" })), h("td"), h("td"), h("td"), h("td", { class: "n", style: "font-weight:700", text: M(saldoIni) }), h("td")));
  /* cada movimiento es un grupo de renglones; se muestran del MÁS RECIENTE (arriba) al más viejo (abajo) */
  const gruposMov = []; let filas = [];
  vis.forEach(it => { filas = []; gruposMov.push(filas);
    const cuenta = it.fecha >= ini; if (cuenta && o.depositos) run = r2(run + (it.t === "dep" ? it.monto : -it.monto));
    const sTxt = o.depositos ? (cuenta ? M(run) : "antes del inicio") : "";
    if (it.t === "dep") { filas.push(h("tr", { style: "background:#EEF7EE" }, h("td", { text: o.fd(it.fecha) }), h("td", {}, h("b", { text: "Depósito cliente" }), " · " + it.d.desc + (it.d.factura ? " · factura " + it.d.factura : "")), h("td", { text: it.d.obra }), h("td", { class: "n", style: "color:#1F6B3F", text: "+" + M(it.monto) }), h("td"), h("td", { class: "n", text: sTxt }), h("td"))); return; }
    const esLote = !it.k.startsWith("·"), ab = !!s.abiertos[it.k] || !esLote, nComp = it.L.filter(r => r.comprobante).length;
    const obras = Array.from(new Set(it.L.map(r => r.obra)));
    if (esLote) {
      const subir = h("input", { type: "file", accept: ".pdf,application/pdf,image/*", hidden: true, onchange: async e => { const f = e.target.files[0]; if (!f) return;
        try { const meta = Object.assign(await window.CyPago.subir(o.sb, it.k, f), { fecha: new Date().toISOString().slice(0, 10), deLote: it.k }); for (const r of it.L) if (!r.comprobante) await o.upd(r.id, { comprobante: meta }); }
        catch (err) { alert("No se pudo subir: " + (err.message || err)); } } });
      filas.push(h("tr", { style: "background:#EEF1F8;font-weight:700" },
        h("td", { style: "white-space:nowrap" }, h("button", { type: "button", style: "border:0;background:none;font:inherit;cursor:pointer;color:#1d2c6e", onclick: () => { s.abiertos[it.k] = !s.abiertos[it.k]; montar(el, o); } }, (ab ? "▾ " : "▸ ") + it.k)),
        h("td", {}, `Lote · ${it.L.length} OC${it.L.length === 1 ? "" : "s"} `, h("span", { style: "display:inline-block;border-radius:10px;padding:1px 8px;font-size:11px;" + (nComp === it.L.length ? "background:#E0EEE5;color:#14532D" : "background:#FFF3D6;color:#7A4A00"), text: `comprobantes ${nComp}/${it.L.length}` })),
        h("td", { text: obras.length === 1 ? obras[0] : obras.length + " obras" }), h("td"), h("td", { class: "n", style: "color:#9F1D12", text: "−" + M(it.monto) }), h("td", { class: "n", text: sTxt }),
        h("td", { style: "white-space:nowrap" }, ...(() => { const envs = envDe(it.k), env = envs[0]; const out = [];
          if (o.esDueno) out.push(h("button", { type: "button", style: env ? BTN : BTNG, title: "Arma el PDF (relación + comprobantes) y se lo deja a Compras", onclick: e => generar(o, it.k, it.L, e.currentTarget).then(() => montar(el, o)).catch(er => alert("No se pudo generar: " + (er.message || er))) }, env ? "🔄 Regenerar comprobación" : "🧾 Generar comprobación"), " ");
          envs.forEach(ev => out.push(h("button", { type: "button", style: BTN, onclick: () => window.CyPago.abrir(o.sb, ev).catch(er => alert(er.message || er)) }, "👁 Ver" + (envs.length > 1 ? " " + ((ev.obras || [])[0] || ev.lote) : "")), " "));
          if (env) out.push(h("span", { style: "font-size:11px;color:#14532D;font-weight:700", text: "✔ enviada" + (envs.length > 1 ? "s (" + envs.length + ", una por obra)" : "") + " a Compras " + o.fd(String(env.fecha).slice(0, 10)) }), " ");
          return out; })(),
          nComp < it.L.length && o.puedeEditar ? h("button", { type: "button", style: BTN, title: "Un solo comprobante del banco para todo el lote", onclick: () => subir.click() }, "⬆ Comprobante del lote") : null, subir)));
    }
    if (ab) it.L.slice().sort((a, b) => a.oc.localeCompare(b.oc)).forEach(r => filas.push(h("tr", {},
      h("td", { style: esLote ? "padding-left:26px" : "", text: o.fd(r.fechaPago) }),
      h("td", {}, h("span", { style: "font-family:'IBM Plex Mono',monospace;font-weight:600", text: r.oc }), " · " + (r.proveedor || "") + (esLote ? "" : " · sin lote")),
      h("td", { text: r.obra }), h("td"), h("td", { class: "n", style: esLote ? "" : "color:#9F1D12", text: (esLote ? "" : "−") + M(r.monto) }), h("td", { class: "n", text: esLote ? "" : sTxt }),
      h("td", {}, r.comprobante ? h("button", { type: "button", style: BTN, onclick: () => window.CyPago.abrir(o.sb, r.comprobante).catch(e => alert(e.message || e)) }, "🧾 Ver" + (r.comprobante.deLote ? " (lote)" : "")) : h("span", { style: "font-size:12px;color:#9F1D12", text: "sin comprobante" })))));
  });
  filas = [].concat(...gruposMov.reverse(), ini0);
  const tabla = h("div", { style: "background:#fff;border:1px solid #DDDBD4;border-radius:8px;overflow:auto" }, h("table", { class: "t tc" },
    h("thead", {}, h("tr", {}, ...["Fecha · lote", "Concepto", "Obra", "Depósito", "Cargo", o.depositos ? "Saldo" : "", "Comprobante"].map((t, i) => h("th", { style: i >= 3 && i <= 5 ? "text-align:right" : "", text: t })))),
    h("tbody", {}, ...(filas.length ? filas : [h("tr", {}, h("td", { colspan: "7", style: "color:#5B5F68", text: "Sin movimientos con esta cuenta." }))]))));
  el.replaceChildren(...[chips, kpis, edit, h("div", { style: "display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:4px 0 8px" }, h("h3", { style: "margin:0;font-size:17px", text: "Movimientos por lote · " + (cuentaUna ? cuentaUna.label : "todas las cuentas") }),
      nAnt ? h("button", { type: "button", style: BTN, onclick: () => { s.verAnt = !s.verAnt; montar(el, o); } }, s.verAnt ? "Ocultar movimientos anteriores al " + o.fd(ini) : "Ver " + nAnt + " movimientos anteriores al " + o.fd(ini)) : null), tabla,
    o.depositos ? h("p", { style: "font-size:12px;color:#5B5F68;margin:8px 0 0", text: "El saldo corre desde el saldo inicial (" + o.fd(ini) + "). Los movimientos anteriores se muestran pero no afectan el saldo. Depósitos = pagos de estimaciones registrados con esta cuenta en Administración de obra." }) : null].filter(Boolean));
}
window.CyBancos = { montar, recibidas, lotesPagados, generarLote, recargar: sb => { COMP = null; return cargar(sb, true); } };
})();
