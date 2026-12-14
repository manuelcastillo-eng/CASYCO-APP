/* CASYCO · configuración compartida (portal, Compras y RH).
   Copia aquí los mismos datos que usa el tablero de Compras:
   Supabase → Project Settings → API → Project URL y anon public key. */
window.CASYCO_CFG = {
  supabaseUrl: "https://uwagkfbsvgrbqfkaovji.supabase.co",
  supabaseAnonKey: "sb_publishable_v1TC4aU1WXAKSFuN-QMY0w_oJn1VEuk",
  capturaManual: false,
  cajaFoto: false,        /* true = en Caja chica aparece «📷 Foto del ticket» (la foto se guarda como comprobante y sale en el reporte) */
  alpha: true,  /* true = botón «🤖 Alpha» (asistente de la app) en todos los módulos; requiere SQL 27, la función alpha y ANTHROPIC_API_KEY */
  leerCotizacion: true,  /* true = en Compras aparece «📄 Leer cotización del proveedor» (IA; requiere la función leer-cotizacion y ANTHROPIC_API_KEY en Supabase) */
  cajaLeerTicket: false,  /* true = además la app LEE el ticket con IA (requiere SQL 21, la función leer-ticket y la clave en Supabase) */   /* true = mostrar en Compras la pestaña «Captura manual (Odoo)» mientras se sigan haciendo OCs en Odoo */
  modulos: {
    compras: { nombre: "Compras", desc: "Órdenes de compra, autorizaciones, pagos y saldos por obra", url: "compras/inicio.html" },
    rh:      { nombre: "Recursos Humanos",  desc: "Asistencia, caja chica, nómina, gastos fijos y pagos de la semana", url: "rh/" },
    estimaciones: { nombre: "Administración de obra", desc: "Ficha de cada obra, estimaciones, cobranza, estado de cuenta y expediente con RH y Compras", url: "estimaciones/" },
    vehiculos:    { nombre: "Vehículos", desc: "Flotilla, bitácora, recordatorios, combustible y TAG por persona y obra", url: "vehiculos/" },
    centro:       { nombre: "Centro de costos", desc: "Estado financiero de cada obra: contrato, cobrado, costos directos e indirectos, utilidad y reparto a socios", url: "centro/" }
  }
};

/* Ícono de cada módulo (portal y encabezados). casycoIcono("rh", 28) → <svg> */
window.CASYCO_ICONOS = {
  compras: '<path d="M2.5 4h2.6l2.3 10.6a1.5 1.5 0 0 0 1.5 1.2h8.7a1.5 1.5 0 0 0 1.5-1.1L21 7.5H6"/><circle cx="9.5" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/><path d="M11 10.5l1.8 1.8 3.4-3.6"/>',
  rh: '<circle cx="9" cy="7.5" r="3.2"/><path d="M2.8 20c.4-3.4 3-5.8 6.2-5.8s5.8 2.4 6.2 5.8"/><circle cx="17.2" cy="8.6" r="2.5"/><path d="M16.2 13.9c2.8.1 4.8 2.4 5 5.6"/>',
  estimaciones: '<path d="M3 18.5h18v2H3z"/><path d="M4.5 18.5a7.5 7.5 0 0 1 15 0"/><path d="M10 11.2V7.5h4v3.7"/><path d="M8 13.5v5M16 13.5v5"/>',
  centro: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/><path d="M3 7l5-3 5 4 7-5"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M7.5 14h2M11 14h2M14.5 14h2M7.5 17.5h2M11 17.5h2"/>',
  pastel: '<path d="M4 21h16M5 21v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6"/><path d="M5 16.5c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0"/><path d="M12 13V9.8"/><path d="M12 9.8c-.9 0-1.5-.7-1.5-1.5 0-.9 1.5-2.8 1.5-2.8s1.5 1.9 1.5 2.8c0 .8-.6 1.5-1.5 1.5z"/>',
  vehiculos: '<path d="M2.5 16.5v-9h11v9"/><path d="M13.5 10h4.2l3.3 3.6v2.9h-1.8"/><path d="M2.5 16.5h2.3M9.2 16.5h6.6"/><circle cx="7" cy="17" r="2.1"/><circle cx="17.6" cy="17" r="2.1"/><path d="M5 10.5h6"/>'
};
window.casycoIcono = function (m, px, color) {
  var p = (window.CASYCO_ICONOS || {})[m]; if (!p) return "";
  return '<svg viewBox="0 0 24 24" width="' + (px || 24) + '" height="' + (px || 24) + '" fill="none" stroke="' + (color || "currentColor") + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
};
/* Cualquier <span data-ico="rh"></span> se llena con su ícono */
(function () {
  var pon = function () { var l = document.querySelectorAll("[data-ico]"); for (var i = 0; i < l.length; i++) if (!l[i].firstChild) l[i].innerHTML = window.casycoIcono(l[i].getAttribute("data-ico"), +(l[i].getAttribute("data-px") || 24)); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pon); else pon();
  window.casycoIconosPintar = pon;
})();

/* Vista previa de impresión: los botones «Imprimir / PDF» muestran primero el documento en pantalla (fondo blanco, como sale
   impreso) con una barra para imprimir o guardar PDF. Funciona igual en la app y en la demo, aunque el navegador bloquee print(). */
(function () {
  if (window.__cyPrev) return; window.__cyPrev = true;
  var real = window.print ? window.print.bind(window) : function () {}, abierta = null;
  var hoja = "8.5in";
  function reglasImpresion() {
    var out = []; hoja = "8.5in";
    var walk = function (rules, enPrint) {
      for (var i = 0; i < rules.length; i++) { var r = rules[i];
        if (r.type === 4) { var mt = (r.media && r.media.mediaText) || ""; var p = /print/.test(mt), s = /screen/.test(mt) && !p; if (!s) walk(r.cssRules, enPrint || p); }
        else if (r.type === 6) { if (/size/.test(r.cssText)) hoja = /landscape/.test(r.cssText) ? "11in" : "8.5in"; }
        else if (enPrint && r.cssText.indexOf("cy-prev") < 0) out.push(r.cssText); }
    };
    for (var i = 0; i < document.styleSheets.length; i++) { var sh = document.styleSheets[i], rs; try { rs = sh.cssRules; } catch (e) { continue; } if (!rs) continue;
      var m = sh.media && sh.media.mediaText; walk(rs, !!(m && /print/.test(m))); }
    out.push("html.cy-prev{background:#8E8E8A!important}html.cy-prev body{max-width:" + hoja + "!important;margin:0 auto!important;padding:70px 12mm 14mm!important;box-sizing:border-box;min-height:100vh;box-shadow:0 0 18px rgba(0,0,0,.35)}");
    return out.join("\n");
  }
  function cerrar() {
    if (!abierta) return; var a = abierta; abierta = null;
    a.obs.disconnect(); a.st.remove(); a.bar.remove(); document.documentElement.classList.remove("cy-prev");
    document.body.className = a.ultima; window.removeEventListener("keydown", a.esc, true);
    window.scrollTo(0, a.y); try { window.dispatchEvent(new Event("afterprint")); } catch (e) {}
  }
  window.casycoCerrarVista = cerrar;
  window.print = function () {
    if (abierta) { try { real(); } catch (e) {} return; }
    var st = document.createElement("style"); st.id = "cy-prev-css"; st.textContent = reglasImpresion(); document.head.appendChild(st);
    var bar = document.createElement("div"); bar.className = "cy-prev-bar";
    bar.innerHTML = '<span>Vista de impresión <small>· así sale en papel (carta). Si no se abre el diálogo, usa Ctrl+P / ⌘P.</small></span><span style="display:flex;gap:8px"><button type="button" class="p">Imprimir / guardar PDF</button><button type="button" class="x">Cerrar</button></span>';
    document.body.appendChild(bar);
    var cls = document.body.className, a = { st: st, bar: bar, ultima: cls, y: window.scrollY };
    /* algunas pantallas quitan su clase de impresión al instante: aquí se mantiene mientras se ve la vista */
    a.obs = new MutationObserver(function () { if (document.body.className !== cls) { a.ultima = document.body.className; a.obs.disconnect(); document.body.className = cls; a.obs.observe(document.body, { attributes: true, attributeFilter: ["class"] }); } });
    a.obs.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    a.esc = function (e) { if (e.key === "Escape") { e.preventDefault(); cerrar(); } }; window.addEventListener("keydown", a.esc, true);
    abierta = a; document.documentElement.classList.add("cy-prev"); window.scrollTo(0, 0);
    bar.querySelector(".p").onclick = function () { try { real(); } catch (e) {} };
    bar.querySelector(".x").onclick = cerrar;
  };
  /* la hoja común de estilos (encabezado, semáforo, vista previa) */
  try { var base = (document.currentScript && document.currentScript.src || "").replace(/config\.js(\?.*)?$/, "");
    if (base && !document.querySelector('link[data-cy-css]')) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = base + "casyco.css"; l.setAttribute("data-cy-css", ""); document.head.appendChild(l); } } catch (e) {}
})();

/* Diseño azul: es el diseño de la app para todos (decisión de Manuel, 10-dic-2026). Ya no hay botón para regresar al clásico.
   Solo cambia la pantalla; lo impreso y los reportes de DIC se quedan igual (formato formal en blanco). */
(function () {
  try { localStorage.removeItem("casyco-tema"); } catch (e) {}
  try { var base = (document.currentScript && document.currentScript.src || "").replace(/config\.js(\?.*)?$/, "");
    document.documentElement.setAttribute("data-tema", "azul");
    if (base && !document.querySelector("link[data-cy-tema]")) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = base + "tema-azul.css"; l.setAttribute("data-cy-tema", ""); document.head.appendChild(l); }
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", "#24476B"); } catch (e) {}
})();

/* Ventana para pedir un texto o confirmar (funciona igual en la app y en la demo, donde el navegador bloquea prompt/confirm).
   casycoPedir("¿Qué corregir?", "valor") → Promise<string|null>;  casycoConfirmar("¿Seguro?") → Promise<boolean> */
(function () {
  function abrir(titulo, conTexto, valor, okTxt) {
    return new Promise(function (res) {
      var d = document.createElement("dialog"); d.setAttribute("style", "border:0;border-radius:14px;padding:22px;max-width:480px;width:calc(100% - 32px);box-shadow:0 20px 50px rgba(0,0,0,.25);font-family:'Source Sans 3',Arial,sans-serif");
      var h = document.createElement("p"); h.textContent = titulo; h.setAttribute("style", "margin:0 0 12px;font-size:16px;font-weight:600;color:#151515;white-space:pre-line");
      var t = document.createElement("textarea"); t.value = valor || ""; t.rows = 3; t.setAttribute("style", "width:100%;box-sizing:border-box;font:inherit;padding:10px;border:1px solid #8A8A86;border-radius:8px");
      var bx = document.createElement("div"); bx.setAttribute("style", "display:flex;gap:8px;justify-content:flex-end;margin-top:14px");
      var ok = document.createElement("button"), no = document.createElement("button"); ok.type = no.type = "button"; ok.textContent = okTxt || "Aceptar"; no.textContent = "Cancelar";
      ok.setAttribute("style", "min-height:40px;padding:0 16px;border-radius:7px;border:1px solid #111;background:#111;color:#fff;font:inherit;font-weight:700;cursor:pointer");
      no.setAttribute("style", "min-height:40px;padding:0 16px;border-radius:7px;border:1px solid #111;background:#fff;color:#111;font:inherit;font-weight:700;cursor:pointer");
      var fin = function (v) { d.close(); d.remove(); res(v); };
      ok.onclick = function () { fin(conTexto ? t.value.trim() : true); }; no.onclick = function () { fin(conTexto ? null : false); };
      d.addEventListener("cancel", function (e) { e.preventDefault(); fin(conTexto ? null : false); });
      bx.append(no, ok); d.append(h); if (conTexto) d.append(t); d.append(bx); document.body.appendChild(d); d.showModal(); (conTexto ? t : ok).focus();
    });
  }
  window.casycoPedir = function (titulo, valor, okTxt) { return abrir(titulo, true, valor, okTxt); };
  window.casycoConfirmar = function (titulo, okTxt) { return abrir(titulo, false, "", okTxt); };
})();
