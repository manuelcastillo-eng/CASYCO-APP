/* CASYCO · Administración de obra · «Reportes por obra» (reporte fotográfico semanal y resumen mensual).
   VERSIÓN DEMO: los reportes se guardan en este navegador (IndexedDB). En la app real irán a Supabase. */
(function () {
"use strict";
const DEMO = window.__CASYCO_DEMO || null;
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MAXF = 20, DIAS_FOTOS = 7, MAXL = 8;
const $ = s => document.querySelector(s);
function h(tag, a, ...k) { const e = document.createElement(tag); for (const x in a || {}) { const v = a[x]; if (v == null || v === false) continue;
  if (x === "class") e.className = v; else if (x === "text") e.textContent = v; else if (x.startsWith("on")) e.addEventListener(x.slice(2), v); else e.setAttribute(x, v === true ? "" : v); }
  k.flat().forEach(c => c != null && c !== false && e.append(c)); return e; }

/* ---------- fechas: una semana pertenece al mes en que cae su lunes ---------- */
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const deIso = s => new Date(s + "T12:00:00");
const mas = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function semanas(y, m) { const out = []; let d = new Date(y, m, 1, 12); while (d.getDay() !== 1) d = mas(d, 1); while (d.getMonth() === m) { out.push(iso(d)); d = mas(d, 7); } return out; }
const lunesDe = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); return mas(x, -((x.getDay() + 6) % 7)); };
function rango(lun, corto) { const a = deIso(lun), b = mas(a, 4), ma = MESES[a.getMonth()].toLowerCase(), mb = MESES[b.getMonth()].toLowerCase();
  if (corto) return a.getDate() + (a.getMonth() === b.getMonth() ? "–" + b.getDate() : " " + ma.slice(0, 3) + "–" + b.getDate() + " " + mb.slice(0, 3));
  return a.getDate() + (a.getMonth() === b.getMonth() ? "" : " de " + ma) + " al " + b.getDate() + " de " + mb + " de " + b.getFullYear(); }
const numSemana = lun => { const d = deIso(lun); return semanas(d.getFullYear(), d.getMonth()).indexOf(lun) + 1; };
const lunesHoy = () => iso(lunesDe(new Date()));

/* ---------- almacén (demo) ---------- */
let idb = null; const MEM = new Map();
function abrirIDB() { return new Promise(res => { try { const r = indexedDB.open("casyco-demo-reportes", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("k"); r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); } catch (e) { res(null); } }); }
function todo() { if (SB) return sbLeer(); return new Promise(res => { if (!idb) return res([...MEM.entries()]); const out = []; const c = idb.transaction("k").objectStore("k").openCursor();
  c.onsuccess = () => { const x = c.result; if (!x) return res(out); out.push([x.key, x.value]); x.continue(); }; c.onerror = () => res(out); }); }
function pon(k, v) { MEM.set(k, v); if (SB) { if (String(k).startsWith("rep:")) return sbGuardarRep(v); if (String(k).startsWith("datos:")) return SB.from("est_reportes_datos").upsert({ obra: String(k).slice(6), datos: v }).then(x => { if (x.error) throw new Error(x.error.message); }); return Promise.resolve(); } return new Promise((res, rej) => { if (!idb) return res(); const t = idb.transaction("k", "readwrite"); t.objectStore("k").put(v, k); t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); }); }
function quita(k) { MEM.delete(k); if (SB) { const r = REP.find(x => "rep:" + x.id === k) || MEM.get(k); return r ? sbQuitarRep(r) : Promise.resolve(); } return new Promise(res => { if (!idb) return res(); const t = idb.transaction("k", "readwrite"); t.objectStore("k").delete(k); t.oncomplete = t.onerror = () => res(); }); }

/* ---------- app real: Supabase (tabla est_reportes + Storage «estimaciones/reportes/…», SQL 52) ---------- */
const SB = !DEMO && window.casycoSB ? window.casycoSB : null, BK = "estimaciones";
const enMs = x => typeof x === "number" ? x : Date.parse(x) || Date.now();
const deFila = x => ({ id: x.id, obra: x.obra, lunes: String(x.lunes).slice(0, 10), tipo: x.tipo || "semanal", titulo: x.titulo || "", fotos: Array.isArray(x.fotos) ? x.fotos : [],
  hechas: x.hechas || [], prox: x.prox || [], autor: x.autor || "", creado: enMs(x.creado), pdfPath: x.pdf || "", subidoPor: x.subido_por || "" });
const blobDe = u => fetch(u).then(r => r.blob()).catch(() => new Blob([Uint8Array.from(atob(u.slice(u.indexOf(",") + 1)), c => c.charCodeAt(0))], { type: "image/jpeg" }));
const leerComo = b => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = () => rej(f.error); f.readAsDataURL(b); });
async function sbSubir(path, blob, tipo) { const { error } = await SB.storage.from(BK).upload(path, blob, { contentType: tipo, upsert: false }); if (error) throw new Error("No se pudo subir el archivo (" + error.message + ")."); }
async function sbBajar(path) { const { data, error } = await SB.storage.from(BK).download(path); if (error || !data) throw new Error("No se pudo abrir el archivo guardado."); return data; }
async function sbGuardarRep(r) {
  const sello = Date.now().toString(36), viejos = [];
  for (let i = 0; i < r.fotos.length; i++) { const f = r.fotos[i]; if (f.img && !f.path) { f.path = "reportes/" + r.obra + "/" + r.id + "/f" + (i + 1) + "-" + sello + ".jpg"; await sbSubir(f.path, await blobDe(f.img), "image/jpeg"); } }
  if (r.pdf instanceof Blob) { if (r.pdfPath) viejos.push(r.pdfPath); r.pdfPath = "reportes/" + r.obra + "/" + r.id + "-" + sello + ".pdf"; await sbSubir(r.pdfPath, r.pdf, "application/pdf"); }
  const fila = { id: r.id, obra: r.obra, lunes: r.lunes, tipo: r.tipo, titulo: r.titulo || "", hechas: r.hechas, prox: r.prox, autor: r.autor || "", pdf: r.pdfPath || null,
    fotos: r.fotos.map(f => ({ path: f.path || null, pie: f.pie || "", fx: f.fx ?? .5, fy: f.fy ?? .5 })), creado: new Date(r.creado).toISOString() };
  const { error } = await SB.from("est_reportes").upsert(fila); if (error) throw new Error("No se pudo guardar el reporte (" + error.message + ").");
  if (viejos.length) await SB.storage.from(BK).remove(viejos).catch(() => {});
}
async function sbQuitarRep(r) {
  const { error } = await SB.from("est_reportes").delete().eq("id", r.id); if (error) throw new Error("No se pudo eliminar (" + error.message + ").");
  const ps = [r.pdfPath, ...r.fotos.map(f => f.path)].filter(Boolean); if (ps.length) await SB.storage.from(BK).remove(ps).catch(() => {});
}
async function sbLeer() {
  const [a, b] = await Promise.all([SB.from("est_reportes").select("*"), SB.from("est_reportes_datos").select("*")]);
  if (a.error) throw new Error(/does not exist|relation/i.test(a.error.message) ? "Falta correr el SQL 52 en Supabase." : a.error.message);
  return [...(a.data || []).map(x => ["rep:" + x.id, deFila(x)]), ...((b.data || []).map(x => ["datos:" + x.obra, x.datos || {}]))];
}

let REP = [], DATOS = {}, OBRAS = [], YO = { nombre: "", admin: false, residente: false, obras: [] };
let listo = null;
const obraDe = id => OBRAS.find(o => o.id === id);
const repsDe = (obra, lun) => REP.filter(r => r.obra === obra && r.lunes === lun).sort((a, b) => a.creado - b.creado);
const editable = r => !r.demo && Date.now() - r.creado < DIAS_FOTOS * 864e5 && (YO.admin || (YO.residente && (!r.subidoPor || r.subidoPor === YO.id)));
function estado(obra, lun) { if (repsDe(obra, lun).some(r => r.tipo === "semanal")) return "ok"; const hoy = lunesHoy(); return lun > hoy ? "prox" : lun === hoy ? "pend" : "falta"; }

async function iniciar() {
  if (listo) return listo;
  return listo = (async () => {
    const [db, user] = await Promise.all([CASYCO_API.use("db"), CASYCO_API.use("user")]);
    const snap = await db.collection("obras").get();
    OBRAS = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(o => (o.estadoObra || "activa") === "activa" && !/GASTOS GENERALES/i.test(o.nombre || ""))
      .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
    const me = user.me ? await user.me() : {};
    YO.nombre = me.name || ""; YO.admin = !!(await user.canEdit()); YO.residente = !YO.admin && !!(user.esResidente && await user.esResidente());
    /* la obra del residente sale sola: de las obras de su usuario (las mismas de RH y Compras); si no tiene, de la obra donde aparece como residente */
    YO.obras = (Array.isArray(me.obras) && me.obras) || []; if (!YO.obras.length) { const u = DEMO && DEMO.usuarios[DEMO.usuario]; YO.obras = (u && u.obras) || []; }
    YO.id = me.id || ""; if (!SB) idb = await abrirIDB();
    const filas = await todo();
    REP = filas.filter(([k]) => String(k).startsWith("rep:")).map(([, v]) => v);
    filas.filter(([k]) => String(k).startsWith("datos:")).forEach(([k, v]) => DATOS[String(k).slice(6)] = v);
    await sembrar(filas.some(([k]) => k === "sembrado"));
    if (YO.residente) { const nn = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^(ing|arq|lic|sra|sr|c)\.?\s+/i, "").replace(/[^a-z0-9 ]/gi, " ").replace(/\s+/g, " ").trim().toUpperCase();
      const mio = o => YO.obras.includes(o.id) || (o.rhId && YO.obras.includes(o.rhId));
      const porNombre = o => { const a = nn(o.residente), b = nn(YO.nombre); return !!a && !!b && (a === b || a.includes(b) || b.includes(a)); };
      OBRAS = OBRAS.filter(o => mio(o) || porNombre(o)); }
    /* las fotos sueltas se borran a la semana; queda el PDF */
    for (const r of REP) if (!r.demo && (r.pdf || r.pdfPath) && r.fotos.some(f => f.img || f.path) && Date.now() - r.creado >= DIAS_FOTOS * 864e5 && (!SB || YO.admin || r.subidoPor === YO.id)) {
      const ps = r.fotos.map(f => f.path).filter(Boolean); r.fotos = r.fotos.map(f => ({ pie: f.pie }));
      try { if (SB && ps.length) await SB.storage.from(BK).remove(ps); await pon("rep:" + r.id, r); } catch (e) {} }
  })();
}

/* ejemplos inventados: mes anterior y mes actual, con algunos faltantes para ver la alerta */
const EJ_H = [["Trazo y nivelación del área", "Demolición de muro existente", "Retiro de escombro"], ["Muro de block en planta baja", "Castillos y cadena de cerramiento", "Salidas eléctricas"],
  ["Aplanado en muros interiores", "Tubería hidráulica en baños", "Limpieza de obra"], ["Colado de firme", "Colocación de piso cerámico", "Pintura en plafones"]];
const EJ_P = [["Aplanados interiores", "Cableado eléctrico"], ["Prueba de presión hidráulica", "Impermeabilización de azotea"], ["Instalación de cancelería", "Suministro de muebles de baño"], ["Detalles y entrega de área"]];
async function sembrar(ya) {
  if (ya || !DEMO) return;
  await crearEjemplos(OBRAS);
  await pon("sembrado", true);
}
async function crearEjemplos(obras) {
  const hoy = new Date(), lh = lunesHoy();
  const lunes = [-1, 0].flatMap(n => { const d = new Date(hoy.getFullYear(), hoy.getMonth() + n, 1); return semanas(d.getFullYear(), d.getMonth()); }).filter(l => l <= lh);
  for (let i = 0; i < obras.length; i++) for (let j = 0; j < lunes.length; j++) {
    const o = obras[i], lun = lunes[j], actual = lun === lh;
    if (actual ? (o.id === "gp42" || i % 3 !== 0) : ((i + j * 3) % 11 === 5)) continue;
    const id = "ej-" + o.id + "-" + lun; if (REP.some(r => r.id === id)) continue;
    const r = { id, demo: true, obra: o.id, lunes: lun, tipo: "semanal", titulo: "", fotos: Array.from({ length: (i + j) % 2 ? 6 : 8 }, () => ({ pie: "" })),
      hechas: EJ_H[(i + j) % 4], prox: EJ_P[(i + j) % 4], autor: o.residente || "Residente de obra", creado: mas(deIso(lun), 4).getTime() };
    REP.push(r); await pon("rep:" + r.id, r);
  }
}

/* ---------- datos de encabezado por obra ---------- */
const CAMPOS = [["cliente", "Cliente"], ["ubicacion", "Ubicación"], ["area", "Área"], ["gerencia", "Gerencia"], ["gerente", "Gerente de proyecto"], ["supervisor", "Supervisor"], ["elaboro", "Elaboró (residente)"]];
function datosDe(o) { const d = DATOS[o.id] || {}; return { cliente: d.cliente ?? o.cliente ?? "", ubicacion: d.ubicacion ?? o.direccion ?? "", area: d.area ?? "", gerencia: d.gerencia ?? (o.division === "INDUSTRIAL" ? "Industrial" : "Hotelería"),
  gerente: d.gerente ?? "Ing. Luis Manuel Castillo Mínguez", supervisor: d.supervisor ?? "", elaboro: d.elaboro ?? o.residente ?? "" }; }

/* ---------- imágenes ---------- */
const cargarImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("No se pudo leer la foto")); i.src = src; });
async function reducir(file) {
  const url = URL.createObjectURL(file);
  try { const im = await cargarImg(url), k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = h("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", .8);
  } finally { URL.revokeObjectURL(url); }
}
/* recorte vertical 4:5; fx/fy = posición del recorte (0 a 1) */
async function recorte(f, i, W, H) {
  if (!f.img && f.path && SB) { try { f.img = await leerComo(await sbBajar(f.path)); } catch (e) { f.path = null; } }
  const c = h("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
  if (f.img) { const im = await cargarImg(f.img), k = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * k, al = im.naturalHeight * k;
    g.drawImage(im, -(w - W) * (f.fx ?? .5), -(al - H) * (f.fy ?? .5), w, al); }
  else { g.fillStyle = ["#CFD8E3", "#D9D2C5", "#C9D6CF", "#D6CCD6"][i % 4]; g.fillRect(0, 0, W, H); g.fillStyle = "rgba(0,0,0,.12)";
    g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * .72); g.lineTo(W * .3, H * .52); g.lineTo(W * .52, H * .68); g.lineTo(W * .72, H * .56); g.lineTo(W, H * .74); g.lineTo(W, H); g.fill();
    g.fillStyle = "#44546A"; g.textAlign = "center"; g.font = "600 " + Math.round(W / 12) + "px sans-serif"; g.fillText("FOTO DE EJEMPLO " + (i + 1), W / 2, H * .42); }
  return c.toDataURL("image/jpeg", .72);
}

/* ---------- PDF (formato formal DIC, carta) ---------- */
let LOGO = null;
/* sin fetch: la vista de la demo no deja leer direcciones data: */
const bytesDe = async u => Uint8Array.from(atob(u.slice(u.indexOf(",") + 1)), c => c.charCodeAt(0));
async function nuevoPDF() {
  if (!window.PDFLib) throw new Error("No se pudo cargar el generador de PDF. Revisa tu conexión.");
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const pdf = await PDFDocument.create(), R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
  if (!LOGO) { const im = await cargarImg("../logo-dic.png"), c = h("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext("2d").drawImage(im, 0, 0); LOGO = await bytesDe(c.toDataURL("image/png")); }
  const logo = await pdf.embedPng(LOGO);
  const col = x => rgb(parseInt(x.slice(1, 3), 16) / 255, parseInt(x.slice(3, 5), 16) / 255, parseInt(x.slice(5, 7), 16) / 255);
  const C = { navy: col("#24476B"), tinta: col("#16202B"), gris: col("#6E6E73"), linea: col("#99AAAA"), banda: col("#DCE3EC"), blanco: col("#FFFFFF"), rojo: col("#C4281C") };
  /* las fuentes estándar no admiten emojis ni signos raros */
  const limpio = s => String(s ?? "").replace(/[\r\n\t]+/g, " ").replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, "");
  const W = 612, HH = 792, X = 36, AN = W - 72;
  let p = null, y = 0;
  const txt = (s, x, yt, size, font, color) => p.drawText(limpio(s), { x, y: HH - yt - size, size, font: font || R, color: color || C.tinta });
  const rect = (x, yt, w, al, o) => p.drawRectangle({ x, y: HH - yt - al, width: w, height: al, ...o });
  const linea = (x1, y1, x2, y2, c, g) => p.drawLine({ start: { x: x1, y: HH - y1 }, end: { x: x2, y: HH - y2 }, color: c || C.linea, thickness: g || .7 });
  const corta = (s, size, font, an) => { s = limpio(s); if (font.widthOfTextAtSize(s, size) <= an) return s; while (s && font.widthOfTextAtSize(s + "…", size) > an) s = s.slice(0, -1); return s + "…"; };
  const centrado = (s, cx, yt, size, font, color) => { const t = corta(s, size, font, 260); txt(t, cx - font.widthOfTextAtSize(t, size) / 2, yt, size, font, color); };
  function partir(s, size, font, an) { const out = []; let l = ""; for (let w of limpio(s).split(/\s+/).filter(Boolean)) {
      while (font.widthOfTextAtSize(w, size) > an) { let n = w.length; while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > an) n--; if (l) { out.push(l); l = ""; } out.push(w.slice(0, n)); w = w.slice(n); }
      const t = l ? l + " " + w : w; if (font.widthOfTextAtSize(t, size) > an) { out.push(l); l = w; } else l = t; } if (l) out.push(l); return out; }
  const CIERRE = 690; /* de aquí para abajo van las firmas */
  let cab = null;
  function hoja(tipo, fecha, obra, datos) {
    if (tipo) cab = { tipo, fecha, obra, datos };
    p = pdf.addPage([W, HH]);
    const lh = 26, lw = logo.width * lh / logo.height; p.drawImage(logo, { x: X, y: HH - 27 - lh, width: lw, height: lh });
    const der = (s, yt, size, font, color) => { const t = limpio(s); txt(t, W - X - font.widthOfTextAtSize(t, size), yt, size, font, color); };
    der(cab.tipo, 28, 8.5, R, C.gris); der(cab.fecha, 40, 10, B, C.navy);
    rect(X, 58, AN, 3, { color: C.navy });
    rect(X, 69, AN, 23, { color: C.navy }); txt(corta(cab.obra, 11.5, B, AN - 16), X + 8, 75, 11.5, B, C.blanco);
    const filas = cab.datos, cw = AN / 4;
    filas.forEach(([et, v], i) => { const x = X + (i % 4) * cw, yt = 92 + Math.floor(i / 4) * 27; rect(x, yt, cw, 27, { borderColor: C.linea, borderWidth: .7 });
      txt(et, x + 6, yt + 4, 7, R, C.gris); const t = v || "—"; let s = 8.8; while (s > 6.5 && B.widthOfTextAtSize(limpio(t), s) > cw - 12) s -= .3; txt(corta(t, s, B, cw - 12), x + 6, yt + 14, s, B); });
    y = 92 + Math.ceil(filas.length / 4) * 27 + 10;
    return p;
  }
  const titulo = t => { rect(X, y, AN, 18, { color: C.banda }); txt(t, X + 8, y + 5, 9, B); y += 23; };
  async function terminar(nota) {
    const ps = pdf.getPages();
    ps.forEach((pg, i) => { p = pg;
      rect(X, 697, AN, 62, { borderColor: C.linea, borderWidth: .7 }); linea(W / 2, 697, W / 2, 759);
      [["Ing. Luis Manuel Castillo Mínguez", "Desarrollo e Ingeniería CASYCO", W / 2 - AN / 4], ["Nombre y firma", "Residente o supervisor de obra · por el cliente", W / 2 + AN / 4]].forEach(([a, b, cx]) => {
        linea(cx - 100, 727, cx + 100, 727, C.tinta, .8); centrado(a, cx, 732, 8.5, B); centrado(b, cx, 744, 7.5, R); });
      txt("Desarrollo e Ingeniería CASYCO S. de R.L. de C.V.", X, 767, 7.5, R, C.gris);
      if (nota) { const t = nota; txt(t, W / 2 - B.widthOfTextAtSize(t, 7.5) / 2 + 20, 767, 7.5, B, C.rojo); }
      const n = "Hoja " + (i + 1) + " de " + ps.length; txt(n, W - X - R.widthOfTextAtSize(n, 7.5), 767, 7.5, R, C.gris); });
    return new Blob([await pdf.save()], { type: "application/pdf" });
  }
  return { pdf, R, B, C, W, X, AN, CIERRE, hoja, titulo, txt, rect, linea, partir, corta, terminar, get y() { return y; }, set y(v) { y = v; }, get p() { return p; } };
}
const encabezado = (o, periodo) => { const d = datosDe(o); return [["Cliente", d.cliente], ["Ubicación", d.ubicacion], ["Área", d.area], ["Periodo", periodo], ["Gerencia", d.gerencia], ["Gerente de proyecto", d.gerente], ["Supervisor", d.supervisor], ["Elaboró", d.elaboro]]; };

async function pdfSemanal(r) {
  const o = obraDe(r.obra), D = await nuevoPDF(), { X, AN, W } = D;
  const tipo = r.tipo === "especial" ? "Reporte fotográfico especial" : "Reporte fotográfico semanal";
  const obra = (o.nombreLargo || o.nombre) + (r.tipo === "especial" && r.titulo ? " · " + r.titulo : "");
  const datos = encabezado(o, "Semana " + numSemana(r.lunes) + " · " + rango(r.lunes, true) + " " + MESES[deIso(r.lunes).getMonth()].slice(0, 3).toLowerCase());
  const nueva = () => D.hoja(tipo, rango(r.lunes), obra, datos);
  async function foto(i, x, yt, w, al) {
    const img = await D.pdf.embedJpg(await bytesDe(await recorte(r.fotos[i], i, 720, 900)));
    D.p.drawImage(img, { x, y: 792 - yt - al, width: w, height: al });
    D.rect(x, yt, w, al + 16, { borderColor: D.C.linea, borderWidth: .7 }); D.linea(x, yt + al, x + w, yt + al);
    D.txt(String(i + 1), x + 6, yt + al + 4, 8, D.B, D.C.navy); if (r.fotos[i].pie) D.txt(D.corta(r.fotos[i].pie, 8, D.R, w - 28), x + 22, yt + al + 4, 8);
  }
  const n = r.fotos.length;
  for (let a = 0; a < n; a += 4) {
    nueva(); D.titulo("Fotos de la semana");
    const g = Math.min(4, n - a), y0 = D.y;
    if (g > 2) { const w = 176, al = 220, sep = 14, x0 = (W - w * 2 - sep) / 2;
      for (let i = 0; i < g; i++) await foto(a + i, x0 + (i % 2) * (w + sep), y0 + Math.floor(i / 2) * (al + 23), w, al);
      D.y = y0 + Math.ceil(g / 2) * (al + 23); }
    else { const w = 252, al = 315, sep = 14, x0 = (W - w * g - sep * (g - 1)) / 2;
      for (let i = 0; i < g; i++) await foto(a + i, x0 + i * (w + sep), y0, w, al);
      D.y = y0 + al + 23; }
  }
  /* actividades: abajo de las fotos si la última hoja tiene dos; si no, en hoja aparte */
  const cw = (AN - 12) / 2;
  const cols = [["Actividades realizadas", r.hechas], ["Programado próxima semana", r.prox]].map(([t, l]) => [t, l.map(s => D.partir(s, 9, D.R, cw - 20))]);
  const alto = 23 + Math.max(...cols.map(([, l]) => l.reduce((a, x) => a + x.length * 12.5 + 1, 0)));
  if (n % 4 === 0 || D.y + alto > D.CIERRE) nueva();
  const y0 = D.y;
  cols.forEach(([t, l], c) => { const x = X + c * (cw + 12); D.rect(x, y0, cw, 18, { color: D.C.banda }); D.txt(t, x + 8, y0 + 5, 9, D.B); let y = y0 + 25;
    l.forEach(lineas => { D.txt("•", x + 6, y, 9); lineas.forEach(s => { D.txt(s, x + 16, y, 9); y += 12.5; }); y += 1; }); });
  return D.terminar(r.demo ? "DEMO · datos de ejemplo" : "");
}

async function pdfMensual(o, y, m) {
  const D = await nuevoPDF(), { X, AN } = D, sem = semanas(y, m);
  const unicos = l => [...new Map(l.map(s => [s.trim().toLowerCase(), s.trim()])).values()];
  const bloques = []; let ultimo = null;
  sem.forEach((lun, i) => { const rs = repsDe(o.id, lun); if (!rs.length) return;
    const nom = "Semana " + (i + 1) + " · " + rango(lun, true) + " " + MESES[deIso(lun).getMonth()].slice(0, 3).toLowerCase();
    const s = rs.filter(r => r.tipo === "semanal"); if (s.length) { bloques.push([nom, unicos(s.flatMap(r => r.hechas))]); ultimo = s[s.length - 1]; }
    rs.filter(r => r.tipo === "especial").forEach(r => { bloques.push([nom + " · Reporte especial" + (r.titulo ? ": " + r.titulo : ""), unicos(r.hechas)]); if (!ultimo) ultimo = r; }); });
  if (!bloques.length) throw new Error("Esta obra no tiene reportes en " + MESES[m].toLowerCase() + ".");
  const fecha = MESES[m] + " " + y, datos = encabezado(o, fecha);
  const nueva = () => D.hoja("Reporte mensual de actividades", fecha, o.nombreLargo || o.nombre, datos);
  const cw = (AN - 16) / 2;
  function bloque(tit, lista) {
    const items = lista.map(s => D.partir(s, 9, D.R, cw - 14)), mitad = Math.ceil(items.length / 2), col = [items.slice(0, mitad), items.slice(mitad)];
    const al = 22 + Math.max(...col.map(c => c.reduce((a, x) => a + x.length * 12.5 + 1, 0))) + 4;
    if (D.y + al > D.CIERRE) { nueva(); }
    const y0 = D.y; D.rect(X, y0, AN, al, { borderColor: D.C.linea, borderWidth: .7 }); D.txt(D.corta(tit, 9.5, D.B, AN - 16), X + 8, y0 + 6, 9.5, D.B, D.C.navy);
    col.forEach((c, k) => { let yy = y0 + 22; c.forEach(ls => { D.txt("•", X + 10 + k * (cw + 8), yy, 9); ls.forEach(s => { D.txt(s, X + 20 + k * (cw + 8), yy, 9); yy += 12.5; }); yy += 1; }); });
    D.y = y0 + al + 7;
  }
  nueva(); D.titulo("Actividades realizadas en el mes"); bloques.forEach(([t, l]) => bloque(t, l));
  if (ultimo && ultimo.prox.length) { if (D.y + 80 > D.CIERRE) nueva(); D.titulo("Actividades programadas"); bloque("Siguientes", ultimo.prox); }
  return D.terminar(bloques.length && REP.some(r => r.obra === o.id && r.demo) ? "DEMO · datos de ejemplo" : "");
}
const pdfDe = async r => r.pdf instanceof Blob ? r.pdf : (SB && r.pdfPath ? (r.pdf = await sbBajar(r.pdfPath)) : (r.pdf || pdfSemanal(r)));
const nombreArchivo = (o, t) => (t + " " + o.nombre).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 _.-]+/g, " ").replace(/\s+/g, " ").trim() + ".pdf";
const nombreRep = r => nombreArchivo(obraDe(r.obra), (r.tipo === "especial" ? "Reporte especial " : "Reporte semanal ") + r.lunes);

/* ---------- ventanas ---------- */
function ventana(titulo, ancho) {
  const d = h("dialog", { class: "rp-dlg" }); if (ancho) d.style.maxWidth = ancho + "px";
  const cuerpo = h("div", { class: "rp-body" }), pie = h("div", { class: "rp-foot" });
  const cerrar = () => { d.close(); d.remove(); };
  d.append(h("div", { class: "rp-head" }, h("h3", { text: titulo }), h("button", { type: "button", class: "rp-x", "aria-label": "Cerrar", text: "✕", onclick: cerrar })), cuerpo, pie);
  document.body.append(d); d.showModal();
  return { d, cuerpo, pie, cerrar };
}
const boton = (t, fn, cls) => h("button", { type: "button", class: "rp-btn " + (cls || ""), text: t, onclick: async e => {
  const b = e.currentTarget; b.disabled = true; try { await fn(); } catch (err) { await casycoConfirmar(err.message || "No se pudo completar.", "Entendido"); } finally { b.disabled = false; } } });
async function descargar(blob, nombre) {
  try { const dl = window.claude && window.claude.use ? await Promise.race([window.claude.use("downloads"), new Promise(r => setTimeout(r, 3000, null))]) : null; if (dl) { await dl.save({ filename: nombre, data: blob }); return; } }
  catch (e) { if (/declin|cancel/i.test((e && (e.code || e.message)) || "")) return; }
  const u = URL.createObjectURL(blob), a = h("a", { href: u, download: nombre }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}
async function verPDF(blob, nombre, titulo) {
  const v = ventana(titulo, 760); const hojas = h("div", { class: "rp-pages" }, h("p", { text: "Armando el PDF…" })); v.cuerpo.append(hojas);
  v.pie.append(h("span", { class: "rp-muted", text: "PDF · " + Math.max(1, Math.round(blob.size / 1024)) + " KB" }), boton("⬇ Descargar PDF", () => descargar(blob, nombre), "p"));
  try { const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise; hojas.textContent = "";
    for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i), vp = pg.getViewport({ scale: 1.6 }), c = h("canvas"); c.width = vp.width; c.height = vp.height; hojas.append(c); await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; } }
  catch (e) { hojas.textContent = "No se pudo mostrar la vista previa; usa «Descargar PDF»."; }
}
const verRep = async r => verPDF(await pdfDe(r), nombreRep(r), obraDe(r.obra).nombre + " · " + (r.tipo === "especial" ? (r.titulo || "Reporte especial") : "Semana " + numSemana(r.lunes)));
const verMes = async (o, y, m) => verPDF(await pdfMensual(o, y, m), nombreArchivo(o, "Reporte mensual " + MESES[m] + " " + y), o.nombre + " · " + MESES[m] + " " + y);
async function bajarMes(o, y, m) {
  const rs = semanas(y, m).flatMap(l => repsDe(o.id, l));
  if (!rs.length) throw new Error("Esta obra no tiene reportes en " + MESES[m].toLowerCase() + ".");
  await descargar(await pdfMensual(o, y, m), nombreArchivo(o, "Reporte mensual " + MESES[m] + " " + y));
  for (const r of rs) await descargar(await pdfDe(r), nombreRep(r));
}

function listaSemana(o, lun) {
  const v = ventana(o.nombre + " · Semana " + numSemana(lun) + " (" + rango(lun, true) + ")", 520);
  repsDe(o.id, lun).forEach(r => v.cuerpo.append(h("div", { class: "rp-item" },
    h("div", null, h("b", { text: r.tipo === "especial" ? "⭐ " + (r.titulo || "Reporte especial") : "📸 Reporte semanal" }),
      h("small", { text: r.fotos.length + " fotos · " + (r.autor || "") + " · " + new Date(r.creado).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) })),
    boton("Ver", () => verRep(r), "p"), boton("⬇", async () => descargar(await pdfDe(r), nombreRep(r))),
    editable(r) ? boton("✏️ Corregir", () => { v.cerrar(); formulario(o, lun, r); }) : null,
    editable(r) ? boton("🗑", async () => { if (!await casycoConfirmar("¿Eliminar este reporte?", "Eliminar")) return; await quita("rep:" + r.id); REP = REP.filter(x => x !== r); v.cerrar(); pintar(); }) : null)));
  if (YO.admin || YO.residente) v.pie.append(boton("➕ Otro reporte de esta semana", () => { v.cerrar(); formulario(o, lun, null, "especial"); }));
}

function datosObra(o) {
  const v = ventana("Datos del reporte · " + o.nombre, 520), d = datosDe(o), inp = {};
  v.cuerpo.append(h("p", { class: "rp-muted", text: "Se capturan una vez y salen solos en el encabezado de todos los reportes de esta obra." }));
  CAMPOS.forEach(([k, et]) => { inp[k] = h("input", { type: "text", maxlength: "80" }); inp[k].value = d[k]; v.cuerpo.append(h("label", null, et, inp[k])); });
  v.pie.append(boton("Guardar", async () => { const x = {}; CAMPOS.forEach(([k]) => x[k] = inp[k].value.trim()); DATOS[o.id] = x; await pon("datos:" + o.id, x); v.cerrar(); }, "p"));
}

/* ---------- ortografía (en la demo corrige errores comunes; en la app real lo hará la IA) ---------- */
const DIC = { demolicion: "demolición", cimentacion: "cimentación", excavacion: "excavación", exavacion: "excavación", instalacion: "instalación", instalasion: "instalación", colocacion: "colocación", colacacion: "colocación", colocasion: "colocación",
  nivelacion: "nivelación", impermeabilizacion: "impermeabilización", impermeabilisante: "impermeabilizante", electrica: "eléctrica", electrico: "eléctrico", electricas: "eléctricas", electricos: "eléctricos", hidraulica: "hidráulica", hidraulico: "hidráulico",
  tuberia: "tubería", tuverias: "tuberías", tuberias: "tuberías", recamara: "recámara", bano: "baño", banos: "baños", limpiesa: "limpieza", asotea: "azotea", blok: "block", canceleria: "cancelería", herreria: "herrería", carpinteria: "carpintería",
  ceramico: "cerámico", ceramica: "cerámica", pintuta: "pintura", yaso: "yeso", plafon: "plafón", seramico: "cerámico", sotano: "sótano", area: "área", areas: "áreas", baja: "baja", castiyos: "castillos", siminto: "cemento" };
function corregir(texto) {
  return texto.split("\n").map(l => { let s = l.replace(/ {2,}/g, " ").trim().replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/g, w => { const c = DIC[w.toLowerCase()]; if (!c) return w; return w[0] === w[0].toUpperCase() ? c[0].toUpperCase() + c.slice(1) : c; });
    return s ? s[0].toUpperCase() + s.slice(1) : s; }).join("\n");
}

/* ---------- subir reporte (2 pasos) ---------- */
function formulario(o, lun, previo, tipoIni) {
  const v = ventana((previo ? "Corregir reporte · " : "Nuevo reporte · ") + o.nombre, 620);
  let fotos = previo ? previo.fotos.map(f => ({ ...f })) : [];
  const E = { lunes: previo ? previo.lunes : lun, tipo: previo ? previo.tipo : (tipoIni || (repsDe(o.id, lun).some(r => r.tipo === "semanal") ? "especial" : "semanal")), titulo: previo ? previo.titulo : "" };
  const hechas = h("textarea", { rows: "6", lang: "es", spellcheck: "true", placeholder: "Una actividad por renglón" }), prox = h("textarea", { rows: "5", lang: "es", spellcheck: "true", placeholder: "Una actividad por renglón" });
  hechas.value = previo ? previo.hechas.join("\n") : ""; prox.value = previo ? previo.prox.join("\n") : "";
  const renglones = t => t.value.split("\n").map(s => s.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);

  function paso1() {
    v.cuerpo.textContent = ""; v.pie.textContent = "";
    const hoy = lunesHoy(), d = deIso(E.lunes);
    const ops = [-1, 0].flatMap(n => { const x = new Date(d.getFullYear(), d.getMonth() + n, 1); return semanas(x.getFullYear(), x.getMonth()); }).filter(l => l <= hoy);
    if (!ops.includes(E.lunes)) ops.push(E.lunes);
    const sel = h("select", { onchange: e => E.lunes = e.target.value }, ops.sort().reverse().map(l => h("option", { value: l, text: "Semana " + numSemana(l) + " · " + rango(l) })));
    sel.value = E.lunes;
    const tit = h("input", { type: "text", maxlength: "60", placeholder: "Ej. Instalación eléctrica", oninput: e => E.titulo = e.target.value }); tit.value = E.titulo;
    const ltit = h("label", null, "¿De qué es el reporte especial?", tit); ltit.hidden = E.tipo !== "especial";
    const tipo = h("select", { onchange: e => { E.tipo = e.target.value; ltit.hidden = E.tipo !== "especial"; } }, h("option", { value: "semanal", text: "Reporte semanal" }), h("option", { value: "especial", text: "Reporte especial (algo específico)" })); tipo.value = E.tipo;
    const grid = h("div", { class: "rp-grid" }), cuenta = h("div", { class: "rp-count", role: "status" });
    const sig = boton("Siguiente →", async () => paso2(), "p");
    function pintaFotos() {
      grid.textContent = "";
      fotos.forEach((f, i) => { const c = h("button", { type: "button", class: "rp-foto", "aria-label": "Ajustar foto " + (i + 1), onclick: () => ajustar(f, i, pintaFotos, () => { fotos.splice(i, 1); pintaFotos(); }) });
        recorte(f, i, 240, 300).then(u => c.prepend(h("img", { src: u, alt: "" }))); c.append(h("span", { text: (i + 1) + (f.pie ? " ✎" : "") })); grid.append(c); });
      const n = fotos.length, mal = !n || n % 2;
      cuenta.className = "rp-count " + (mal ? "mal" : "ok");
      cuenta.textContent = !n ? "Agrega tus fotos (en pares, máximo " + MAXF + ")" : n % 2 ? "⚠️ Llevas " + n + " foto" + (n === 1 ? "" : "s") + ": agrega 1 más o quita 1 (van en pares)" : "✓ " + n + " fotos · en pares (máximo " + MAXF + ")";
      sig.disabled = !!mal; add.disabled = n >= MAXF;
    }
    const file = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: async e => {
      const l = [...e.target.files]; e.target.value = ""; const caben = MAXF - fotos.length;
      for (const f of l.slice(0, caben)) { try { fotos.push({ img: await reducir(f), pie: "", fx: .5, fy: .5 }); } catch (err) { await casycoConfirmar("No se pudo leer «" + f.name + "». Usa una foto JPG o PNG.", "Entendido"); } pintaFotos(); }
      if (l.length > caben) await casycoConfirmar("Solo caben " + MAXF + " fotos por reporte. Para más detalle haz otro reporte por actividad.", "Entendido");
    } });
    const add = h("button", { type: "button", class: "rp-btn rp-add", text: "➕ Agregar fotos", onclick: () => file.click() });
    const demo = h("button", { type: "button", class: "rp-link", text: "Usar 6 fotos de ejemplo (solo demo)", onclick: () => { for (let i = 0; i < 6 && fotos.length < MAXF; i++) fotos.push({ pie: "" }); pintaFotos(); } });
    v.cuerpo.append(h("p", { class: "rp-muted", text: "Paso 1 de 2 · Fotos" }), h("div", { class: "rp-two" }, h("label", null, "Semana", sel), h("label", null, "Tipo", tipo)), ltit, cuenta, grid, add, file, demo,
      h("p", { class: "rp-muted", text: "Toca una foto para ajustar el recorte vertical, ponerle pie (opcional) o quitarla." }));
    v.pie.append(sig); pintaFotos();
  }
  function paso2() {
    v.cuerpo.textContent = ""; v.pie.textContent = "";
    const orto = boton("✨ Corregir ortografía", async () => {
      const a = corregir(hechas.value), b = corregir(prox.value);
      if (a === hechas.value && b === prox.value) { await casycoConfirmar("No encontré errores.", "Entendido"); return; }
      const cambios = [[hechas.value, a], [prox.value, b]].flatMap(([x, y]) => { const n = y.split("\n"); return x.split("\n").map((l, i) => l !== n[i] ? l + "  →  " + n[i] : null).filter(Boolean); });
      if (await casycoConfirmar("Cambios sugeridos:\n\n" + cambios.join("\n"), "Aceptar cambios")) { hechas.value = a; prox.value = b; } });
    v.cuerpo.append(h("p", { class: "rp-muted", text: "Paso 2 de 2 · Actividades · " + fotos.length + " fotos" }), h("label", null, "Realizadas esta semana", hechas), h("label", null, "Programadas la próxima", prox), orto,
      h("p", { class: "rp-muted", text: "Máximo " + MAXL + " renglones por lista. El botón corrige los errores más comunes de obra." }));
    v.pie.append(boton("← Fotos", async () => paso1()), boton("📄 Enviar reporte", async () => {
      const a = renglones(hechas), b = renglones(prox);
      if (!a.length || !b.length) throw new Error("Escribe al menos una actividad en cada lista.");
      if (a.length > MAXL || b.length > MAXL) throw new Error("Máximo " + MAXL + " renglones por lista.");
      const r = { id: previo ? previo.id : "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), obra: o.id, lunes: E.lunes, tipo: E.tipo, titulo: E.tipo === "especial" ? E.titulo.trim() : "", fotos, hechas: a, prox: b, autor: YO.nombre, creado: previo ? previo.creado : Date.now() };
      if (previo) { r.pdfPath = previo.pdfPath || ""; r.subidoPor = previo.subidoPor; } else r.subidoPor = YO.id;
      r.pdf = await pdfSemanal(r);
      try { await pon("rep:" + r.id, r); } catch (e) { throw new Error(SB ? e.message : "No se pudo guardar: este navegador no tiene espacio suficiente."); }
      REP = REP.filter(x => x.id !== r.id).concat(r); v.cerrar(); const d = deIso(r.lunes); F.y = d.getFullYear(); F.m = d.getMonth(); pintar();
      await verRep(r);
    }, "p"));
  }
  paso1();
}
function ajustar(f, i, listoFn, quitarFn) {
  const v = ventana("Foto " + (i + 1), 360), img = h("img", { class: "rp-prev", alt: "Vista del recorte" });
  const x = { fx: f.fx ?? .5, fy: f.fy ?? .5 }; const ver = async () => img.src = await recorte({ ...f, ...x }, i, 320, 400); ver();
  const rango_ = (k, et) => { const r = h("input", { type: "range", min: "0", max: "1", step: "0.02", oninput: e => { x[k] = +e.target.value; ver(); } }); r.value = x[k]; return h("label", null, et, r); };
  const pie = h("input", { type: "text", maxlength: "45", lang: "es", spellcheck: "true" }); pie.value = f.pie || "";
  v.cuerpo.append(img, f.img ? rango_("fx", "Mover ↔") : null, f.img ? rango_("fy", "Mover ↕") : null, h("label", null, "Pie de foto (opcional)", pie));
  v.pie.append(boton("Quitar foto", async () => { v.cerrar(); quitarFn(); }), boton("Listo", async () => { Object.assign(f, x, { pie: pie.value.trim() }); v.cerrar(); listoFn(); }, "p"));
}

/* ---------- pantalla ---------- */
const F = { y: new Date().getFullYear(), m: new Date().getMonth(), obra: "", faltan: false };
function filtros(conObra) {
  const anos = [...new Set([F.y, new Date().getFullYear(), new Date().getFullYear() + 1, ...REP.map(r => deIso(r.lunes).getFullYear())])].sort();
  const sel = (ops, val, fn, label) => { const s = h("select", { "aria-label": label, onchange: e => { fn(e.target.value); pintar(); } }, ops.map(([v, t]) => h("option", { value: v, text: t }))); s.value = val; return s; };
  return h("div", { class: "rp-filtros" }, sel(MESES.map((n, i) => [i, n]), F.m, v => F.m = +v, "Mes"), sel(anos.map(a => [a, a]), F.y, v => F.y = +v, "Año"),
    conObra ? sel([["", "Todas las obras"], ...OBRAS.map(o => [o.id, o.nombre])], F.obra, v => F.obra = v, "Obra") : null,
    conObra ? h("label", { class: "rp-chk" }, h("input", { type: "checkbox", checked: F.faltan, onchange: e => { F.faltan = e.target.checked; pintar(); } }), "Solo faltantes") : null);
}
function celda(o, lun) {
  const e = estado(o.id, lun), n = repsDe(o.id, lun).length;
  const t = e === "ok" ? "✅" + (n > 1 ? " " + n : "") : e === "falta" ? "⚠️ Falta" : e === "pend" ? (n ? "⭐ Pendiente" : "⏳ Pendiente") : n ? "⭐ " + n : "—";
  return h("button", { type: "button", class: "rp-cel " + e, text: t, "aria-label": o.nombre + " semana " + numSemana(lun) + ": " + t, disabled: e === "prox" && !n && true,
    onclick: () => n ? listaSemana(o, lun) : (YO.admin || YO.residente) ? formulario(o, lun) : null });
}
function vistaDireccion(box) {
  const sem = semanas(F.y, F.m), hoy = lunesHoy();
  let obras = OBRAS.filter(o => !F.obra || o.id === F.obra);
  const faltan = obras.map(o => [o, sem.filter(l => { const e = estado(o.id, l); return e === "falta" || e === "pend"; })]).filter(([, l]) => l.length);
  if (F.faltan) obras = faltan.map(([o]) => o);
  box.append(filtros(true));
  if (faltan.length) box.append(h("details", { class: "rp-alert" }, h("summary", { text: "⚠️ Faltan reportes en " + faltan.length + " obra" + (faltan.length === 1 ? "" : "s") + " · " + MESES[F.m].toLowerCase() }),
    h("ul", null, faltan.map(([o, l]) => h("li", null, h("b", { text: o.nombre }), " · " + l.map(x => "semana " + numSemana(x) + (x === hoy ? " (en curso)" : "")).join(", "))))));
  else if (sem.some(l => l <= hoy)) box.append(h("div", { class: "rp-alert ok", text: "✅ Todas las obras van al día en " + MESES[F.m].toLowerCase() + "." }));
  if (!obras.length) { box.append(h("p", { class: "rp-muted", text: "No hay obras que mostrar." })); return; }
  box.append(h("div", { class: "rp-scroll" }, h("table", { class: "rp-tab no-stack" },
    h("thead", null, h("tr", null, h("th", { text: "Obra" }), sem.map((l, i) => h("th", null, "S" + (i + 1), h("small", { text: rango(l, true) }))), h("th", { text: "Mes" }))),
    h("tbody", null, obras.map(o => h("tr", null, h("th", { scope: "row", text: o.nombre }), sem.map(l => h("td", null, celda(o, l))),
      h("td", { class: "rp-acc" }, boton("📄 Mensual", () => verMes(o, F.y, F.m), "p"), boton("⬇ Todo", () => bajarMes(o, F.y, F.m)), boton("⚙️ Datos", async () => datosObra(o)),
        YO.admin ? boton("📸 Nuevo", async () => formulario(o, sem.find(l => ["falta", "pend"].includes(estado(o.id, l))) || sem.filter(l => l <= hoy).pop() || hoy)) : null))))) ));
}
function vistaResidente(box) {
  if (!OBRAS.length) { box.append(h("p", { class: "rp-muted", text: "Tu usuario no tiene una obra activa asignada." })); return; }
  const sem = semanas(F.y, F.m), hoy = lunesHoy();
  OBRAS.forEach(o => {
    const card = h("div", { class: "rp-card" }, h("h2", { text: "🏗️ " + o.nombre }));
    const debe = sem.filter(l => ["falta", "pend"].includes(estado(o.id, l)));
    if (debe.length) card.append(h("div", { class: "rp-alert" }, h("b", { text: "⚠️ Falta tu reporte" }), debe.map(l => h("div", { text: "Semana " + numSemana(l) + " · " + rango(l) }))));
    const sugerida = debe[0] || sem.filter(l => l <= hoy).pop() || hoy;
    card.append(boton("📸 Nuevo reporte", async () => formulario(o, sugerida), "p grande"));
    sem.forEach((l, i) => { const e = estado(o.id, l), n = repsDe(o.id, l).length;
      card.append(h("button", { type: "button", class: "rp-sem " + e, disabled: e === "prox" && !n, onclick: () => n ? listaSemana(o, l) : formulario(o, l) },
        h("i", { text: e === "ok" ? "✅" : e === "prox" ? "🕓" : "⚠️" }), h("span", null, h("b", { text: "Semana " + (i + 1) }), h("small", { text: rango(l) })),
        h("em", { text: e === "ok" ? "Enviado" + (n > 1 ? " (" + n + ")" : "") : e === "falta" ? "Falta" : e === "pend" ? "Pendiente" : "Próxima" }))); });
    card.append(h("div", { class: "rp-row" }, boton("📄 Resumen del mes", () => verMes(o, F.y, F.m))));
    box.append(card);
  });
  box.prepend(filtros(false));
}
async function pintar() {
  const box = $("#view-rep"); if (!box) return;
  try { await iniciar(); } catch (e) { box.textContent = "No se pudieron cargar los reportes: " + e.message; listo = null; return; }
  box.textContent = "";
  const w = h("div", { class: "rp-wrap" + (YO.residente ? " res" : "") }); box.append(w);
  if (YO.residente) vistaResidente(w); else vistaDireccion(w);
}

/* ---------- residente: cambiar entre Estimaciones y Reporte fotográfico ---------- */
async function montarResidente() {
  await iniciar(); if (!YO.residente || $("#rp-switch")) return;
  const main = $("main"), envio = $("#view-envio"), firmar = $("#view-firmar"), rep = $("#view-rep");
  const debe = () => OBRAS.some(o => semanas(F.y, F.m).some(l => ["falta", "pend"].includes(estado(o.id, l))));
  let previos = null;
  const b1 = h("button", { type: "button", text: "📤 Estimaciones", onclick: () => ver(false) }), b2 = h("button", { type: "button", text: "📸 Reporte fotográfico" + (debe() ? " ⚠️" : ""), onclick: () => ver(true) });
  function ver(r) {
    if (r && rep.hidden) previos = [envio.hidden, firmar.hidden];
    if (r) { envio.hidden = firmar.hidden = true; pintar(); } else if (previos) { [envio.hidden, firmar.hidden] = previos; }
    rep.hidden = !r; b1.setAttribute("aria-pressed", String(!r)); b2.setAttribute("aria-pressed", String(r));
  }
  main.prepend(h("div", { id: "rp-switch", class: "rp-switch" }, b2, b1));
  ver(debe());
}
let intentos = 0;
const espera = setInterval(() => {
  if (!document.body.classList.contains("role-pending")) { clearInterval(espera); if (document.body.classList.contains("residente")) montarResidente().catch(() => {}); else if (!$("#view-rep").hidden) pintar(); }
  else if (++intentos > 100) clearInterval(espera);
}, 120);

const st = document.createElement("style");
st.textContent = `
.rp-wrap{display:flex;flex-direction:column;gap:14px;font-size:14px}.rp-wrap.res{max-width:520px;margin:0 auto}
.rp-filtros{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.rp-filtros select{width:auto;min-height:38px;padding:6px 10px}
.rp-chk{display:inline-flex!important;gap:6px;align-items:center;font-weight:600;margin:0!important}.rp-chk input{width:auto!important}
.rp-alert{background:#FBE3E0;color:#8F1D13;border-radius:12px;padding:10px 14px}.rp-alert summary{font-weight:700;cursor:pointer}.rp-alert ul{margin:8px 0 0;padding-left:20px}.rp-alert.ok{background:#E3F3E9;color:#17603A;font-weight:700}
.rp-scroll{overflow-x:auto;background:var(--surface,#fff);border:1px solid var(--line,#ddd);border-radius:14px}
.rp-tab{width:100%;border-collapse:collapse}.rp-tab th,.rp-tab td{padding:8px 6px;border-bottom:1px solid var(--line,#eee);text-align:center;vertical-align:middle}
.rp-tab th{text-transform:none!important;vertical-align:middle!important;position:static!important}.rp-tab tbody th{font-size:13px!important;color:inherit!important;letter-spacing:0!important}
.rp-tab thead th{font-size:12px}.rp-tab th small{display:block;font-weight:400;opacity:.65;white-space:nowrap}.rp-tab tbody th{text-align:left;padding-left:12px;min-width:110px}
.rp-cel{border:0;border-radius:9px;padding:7px 9px;font:700 12.5px inherit;font-family:inherit;cursor:pointer;background:#F1F3F6;color:#555;white-space:nowrap;min-width:62px}
.rp-cel.ok{background:#E3F3E9;color:#17603A}.rp-cel.falta,.rp-cel.pend{background:#FBE3E0;color:#A12318}.rp-cel:disabled{background:none;cursor:default}
.rp-acc{white-space:nowrap}.rp-acc .rp-btn{margin:2px;padding:5px 9px;font-size:12px;min-height:30px}
.rp-btn{min-height:40px;padding:8px 14px;border-radius:999px;border:1px solid #C9D3DF;background:#fff;color:#24476B;font:700 13.5px inherit;font-family:inherit;cursor:pointer}
.rp-btn.p{background:#24476B;border-color:#24476B;color:#fff}.rp-btn:disabled{opacity:.45;cursor:default}.rp-btn.grande{min-height:50px;font-size:16px}
.rp-link{background:none;border:0;color:#2F6FA8;text-decoration:underline;font:inherit;font-size:13px;cursor:pointer;padding:4px}
.rp-card{background:var(--surface,#fff);color:#16202B;border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:10px;box-shadow:0 4px 18px rgba(36,71,107,.08)}.rp-card h2{margin:0;font-size:20px}
.rp-sem{display:grid;grid-template-columns:28px 1fr auto;gap:8px;align-items:center;text-align:left;padding:10px 12px;border:1px solid #E2E7EE;border-radius:12px;background:#fff;color:inherit;font:inherit;cursor:pointer}
.rp-sem small{display:block;opacity:.65;font-size:12px}.rp-sem i{font-style:normal}.rp-sem em{font-style:normal;font-weight:700;font-size:12.5px}.rp-sem.falta,.rp-sem.pend{border-color:#E7A79F;background:#FDF0EE}.rp-sem.falta em,.rp-sem.pend em{color:#A12318}.rp-sem.ok em{color:#17603A}.rp-sem:disabled{opacity:.55;cursor:default}
.rp-row{display:flex;gap:8px;justify-content:center}
.rp-switch{display:flex;gap:6px;justify-content:center;margin:0 0 14px;flex-wrap:wrap}.rp-switch button{min-height:42px;padding:8px 16px;border-radius:999px;border:1px solid #C9D3DF;background:#fff;color:#24476B;font:700 14px inherit;font-family:inherit;cursor:pointer}.rp-switch button[aria-pressed=true]{background:#24476B;color:#fff}
.rp-dlg{border:0;border-radius:20px;padding:0;width:calc(100% - 24px);max-height:92vh;background:#fff;color:#16202B;box-shadow:0 24px 60px rgba(0,0,0,.3)}
.rp-dlg[open]{display:flex;flex-direction:column}.rp-dlg::backdrop{background:rgba(10,20,35,.45)}
.rp-head{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #E2E7EE}.rp-head h3{margin:0;font-size:16px}.rp-x{border:0;background:#EEF2F7;border-radius:50%;width:32px;height:32px;cursor:pointer;flex:none}
.rp-body{padding:14px 18px;overflow:auto;display:flex;flex-direction:column;gap:10px;min-height:0}.rp-foot{display:flex;gap:8px;justify-content:flex-end;align-items:center;flex-wrap:wrap;padding:12px 18px;border-top:1px solid #E2E7EE}.rp-foot:empty{display:none}
.rp-body label{display:flex;flex-direction:column;gap:4px;font-weight:700;font-size:13px;margin:0}.rp-body :is(input,select,textarea){width:100%;box-sizing:border-box;font:inherit;font-weight:400;font-size:15px;padding:9px 11px;border:1px solid #C9D3DF;border-radius:10px;background:#fff;color:#16202B}
.rp-body input[type=range]{padding:0}.rp-muted{color:#5A6573;font-size:12.5px;margin:0}
.rp-two{display:grid;grid-template-columns:1fr 1fr;gap:8px}@media(max-width:520px){.rp-two{grid-template-columns:1fr}}
.rp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}.rp-grid:empty{display:none}
.rp-foto{position:relative;aspect-ratio:4/5;border:1px solid #9AAAAA;border-radius:8px;overflow:hidden;padding:0;cursor:pointer;background:#EEF2F7;min-width:0}.rp-foto img{width:100%;height:100%;object-fit:cover;display:block}.rp-foto span{position:absolute;left:4px;bottom:4px;background:#24476B;color:#fff;border-radius:6px;font:700 11px sans-serif;padding:2px 6px}
.rp-count{border-radius:10px;padding:8px 12px;font-weight:700;font-size:13px}.rp-count.ok{background:#E3F3E9;color:#17603A}.rp-count.mal{background:#FFF3D6;color:#7A4A00}
.rp-add{border-style:dashed;min-height:48px}.rp-prev{width:100%;max-width:240px;margin:0 auto;border:1px solid #9AAAAA}
.rp-item{display:flex;gap:6px;align-items:center;flex-wrap:wrap;border:1px solid #E2E7EE;border-radius:12px;padding:10px}.rp-item>div{flex:1;min-width:150px}.rp-item small{display:block;color:#5A6573}
.rp-pages{display:flex;flex-direction:column;gap:12px;background:#8E8E8A;padding:10px;border-radius:10px}.rp-pages canvas{width:100%;height:auto;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.3)}.rp-pages p{color:#fff;margin:0;text-align:center}
`;
document.head.append(st);
window.CasycoReportes = { pintar };
})();
