/* CASYCO · Comprobante de pago de una OC (PDF o foto/captura, máx. 5 MB; la foto se guarda como JPG) en el bucket privado «pagos» de Supabase.
   - CyPago.dialogo({ oc, proveedor, monto, fecha, banco, requerido }) → Promise<{ archivo } | { sinArchivo: true } | null>
   - CyPago.subir(sb, oc, file) → { path, nombre, tipo, tam }
   - CyPago.abrir(sb, meta) abre/descarga el comprobante; CyPago.blob(sb, meta) lo regresa como Blob (para el expediente). */
(function () {
"use strict";
const MAX = 5 * 1024 * 1024, TIPOS = ["application/pdf"], ACEPTA = ".pdf,application/pdf,image/*";
const esPdf = f => TIPOS.includes(f.type) || /\.pdf$/i.test(f.name || "");
const esImg = f => /^image\//i.test(f.type || "") || /\.(jpe?g|png|heic|heif|webp|gif)$/i.test(f.name || "");
/* foto o captura (también HEIC del iPhone) → JPG de máx. 2000 px, para que pese poco y se pueda anexar al PDF de comprobación */
function aJpg(f) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(f), im = new Image();
    im.onload = () => { const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); c.toBlob(b => b ? res(new File([b], String(f.name || "comprobante").replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" })) : rej(new Error("No se pudo leer la imagen.")), "image/jpeg", .85); };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error("No se pudo leer la imagen. Mándala como JPG o PNG.")); }; im.src = u; });
}
const el = (t, st, tx) => { const e = document.createElement(t); if (st) e.setAttribute("style", st); if (tx != null) e.textContent = tx; return e; };
const BTN = "min-height:42px;padding:0 16px;border-radius:7px;border:1px solid #111;font:inherit;font-weight:700;cursor:pointer;";
function dialogo(o) {
  return new Promise(res => {
    const d = el("dialog", "border:0;border-radius:14px;padding:22px;max-width:520px;width:calc(100% - 32px);box-shadow:0 20px 50px rgba(0,0,0,.25);font-family:'Source Sans 3',Arial,sans-serif;color:#151515");
    const t = el("h3", "margin:0 0 4px;font:700 19px Archivo,Arial,sans-serif", "Registrar pago · " + o.oc);
    const sub = el("p", "margin:0 0 14px;color:#5F5F5C;font-size:14px", [o.proveedor, o.monto, o.fecha ? "pagada el " + o.fecha : "", o.banco].filter(Boolean).join(" · "));
    const zona = el("label", "display:grid;place-items:center;gap:6px;border:2px dashed #8A8A86;border-radius:10px;padding:22px;cursor:pointer;text-align:center;background:#F8F8F7");
    const ico = el("div", "font-size:30px;line-height:1", "🧾"), txt = el("div", "font-weight:700", "Sube el comprobante de pago (PDF o foto)"), ayu = el("div", "font-size:12.5px;color:#5F5F5C", "PDF del banco, o foto / captura de pantalla (JPG, PNG), hasta 5 MB · Compras lo descarga para mandarlo al proveedor");
    const inp = el("input"); inp.type = "file"; inp.accept = ACEPTA; inp.hidden = true;
    zona.append(ico, txt, ayu, inp);
    const err = el("p", "margin:10px 0 0;color:#A12A1F;font-weight:600"); err.hidden = true;
    let archivo = null;
    const elegir = f => { err.hidden = true; archivo = null; activa(false); if (!f) return;
      if (!esPdf(f) && !esImg(f)) { err.textContent = "El comprobante tiene que ser PDF o imagen (JPG, PNG o foto del celular)."; err.hidden = false; return; }
      if (esPdf(f) && f.size > MAX) { err.textContent = "El archivo pesa " + (f.size / 1048576).toFixed(1) + " MB; el máximo es 5 MB."; err.hidden = false; return; }
      archivo = f; ico.textContent = esPdf(f) ? "📄" : "🖼️"; txt.textContent = f.name; ayu.textContent = (f.size / 1024).toFixed(0) + " KB · listo para subir"; zona.style.borderColor = "#1F6B3F"; zona.style.background = "#E0EEE5"; activa(true); };
    inp.addEventListener("change", () => elegir(inp.files[0]));
    ["dragenter", "dragover"].forEach(ev => zona.addEventListener(ev, e => { e.preventDefault(); zona.style.borderColor = "#111"; }));
    zona.addEventListener("drop", e => { e.preventDefault(); elegir(e.dataTransfer.files[0]); });
    const bx = el("div", "display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;margin-top:16px");
    const no = el("button", BTN + "background:#fff;color:#111", "Cancelar"), sin = el("button", BTN + "background:#fff;color:#111", "Registrar sin comprobante"), ok = el("button", BTN + "background:#1F6B3F;border-color:#1F6B3F;color:#fff", o.soloArchivo ? "Subir comprobante" : "Registrar pago");
    [no, sin, ok].forEach(b => b.type = "button"); const activa = v => { ok.disabled = !v; ok.style.opacity = v ? "1" : ".4"; ok.style.cursor = v ? "pointer" : "not-allowed"; }; activa(false);
    const fin = v => { d.close(); d.remove(); res(v); };
    no.onclick = () => fin(null); ok.onclick = () => fin({ archivo }); sin.onclick = () => fin({ sinArchivo: true });
    d.addEventListener("cancel", e => { e.preventDefault(); fin(null); });
    const der = el("span", "display:flex;gap:8px;flex-wrap:wrap"); if (!o.soloArchivo && !o.requerido) der.append(sin); der.append(ok);
    bx.append(no, der); d.append(t, sub, zona, err, bx); document.body.append(d); d.showModal();
  });
}
/* Corregir un pago ya registrado: cuenta, fecha, comprobante, o quitar el pago (solo Dirección / Contabilidad)
   CyPago.corregir({ oc, proveedor, monto, banco, fecha (yyyy-mm-dd), bancos: [..], tieneComp })
   → Promise<{ accion: "cambiar", banco, fecha, archivo|null, motivo } | { accion: "quitar", motivo } | null> */
function corregir(o) {
  return new Promise(res => {
    const d = el("dialog", "border:0;border-radius:14px;padding:22px;max-width:540px;width:calc(100% - 32px);box-shadow:0 20px 50px rgba(0,0,0,.25);font-family:'Source Sans 3',Arial,sans-serif;color:#151515");
    const t = el("h3", "margin:0 0 4px;font:700 19px Archivo,Arial,sans-serif", "✏️ Corregir pago · " + o.oc);
    const sub = el("p", "margin:0 0 14px;color:#5F5F5C;font-size:14px", [o.proveedor, o.monto, "registrado con " + (o.banco || "—")].filter(Boolean).join(" · "));
    const lab = (tx, c) => { const l = el("label", "display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:700;color:#5F5F5C"); l.append(tx, c); return l; };
    const IN = "font:inherit;font-weight:400;font-size:15px;padding:9px 10px;border:1px solid #C9C9C5;border-radius:7px;color:#151515;background:#fff";
    const sel = el("select", IN); (o.bancos || []).forEach(b => { const op = el("option", null, b); op.value = b; if (b === o.banco) op.selected = true; sel.append(op); });
    const fe = el("input", IN); fe.type = "date"; fe.value = o.fecha || ""; fe.max = new Date().toISOString().slice(0, 10);
    const mo = el("input", IN); mo.placeholder = "Ej. se pagó en efectivo, no por Santander";
    const inp = el("input", "font-size:13px"); inp.type = "file"; inp.accept = ACEPTA;
    const g = el("div", "display:grid;grid-template-columns:1fr 1fr;gap:10px");
    g.append(lab("Cuenta con la que se pagó", sel), lab("Fecha real del pago", fe));
    const c3 = lab(o.tieneComp ? "Reemplazar comprobante (opcional, PDF o foto)" : "Subir comprobante (opcional, PDF o foto)", inp); c3.style.gridColumn = "1/-1";
    const c4 = lab("Motivo de la corrección", mo); c4.style.gridColumn = "1/-1"; g.append(c3, c4);
    const nota = el("p", "margin:12px 0 0;font-size:12.5px;color:#5F5F5C", "La corrección queda anotada en la OC (quién, cuándo y qué decía antes). El pago se mueve a la cuenta y semana correctas.");
    const err = el("p", "margin:8px 0 0;color:#A12A1F;font-weight:600"); err.hidden = true;
    const bx = el("div", "display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;margin-top:16px");
    const no = el("button", BTN + "background:#fff;color:#111", "Cancelar"), qu = el("button", BTN + "background:#fff;color:#A12A1F;border-color:#A12A1F", "Quitar el pago"), ok = el("button", BTN + "background:#1F6B3F;border-color:#1F6B3F;color:#fff", "Guardar corrección");
    [no, qu, ok].forEach(b => b.type = "button");
    const fin = v => { d.close(); d.remove(); res(v); };
    no.onclick = () => fin(null);
    let armado = false;
    qu.onclick = () => { if (!armado) { armado = true; qu.textContent = "¿Seguro? La OC regresa a «por pagar»"; return; } fin({ accion: "quitar", motivo: mo.value.trim() }); };
    ok.onclick = () => { err.hidden = true; const f = inp.files[0] || null;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fe.value)) { err.textContent = "Escribe la fecha del pago."; err.hidden = false; return; }
      if (f && ((!esPdf(f) && !esImg(f)) || (esPdf(f) && f.size > MAX))) { err.textContent = "El comprobante tiene que ser PDF o imagen de hasta 5 MB."; err.hidden = false; return; }
      if (sel.value === o.banco && fe.value === o.fecha && !f) { err.textContent = "No cambiaste nada."; err.hidden = false; return; }
      fin({ accion: "cambiar", banco: sel.value, fecha: fe.value, archivo: f, motivo: mo.value.trim() }); };
    d.addEventListener("cancel", e => { e.preventDefault(); fin(null); });
    const der = el("span", "display:flex;gap:8px;flex-wrap:wrap"); der.append(qu, ok); bx.append(no, der);
    d.append(t, sub, g, nota, err, bx); document.body.append(d); d.showModal();
  });
}
async function subir(sb, oc, f) {
  if (!esPdf(f)) { if (!esImg(f)) throw new Error("El comprobante tiene que ser PDF o imagen."); f = await aJpg(f); }
  const ext = esPdf(f) ? "pdf" : "jpg";
  const path = oc.replace(/[^A-Za-z0-9-]/g, "_") + "/pago-" + new Date().toISOString().replace(/[:.]/g, "-") + "." + ext;
  const r = await sb.storage.from("pagos").upload(path, f, { contentType: ext === "pdf" ? "application/pdf" : "image/jpeg", upsert: false });
  if (r.error) throw new Error(/mime|not supported|invalid.*type/i.test(r.error.message || "") ? "Falta correr el SQL 53 en Supabase (comprobantes en imagen)." : /bucket|not found/i.test(r.error.message || "") ? "Falta correr el SQL 16 en Supabase (bucket de pagos)." : r.error.message);
  return { path, nombre: f.name, tipo: f.type || "", tam: f.size };
}
/* Visor en pantalla (sin descargar): PDF página por página, imagen o XML; con botón para descargar si se quiere */
async function ver(b, nombre) {
  const d = el("dialog", "border:0;border-radius:12px;padding:0;width:min(1000px,calc(100% - 16px));height:calc(100vh - 32px);max-height:none;box-shadow:0 20px 50px rgba(0,0,0,.3);font-family:'Source Sans 3',Arial,sans-serif;color:#151515");
  const top = el("div", "display:flex;gap:8px;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid #DDD;background:#F6F6F4;position:sticky;top:0");
  const t = el("b", "font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", "👁 " + (nombre || "Documento"));
  const url = URL.createObjectURL(b);
  const bD = el("a", BTN + "background:#fff;color:#111;display:inline-flex;align-items:center;text-decoration:none;min-height:36px;font-size:14px", "⬇ Descargar"); bD.href = url; bD.download = nombre || "documento";
  /* iPad / iPhone (sobre todo con la app instalada en la pantalla de inicio) no descargan archivos con un enlace normal:
     ahí se abre el menú de compartir de Apple → «Guardar en Archivos», Mail, WhatsApp… */
  bD.addEventListener("click", async e => { const tactil = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (!tactil || !navigator.share) return; const f = new File([b], nombre || "documento.pdf", { type: b.type || "application/pdf" });
    if (navigator.canShare && !navigator.canShare({ files: [f] })) return; e.preventDefault();
    try { await navigator.share({ files: [f], title: nombre || "Documento" }); } catch (err) { if (!/abort|cancel/i.test((err && (err.name + err.message)) || "")) window.open(url, "_blank"); } });
  const bC = el("button", BTN + "background:#111;color:#fff;min-height:36px;font-size:14px", "Cerrar"); bC.type = "button";
  const acc = el("div", "display:flex;gap:6px;flex-shrink:0"); acc.append(bD, bC); top.append(t, acc);
  const body = el("div", "height:calc(100% - 58px);overflow:auto;background:#E9E9E7;padding:12px;text-align:center");
  d.append(top, body); document.body.append(d); d.showModal();
  const cerrar = () => { d.close(); d.remove(); URL.revokeObjectURL(url); }; bC.onclick = cerrar; d.addEventListener("cancel", cerrar);
  const tipo = (b.type || "").toLowerCase(), n = String(nombre || "").toLowerCase();
  try {
    if (/pdf/.test(tipo) || /\.pdf$/.test(n)) {
      if (window.pdfjsLib) { if (window.CY_PDF_WORKER) pdfjsLib.GlobalWorkerOptions.workerSrc = window.CY_PDF_WORKER;
        const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await b.arrayBuffer()) }).promise, w = Math.min(body.clientWidth - 24, 980);
        for (let i = 1; i <= Math.min(pdf.numPages, 30); i++) { const pg = await pdf.getPage(i), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: (w / v0.width) * (window.devicePixelRatio || 1) });
          const c = el("canvas", "display:block;margin:0 auto 12px;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.2);width:" + w + "px;max-width:100%"); c.width = vp.width; c.height = vp.height; body.append(c);
          await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; } }
      else { const f = el("iframe", "width:100%;height:100%;border:0;background:#fff"); f.src = url; body.style.padding = "0"; body.append(f); } }
    else if (/^image\//.test(tipo) || /\.(png|jpe?g|webp|gif)$/.test(n)) { const im = el("img", "max-width:100%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.2)"); im.src = url; body.append(im); }
    else if (/xml|text/.test(tipo) || /\.(xml|txt)$/.test(n)) { const pre = el("pre", "text-align:left;white-space:pre-wrap;word-break:break-all;background:#fff;padding:14px;border-radius:6px;font:12px/1.45 Consolas,monospace", (await b.text()).replace(/></g, ">\n<")); body.append(pre); }
    else body.append(el("p", "padding:30px", "Este tipo de archivo no se puede ver aquí. Usa «Descargar»."));
  } catch (e) { body.append(el("p", "padding:30px;color:#A12A1F", "No se pudo mostrar: " + (e.message || e) + ". Usa «Descargar».")); }
}
async function abrir(sb, m) { await ver(await blob(sb, m), m.nombre || "Comprobante de pago.pdf"); }
async function blob(sb, m) { const r = await sb.storage.from("pagos").download(m.path); if (r.error) throw new Error(r.error.message); return r.data; }
window.CyPago = { dialogo, subir, abrir, blob, ver, corregir };
})();
