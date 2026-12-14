/* CASYCO · Lector de requisiciones (Excel o PDF → datos). Lo usan Compras (Órdenes de compra) y el residente.
   El archivo solo se lee en el navegador: no se sube ni se guarda. Necesita XLSX (SheetJS) y pdf.js en la página. */
(function () {
"use strict";
const n = v => Number(String(v ?? "").replace(/[$,\s]/g, "")) || 0;
const U = v => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
const PARTIDAS = [["MATERIALES"], ["MANO DE OBRA"], ["HERRAMIENTA Y EQUIPO"], ["SEGURIDAD E HIGIENE"], ["AUXILIARES"], ["SUBCONTRATOS"], ["INDIRECTO DE CAMPO"], ["INDIRECTO DE OFICINA"], ["UTILIDAD"]];
const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const dias = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);
const UNIDADES = ["PZA", "KG", "TON", "M", "ML", "M2", "M3", "LT", "GAL", "CUBETA", "BULTO", "ROLLO", "CAJA", "JUEGO", "LOTE", "VIAJE", "SERVICIO", "HORA", "DÍA"];
const UNI_ALIAS = { PZS: "PZA", PIEZA: "PZA", PIEZAS: "PZA", PZ: "PZA", UNIDAD: "PZA", UNIDADES: "PZA", BLT: "BULTO", BULTOS: "BULTO", TN: "TON", TONELADA: "TON", TONELADAS: "TON", MTS: "M", MT: "M", METRO: "M", LTS: "LT", LITRO: "LT", LITROS: "LT", CUBETAS: "CUBETA", CJ: "CAJA", CAJAS: "CAJA", ROLLOS: "ROLLO", VIAJES: "VIAJE", SERV: "SERVICIO", KGS: "KG", DIA: "DÍA", DIAS: "DÍA", "M²": "M2", "M³": "M3" };
const partidaDe = d => { const u = U(d); return /RENTA|REVOLVEDORA|ANDAMIO|VIBRADOR|BAILARINA|HERRAMIENTA|PALA\b|CARRETILLA|MARRO|DISCO DE CORTE|ROTOMARTILLO/.test(u) ? "HERRAMIENTA Y EQUIPO"
  : /CASCO|CHALECO|GUANTE|LENTES|ARNES|BOTAS|EPP|SEÑALAMIENTO|SENALAMIENTO|EXTINTOR/.test(u) ? "SEGURIDAD E HIGIENE" : /FLETE|ACARREO|ESCOMBRO|CASCAJO|AGUA PURIFICADA|SANITARIO PORTATIL/.test(u) ? "AUXILIARES" : "MATERIALES"; };
const uniNorm = u => { const x = U(u).replace(/\.$/, ""); return UNI_ALIAS[x] || (UNIDADES.find(z => U(z) === x) || x); };
/* ---------- lectura de la requisición (Excel o PDF → misma tabla de celdas) ---------- */
function fecha(v) {
  if (v instanceof Date && !isNaN(v)) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  if (typeof v === "number" && v > 30000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const m = String(v || "").match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3], a = Number(m[1]), b = Number(m[2]), f = (d, mm) => y + "-" + String(mm).padStart(2, "0") + "-" + String(d).padStart(2, "0");
    if (b > 12) return f(b, a); if (a > 12) return f(a, b);
    /* dd/mm (México) o mm/dd (Excel en inglés): se toma la que quede más cerca de hoy */
    const x = f(a, b), z = f(b, a); return Math.abs(dias(x, hoy())) <= Math.abs(dias(z, hoy())) ? x : z; }
  return /^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 10) : "";
}
const ETIQUETAS = [/^OBRA$/, /^SOLICITA/, /^ENTREGA/, /^PRIORIDAD/, /^CONTACTO/, /^NO\.? DE REQ/, /^REQ\.?$/, /^FECHA/, /^FRENTE/, /^OBSERVACIONES GENERALES/, /^NO\.? REQ/, /^FORMATO$/];
function leerTabla(A, origen) {
  const T = (r, c) => (A[r] && A[r][c] != null) ? A[r][c] : "";
  const ver = (A.slice(0, 6).flat().map(c => U(c)).find(c => /REQ-DIC V2/.test(c)) || "").match(/V2\.\d/);
  const out = { formato: (ver ? "REQ-DIC " + ver[0].toLowerCase() : "CS-V1.0 (formato anterior)") + " · " + origen, lineas: [], avisos: [] };
  let hr = -1;
  for (let i = 0; i < Math.min(A.length, 80); i++) if ((A[i] || []).some(c => /^DESCRIPCION/.test(U(c))) && (A[i] || []).some(c => /^UNIDAD/.test(U(c)))) { hr = i; break; }
  if (hr < 0) throw new Error("No encontré la tabla de materiales (columnas DESCRIPCIÓN y UNIDAD).");
  /* etiqueta → valor a su derecha; si la etiqueta viene partida en palabras (PDF), se prueba juntándolas */
  const lab = re => { for (let r = 0; r < hr; r++) { const F = A[r] || []; for (let c = 0; c < F.length; c++) { if (String(F[c] ?? "").trim() === "") continue;
    for (let j = c; j < Math.min(F.length, c + 5); j++) {
      if (!re.test(U(F.slice(c, j + 1).join(" ")))) continue;
      for (let k = j + 1; k < Math.min(F.length, j + 8); k++) { const v = F[k], t = String(v ?? "").trim(); if (t === "" || (typeof v === "string" && /^[a-záéíóúñü ()\/.,]+$/.test(t))) continue;   // vacías y el resto de la etiqueta («de la obra»)
        return ETIQUETAS.some(e => e.test(U(v))) ? "" : v; } return ""; } } } return ""; };
  Object.assign(out, { obra: lab(/^OBRA$/), req: lab(/^REQ\.?$|^NO\.? DE REQ/), solicita: lab(/^SOLICITA/), fecha: fecha(lab(/^FECHA$|^FECHA DE SOL/)), entrega: lab(/^ENTREGA/),
    fechaReq: fecha(lab(/^FECHA REQ/)), prioridad: lab(/^PRIORIDAD/), frente: lab(/^FRENTE/), contacto: lab(/^CONTACTO/), obs: lab(/^OBSERVACIONES GENERALES/) });
  const col = {}; A[hr].forEach((c, i) => { const u = U(c);
    if (/^DESCRIPCION/.test(u)) col.desc = i; else if (/^UNIDAD/.test(u)) col.uni = i; else if (/^CANT/.test(u)) col.cant = i; else if (/^UBICACION/.test(u)) col.ubic = i;
    else if (/^ESPECIFIC/.test(u)) col.esp = i; else if (/^PARTIDA DE COSTO/.test(u)) col.par = i; else if (/^NOTAS|^OBSERVAC/.test(u)) col.obs = i;
    else if (/^P\.?U\.?$|^PRECIO/.test(u)) col.pu = i; });
  const S_ = (f, k) => k != null ? String(f[k] ?? "").trim() : "";
  for (let r = hr + 1; r < Math.min(A.length, hr + 150); r++) {
    const fila = A[r] || []; if (fila.slice(0, 3).some(c => /TOTAL DE (RENGL|PARTIDAS)|^TOTAL$|PARA USO DE COMPRAS|^SOLICITO|^FIRMA/.test(U(c)))) break;
    const desc = S_(fila, col.desc); if (!desc || !/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(desc)) continue;
    let par = S_(fila, col.par); par = (PARTIDAS.find(p => U(p[0]) === U(par)) || [])[0] || partidaDe(desc);
    const esp = S_(fila, col.esp), cant = n(fila[col.cant]);
    if (!cant) out.avisos.push("Renglón «" + desc + "» sin cantidad.");
    out.lineas.push({ desc: (desc + (esp ? " " + esp : "")).toUpperCase(), unidad: uniNorm(fila[col.uni]), cant, pu: col.pu != null ? n(fila[col.pu]) : 0, partida: par,
      ubic: S_(fila, col.ubic).toUpperCase(), obs: S_(fila, col.obs) });
  }
  if (!out.lineas.length) throw new Error("La requisición no tiene renglones con descripción.");
  return out;
}
function excelATabla(wb) {
  const hojas = wb.SheetNames.filter(s => !/LISTAS|INSTRUC|EJEMPLO|LLENADO|^HOJA\d/i.test(U(s)));
  const nom = hojas.find(s => /REQUISICION/.test(U(s))) || hojas[0] || wb.SheetNames[0];
  return XLSX.utils.sheet_to_json(wb.Sheets[nom], { header: 1, raw: true, defval: "" });
}
/* PDF: se reconstruyen renglones por altura y columnas por la posición de los títulos de la tabla.
   Cada renglón se ancla en su número (#); los textos que la celda partió en dos líneas se pegan al renglón más cercano. */
async function pdfATabla(buf) {
  if (!window.pdfjsLib) throw new Error("No cargó el lector de PDF.");
  pdfjsLib.GlobalWorkerOptions.workerSrc = window.CY_PDF_WORKER;
  const doc = await pdfjsLib.getDocument({ data: buf }).promise; const it = []; let off = 0;
  for (let p = 1; p <= Math.min(doc.numPages, 6); p++) { const pg = await doc.getPage(p), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent();
    tc.items.forEach(x => { const s = (x.str || "").replace(/\s+/g, " ").trim(); if (!s) return; it.push({ s, x: x.transform[4], y: off + vp.height - x.transform[5], w: x.width || s.length * 5 }); }); off += vp.height + 40; }
  if (!it.length) throw new Error("El PDF no tiene texto (¿es una foto o un escaneo?). Pide el Excel o el PDF exportado desde Excel.");
  it.sort((a, b) => a.y - b.y || a.x - b.x);
  const L = []; it.forEach(x => { const l = L[L.length - 1]; if (l && Math.abs(x.y - l.y) <= 2.5) l.it.push(x); else L.push({ y: x.y, it: [x] }); });
  L.forEach(l => l.it.sort((a, b) => a.x - b.x));
  const hi = L.findIndex(l => l.it.some(c => /^DESCRIPCION/.test(U(c.s))) && l.it.some(c => /^UNIDAD/.test(U(c.s))));
  if (hi < 0) return L.map(l => l.it.map(c => c.s));
  /* títulos: se juntan las palabras pegadas (por si el PDF las separa) */
  const H = []; L[hi].it.forEach(x => { const c = H[H.length - 1]; if (c && x.x - (c.x + c.w) < 4) { c.s += " " + x.s; c.w = x.x + x.w - c.x; } else H.push({ s: x.s, x: x.x, w: x.w }); });
  const A = L.slice(0, hi).map(l => l.it.map(c => c.s)); A.push(H.map(c => c.s));
  const colDe = x => { let i = 0; for (let k = 1; k < H.length; k++) if (x >= H[k - 1].x + H[k - 1].w - 1) i = k; return i; };
  const texto = new Set(H.map((c, i) => /^(DESCRIPCION|UBICACION|OBSERVAC|NOTAS|ESPECIFIC)/.test(U(c.s)) ? i : -1));
  const numerada = /^(#|PARTIDA|NO\.?)$/.test(U(H[0].s));
  let datos = L.slice(hi + 1); const fin = datos.findIndex(l => l.it.some(c => colDe(c.x) <= 2 && /^TOTAL|PARA USO DE COMPRAS|^SOLICITO|^FIRMA/.test(U(c.s))));
  if (fin >= 0) datos = datos.slice(0, fin);
  const esNum = l => l.it.some(c => colDe(c.x) === 0 && /^\d{1,3}$/.test(c.s));
  const anclas = numerada ? datos.filter(esNum) : datos;
  const grupos = new Map(anclas.map(l => [l, [l]]));
  if (numerada) datos.filter(l => !esNum(l)).forEach(l => { let mejor = null, d = 1e9; anclas.forEach(a => { const dd = Math.abs(a.y - l.y); if (dd < d) { d = dd; mejor = a; } }); if (mejor && d <= 11) grupos.get(mejor).push(l); });
  anclas.forEach(a => { const fila = H.map(() => "");
    grupos.get(a).sort((p, q) => p.y - q.y).forEach(l => l.it.forEach(c => { const i = colDe(c.x);
      if (texto.has(i) && /^(\d+([.,]\d+)?|#+|#REF!|#N\/A|#VALUE!|#¡REF!|\$ ?-?)$/.test(c.s) && c.x > H[i].x + H[i].w + 20) return;   // basura de columnas sin título
      fila[i] = (fila[i] ? fila[i] + " " : "") + c.s; }));
    A.push(fila); });
  return A;
}
async function leer(file) {
  const esPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
  const buf = await file.arrayBuffer();
  if (!esPdf && !window.XLSX) throw new Error("No cargó el lector de Excel.");
  return leerTabla(esPdf ? await pdfATabla(new Uint8Array(buf)) : excelATabla(XLSX.read(buf, { type: "array", cellDates: true })), esPdf ? "PDF" : "Excel");
}
window.CyReq = { leer, leerTabla, U };
})();
