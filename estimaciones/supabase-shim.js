/* CASYCO · Módulo 3 (Estimaciones) · conecta la app con Supabase.
   La app se escribió para Claude (window.claude.use("db" | "assets" | "downloads" | "user")).
   Este archivo imita esa API sobre las tablas est_* de Supabase, así el código de la app no cambia.

   Colecciones de la app  →  tablas
     estimaciones          →  est_estimaciones   (+ pagos      → est_pagos)
     obras                 →  est_obras          (+ fondoRecup → est_fondo_recuperaciones)
     residentes            →  est_residentes
     config                →  est_config
   Archivos (PDF, comprobantes, firma)  →  Storage, bucket privado "estimaciones"

   Para agregar un campo nuevo: agrégalo como columna en la tabla y en el mapa CAMPOS de abajo.
   Si no lo agregas al mapa, se guarda solo en la columna "extra" (jsonb) y no se pierde. */
(function () {
"use strict";
const CFG = window.CASYCO_CFG || {};
const MODULO = "estimaciones";
const BUCKET = "estimaciones";
const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
window.casycoSB = sb;

let me = null, session = null;
const ready = (async () => {
  const { data } = await sb.auth.getSession(); session = data.session;
  if (!session) { location.replace("../?m=" + MODULO); await new Promise(() => {}); }
  const { data: u, error } = await sb.from("app_usuarios").select("*").eq("user_id", session.user.id).maybeSingle();
  const mods = (u && u.modulos) || [];
  if (error || !u || !(Array.isArray(mods) ? mods : []).includes(MODULO)) { location.replace("../?sin=" + MODULO); await new Promise(() => {}); }
  me = u; barra(); return true;
})();

/* Inicio / Salir en la barra superior */
function barra() {
  const ins = () => {
    const top = document.querySelector("#cy-who") || document.querySelector(".top"); if (!top || document.getElementById("cy-salir")) return;
    const b = document.createElement("div"); b.style.cssText = "display:flex;gap:14px;align-items:center";
    const n = document.createElement("span"); n.textContent = me.nombre || me.email || ""; n.style.opacity = ".75";
    const a = document.createElement("a"); a.href = "../"; a.textContent = "Inicio"; a.style.color = "inherit";
    const s = document.createElement("a"); s.id = "cy-salir"; s.href = "#"; s.textContent = "Salir"; s.style.color = "inherit";
    s.onclick = async e => { e.preventDefault(); await sb.auth.signOut(); location.replace("../"); };
    b.append(n, a, s); top.append(b);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ins); else ins();
  setTimeout(ins, 800);
}

/* ---------------- Mapa colección → tabla ---------------- */
const CAMPOS = {
  estimaciones: {
    tabla: "est_estimaciones",
    cols: { tipoReg: "tipo_reg", obra: "obra", obraDocumento: "obra_documento", residente: "residente", numero: "numero", tipo: "tipo",
      descripcion: "descripcion", periodo: "periodo", fechaDoc: "fecha_doc", fechaRegistro: "fecha_registro",
      monto: "monto", amortizacion: "amortizacion", fondo: "fondo", sanciones: "sanciones", retencion: "retencion",
      subtotal: "subtotal", ivaTasa: "iva_tasa", iva: "iva", total: "total", estado: "estado", firmadaEnApp: "firmada_en_app",
      manual: "manual", historial: "historial", notas: "notas", contrato: "contrato", archivos: "archivos", origen: "origen" },
    defaults: { tipo_reg: "estimacion", manual: false, historial: false, archivos: [], origen: [] },
    hijos: { pagos: { tabla: "est_pagos", fk: "estimacion_id", cols: { fecha: "fecha", monto: "monto", forma: "forma", banco: "banco", factura: "factura", facturaPdf: "factura_pdf", facturaXml: "factura_xml" } } }
  },
  obras: {
    tabla: "est_obras",
    cols: { nombre: "nombre", residente: "residente", alias: "alias", contrato: "contrato", anticipo: "anticipo", fondoPrevio: "fondo_previo",
      ivaTasa: "iva_tasa", manual: "manual", orden: "orden", notas: "notas",
      /* ficha completa de la obra (catálogo único para Compras, RH y Administración de obra · SQL 09) */
      nombreLargo: "nombre_largo", clave: "clave", codigo: "codigo", division: "division", cliente: "cliente", inicio: "inicio", termino: "termino",
      estadoObra: "estado_obra", fondoPct: "fondo_pct", rhId: "rh_id", direccion: "direccion" },
    defaults: { alias: [], manual: false },
    hijos: { fondoRecup: { tabla: "est_fondo_recuperaciones", fk: "obra_id", cols: { fecha: "fecha", monto: "monto", factura: "factura", notas: "notas", aplica: "aplica" } } }
  },
  residentes: { tabla: "est_residentes", cols: { nombre: "nombre", obra: "obra", tel: "tel", notas: "notas" }, defaults: {}, hijos: {} },
  config: { tabla: "est_config", cols: { }, todoEnData: true, defaults: {}, hijos: {} }
};
const FECHAS = new Set(["fecha_registro", "fecha", "inicio", "termino"]);
const SIN_NULOS = ["fecha_registro"]; /* columnas con valor por omisión en la tabla */

const rid = () => { const c = "abcdefghijklmnopqrstuvwxyz0123456789"; let s = ""; for (let i = 0; i < 20; i++) s += c[Math.floor(Math.random() * c.length)]; return s; };
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
function fail(e) { const x = new Error((e && e.message) || "Error de base de datos"); x.code = (e && (e.code === "42501" || /row-level security|permission/i.test(e.message || ""))) ? "permission-denied" : "db"; throw x; }
const limpiaValor = (col, v) => { if (v === undefined) return null; if (FECHAS.has(col) && (v === "" || v == null)) return null; return v; };

/* documento de la app → renglón de la tabla */
function aRenglon(M, d, completo) {
  const row = {}, extra = {};
  if (M.todoEnData) { row.data = clone(d) || {}; return { row, extra: null }; }
  for (const [k, v] of Object.entries(d || {})) {
    if (k === "createdAt") { if (v) row.created_at = new Date(v).toISOString(); continue; }
    if (M.hijos[k] || k === "id") continue;
    if (M.cols[k]) row[M.cols[k]] = limpiaValor(M.cols[k], clone(v));
    else extra[k] = clone(v);
  }
  if (completo) { for (const c of Object.values(M.cols)) if (!(c in row)) row[c] = c in M.defaults ? clone(M.defaults[c]) : null;
    for (const [c, v] of Object.entries(M.defaults)) if (row[c] == null) row[c] = clone(v);
    for (const c of SIN_NULOS) if (c in row && row[c] == null) delete row[c]; }
  return { row, extra };
}
/* renglón de la tabla → documento de la app */
function aDoc(M, r) {
  if (M.todoEnData) return clone(r.data) || {};
  const d = { ...(r.extra || {}) };
  for (const [k, c] of Object.entries(M.cols)) if (r[c] !== undefined) d[k] = r[c];
  for (const k of ["monto", "amortizacion", "fondo", "sanciones", "retencion", "subtotal", "iva", "ivaTasa", "total", "contrato", "anticipo", "fondoPrevio"]) if (d[k] != null && typeof d[k] === "string") d[k] = Number(d[k]);
  if (r.created_at) d.createdAt = new Date(r.created_at).getTime();
  for (const [k, H] of Object.entries(M.hijos)) {
    const lista = (r[H.tabla] || []).slice().sort((a, b) => (a.orden || 0) - (b.orden || 0) || (a.id || 0) - (b.id || 0));
    d[k] = lista.map(h => { const o = {}; for (const [hk, hc] of Object.entries(H.cols)) o[hk] = h[hc] == null ? (hk === "fecha" ? null : "") : (hc === "monto" ? Number(h[hc]) : h[hc]); return o; });
  }
  return d;
}
const selectDe = M => ["*", ...Object.values(M.hijos).map(H => H.tabla + "(*)")].join(",");

async function guardarHijos(M, id, d) {
  for (const [k, H] of Object.entries(M.hijos)) {
    if (!(k in d)) continue;
    const { error: e1 } = await sb.from(H.tabla).delete().eq(H.fk, id); if (e1) fail(e1);
    const filas = (d[k] || []).map((h, i) => { const f = { [H.fk]: id, orden: i };
      for (const [hk, hc] of Object.entries(H.cols)) f[hc] = limpiaValor(hc, h[hk] === "" && hc !== "monto" ? null : h[hk]);
      if (H.cols.forma && !f.forma) f.forma = String(h.banco || "").toUpperCase() === "EFECTIVO" ? "Efectivo" : "Fiscal";
      f.monto = Number(f.monto) || 0; return f; });
    if (filas.length) { const { error: e2 } = await sb.from(H.tabla).insert(filas); if (e2) fail(e2); }
  }
}

/* ---------------- Cambios en vivo ---------------- */
const canales = {};
function vigilar(M, fn) {
  const tablas = [M.tabla, ...Object.values(M.hijos).map(H => H.tabla)];
  const subs = tablas.map(t => {
    let c = canales[t];
    if (!c) { c = canales[t] = { fns: new Set(), t: null };
      c.ch = sb.channel("est:" + t).on("postgres_changes", { event: "*", schema: "public", table: t }, () => { clearTimeout(c.t); c.t = setTimeout(() => c.fns.forEach(f => f()), 150); }).subscribe(); }
    c.fns.add(fn); return () => c.fns.delete(fn);
  });
  const foco = () => { if (document.visibilityState === "visible") fn(); };
  document.addEventListener("visibilitychange", foco);
  return () => { subs.forEach(u => u()); document.removeEventListener("visibilitychange", foco); };
}

/* ---------------- API tipo "db" ---------------- */
const mkDoc = (id, data) => ({ id, exists: data != null, data: () => clone(data), metadata: {} });
const mkSnap = docs => ({ docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f), docChanges: () => [], metadata: {} });
const vacio = () => ({ where: () => vacio(), orderBy: () => vacio(), limit: () => vacio(), get: async () => mkSnap([]), onSnapshot: cb => { setTimeout(() => cb(mkSnap([])), 0); return () => {}; }, doc: id => docRef(null, id), add: async () => ({ id: rid() }) });

function colRef(nombre, lim) {
  const M = CAMPOS[nombre]; if (!M) return vacio();
  const leer = async () => { await ready; let q = sb.from(M.tabla).select(selectDe(M)).order("created_at", { ascending: false }).limit(lim || 10000);
    const { data, error } = await q; if (error) fail(error); return mkSnap((data || []).map(r => mkDoc(r.id, aDoc(M, r)))); };
  return {
    where: () => colRef(nombre, lim), orderBy: () => colRef(nombre, lim), limit: n => colRef(nombre, n),
    get: leer,
    onSnapshot: (cb, err) => { let vivo = true; const run = async () => { try { const s = await leer(); if (vivo) cb(s); } catch (e) { if (vivo && err) err(e); } };
      run(); const un = vigilar(M, run); return () => { vivo = false; un(); }; },
    doc: id => docRef(nombre, id || rid()),
    add: async d => { const id = rid(); await docRef(nombre, id).set(d); return docRef(nombre, id); }
  };
}
function docRef(nombre, id) {
  const M = CAMPOS[nombre];
  const uno = async () => { await ready; if (!M) return null; const { data, error } = await sb.from(M.tabla).select(selectDe(M)).eq("id", id).maybeSingle(); if (error) fail(error); return data ? aDoc(M, data) : null; };
  return {
    id, path: nombre + "/" + id,
    get: async () => mkDoc(id, await uno()),
    set: async d => { await ready; if (!M) return;
      const { row, extra } = aRenglon(M, d, true); row.id = id; if (extra) row.extra = extra;
      const { error } = await sb.from(M.tabla).upsert(row, { onConflict: "id" }); if (error) fail(error);
      const conHijos = { ...d }; for (const k of Object.keys(M.hijos)) if (!(k in conHijos)) conHijos[k] = [];
      await guardarHijos(M, id, conHijos); },
    update: async d => { await ready; if (!M) return;
      const { data: actual, error: e0 } = await sb.from(M.tabla).select("id" + (M.todoEnData ? ",data" : ",extra")).eq("id", id).maybeSingle(); if (e0) fail(e0);
      if (!actual) { const x = new Error("No existe el registro"); x.code = "invalid_argument"; throw x; }
      let row;
      if (M.todoEnData) row = { data: { ...(actual.data || {}), ...clone(d) } };
      else { const r = aRenglon(M, d, false); row = r.row; if (Object.keys(r.extra).length) row.extra = { ...(actual.extra || {}), ...r.extra }; }
      if (Object.keys(row).length) { const { error } = await sb.from(M.tabla).update(row).eq("id", id); if (error) fail(error); }
      await guardarHijos(M, id, d); },
    delete: async () => { await ready; if (!M) return; const { error } = await sb.from(M.tabla).delete().eq("id", id); if (error) fail(error); },
    onSnapshot: (cb, err) => { let vivo = true; const run = async () => { try { const d = await uno(); if (vivo) cb(mkDoc(id, d)); } catch (e) { if (vivo && err) err(e); } };
      run(); const un = M ? vigilar(M, run) : () => {}; return () => { vivo = false; un(); }; }
  };
}
const db = { collection: p => colRef(p), doc: p => { const i = p.lastIndexOf("/"); return docRef(p.slice(0, i), p.slice(i + 1)); } };

/* ---------------- Archivos (Storage) ---------------- */
const limpiaNombre = s => String(s || "archivo").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80);
const ext = t => /pdf/.test(t || "") ? ".pdf" : /png/.test(t || "") ? ".png" : /jpe?g/.test(t || "") ? ".jpg" : "";
const assets = {
  upload: async blob => { await ready;
    const hoy = new Date(); const ruta = `${hoy.getFullYear()}/${String(hoy.getMonth() + 1).padStart(2, "0")}/${rid()}-${limpiaNombre(blob.name || "archivo")}${blob.name ? "" : ext(blob.type)}`;
    const { error } = await sb.storage.from(BUCKET).upload(ruta, blob, { contentType: blob.type || "application/octet-stream", upsert: false }); if (error) fail(error);
    return { id: ruta, url: "sb:" + ruta, sizeBytes: blob.size, contentType: blob.type }; },
  delete: async ruta => { await ready; const { error } = await sb.storage.from(BUCKET).remove([String(ruta).replace(/^sb:/, "")]); if (error) fail(error); },
  list: async () => ({ assets: [], usage: {} })
};
/* para descargar: convierte "sb:ruta" en una liga temporal */
window.casycoArchivos = {
  url: async ref => { await ready; const ruta = String(ref || "").replace(/^sb:/, ""); const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(ruta, 300); if (error) fail(error); return data.signedUrl; },
  bytes: async ruta => { await ready; const { data, error } = await sb.storage.from(BUCKET).download(ruta); if (error) return null; return new Uint8Array(await data.arrayBuffer()); },
  /* factura del pago (PDF / XML): facturas/<estimación>/<fecha>-<archivo> · la ven Dirección, Contabilidad y los residentes de la obra (SQL 31) */
  subirFactura: async (estId, f) => { await ready; const ruta = "facturas/" + String(estId).replace(/\//g, "_") + "/" + new Date().toISOString().replace(/[:.]/g, "-") + "-" + String(f.name || "factura").replace(/[^A-Za-z0-9._-]/g, "_");
    const { error } = await sb.storage.from(BUCKET).upload(ruta, f, { contentType: f.type || (/\.xml$/i.test(f.name) ? "text/xml" : "application/pdf"), upsert: false }); if (error) fail(error);
    return { path: ruta, nombre: f.name, tam: f.size, fecha: new Date().toISOString().slice(0, 10) }; },
  blob: async ruta => { await ready; const { data, error } = await sb.storage.from(BUCKET).download(ruta); if (error) fail(error); return data; }
};

/* flujo de cada obra: cobros, nómina y caja chica de RH, materiales de Compras (SQL 09) */
window.casycoCobranza = async () => { await ready; const { data, error } = await sb.rpc("res_cobranza"); if (error) { const x = new Error(error.message); x.code = error.code; throw x; } return data || []; };
window.casycoDisponible = async obra => { await ready; const { data, error } = await sb.rpc("res_disponible", { p_obra: obra }); if (error) { const x = new Error(error.message); x.code = error.code; throw x; } return data; };
/* residentes responsables de una obra (usuarios de la app con esa obra asignada · SQL 35) */
window.casycoResidentesObra = async obra => { await ready; const { data, error } = await sb.rpc("est_residentes_obra", { p_obra: obra }); if (error) return []; return (data || []).map(x => x.nombre).filter(Boolean); };
/* crear una división del contrato desde «Cargar estimación» (cualquiera con acceso · SQL 36) */
window.casycoAgregarPartida = async (obra, p) => { await ready; const { data, error } = await sb.rpc("est_agregar_partida", { p_obra: obra, p_nombre: p.nombre, p_contrato: p.contrato ?? null, p_anticipo: p.anticipo ?? null, p_fondo: p.fondoPct ?? null, p_residente: (p.residentes || [])[0] || "" });
  if (error) { const x = new Error(/est_agregar_partida/.test(error.message || "") ? "Falta correr el SQL 36 en Supabase" : error.message); x.code = error.code; throw x; } return data; };
window.casycoFlujo = async () => { await ready; const { data, error } = await sb.rpc("flujo_obras"); if (error) { const x = new Error(error.message); x.code = error.code; throw x; } return data || []; };

/* ---------------- Descargas ---------------- */
const downloads = { save: async ({ filename, data }) => {
  const blob = data instanceof Blob ? data : new Blob([data], { type: typeof data === "string" ? "text/plain;charset=utf-8" : "application/octet-stream" });
  const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = filename || "archivo";
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); return { status: "saved" }; } };

/* ---------------- Usuario ---------------- */
const user = {
  id: async () => { await ready; return session.user.id; },
  /* Dirección / Contabilidad = administradores; encargados de obra = rol_est "residente" (solo cargan y ven sus cargas) */
  /* «consulta» (ej. Fer Gutiérrez): ve todo el módulo, carga carátulas y corrige estimaciones (Editar); no valida, no registra pagos ni elimina (SQL 34 y 35) */
  canEdit: async () => { await ready; return me.rol_est !== "residente" && me.rol_est !== "consulta"; },
  esResidente: async () => { await ready; return me.rol_est === "residente"; },
  esConsulta: async () => { await ready; return me.rol_est === "consulta"; },
  isOwner: async () => { await ready; return true; },
  can: async () => { await ready; return true; },
  me: async () => { await ready; return { id: session.user.id, name: me.nombre || "", email: me.email || session.user.email, obras: me.obras || [], rh: me.rol_rh || "", isOwner: me.rol_est !== "residente" && me.rol_est !== "consulta", canEdit: me.rol_est !== "residente" && me.rol_est !== "consulta" }; },
  profiles: async ids => { const o = {}; [].concat(ids || []).forEach(i => o[i] = { id: i, name: "" }); return o; }
};

window.CASYCO_API = { use: async n => { await ready; return ({ db, assets, downloads, user })[n] || null; } };
})();
