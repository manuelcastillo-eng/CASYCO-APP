/* CASYCO · Menú agrupado de Compras (mismo en el filtro y en Requisiciones/Órdenes).
   CyMenu.html(actual, rol, badges) → HTML de los botones para <nav class="cy-tabs">.
   Los desplegables abren con clic; las opciones son ligas (index.html#… u ordenes.html#…). */
(function () {
"use strict";
const aqui = /ordenes\.html/.test(location.pathname) ? "ordenes" : "index";
const url = (pag, hash) => (pag === aqui ? "" : pag + ".html") + "#" + hash;
const GRUPOS = rol => [
  { id: "req", t: "Requisiciones y órdenes", items: [
    ["req", "ordenes", "📥", "Requisiciones", "Lo que suben los residentes", "req"],
    ["cmp", "ordenes", "⚖️", "Comparativos de precios", "Hasta 3 proveedores por requisición"],
    ["lista", "ordenes", "🧾", "Órdenes de compra", "P · SE · OC-obra · VEH"],
    ["mat", "ordenes", "📦", "Materialización", "Expediente completo: cotización, OC, pago y factura"],
    ["rep", "ordenes", "📊", "Reportes por proveedor y producto", "Compras del periodo"],
    ["cal", "ordenes", "📅", "Calendario de compras", "Entregas y lo que se está rezagando", "cal"],
    ["tiempos", "tiempos", "⏱️", "Tiempos de entrega", "Cuánto tarda cada proveedor y material en llegar a obra"]].concat((window.CASYCO_CFG || {}).capturaManual ? [["captura", "index", "✍️", "Captura manual (Odoo)", "Solo mientras se usa Odoo"]] : []) },
  { id: "filtro", t: "Filtro de autorización", go: ["filtro", "index"], badge: "filtro" },
  rol === "compras" ? null : { id: "fin", t: "Finanzas", items: [
    ["finanzas", "index", "📈", "Estado financiero", "Por obra y división"],
    ["semana", "index", "🗓️", "Resumen semanal", "Comprado y pagado en la semana"],
    ["depositos", "index", "💰", "Depósitos y saldos", "Lo que depositó cada cliente"]] },
  rol === "compras" ? null : { id: "cue", t: "Cuentas", items: [
    ["santander", "index", "🏦", "Cuenta Santander", "Pagos y saldo de la cuenta"],
    ["personal", "index", "👤", "Cuentas personales", "Manuel (Actinver, BBVA, Banorte) y Jesús · por devolver"],
    ["banorte", "index", "🏦", "Cuenta Banorte", "Pagos de Dulce"]] },
  { id: "cat", t: "Catálogos", go: ["catalogos", "index"] }].filter(Boolean);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nb = n => n ? ' <span class="n">' + esc(n) + "</span>" : "";
function html(actual, rol, badges) {
  badges = badges || {};
  return GRUPOS(rol).map(g => {
    if (g.go) return '<a href="' + url(g.go[1], g.go[0]) + '" data-cy-go="' + g.go[0] + '" aria-selected="' + (actual === g.go[0]) + '">' + esc(g.t) + nb(badges[g.badge]) + "</a>";
    const on = g.items.some(i => i[0] === actual), bad = g.items.reduce((a, i) => a + (Number(badges[i[5]]) || 0), 0);
    return '<span class="cy-dd" data-cy-dd="' + g.id + '"><button type="button" aria-haspopup="true" aria-expanded="false" aria-selected="' + on + '">' + esc(on ? g.items.find(i => i[0] === actual)[3] : g.t) + nb(bad) + ' <i class="cy-car">▾</i></button>' +
      '<span class="cy-menu" role="menu">' + g.items.map(i => '<a role="menuitem" href="' + url(i[1], i[0]) + '" data-cy-go="' + i[0] + '"' + (i[0] === actual ? ' class="on"' : "") + '><i>' + i[2] + "</i><span>" + esc(i[3]) + nb(badges[i[5]]) + "<small>" + esc(i[4]) + "</small></span></a>").join("") + "</span></span>";
  }).join("");
}
/* abrir/cerrar desplegables (delegado: sirve aunque el menú se vuelva a pintar) */
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-cy-dd] > button"), abiertos = document.querySelectorAll(".cy-dd.open");
  abiertos.forEach(d => { if (!b || d !== b.parentNode) { d.classList.remove("open"); d.firstChild.setAttribute("aria-expanded", "false"); } });
  if (b) { const d = b.parentNode, ab = !d.classList.contains("open"); d.classList.toggle("open", ab); b.setAttribute("aria-expanded", String(ab)); }
  const a = e.target.closest && e.target.closest("[data-cy-go]"); if (a) document.querySelectorAll(".cy-dd.open").forEach(d => d.classList.remove("open"));
});
document.addEventListener("keydown", e => { if (e.key === "Escape") document.querySelectorAll(".cy-dd.open").forEach(d => d.classList.remove("open")); });
window.CyMenu = { html };
})();
