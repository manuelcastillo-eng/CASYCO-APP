/* CASYCO · Formulario de requisición (en blanco, o para revisar lo leído de un Excel/PDF antes de mandarlo).
   Lo usan el residente («Compras de mi obra») y Compras (pestaña Requisiciones).
   - Descripción con autollenado del catálogo de productos que ya se han comprado (para no duplicar nombres).
   - Prioridad, fecha requerida y observaciones por renglón siempre editables.
   CyReqForm.abrir({ cont, titulo, obras, catalogo, inicial, siguiente(obra), onEnviar(p) → Promise<string|null>, onCancelar }) */
(function () {
"use strict";
const U = v => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
const n = v => Number(String(v ?? "").replace(/[$,\s]/g, "")) || 0;
const UNIDADES = ["PZA", "KG", "TON", "M", "ML", "M2", "M3", "LT", "GAL", "CUBETA", "BULTO", "ROLLO", "CAJA", "JUEGO", "LOTE", "VIAJE", "SERVICIO", "HORA", "DÍA"];
const PRIORIDADES = [["URGENTE (MISMO DÍA)", "#C4281C", "Rojo · urgente, el mismo día"], ["ALTA (2-3 DÍAS)", "#E06A00", "Naranja · alta, 2 a 3 días"], ["MEDIA (3-5 DÍAS)", "#E2B100", "Amarillo · media, 3 a 5 días"], ["NORMAL (MÁS DE 5 DÍAS)", "#1F8A4C", "Verde · normal, más de 5 días"]];
const priDe = t => { const u = U(t); return (PRIORIDADES.find(p => u.startsWith(U(p[0]).split(" ")[0])) || PRIORIDADES[3])[0]; };
const VACIAS = new Set(["DE", "LA", "EL", "Y", "CON", "PARA", "EN", "POR", "DEL", "LOS", "LAS", "A", "X", "AL"]);
const fichas = t => U(t).replace(/[^A-Z0-9/#.]+/g, " ").split(" ").filter(w => w && !VACIAS.has(w)).map(w => w.length > 4 && /[A-Z]S$/.test(w) ? w.slice(0, -1) : w);
/* productos parecidos: misma primera palabra y la mayoría de las demás (o lo que va escribiendo es el inicio) */
function parecidos(desc, cat) {
  const k = U(desc); if (k.length < 3 || cat.some(c => U(c.desc) === k)) return [];
  const a = fichas(desc); if (!a.length) return [];
  return cat.map(c => { const b = fichas(c.desc); if (!b.length) return null;
      const pref = U(c.desc).startsWith(k) || b.some(w => w.startsWith(a[a.length - 1]) && a.slice(0, -1).every(x => b.includes(x)) && b[0].startsWith(a[0]));
      const comun = a.filter(w => b.includes(w)).length, s = b[0] === a[0] ? comun / Math.min(a.length, b.length) : 0;
      return pref || s >= 0.6 ? { c, s: pref ? 1 + s : s } : null; })
    .filter(Boolean).sort((x, y) => y.s - x.s || (y.c.veces || 0) - (x.c.veces || 0)).slice(0, 4).map(x => x.c);
}
function h(t, a, ...k) { const e = document.createElement(t); for (const [x, v] of Object.entries(a || {})) { if (v == null || v === false) continue;
  if (x === "class") e.className = v; else if (x === "text") e.textContent = v; else if (x === "value") e.value = v; else if (x.startsWith("on") && typeof v === "function") e.addEventListener(x.slice(2), v); else e.setAttribute(x, v); }
  k.flat().forEach(c => c != null && c !== false && e.append(c.nodeType ? c : document.createTextNode(String(c)))); return e; }
const CSS = `.rqf{background:#fff;border:2px solid #111;border-radius:10px;padding:16px;margin-bottom:14px}.rqf h3{font:700 17px Archivo,Arial,sans-serif;margin:0 0 4px}.rqf .s{color:#5F5F5C;font-size:12.5px;margin:0 0 10px}
.rqf .g{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:8px 0 12px}.rqf label{display:grid;gap:4px;font-size:12px;font-weight:700;color:#5F5F5C}
.rqf input,.rqf select,.rqf textarea{min-height:38px;border:1px solid #8A8A86;border-radius:7px;padding:0 10px;background:#fff;color:#151515;font:inherit;font-size:14px;font-weight:400;width:100%;box-sizing:border-box}
.rqf .pri{display:flex;gap:6px;flex-wrap:wrap}.rqf .pri button{flex:1;min-width:120px;min-height:44px;border-radius:8px;border:2px solid #D6D6D3;background:#fff;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;display:flex;align-items:center;gap:8px;padding:4px 10px;text-align:left;color:#151515}
.rqf .pri button i{width:14px;height:14px;border-radius:50%;flex:none}.rqf .pri button[aria-pressed=true]{border-color:#111;box-shadow:0 0 0 2px #111 inset}
.rqf .tw{overflow-x:auto;border:1px solid #D6D6D3;border-radius:8px}.rqf table{border-collapse:collapse;width:100%;font-size:13px}.rqf th{background:#111;color:#fff;font-size:11px;text-transform:uppercase;letter-spacing:.04em;text-align:left;padding:7px 6px;white-space:nowrap}
.rqf td{padding:4px;border-top:1px solid #D6D6D3;vertical-align:top}.rqf td input,.rqf td select{min-height:34px;font-size:13px;padding:0 6px}
.rqf .sug{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;font-size:11.5px;color:#8A5A10}.rqf .sug button{font:inherit;font-size:11.5px;border:1px solid #E6CFA3;background:#F5EAD5;color:#5a3a06;border-radius:10px;padding:1px 8px;cursor:pointer}
.rqf .sug .ok{color:#1F6B3F;font-weight:700}.rqf .acc{display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;margin-top:12px}.rqf .err{background:#F6DFDC;color:#A12A1F;padding:8px 12px;border-radius:7px;font-weight:600;margin-top:10px}
.rqf .b{min-height:40px;padding:0 16px;border-radius:7px;border:1px solid #111;background:#111;color:#fff;font:inherit;font-weight:700;cursor:pointer}.rqf .b.l{background:#fff;color:#111}.rqf .x{border:0;background:none;color:#A12A1F;font-size:18px;cursor:pointer;min-height:34px}`;
function abrir(o) {
  if (!document.getElementById("rqf-css")) document.head.append(h("style", { id: "rqf-css" }, CSS));
  const ini = o.inicial || {}, cat = o.catalogo || [], obras = o.obras || [];
  const st = { prioridad: priDe(ini.prioridad || "NORMAL"), lineas: (ini.lineas && ini.lineas.length ? ini.lineas : [{}]).map(l => ({ desc: l.desc || "", unidad: l.unidad || "PZA", cant: l.cant || "", ubic: l.ubic || "", obs: l.obs || "", partida: l.partida || "" })) };
  const dl = h("datalist", { id: "rqf-prod" }, ...cat.map(c => h("option", { value: c.desc, label: (c.unidad || "") + (c.veces ? " · pedido " + c.veces + (c.veces === 1 ? " vez" : " veces") : "") })));
  const sObra = h("select", { "aria-label": "Obra" }, h("option", { value: "", text: "— elige la obra —" }), ...obras.map(x => h("option", { value: x, text: x })));
  sObra.value = obras.includes(ini.obra) ? ini.obra : obras.length === 1 ? obras[0] : "";
  /* el número es consecutivo por obra y lo asigna el servidor al enviar; solo se conserva al corregir una requisición que ya tiene número */
  const mantiene = !!ini.id;
  const iNum = h("input", { inputmode: "numeric", value: mantiene ? String(ini.req ?? "").replace(/[^0-9]/g, "") : "", readonly: "", placeholder: "Automático", "aria-label": "Número de requisición", title: "Consecutivo de la obra; lo pone el sistema al enviar" });
  iNum.style.background = "#F3F3F2";
  const sug = async () => { if (mantiene) return; iNum.value = ""; iNum.placeholder = sObra.value ? "Automático…" : "Automático (elige la obra)";
    if (sObra.value && o.siguiente) { try { const v = await o.siguiente(sObra.value); if (v) iNum.placeholder = "Automático · será la " + v; } catch (e) {} } };
  sObra.addEventListener("change", sug); sug();
  const iSol = h("input", { value: ini.solicita || o.quien || "", "aria-label": "Solicita" });
  const iFreq = h("input", { type: "date", value: ini.fechaReq || "", "aria-label": "Fecha requerida en obra" });
  const sEnt = h("select", { "aria-label": "Entrega" }, h("option", { text: "EN OBRA" }), h("option", { text: "EN ALMACÉN" })); sEnt.value = /ALMAC|BODEGA/.test(U(ini.entrega)) ? "EN ALMACÉN" : "EN OBRA";
  const iFre = h("input", { value: ini.frente || "", placeholder: "Nivel, eje, área…", "aria-label": "Frente de trabajo" });
  const iCon = h("input", { value: ini.contacto || "", placeholder: "Quién recibe en obra y teléfono", "aria-label": "Contacto" });
  const iObs = h("input", { value: ini.obs || "", placeholder: "Horario de entrega, acceso…", "aria-label": "Observaciones generales" });
  const pri = h("div", { class: "pri", role: "group", "aria-label": "Prioridad" });
  const pintaPri = () => pri.replaceChildren(...PRIORIDADES.map(([k, c, t]) => h("button", { type: "button", "aria-pressed": String(st.prioridad === k), title: t, onclick: () => { st.prioridad = k; pintaPri(); } }, h("i", { style: "background:" + c }), h("span", {}, k.split(" ")[0], h("br"), h("small", { style: "font-weight:400", text: k.replace(/^\S+\s*/, "") })))));
  pintaPri();
  const tb = h("tbody"), err = h("div", { class: "err", hidden: "" });
  const pintaLin = () => tb.replaceChildren(...st.lineas.map((l, i) => {
    const sg = h("div", { class: "sug" });
    const pista = () => { const igual = cat.find(c => U(c.desc) === U(l.desc)), ps = parecidos(l.desc, cat);
      sg.replaceChildren(...(igual ? [h("span", { class: "ok", text: "✓ Ya está en el catálogo" + (igual.unidad ? " · " + igual.unidad : "") })] : []),
        ...(ps.length ? [h("span", { text: "¿Es alguno de estos? " }), ...ps.map(c => h("button", { type: "button", onmousedown: ev => ev.preventDefault(), onclick: () => { const vi = sg.parentNode && sg.parentNode.querySelector("input"); if (vi) vi.value = c.desc; l.desc = c.desc; if (c.unidad) l.unidad = c.unidad; if (c.partida && !l.partida) l.partida = c.partida; pintaLin(); } }, c.desc + (c.unidad ? " · " + c.unidad : "")))] : [])); };
    const d = h("input", { value: l.desc, list: "rqf-prod", autocomplete: "off", placeholder: "Escribe y elige del catálogo (ej. TABIQUE)", "aria-label": "Descripción renglón " + (i + 1) });
    d.addEventListener("input", () => { l.desc = d.value; const c = cat.find(x => U(x.desc) === U(d.value)); if (c && c.unidad) { l.unidad = c.unidad; uS.value = UNIDADES.includes(c.unidad) ? c.unidad : uS.value; } pista(); });
    d.addEventListener("change", () => { if (!d.isConnected) return; l.desc = d.value.toUpperCase(); d.value = l.desc; });
    const uS = h("select", { "aria-label": "Unidad renglón " + (i + 1) }, ...[...new Set(UNIDADES.concat(l.unidad && !UNIDADES.includes(l.unidad) ? [l.unidad] : []))].map(x => h("option", { value: x, text: x }))); uS.value = l.unidad; uS.addEventListener("change", () => { l.unidad = uS.value; });
    const c = h("input", { value: l.cant, inputmode: "decimal", placeholder: "0", "aria-label": "Cantidad renglón " + (i + 1) }); c.addEventListener("input", () => { l.cant = c.value; });
    const ub = h("input", { value: l.ubic, placeholder: "Dónde se usa", "aria-label": "Ubicación renglón " + (i + 1) }); ub.addEventListener("input", () => { l.ubic = ub.value; });
    const ob = h("input", { value: l.obs, placeholder: "Ej. urge para el colado del jueves", "aria-label": "Observaciones renglón " + (i + 1) }); ob.addEventListener("input", () => { l.obs = ob.value; });
    pista();
    return h("tr", {}, h("td", { style: "text-align:right;padding-top:12px;font-family:monospace", text: String(i + 1) }), h("td", { style: "min-width:260px" }, d, sg), h("td", { style: "min-width:96px" }, uS), h("td", { style: "min-width:80px" }, c),
      h("td", { style: "min-width:140px" }, ub), h("td", { style: "min-width:220px" }, ob),
      h("td", {}, st.lineas.length > 1 ? h("button", { type: "button", class: "x", title: "Quitar renglón", "aria-label": "Quitar renglón " + (i + 1), onclick: () => { st.lineas.splice(i, 1); pintaLin(); } }, "✕") : null)); }));
  pintaLin();
  const enviar = h("button", { type: "button", class: "b", onclick: async () => {
    err.hidden = true;
    const lineas = st.lineas.map(l => ({ desc: U(l.desc).length ? String(l.desc).trim().toUpperCase().replace(/\s+/g, " ") : "", unidad: l.unidad, cant: n(l.cant), ubic: String(l.ubic || "").trim().toUpperCase(), obs: String(l.obs || "").trim(), partida: l.partida || "" })).filter(l => l.desc);
    const falta = []; if (!sObra.value) falta.push("la obra"); if (!lineas.length) falta.push("al menos un renglón");
    const sinC = lineas.filter(l => !(l.cant > 0)); if (!falta.length && sinC.length) falta.push("la cantidad de " + sinC.map(l => l.desc).slice(0, 3).join(", "));
    if (falta.length) { err.textContent = "Falta " + falta.join(", ") + "."; err.hidden = false; return; }
    const p = { obra: sObra.value, req: mantiene ? iNum.value.replace(/[^0-9]/g, "") : "", mantener: mantiene, numArchivo: !mantiene && ini.req ? String(ini.req) : "", solicita: iSol.value.trim().toUpperCase(), fecha: ini.fecha || "", fechaReq: iFreq.value, entrega: sEnt.value, prioridad: st.prioridad,
      frente: iFre.value.trim(), contacto: iCon.value.trim(), obs: iObs.value.trim(), formato: ini.formato || "Capturada en la app", archivo: ini.archivo || "", avisos: ini.avisos || [], lineas };
    enviar.disabled = true; const e = await o.onEnviar(p); enviar.disabled = false;
    if (e) { err.textContent = e; err.hidden = false; } } }, o.textoEnviar || "Enviar a Compras");
  o.cont.replaceChildren(h("div", { class: "rqf" }, dl,
    h("h3", { text: o.titulo || "Nueva requisición" }), !mantiene && ini.req ? h("p", { class: "s", style: "color:#8A5A10;font-weight:600", text: "El archivo traía el número " + ini.req + "; la app le pone el siguiente consecutivo de la obra al enviarla." }) : null, h("p", { class: "s", text: ini.archivo ? "Leída de «" + ini.archivo + "» (" + (ini.formato || "") + "). Revisa y corrige lo que haga falta; el archivo no se guarda." : "Escribe el material y elige del catálogo: así se llama igual que en Compras y no se duplican productos." }),
    h("div", { class: "g" }, h("label", {}, "Obra", sObra), h("label", {}, "No. de requisición", iNum), h("label", {}, "Solicita", iSol), h("label", {}, "Fecha requerida en obra", iFreq), h("label", {}, "Entrega", sEnt)),
    h("label", { style: "margin-bottom:12px" }, "Prioridad · ¿qué tan urgente es esta requisición?", pri),
    h("div", { class: "g" }, h("label", {}, "Frente de trabajo", iFre), h("label", {}, "Contacto en obra", iCon), h("label", { style: "grid-column:span 2" }, "Observaciones generales", iObs)),
    h("div", { class: "tw" }, h("table", {}, h("thead", {}, h("tr", {}, ...["#", "Descripción del material", "Unidad", "Cantidad", "Ubicación", "Observaciones del renglón", ""].map(x => h("th", { text: x })))), tb)),
    err,
    h("div", { class: "acc" }, h("button", { type: "button", class: "b l", onclick: () => { st.lineas.push({ desc: "", unidad: "PZA", cant: "", ubic: "", obs: "" }); pintaLin(); setTimeout(() => { const x = tb.querySelectorAll("tr"); const q = x[x.length - 1] && x[x.length - 1].querySelector("input"); if (q) q.focus(); }, 0); } }, "+ Agregar renglón"),
      h("span", { style: "display:flex;gap:8px" }, h("button", { type: "button", class: "b l", onclick: () => { o.cont.replaceChildren(); if (o.onCancelar) o.onCancelar(); } }, "Cancelar"), enviar))));
  o.cont.scrollIntoView({ behavior: "smooth", block: "start" });
}
/* ---------- PDF de la requisición (se genera de los datos cada vez; no se guarda ningún archivo) ---------- */
const DOC_CSS = `.rqd{font-family:Lato,"Source Sans 3",Arial,sans-serif;color:#222;font-size:12px;background:#fff;max-width:760px;margin:0 auto;padding:0 0 20px}
.rqd .hd{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:12px}.rqd .hd img{height:40px;display:block;margin-bottom:4px}
.rqd h2{font-size:20px;margin:0;color:#111}.rqd .fol{font-family:"IBM Plex Mono",monospace;font-size:18px;font-weight:600;text-align:right}
.rqd .inf{display:grid;grid-template-columns:repeat(4,1fr);gap:6px 14px;background:#EEE;border:1.5px solid #222;border-radius:9px;padding:10px 12px;margin-bottom:12px}.rqd .inf b{display:block;font-size:11px;color:#444}
.rqd table{width:100%;border-collapse:collapse;border:1.5px solid #222;border-radius:9px;overflow:hidden}.rqd th{font-size:11px;text-transform:uppercase;text-align:left;border-bottom:1.5px solid #222;padding:7px}.rqd td{border-top:1px solid #CCC;padding:7px;vertical-align:top}
.rqd .r{text-align:right}.rqd .pri{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:5px;vertical-align:-1px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.rqd .fir{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:46px;text-align:center}.rqd .fir div{border-top:1px solid #222;padding-top:6px}.rqd .pie{margin-top:16px;font-size:10.5px;color:#666;border-top:1px solid #CCC;padding-top:6px}
#cy-imp{display:none}@media print{body.cy-imp>*:not(#cy-imp){display:none!important}body.cy-imp #cy-imp{display:block!important}.rqd{max-width:none}.rqd+.rqd{break-before:page}}`;
const css2 = () => { if (!document.getElementById("rqd-css")) document.head.append(h("style", { id: "rqd-css" }, DOC_CSS)); };
const fD = t => t && /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(8, 10) + "/" + t.slice(5, 7) + "/" + t.slice(0, 4) : "—";
const fT = t => t ? fD(t) + " " + String(t).slice(11, 16) : "—";
function docReq(r) {
  css2(); const t = r.tiempos || {}, pr = PRIORIDADES.find(p => p[0] === priDe(r.prioridad)) || PRIORIDADES[3], logo = (document.querySelector('img[src*="logo-dic"]') || {}).src || "../logo-dic.png";
  const inf = (k, v) => h("div", {}, h("b", { text: k }), v || "—");
  return h("div", { class: "rqd" },
    h("div", { class: "hd" }, h("div", {}, h("img", { src: logo, alt: "DIC" }), h("div", { text: "DESARROLLO E INGENIERIA CASYCO · DIC2101265R8" }), h("h2", { text: "Requisición de obra" })),
      h("div", {}, h("div", { class: "fol", text: r.id || ((r.obra || "") + "-" + String(r.req || "").padStart(3, "0")) }), h("div", { style: "text-align:right", text: "Subida al sistema: " + fT(t.subida) }), r.version > 1 ? h("div", { style: "text-align:right", text: "Versión " + r.version }) : null)),
    h("div", { class: "inf" }, inf("Obra", r.obra), inf("No. requisición", String(r.req || "")), inf("Solicita", r.solicita || r.subio), inf("Prioridad", h("span", {}, h("span", { class: "pri", style: "background:" + pr[1] }), pr[0])),
      inf("Fecha requerida en obra", fD(r.fechaReq)), inf("Entrega", r.entrega), inf("Frente de trabajo", r.frente), inf("Contacto en obra", r.contacto)),
    r.obs ? h("p", {}, h("b", { text: "Observaciones generales: " }), r.obs) : null,
    h("table", {}, h("thead", {}, h("tr", {}, ...["#", "Descripción", "Unidad", "Cantidad", "Ubicación", "Observaciones"].map((x, i) => h("th", { class: i === 3 ? "r" : "", text: x })))),
      h("tbody", {}, ...(r.lineas || []).map((l, i) => h("tr", {}, h("td", { text: String(i + 1) }), h("td", { text: l.desc }), h("td", { text: l.unidad || "" }), h("td", { class: "r", text: new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 }).format(n(l.cant)) }), h("td", { text: l.ubic || "" }), h("td", { text: l.obs || "" }))))),
    h("div", { class: "fir" }, h("div", { text: "Solicitó: " + (r.solicita || r.subio || "") }), h("div", { text: "Recibió Compras" })),
    h("div", { class: "pie", text: "Generada por App CASYCO. " + (r.archivo ? "Leída de «" + r.archivo + "» (el archivo no se guarda). " : "Capturada en la app. ") + "Subida por " + (r.subio || "") + " el " + fT(t.subida) + (t.en_compras ? " · tomada por Compras el " + fT(t.en_compras) : "") + "." }));
}
/* imprime (o guarda como PDF) uno o varios documentos sin salir de la página */
function imprimir(nodos) {
  css2(); let c = document.getElementById("cy-imp"); if (!c) { c = h("div", { id: "cy-imp" }); document.body.append(c); }
  c.replaceChildren(...nodos); document.body.classList.add("cy-imp");
  const fin = () => { document.body.classList.remove("cy-imp"); window.removeEventListener("afterprint", fin); }; window.addEventListener("afterprint", fin);
  window.print();
}
window.CyReqForm = { abrir, parecidos, PRIORIDADES, docReq, imprimir };
})();
