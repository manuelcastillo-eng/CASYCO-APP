/* CASYCO · Pantalla de inicio con globos («¿Qué quieres hacer?») para los módulos 2 a 5.
   Se carga después de config.js:  <script src="../globos.js" charset="utf-8" defer></script>
   - Arma un globo por cada pestaña que el usuario sí puede ver (respeta los permisos de cada módulo).
   - Al tocar un globo abre esa pestaña; el título del módulo regresa a los globos (también el botón «atrás»).
   - Si el usuario solo tiene una pestaña (por ejemplo un residente), entra directo sin globos.
   - Cada sección tiene su dirección (#asistencia, #combustible…) para guardarla en favoritos. */
(function () {
"use strict";
const P = location.pathname;
const MOD = /\/rh\//.test(P) ? "rh" : /\/estimaciones\//.test(P) ? "est" : /\/vehiculos\//.test(P) ? "veh" : /\/centro\//.test(P) ? "cc" : "";
if (!MOD) return;
/* clave de pestaña → [ícono, título, descripción, contador: [etiqueta, rojo?]] */
const T = {
  rh: {
    ingreso: ["👷", "Registro general", "Personal, altas, bajas y expediente de cada trabajador", ["activos"]],
    asistencia: ["📋", "Lista de asistencia", "Asistencia semanal por obra: faltas, retardos y horas extra"],
    caja: ["💵", "Caja chica", "Gastos de obra y su comprobación", ["pendientes esta semana", 1]],
    incidencias: ["🗂️", "Expediente de colaboradores", "Plantilla, expedientes, faltas, permisos y vacaciones", ["incidencias del mes"]],
    nomina: ["🧮", "Nómina semanal", "Colaboradores de obra · cálculo de la semana"],
    gf: ["🏢", "Gastos fijos", "Pagos que se repiten cada mes"],
    pagos: ["💳", "Pagos", "De la semana (obra) o de la quincena (administración)"],
    quincena: ["🗓️", "Nómina quincenal", "Administración, residentes y directores · 15 y fin de mes"],
    proy: ["📈", "Proyección de nómina", "Cuánto hay que asegurar los próximos meses"],
    config: ["⚙️", "Configuración", "Horarios, reglas y catálogos de RH"] },
  est: {
    firmar: ["📤", "Cargar estimación", "Subir el PDF de la estimación o hacer un registro manual"],
    registro: ["📑", "Registro", "Revisar, firmar y validar pagos de estimaciones", ["en registro"]],
    edo: ["📊", "Estado de cuenta", "Cobrado y por cobrar por obra y por cliente"],
    cat: ["🏗️", "Obras", "Datos de cada obra, contrato y expediente"],
    rep: ["📸", "Reportes por obra", "Reporte fotográfico semanal y resumen mensual"] },
  veh: {
    resumen: ["🚗", "Resumen", "Cómo está la flotilla hoy"],
    vehiculos: ["🚙", "Vehículos", "Ficha, documentos, servicios y bitácora"],
    calendario: ["📅", "Calendario", "Verificaciones, seguros, servicios e incidencias del mes"],
    incidencias: ["⚠️", "Incidencias", "Choques, ponchaduras y fallas: reporte, fotos y lo que costó", ["abiertas", 1]],
    combustible: ["⛽", "Combustible", "Tarjetas Sí Vale, reparto a obras y resumen de combustible"],
    tag: ["🏷️", "TAG", "Saldo de cada TAG, recargas, reasignar y control de TAG"],
    solicitudes: ["🛒", "Solicitudes a Compras", "Servicios y refacciones que se piden a Compras", ["abiertas", 1]],
    reportes: ["🖨️", "Reportes", "Reportes para imprimir o guardar en PDF"] },
  cc: {
    todas: ["🏗️", "Todas las obras", "Resultado de cada obra: ingresos, costo y utilidad"],
    obra: ["📊", "Estado de la obra", "Detalle de una obra por partida y por mes"],
    ind: ["📐", "Indirectos", "¿Nos alcanza el indirecto de campo y de oficina central?"],
    socios: ["🤝", "Socios y reglas", "Utilidad apartada y reparto entre socios (solo Dirección)"] } }[MOD];
const PREG = { rh: "Recursos Humanos", est: "Administración de obra", veh: "Vehículos", cc: "Centro de costos" }[MOD];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const clave = b => b.dataset.t || b.dataset.s || String(b.id || "").replace(/^tab-/, "");
const H = document.documentElement;
const hashIni = location.hash.slice(1);
if (!hashIni || hashIni === "inicio") H.classList.add("cy-en-globos");   // evita que se vea la pestaña un instante

const st = document.createElement("style");
st.textContent = [
  "html.cy-en-globos main,html.cy-en-globos .cy-top .cy-tabs:not(.g-mide){display:none!important}",
  ".cy-globos{display:none;margin:6px 0 48px}html.cy-en-globos .cy-globos{display:block}",
  ".cy-globos .g-t{font:700 15px Archivo,sans-serif;color:#5F5F5C;margin:0 0 12px}",
  ".cy-globos .g-l{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:18px}",
  ".cy-globos .tile{background:#fff;border:1px solid #D6D6D3;border-radius:18px;padding:22px 20px;display:flex;flex-direction:column;gap:8px;position:relative;min-height:172px;box-shadow:0 2px 8px rgba(0,0,0,.04);text-decoration:none;color:#151515;transition:transform .12s,box-shadow .12s;cursor:pointer;font:inherit;text-align:left}",
  ".cy-globos .tile:hover,.cy-globos .tile:focus-visible{transform:translateY(-2px);box-shadow:0 10px 24px rgba(0,0,0,.10);border-color:#B5B5B1;outline:none}",
  ".cy-globos .ic{width:58px;height:58px;border-radius:50%;background:#111;display:grid;place-items:center;font-size:26px}",
  ".cy-globos h2{font:700 18px Archivo,sans-serif;margin:4px 0 0}.cy-globos p{margin:0;color:#5F5F5C;font-size:13px}",
  ".cy-globos .bd{position:absolute;top:16px;right:16px;background:#C4281C;color:#fff;border-radius:14px;padding:2px 10px;font-weight:700;font-size:13px}",
  ".cy-globos .sub{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto}.cy-globos .sub span{background:#F3F3F2;border-radius:12px;padding:2px 9px;font-size:12px;font-weight:600}.cy-globos .sub span.r{background:#F6DFDC;color:#A12A1F}",
  ".cy-top h1.g-h{cursor:pointer}.cy-top h1.g-h:hover{text-decoration:underline}html.cy-en-globos .cy-top .g-volver{display:none!important}",
  "@media print{.cy-globos{display:none!important}}"].join("");
document.head.append(st);

let nav, caja, volver, tabs = [], listo = false;
/* pestañas que el módulo deja ver a este usuario (se mide sin el «ocultar» de los globos) */
function visibles() {
  if (!nav) return [];
  nav.classList.add("g-mide");
  const cs = getComputedStyle(nav), R = cs.display === "none" ? [] : tabs.filter(b => !b.hidden && getComputedStyle(b).display !== "none");
  nav.classList.remove("g-mide"); return R;
}
const pendiente = () => { if (!nav) return false; nav.classList.add("g-mide"); const v = getComputedStyle(nav).visibility === "hidden"; nav.classList.remove("g-mide"); return v; };
const numero = b => { const s = b.querySelector(".n,.count,span"); const m = s && String(s.textContent).match(/\d+/); return m ? Number(m[0]) : 0; };
function pinta() {
  const V = visibles();
  caja.innerHTML = '<p class="g-t">¿Qué quieres hacer?</p><div class="g-l">' + V.map(b => {
    const k = clave(b), d = T[k] || ["📁", b.firstChild ? b.firstChild.textContent.trim() : k, ""], n = numero(b), c = d[3];
    const chip = c && n ? '<span class="sub"><span class="' + (c[1] ? "r" : "") + '">' + n + " " + esc(c[0]) + "</span></span>" : "";
    return '<button type="button" class="tile" data-g="' + esc(k) + '"><span class="ic">' + d[0] + "</span><h2>" + esc(d[1]) + "</h2><p>" + esc(d[2]) + "</p>" + chip + (c && c[1] && n ? '<span class="bd">' + n + "</span>" : "") + "</button>";
  }).join("") + "</div>";
}
function abrir(k, empuja) {
  const b = tabs.find(x => clave(x) === k); if (!b) return false;
  H.classList.remove("cy-en-globos"); b.click();
  if (empuja) history.pushState(null, "", "#" + k);
  window.scrollTo(0, 0); return true;
}
function globos(empuja) {
  if (visibles().length < 2) { H.classList.remove("cy-en-globos"); if (volver) volver.style.display = "none"; return; }
  if (volver) volver.style.display = "";
  pinta(); H.classList.add("cy-en-globos");
  if (empuja) history.pushState(null, "", location.pathname + location.search + "#inicio");
  window.scrollTo(0, 0);
}
function arrancar() {
  const top = document.querySelector(".cy-top"); nav = top && top.querySelector(".cy-tabs");
  if (!nav) { H.classList.remove("cy-en-globos"); return; }
  tabs = Array.from(nav.querySelectorAll("button"));
  caja = document.createElement("section"); caja.className = "cy-globos"; caja.setAttribute("aria-label", "Secciones de " + PREG);
  top.after(caja);   // dentro del mismo contenedor que el encabezado: queda alineado con él
  caja.addEventListener("click", e => { const t = e.target.closest("[data-g]"); if (t) abrir(t.dataset.g, true); });
  const h1 = top.querySelector("h1"); if (h1) { h1.classList.add("g-h"); h1.title = "Ver todas las secciones"; h1.addEventListener("click", () => globos(true)); }
  /* botón para regresar a los globos (debajo del título) */
  volver = document.createElement("a"); volver.className = "cy-cal g-volver"; volver.href = "#inicio"; volver.textContent = "◀ Volver al menú"; volver.style.display = "none";
  volver.addEventListener("click", e => { e.preventDefault(); globos(true); });
  const sub = top.querySelector(".cy-sub"); if (sub) sub.after(volver); else if (h1) h1.after(volver);
  /* el módulo revela pestañas según el rol: esperar a que se acomoden */
  let ult = -1, igual = 0, vueltas = 0;
  const t = setInterval(() => {
    const n = visibles().length; igual = n === ult ? igual + 1 : 0; ult = n; vueltas++;
    if ((igual >= 3 && !pendiente()) || vueltas > 60) { clearInterval(t); listo = true; if (volver) volver.style.display = visibles().length >= 2 ? "" : "none";
      if (hashIni && hashIni !== "inicio" && abrir(hashIni, false)) return;
      globos(false); }
  }, 150);
  new MutationObserver(() => { if (listo && H.classList.contains("cy-en-globos")) pinta(); }).observe(nav, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
  window.addEventListener("popstate", () => { const k = location.hash.slice(1); if (!k || k === "inicio") globos(false); else abrir(k, false); });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", arrancar); else arrancar();
})();
