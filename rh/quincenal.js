/* CASYCO · RH · Nómina quincenal (administración, residentes y directores) y proyección de nómina.
   Se carga antes del script principal de rh/index.html, que llama RHQ_setup(api) con sus utilidades.

   Datos (rh_docs):
   - empleados.tipoNomina = "quincenal"  → la persona va en esta nómina (sin sueldo en «empleados»).
   - nominaQ/<empId>  { sueldoQ, fiscalQ, bonoQ, cargos:[…], hist:[…] }   ← solo RH / Dirección lo leen.
       cargos: { t:"obra", ob, monto }  · residentes y supervisión → costo indirecto de esa obra
               { t:"admon", monto, div:{hotel:50,industrial:50}, obras:{hotel:[{ob,pct}],industrial:[{ob,pct}]} }
                 · gabinete → oficina central; cada división se reparte entre obras (lo que no se reparte queda en oficina central)
   - quincenas/<qid>  { ajustes:{ empId:{bono,prestamo,descuento,nota} } }   (qid = 2026-11-1 · 2026-11-2)
   - autorizacionQuincenas/<qid>  { autorizado, por, en, ini, fin, pago, pct, totales, lineas, cargos }
       cargos: { tipo:"quincenal"|"quincenal_admin", ob, div, monto, detalle } → Centro de costos (SQL 18 · flujo_obras)
   Cálculo (igual que el Excel de control interno): diario = sueldo ÷ 15 · hora = diario ÷ 8 · hora extra = hora × 2.
   Total = (15 − faltas − días fuera) × diario + horas extra − retardos − salidas anticipadas + bono + préstamo − descuento.
   Santander = la parte fiscal (máximo lo que gana); el resto se paga por estrategia + comisión. */
(function () {
"use strict";
window.RHQ_setup = function (A) {
  const { cuadGroups, openCuad, cuadOf, QGRP_SUG, st, el, $, money, num, iso, parse, addDays, mondayOf, pad, fmtD, fullName, sortName, norm, esc, obraName, obraOf, obraDiv, divLbl, DIVS,
    retardo, salidaAnt, toast, writeErr, pctCom, r2, GEN, SAT, NDIAS, MESES, esQ, repShell, tblHTML, secHTML, openReport, fechaHora, secc } = A;
  const MESL = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  st.nq = st.nq || {}; st.qAut = {}; st.qDocs = {}; st.q = { id: qidOf(iso(new Date())), weeks: {}, unsubs: [] };
  let iniciado = false;

  /* ---------- quincenas ---------- */
  function qidOf(f) { const [y, m, d] = f.split("-").map(Number); return y + "-" + pad(m) + "-" + (d <= 15 ? 1 : 2); }
  function qRange(id) { const [y, m, h] = id.split("-").map(Number); const last = new Date(y, m, 0).getDate();
    const ini = y + "-" + pad(m) + "-" + (h === 1 ? "01" : "16"), fin = y + "-" + pad(m) + "-" + (h === 1 ? "15" : pad(last)); return { ini, fin, pago: fin, y, m, h }; }
  function qLbl(id) { const r = qRange(id); return (r.h === 1 ? "1ª" : "2ª") + " quincena de " + MESL[r.m - 1] + " " + r.y + " · " + Number(r.ini.slice(8)) + " al " + Number(r.fin.slice(8)) + " " + MESES[r.m - 1]; }
  function qMove(id, k) { const r = qRange(id); let y = r.y, m = r.m, h = r.h + k; while (h > 2) { h -= 2; m++; } while (h < 1) { h += 2; m--; } while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return y + "-" + pad(m) + "-" + h; }
  const diasEntre = (a, b) => Math.round((parse(b) - parse(a)) / 864e5) + 1;
  /* viáticos de la persona en la quincena: única (quincena en que se registró), semanal (× lunes de la quincena), quincenal (1) y mensual (1ª quincena) */
  function viaQ(e, r, id) { const mon0 = iso(mondayOf(parse(r.ini))); let t = 0; const L = [];
    (st.movs || []).forEach(m => { if (m.tipo !== "viaticos" || m.empId !== e.id || !(Number(m.monto) > 0)) return; const f = m.frecuencia || "unica";
      if (m.semana > r.fin || (m.hasta && m.hasta < mon0)) return; let n = 0;
      if (f === "unica") n = qidOf(String(m.en || m.semana).slice(0, 10) < m.semana ? m.semana : String(m.en || m.semana).slice(0, 10)) === id ? 1 : 0;
      else if (f === "semanal") { for (let d = parse(r.ini); iso(d) <= r.fin; d = addDays(d, 1)) { const fd = iso(d); if (d.getDay() === 1 && fd >= m.semana && (!m.hasta || fd <= iso(addDays(parse(m.hasta), 6)))) n++; } }
      else if (f === "quincenal") n = 1; else if (f === "mensual") n = r.h === 1 ? 1 : 0;
      if (n) { t += n * Number(m.monto); L.push(m); } });
    return { via: r2(t), vias: L }; }
  const pctN = v => Math.max(0, Number(v) || 0);

  /* día laborable según el horario de la obra (domingo nunca; sábado si la obra lo labora) */
  function laborable(ob, d) { const w = d.getDay(); if (w === 0) return false; if (w === 6) return A.horOf(ob).sabado !== false; return true; }

  /* ---------- lista de asistencia quincenal (la llena el residente o encargado; de aquí sale la nómina) ---------- */
  st.aq = { id: qidOf(iso(new Date())), key: "", weeks: {}, unsubs: [] };
  /* una sola lista con todo el personal quincenal: las marcas viven en la semana de la obra donde cada quien pasa lista */
  /* el residente solo ve al personal quincenal de SUS obras (normalmente solo él; en GP42 hay varios) */
  /* residentes: solo el personal quincenal que pasa lista en SU obra (no el de General CASYCO aunque tenga asignada su obra) */
  const deMisObras = e => st.isAdmin || (Array.isArray(st.misObras) && !!e.obraId && e.obraId !== GEN && st.misObras.includes(e.obraId));
  const listaQ = r => st.emps.filter(e => esQ(e) && deMisObras(e) && (!e.fechaIngreso || e.fechaIngreso <= r.fin) && (e.estado !== "baja" || (e.fechaBaja && e.fechaBaja >= r.ini)));
  function subAQ(obras, key) {
    st.aq.unsubs.forEach(u => { try { u(); } catch (e) {} }); st.aq.unsubs = []; st.aq.weeks = {}; st.aq.key = key;
    if (!st.db) return;
    const r = qRange(st.aq.id), mons = new Set(); for (let d = parse(r.ini); iso(d) <= r.fin; d = addDays(d, 1)) mons.add(iso(mondayOf(d)));
    obras.forEach(ob => mons.forEach(wk => { const id = ob + "__" + wk; st.aq.unsubs.push(st.db.collection("semanas").doc(id).onSnapshot(x => { st.aq.weeks[id] = x.exists ? (x.data() || {}) : {}; renderAsisQ(); }, () => {})); }));
  }
  const CODE = { A: "A", R: "R", V: "V" };
  /* resumen del reparto de una persona: % por división y % por obra sobre su sueldo */
  function resumenReparto(P) {
    const C = (P && P.cargos) || []; if (!C.length) return null; const S = sumaCargos(C) || 1, dv = { hotel: 0, industrial: 0 }, ob = {}; let ofi = 0;
    C.forEach(c => { const p = (Number(c.monto) || 0) / S * 100;
      if (c.t === "obra") { const d = obraDiv(c.ob) || "hotel"; dv[d] = (dv[d] || 0) + p; ob[c.ob] = (ob[c.ob] || 0) + p; return; }
      const D = c.div || {}, sd = pctN(D.hotel) + pctN(D.industrial) || 100;
      ["hotel", "industrial"].forEach(k => { const pd = p * pctN(D[k]) / sd; if (!pd) return; dv[k] += pd; const L = ((c.obras || {})[k] || []).filter(x => x.ob && pctN(x.pct) > 0); let u = 0;
        L.forEach(x => { const v = pd * Math.min(100, pctN(x.pct)) / 100; u += v; ob[x.ob] = (ob[x.ob] || 0) + v; }); ofi += pd - u; }); });
    const pc = v => num(v, Math.abs(v - Math.round(v)) > 0.05 ? 1 : 0) + " %";
    return { div: ["hotel", "industrial"].filter(k => dv[k] > 0.05).map(k => DIVS[k] + " " + pc(dv[k])),
      obras: Object.keys(ob).sort((a, b) => ob[b] - ob[a]).map(k => obraName(k) + " " + pc(ob[k])).concat(ofi > 0.05 ? ["Oficina central " + pc(ofi)] : []) };
  }
  function renderAsisQ() {
    const root = $("#aq-root"); if (!root) return;
    const r = qRange(st.aq.id), dias = []; for (let d = parse(r.ini); iso(d) <= r.fin; d = addDays(d, 1)) dias.push(d);
    const todos = listaQ(r), obras = [...new Set(todos.map(e => e.obraId).filter(Boolean))].sort(), key = st.aq.id + "|" + obras.join(",");
    if (st.aq.key !== key) subAQ(obras, key);
    root.innerHTML = "";
    root.append(el("div", { class: "bar" }, el("div", { class: "f" }, el("label", { text: "Quincena" }), el("div", { class: "week-nav" },
      el("button", { class: "btn ghost small", type: "button", "aria-label": "Quincena anterior", text: "◀", onclick: () => { st.aq.id = qMove(st.aq.id, -1); renderAsisQ(); } }),
      el("span", { class: "week-lbl", text: qLbl(st.aq.id) }),
      el("button", { class: "btn ghost small", type: "button", "aria-label": "Quincena siguiente", text: "▶", onclick: () => { st.aq.id = qMove(st.aq.id, 1); renderAsisQ(); } }),
      el("button", { class: "btn ghost small", type: "button", text: "Actual", onclick: () => { st.aq.id = qidOf(iso(new Date())); renderAsisQ(); } }))),
      el("p", { class: "hint", style: "margin:0;align-self:center;max-width:560px", text: (st.isAdmin ? "Todo el personal de nómina quincenal en una sola lista (gabinete, residentes y supervisión)." : "Tu lista quincenal: solo el personal quincenal de tu obra.") + " Toca un día para marcar A, F, R, salida anticipada u horas extra; las faltas, bajas automáticas y vacaciones aplican igual. Las columnas División y Obras dicen a dónde se carga el sueldo; RH lo cambia con «Editar reparto». De esta lista sale la nómina quincenal." })));
    const q = norm(($("#a-q") || {}).value || "");
    const L = todos.filter(e => !q || norm(fullName(e) + " " + (e.categoria || "") + " " + obraName(e.obraId)).includes(q))
      .sort((a, b) => (gr(a) - gr(b)) || sortName(a).localeCompare(sortName(b), "es"));
    function gr(e) { const P = st.nq[e.id]; return P && P.cargos && P.cargos.some(c => c.t === "admon") ? 0 : 1; }
    const marca = (e, d) => { const wk = iso(mondayOf(d)), i = (d.getDay() + 6) % 7; return (((st.aq.weeks[e.obraId + "__" + wk] || {}).marcas || {})[e.id] || {})["d" + i] || null; };
    const lunesNL = (e, d) => { if (d.getDay() !== 6 || !A.horOf(e.obraId).sinSabSiFaltaLunes) return false; const x = marca(e, addDays(d, -5)); return !!(x && x.c === "F" && !(x.j && x.jus && x.jus.path)); };
    const head = el("tr", null, el("th", { text: "#" }), el("th", { text: "Colaborador" }), el("th", { text: "División" }), el("th", { text: "Obras (% del sueldo)" }));
    dias.forEach(d => { const th = el("th", { class: "day" }, el("span", { class: "dn", text: ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][d.getDay()] }), el("span", { class: "dd", text: String(d.getDate()) }));
      if (A.canWrite() && d.getDay() !== 0) th.append(el("button", { class: "allA", type: "button", title: "Marcar asistencia a todos los que no tienen registro este día", text: "todos A", onclick: () => todosA(L, d) }));
      head.append(th); });
    head.append(el("th", { class: "num", text: "F" }), el("th", { class: "num", text: "R" }), el("th", { class: "num", text: "H. extra" }), el("th", { class: "num", text: "Sin registro" }));
    const tb = el("tbody"), COLSQ = dias.length + 8;
    /* agrupado (Dirección, Administración, Residentes…) → antigüedad */
    const G = cuadGroups(L, QGRP_SUG), ck = k => "Q|" + k, soloOk = st.cqSolo && G.some(g => ck(g.k) === st.cqSolo) ? st.cqSolo : "";
    if (L.length > 1) { const bar = el("div", { class: "cq-bar", style: "margin:4px 0 8px" }); const pill = (t, on, cls, fn) => bar.append(el("button", { type: "button", class: (on ? "on " : "") + (cls || ""), text: t, onclick: fn }));
      pill("Todos (" + L.length + ")", !soloOk, "", () => { st.cqSolo = ""; renderAsisQ(); });
      G.forEach(g => pill(g.ico + " " + (g.falta ? "Sin grupo" : g.nom) + " (" + g.L.length + ")", soloOk === ck(g.k), g.falta ? "w" : "", () => { st.cqSolo = ck(g.k); st.cqCerr.delete(ck(g.k)); renderAsisQ(); }));
      bar.append(el("span", { style: "flex:1" }));
      pill("▾ Abrir todos", false, "", () => { G.forEach(g => st.cqCerr.delete(ck(g.k))); renderAsisQ(); }); pill("▸ Cerrar todos", false, "", () => { G.forEach(g => st.cqCerr.add(ck(g.k))); renderAsisQ(); });
      root.append(bar);
      const fa = G.find(g => g.falta); if (fa && st.isAdmin) root.append(el("div", { class: "notice warn", style: "margin-bottom:8px" }, el("b", { text: "⚠️ " + fa.L.length + " sin grupo. " }), "Toca «⚠️ Asignar» junto al nombre y elige el grupo (Dirección, Administración, Compras, Contabilidad, Residentes, Supervisión, Gabinete) o escribe uno nuevo. Se hace una sola vez.")); }
    const ocultos = new Set(), orden = []; G.forEach(g => { const hide = !!soloOk && soloOk !== ck(g.k), cerr = hide || st.cqCerr.has(ck(g.k)); orden.push({ g, hide, cerr }); });
    if (!L.length) tb.append(el("tr", null, el("td", { colspan: dias.length + 8, class: "empty", text: todos.length ? "Nadie coincide con la búsqueda." : st.isAdmin ? "Todavía no hay personal en nómina quincenal. Cárgalo en la pestaña «Nómina quincenal» con «Importar desde Excel» (o da de alta a cada persona con «Tipo de nómina: Quincenal»)." : "Todavía no hay personal de nómina quincenal en tus obras. RH lo da de alta." })));
    const hoyS = iso(new Date());
    let nQ = 0;
    orden.forEach(({ g, hide, cerr }) => {
      if (!hide && L.length > 1) { const tr = el("tr", { class: "cq-g" + (g.falta ? " warn" : ""), title: "Abrir / cerrar" }, el("td", { colspan: COLSQ }, (cerr ? "▸ " : "▾ ") + g.ico + " " + (g.falta ? "Sin grupo asignado" : g.nom) + "  ·  " + g.L.length + " persona" + (g.L.length === 1 ? "" : "s")));
        tr.onclick = () => { const k = ck(g.k); if (st.cqCerr.has(k)) st.cqCerr.delete(k); else st.cqCerr.add(k); renderAsisQ(); }; tb.append(tr); }
      g.L.forEach(e => { const n = nQ++; if (cerr) { ocultos.add(e.id); } filaQ(e, n); }); });
    function filaQ(e, n) { let F = 0, R = 0, HE = 0, SR = 0; const P = st.nq[e.id], RS = st.isAdmin ? resumenReparto(P) : null;
      const cDiv = el("td", { style: "min-width:120px" }), cOb = el("td", { style: "min-width:170px" });
      if (st.isAdmin) { if (RS) { RS.div.forEach(t => cDiv.append(el("div", { class: "sub", text: t }))); RS.obras.forEach(t => cOb.append(el("div", { class: "sub", text: t }))); }
        else cOb.append(el("span", { class: "pill warn", text: "Sin reparto" }));
        cOb.append(el("button", { class: "btn ghost small", type: "button", text: "Editar reparto", style: "margin-top:4px", onclick: () => A.openExp(e) })); }
      else { cDiv.append(el("div", { class: "sub", text: DIVS[obraDiv(e.obraId)] || "—" })); cOb.append(el("div", { class: "sub", text: "Pasa lista en " + obraName(e.obraId) })); }
      const gb = st.isAdmin && A.canWrite() ? el("button", { type: "button", class: "cq-rk " + (cuadOf(e) ? "a" : "x"), title: "Grupo de " + fullName(e), text: cuadOf(e) ? "✏️ grupo" : "⚠️ Asignar", onclick: () => openCuad(e, true) }) : null;
      const tr = el("tr", null, el("td", { class: "mono", text: String(n + 1) }), el("td", { style: "min-width:250px" }, el("div", { class: "nm", style: "white-space:nowrap" }, fullName(e)), el("div", { class: "sub" }, gb, (e.categoria || "") + " · lista de " + obraName(e.obraId) + (e.fechaIngreso ? " · ingreso " + fmtD(e.fechaIngreso) : ""))), cDiv, cOb);
      dias.forEach(d => { const fd = iso(d), x = marca(e, d), fuera = (e.fechaIngreso && fd < e.fechaIngreso) || (e.estado === "baja" && e.fechaBaja && fd > e.fechaBaja);
        let b;
        if (fuera) b = el("button", { class: "cell off", type: "button", disabled: true, title: e.estado === "baja" && e.fechaBaja && fd > e.fechaBaja ? "Dado de baja" : "Aún no ingresaba", text: "·" });
        else if (lunesNL(e, d)) b = el("button", { class: "cell NL", type: "button", disabled: true, title: "Faltó el lunes: el sábado no labora (regla de esta obra)", text: "NL" });
        else { const lab = laborable(e.obraId, d); let cls = "cell", txt = lab ? "–" : "·", tip = A.markTxt(x, false);
          if (x && x.c) { if (x.c === "F") { cls += x.j ? " FJ" : " F"; txt = x.j ? "FJ" : "F"; F++; } else { cls += " " + (CODE[x.c] || ""); txt = CODE[x.c] || x.c; if (x.c === "R") R++; if (x.he) { txt += " +" + x.he; HE += Number(x.he) || 0; } if (x.sal) txt += "ₛ"; } }
          else if (lab && fd < hoyS) SR++;
          if (!lab && !(x && x.c)) cls += " off";
          b = el("button", { class: cls, type: "button", title: fd + " · " + tip, text: txt, disabled: !A.canWrite() });
          b.onclick = () => A.openDayQ(e, e.obraId, fd); }
        tr.append(el("td", null, b)); });
      tr.append(el("td", { class: "num", text: String(F) }), el("td", { class: "num", text: String(R) }), el("td", { class: "num", text: HE ? num(HE, 1) : "—" }), el("td", { class: "num" }, SR ? el("span", { class: "pill warn", text: String(SR) }) : "—"));
      if (!ocultos.has(e.id)) tb.append(tr); }
    root.append(el("div", { class: "tscroll" }, el("table", { class: "t asis" }, el("thead", null, head), tb)),
      el("p", { class: "hint", text: "Domingos (y sábados si la obra no los labora) no se marcan: se pagan. Los días laborables sin registro se pagan, pero salen como pendientes para RH. «ₛ» = salió antes. El horario, la tolerancia y la regla del «San Lunes» son los de la obra donde cada quien pasa lista." }));
  }
  async function todosA(L, d) {
    const fd = iso(d), wk = iso(mondayOf(d)), i = (d.getDay() + 6) % 7, porObra = {}; let n = 0;
    L.forEach(e => { if ((e.fechaIngreso && fd < e.fechaIngreso) || (e.estado === "baja" && e.fechaBaja && fd > e.fechaBaja) || !laborable(e.obraId, d)) return;
      const x = (((st.aq.weeks[e.obraId + "__" + wk] || {}).marcas || {})[e.id] || {})["d" + i]; if (x && x.c) return; (porObra[e.obraId] = porObra[e.obraId] || {})[e.id] = { ["d" + i]: { c: "A" } }; n++; });
    if (!n) { toast("Todos ya tienen registro ese día."); return; }
    try { for (const ob of Object.keys(porObra)) await A.writeWeekAt(ob, wk, porObra[ob]); toast("Asistencia marcada a " + n + " persona(s) el " + fmtD(fd) + "."); } catch (x) { toast(writeErr(x)); }
  }

  /* ---------- reparto del costo ---------- */
  const OFI = () => (st.obras.find(o => /oficina|gastos generales|gabinete|administr/.test(norm(o.nombre + " " + o.id))) || {}).id || "";
  function cargosDefault(emp, sueldo) {
    const ob = emp && emp.obraId;
    if (!ob || ob === OFI() || ob === GEN) return [{ t: "admon", monto: sueldo, div: { hotel: 50, industrial: 50 }, obras: { hotel: [], industrial: [] } }];
    return [{ t: "obra", ob, monto: sueldo }];
  }
  const sumaCargos = c => (c || []).reduce((t, x) => t + (Number(x.monto) || 0), 0);
  /* reparte un costo según los cargos de la persona → [{tipo, ob, div, monto}] */
  function repartir(P, costo, detalle) {
    const C = (P && P.cargos && P.cargos.length) ? P.cargos : [{ t: "admon", monto: 1, div: { hotel: 50, industrial: 50 }, obras: {} }];
    const S = sumaCargos(C) || 1, out = [];
    C.forEach(c => { const parte = costo * (Number(c.monto) || 0) / S; if (!parte) return;
      if (c.t === "obra") { out.push({ tipo: "quincenal", ob: c.ob || "", div: obraDiv(c.ob) || "", monto: parte, detalle }); return; }
      const dv = c.div || {}, sd = pctN(dv.hotel) + pctN(dv.industrial) || 100;
      ["hotel", "industrial"].forEach(d => { const pd = parte * (sd ? pctN(dv[d]) / sd : 0.5); if (!pd) return;
        const L = ((c.obras || {})[d] || []).filter(x => x.ob && pctN(x.pct) > 0); let usado = 0;
        L.forEach(x => { const m = pd * Math.min(100, pctN(x.pct)) / 100; usado += m; out.push({ tipo: "quincenal_admin", ob: x.ob, div: d, monto: m, detalle }); });
        if (pd - usado > 0.005) out.push({ tipo: "quincenal_admin", ob: "", div: d, monto: pd - usado, detalle }); }); });
    return out;
  }
  /* «GP42 100 %» · «Administración 74 %: Hotelería 50 % (GP42 50 % · Tacuba 30 % · Reforma 20 %) · Industrial 50 %» */
  function repartoLineas(P) {
    const C = (P && P.cargos) || []; if (!C.length) return ["Sin reparto"]; const S = sumaCargos(C) || 1, pc = v => num(v, v % 1 ? 1 : 0) + " %";
    return C.map(c => { const p = (Number(c.monto) || 0) / S * 100;
      if (c.t === "obra") return obraName(c.ob) + " · " + pc(p);
      const dv = c.div || {}, ob = c.obras || {};
      const d = ["hotel", "industrial"].filter(k => pctN(dv[k]) > 0).map(k => DIVS[k] + " " + pc(pctN(dv[k])) + ((ob[k] || []).filter(x => x.ob).length ? " (" + ob[k].filter(x => x.ob).map(x => obraName(x.ob) + " " + pc(pctN(x.pct))).join(" · ") + ")" : " (oficina central)")).join(" · ");
      return "Administración" + (C.length > 1 ? " · " + pc(p) : "") + (d ? ": " + d : ""); });
  }
  function destinoTxt(P) { const C = (P && P.cargos) || []; if (!C.length) return "Sin reparto"; return C.map(c => c.t === "obra" ? obraName(c.ob) : "Administración").join(" + "); }
  function grupoDe(P) { const C = (P && P.cargos) || []; if (!C.length || C.some(c => c.t === "admon")) return "admon";
    return C.slice().sort((a, b) => (b.monto || 0) - (a.monto || 0))[0].ob || "admon"; }

  /* ---------- datos ---------- */
  function init() {
    if (iniciado || !st.db || !st.isAdmin) return; iniciado = true;
    st.db.collection("nominaQ").onSnapshot(s => { const m = {}; s.docs.forEach(d => m[d.id] = d.data()); st.nq = m; A.renderAll(); }, () => {});
    st.db.collection("autorizacionQuincenas").onSnapshot(s => { const m = {}; s.docs.forEach(d => m[d.id] = d.data()); st.qAut = m; renderTodo(); }, () => {});
    st.db.collection("quincenas").onSnapshot(s => { const m = {}; s.docs.forEach(d => m[d.id] = d.data()); st.qDocs = m; renderTodo(); }, () => {});
    subQ();
  }
  function subQ() {
    st.q.unsubs.forEach(u => { try { u(); } catch (e) {} }); st.q.unsubs = []; st.q.weeks = {};
    if (!st.db || !st.isAdmin) return;
    const r = qRange(st.q.id); const mons = new Set(); for (let d = parse(r.ini); iso(d) <= r.fin; d = addDays(d, 1)) mons.add(iso(mondayOf(d)));
    mons.forEach(wk => st.q.unsubs.push(st.db.collection("semanas").where("inicio", "==", wk).onSnapshot(s => { s.docs.forEach(d => st.q.weeks[d.id] = d.data());
      Object.keys(st.q.weeks).forEach(k => { if (st.q.weeks[k].inicio === wk && !s.docs.some(d => d.id === k)) delete st.q.weeks[k]; }); renderTodo(); }, () => {})));
  }

  /* ---------- globitos de resumen ---------- */
  (() => { const css = document.createElement("style"); css.textContent = [
    ".qg{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:12px 0 16px}",
    ".qg .g{background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px 16px;display:flex;gap:12px;align-items:center;box-shadow:0 2px 8px rgba(0,0,0,.04)}",
    ".qg .g .i{width:46px;height:46px;border-radius:50%;background:#111;display:grid;place-items:center;font-size:21px;flex:none}",
    ".qg .g span{display:block;font-size:11.5px;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}.qg .g b{display:block;font:700 19px Archivo,sans-serif;margin-top:2px;white-space:nowrap}",
    ".qg .g small{display:block;font-size:11.5px;color:var(--muted);margin-top:1px}",
    ".qg .g.fuerte{background:#111;color:#fff;border-color:#111}.qg .g.fuerte .i{background:#fff}.qg .g.fuerte span,.qg .g.fuerte small{color:#CFCFCA}",
    ".qg .g.alerta{border-color:#C4281C}.qg .g.alerta b{color:#A12A1F}",
    ".qt{display:inline-grid;grid-auto-flow:column;gap:2px}.qt i{font-style:normal;width:17px;height:17px;display:grid;place-items:center;font-size:9px;font-weight:700;border:1px solid var(--line);border-radius:3px;background:#fff;color:#555}",
    ".qt i.A{background:#DFF0E5;color:#1F6B3A;border-color:#BFE0CB}.qt i.F{background:#F6DFDC;color:#A12A1F;border-color:#EBC2BC}.qt i.FJ{background:#EEE;color:#444}.qt i.R{background:#FFF1D6;color:#8A5A00;border-color:#F1D9A6}",
    ".qt i.V{background:#E3EEFB;color:#1F4E8A}.qt i.NL{background:repeating-linear-gradient(45deg,#fff,#fff 3px,#ddd 3px,#ddd 6px);color:#333}.qt i.dom{background:#F3F3F2;color:#AAA;border-style:dashed}.qt i.pend{color:#C4281C;border-color:#EBC2BC}",
    "@media print{.qg .g{box-shadow:none}}"].join(""); document.head.append(css); })();
  function gl(box, items) { box.innerHTML = ""; box.className = "qg"; items.forEach(([i, l, v, s2, cls]) => box.append(el("div", { class: "g" + (cls ? " " + cls : "") }, el("div", { class: "i", text: i }), el("div", null, el("span", { text: l }), el("b", { text: v }), s2 ? el("small", { text: s2 }) : null)))); }
  function globos(box, Q) {
    box.innerHTML = ""; const T = Q.T;
    const G = [["👥", "Personas", String(T.pers), T.nFis + " con nómina fiscal"], ["🧾", "Total de la quincena", money(T.total), "lo que gana el personal"], ["🏦", "Santander · fiscal", money(T.fiscal), "fijo; solo baja si no alcanza lo trabajado"],
      ["🔁", "Estrategia", money(T.est), "aquí se ajustan faltas y descuentos"], ["➕", "Comisión " + num(Q.pct * 100, 1) + " %", money(T.com), "sobre lo de estrategia"], ["💰", "Total a dispersar", money(T.costo), "Santander + estrategia + comisión", "fuerte"]];
    if (T.contra > 0) G.push(["⚠️", "Saldo en contra", money(T.contra), "faltas mayores a lo que se paga por estrategia", "alerta"]);
    G.forEach(([i, l, v, s2, cls]) => box.append(el("div", { class: "g" + (cls ? " " + cls : "") }, el("div", { class: "i", text: i }), el("div", null, el("span", { text: l }), el("b", { text: v }), el("small", { text: s2 })))));
  }
  function tiraEl(x) { return el("div", { class: "qt", title: "Asistencia de la quincena (de la lista de asistencia)" }, ...x.tira.map(t => el("i", { class: t.c === "·" ? "dom" : t.c === "?" ? "pend" : t.c, title: t.fd + " · " + ({ A: "asistió", F: "falta", FJ: "falta justificada", R: "retardo", V: "vacaciones", NL: "sábado sin laborar", "?": "sin registro", "·": "no se marca" }[t.c] || "por venir"), text: t.c === "?" ? "?" : t.c === "·" ? String(t.d) : t.c || String(t.d) }))); }

  /* ---------- cálculo de la quincena ---------- */
  function calcQ(id) {
    const r = qRange(id), aj = ((st.qDocs[id] || {}).ajustes) || {}, pct = pctCom(), rows = [];
    const enRango = f => f >= r.ini && f <= r.fin;
    st.emps.filter(e => esQ(e) && (!e.fechaIngreso || e.fechaIngreso <= r.fin) && (e.estado !== "baja" || (e.fechaBaja && e.fechaBaja >= r.ini))).forEach(e => {
      const P = st.nq[e.id] || null, sq = Number(P && P.sueldoQ) || 0, diario = sq / 15, hora = diario / 8;
      let f = 0, fj = 0, vac = 0, ret = 0, retMin = 0, sal = 0, salMin = 0, he = 0, marcados = 0; const conMarca = new Set(); let nl = 0, lab = 0; const DIA = {};
      Object.values(st.q.weeks).forEach(w => { const m = (w.marcas || {})[e.id]; if (!m) return; const mon = parse(w.inicio);
        for (let i = 0; i < NDIAS; i++) { const x = m["d" + i]; if (!x || !x.c) continue; const fecha = iso(addDays(mon, i)); if (!enRango(fecha)) continue; marcados++; conMarca.add(fecha); DIA[fecha] = x.c === "F" ? (x.j ? "FJ" : "F") : x.c; if (x.c === "A" || x.c === "R") lab++;
          const ob = x.ob || w.obraId;
          if (x.c === "F") { f++; if (x.j) fj++;
            /* regla contra el «San Lunes»: si falta el lunes, el sábado no labora y no se paga (salvo falta justificada con justificante subido) */
            if (i === 0 && !(x.j && x.jus && x.jus.path) && A.horOf(w.obraId).sinSabSiFaltaLunes && enRango(iso(addDays(mon, SAT))) && !(m["d" + SAT] && m["d" + SAT].c === "F")) { nl++; conMarca.add(iso(addDays(mon, SAT))); DIA[iso(addDays(mon, SAT))] = "NL"; }
            continue; }
          if (x.c === "V") { vac++; continue; }
          if (x.c === "R" && x.hora) { const k = retardo(x.hora, e, i, ob); ret++; retMin += k.minDesc; }
          if (x.sal) { const k = salidaAnt(x.sal, e, i, ob); sal++; salMin += k.min; }
          he += Number(x.he) || 0; } });
      /* días fuera de la quincena por ingreso o baja */
      let fuera = 0; if (e.fechaIngreso && e.fechaIngreso > r.ini) fuera += diasEntre(r.ini, e.fechaIngreso) - 1;
      if (e.estado === "baja" && e.fechaBaja && e.fechaBaja < r.fin) fuera += diasEntre(e.fechaBaja, r.fin) - 1;
      /* días laborables sin registro en la lista quincenal (hasta hoy) */
      let sinReg = 0; const hoyS = iso(new Date());
      for (let d = parse(r.ini); iso(d) <= r.fin && iso(d) < hoyS; d = addDays(d, 1)) { const fd = iso(d); if (!laborable(e.obraId, d) || conMarca.has(fd)) continue; if (e.fechaIngreso && fd < e.fechaIngreso) continue; if (e.estado === "baja" && e.fechaBaja && fd > e.fechaBaja) continue; sinReg++; }
      /* días pagados = 15 − faltas (justificadas o no) − sábados NL − días laborables ya pasados SIN asistencia − días fuera (ingreso/baja).
         Como en la nómina semanal: lo que no está en la lista no se paga. Retardos y salidas se descuentan aparte por minutos. */
      const dias = Math.max(0, 15 - f - nl - sinReg - Math.min(15, fuera));
      const heImp = he * hora * 2, descMin = (retMin + salMin) * hora / 60;
      const a = aj[e.id] || {}, bono = (Number(P && P.bonoQ) || 0) + (Number(a.bono) || 0), prest = Number(a.prestamo) || 0, desc = Number(a.descuento) || 0;
      const VQ = viaQ(e, r, id), via = VQ.via;
      const ganado = r2(dias * diario + heImp - descMin), total = r2(Math.max(0, ganado + bono + prest - desc) + via);
      /* la nómina fiscal de Santander se respeta; faltas y descuentos se ajustan primero en la parte por estrategia */
      /* nunca se deposita más de lo trabajado: si el total no alcanza para el Santander, también se ajusta el Santander */
      const fiscal = r2(Math.min(Number(P && P.fiscalQ) || 0, total)), est = r2(total - fiscal), contra = 0, fiscalAjustado = fiscal < r2(Number(P && P.fiscalQ) || 0), com = r2(est * pct);
      const tira = []; for (let d = parse(r.ini); iso(d) <= r.fin; d = addDays(d, 1)) { const fd = iso(d), fuera = (e.fechaIngreso && fd < e.fechaIngreso) || (e.estado === "baja" && e.fechaBaja && fd > e.fechaBaja);
        tira.push({ fd, d: d.getDate(), w: d.getDay(), c: fuera ? "·" : DIA[fd] || (laborable(e.obraId, d) ? (fd < iso(new Date()) ? "?" : "") : "·") }); }
      rows.push({ e, P, sq, diario, dias, f, fj, vac, ret, retMin, sal, salMin, he, heImp: r2(heImp), descMin: r2(descMin), bono, prest, desc, via, vias: VQ.vias, nota: a.nota || "", sinReg, nl, lab, contra, fiscalAjustado, fiscalQ: r2(Number(P && P.fiscalQ) || 0), tira, ganado, total, fiscal, est, com, costo: r2(fiscal + est + com), grupo: grupoDe(P), marcados, sinConfig: !P || !(sq > 0) });
    });
    rows.sort((x, y) => sortName(x.e).localeCompare(sortName(y.e), "es"));
    const T = { pers: rows.length, sueldos: 0, total: 0, via: 0, fiscal: 0, est: 0, com: 0, costo: 0, contra: 0, nFis: 0 };
    rows.forEach(x => { T.sueldos += x.sq; T.total += x.total; T.via += x.via; T.fiscal += x.fiscal; T.est += x.est; T.com += x.com; T.costo += x.costo; T.contra += x.contra; if (x.fiscal > 0) T.nFis++; });
    Object.keys(T).forEach(k => T[k] = r2(T[k]));
    /* reparto del costo (con comisión) */
    /* los viáticos (con su comisión) van al indirecto de campo de la obra de la persona; el resto se reparte como siempre */
    const cargos = []; rows.forEach(x => { const cv = x.via ? r2(Math.min(x.costo, x.via * (1 + pct))) : 0;
      repartir(x.P, r2(x.costo - cv), fullName(x.e) + " · " + (x.e.categoria || "")).forEach(c => cargos.push({ ...c, monto: r2(c.monto) }));
      if (cv) { const co = ((x.P && x.P.cargos) || []).find(c => c.t === "obra" && c.ob), ob = co ? co.ob : (x.e.obraId && x.e.obraId !== GEN ? x.e.obraId : "");
        cargos.push(ob ? { tipo: "quincenal", ob, div: obraDiv(ob) || "", monto: cv, detalle: "Viáticos · " + fullName(x.e) } : { tipo: "quincenal_admin", ob: "", div: "hotel", monto: cv, detalle: "Viáticos · " + fullName(x.e) }); } });
    return { id, r, rows, T, pct, cargos };
  }

  /* parte del sueldo de una persona que se carga a una obra (0 a 1) */
  function fracObra(P, ob) { const C = (P && P.cargos) || []; const S = sumaCargos(C); if (!S) return 0; let f = 0;
    C.forEach(c => { const p = (Number(c.monto) || 0) / S; if (c.t === "obra") { if (c.ob === ob) f += p; return; }
      const D = c.div || {}, sd = pctN(D.hotel) + pctN(D.industrial) || 100; ["hotel", "industrial"].forEach(k => ((c.obras || {})[k] || []).forEach(x => { if (x.ob === ob) f += p * pctN(D[k]) / sd * Math.min(100, pctN(x.pct)) / 100; })); }); return f; }
  function obrasConCosto(Q) { const S = new Set(); Q.rows.forEach(x => ((x.P && x.P.cargos) || []).forEach(c => { if (c.t === "obra" && c.ob) S.add(c.ob); ["hotel", "industrial"].forEach(k => ((c.obras || {})[k] || []).forEach(o => o.ob && S.add(o.ob))); }));
    return [...S].sort((a, b) => obraName(a).localeCompare(obraName(b), "es")); }
  /* pantalla completa: toda la nómina a lo ancho de la pantalla para revisarla y ajustarla */
  let full = null;
  function abrirFull() {
    if (!full) { full = el("dialog", { class: "q-full", "aria-label": "Nómina quincenal en pantalla completa" });
      const css = el("style", { text: "dialog.q-full{width:100vw;height:100vh;max-width:none;max-height:none;margin:0;border:0;padding:0;background:var(--bg,#F3F3F2)}dialog.q-full .qf-h{position:sticky;top:0;z-index:3;background:#111;color:#fff;padding:10px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}dialog.q-full .qf-h b{font:700 17px Archivo,sans-serif}dialog.q-full .qf-h select{width:auto}dialog.q-full .qf-b{padding:12px 16px}dialog.q-full table.t{font-size:12px}dialog.q-full table.t td,dialog.q-full table.t th{padding:4px 7px;vertical-align:middle}dialog.q-full table.t td div,dialog.q-full table.t td b{white-space:nowrap}dialog.q-full table.t td{min-width:0!important}dialog.q-full .qt i{width:14px;height:15px;font-size:8px}dialog.q-full .btn.small{padding:2px 7px;font-size:.75rem}dialog.q-full table.t thead th{position:sticky;top:0;background:#fff;z-index:2}dialog.q-full .qg{margin:0 0 10px}dialog.q-full .qg .g{padding:8px 12px}dialog.q-full .qg .g .i{width:36px;height:36px;font-size:17px}dialog.q-full .qg .g b{font-size:16px}" });
      const sel = el("select", { id: "qf-ob", "aria-label": "Ver todos o una obra" }); sel.onchange = pintaFull;
      full.append(css, el("div", { class: "qf-h" }, el("b", { text: "Nómina quincenal" }), el("span", { id: "qf-lbl" }), sel,
        el("button", { class: "btn small", type: "button", text: "Reporte (PDF)", onclick: () => openReport(repQ(sel.value)) }),
        el("button", { class: "btn ghost small", type: "button", style: "margin-left:auto;background:#fff", text: "✕ Cerrar", onclick: () => full.close() })),
        el("div", { class: "qf-b" }, el("div", { class: "qg", id: "qf-kpis" }), el("div", { class: "tscroll", style: "max-height:calc(100vh - 210px);overflow:auto" }, el("table", { class: "t" }, el("thead", null, el("tr", null, ...["#", "Colaborador", "División", "Obras (% del sueldo)", "Sueldo quincenal", "Días pagados", "Asistencia de la quincena (lista)", "Ajustes", "🧳 Viáticos", "Total", "Santander", "Estrategia", ""].map((t, i) => el("th", { class: [4, 5, 7, 8, 9, 10, 11].includes(i) ? "num" : null, text: t })))), el("tbody", { id: "qf-body" })))));
      document.body.append(full); }
    pintaFull(); full.showModal();
  }
  function pintaFull() {
    const Q = calcQ(st.q.id), aut = st.qAut[st.q.id], lock = !!(aut && aut.autorizado), sel = $("#qf-ob"), v = sel.value;
    sel.innerHTML = ""; sel.append(el("option", { value: "", text: "Todos" })); obrasConCosto(Q).forEach(o => sel.append(el("option", { value: o, text: "Solo " + obraName(o) }))); sel.value = [...sel.options].some(o => o.value === v) ? v : "";
    $("#qf-lbl").textContent = qLbl(st.q.id) + (lock ? " · autorizada" : " · pendiente de autorizar"); globos($("#qf-kpis"), Q); filasNomina($("#qf-body"), Q, lock, sel.value);
  }

  /* viáticos de la quincena, con «✖ Quitar» (regresó de la obra: ya no se le dan desde esta quincena) */
  function viaTd(x, lock) { const td = el("td", { class: "num" }); if (!x.via) { td.textContent = "—"; return td; } td.append(el("div", { text: money(x.via) }));
    if (!lock && st.canWrite) { const b = el("button", { class: "btn ghost small", type: "button", text: "✖ Quitar", title: "Regresó de la obra: ya no se le dan viáticos desde esta quincena" });
      b.onclick = async () => { if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "¿Quitar?"; return; } b.disabled = true; const h = iso(addDays(mondayOf(parse(qRange(st.q.id).ini)), -7));
        try { for (const m of x.vias) await st.db.collection("movimientos").doc(m.id).update({ hasta: h }); if (A.logChange) A.logChange(x.e, "Viáticos", "Se quitan los viáticos desde la " + qLbl(st.q.id) + " (regresó de la obra)"); toast("Viáticos quitados a " + fullName(x.e) + " desde esta quincena."); }
        catch (er) { b.disabled = false; toast(writeErr(er)); } }; td.append(b); }
    return td; }
  /* renglones de la nómina (pantalla normal y pantalla completa) */
  function filasNomina(tb, Q, lock, soloObra) {
    tb.innerHTML = "";
    const L = Q.rows.filter(x => !soloObra || fracObra(x.P, soloObra) > 0).sort((a, b) => (a.grupo === "admon" ? 0 : 1) - (b.grupo === "admon" ? 0 : 1) || (a.grupo === "admon" ? "" : obraName(a.grupo)).localeCompare(b.grupo === "admon" ? "" : obraName(b.grupo), "es") || sortName(a.e).localeCompare(sortName(b.e), "es"));
    /* agrupado igual que la lista quincenal (Dirección, Administración, Residentes…) */
    st.qnCerr = st.qnCerr || new Set();
    const G = cuadGroups(L.map(x => x.e), QGRP_SUG), byE = new Map(L.map(x => [x.e.id, x])), sol = !soloObra && st.qnSol && G.some(g => g.k === st.qnSol) ? st.qnSol : "";
    const bx = soloObra ? null : $("#q-cq");
    if (bx) { bx.innerHTML = ""; if (L.length > 1) { const pl = (t, on, cls, fn) => bx.append(el("button", { type: "button", class: (on ? "on " : "") + (cls || ""), text: t, onclick: fn }));
      pl("Todos (" + L.length + ")", !sol, "", () => { st.qnSol = ""; render(); }); G.forEach(g => pl(g.ico + " " + (g.falta ? "Sin grupo" : g.nom) + " (" + g.L.length + ")", sol === g.k, g.falta ? "w" : "", () => { st.qnSol = g.k; st.qnCerr.delete(g.k); render(); }));
      bx.append(el("span", { style: "flex:1" })); pl("▾ Abrir todos", false, "", () => { st.qnCerr = new Set(); render(); }); pl("▸ Cerrar todos", false, "", () => { st.qnCerr = new Set(G.map(g => g.k)); render(); }); } }
    const orden = []; G.forEach(g => { if (sol && g.k !== sol) return; orden.push({ g, cerr: !soloObra && st.qnCerr.has(g.k) }); });
    const Lv = orden.flatMap(o => o.g.L.map(e => byE.get(e.id)));
    if (!L.length) tb.append(el("tr", null, el("td", { colspan: 13, class: "empty", text: "No hay personal en nómina quincenal. Usa «Importar desde Excel» o da de alta a la persona con «Tipo de nómina: Quincenal»." })));
    let nQ = 0;
    orden.forEach(({ g, cerr }) => {
      if (L.length > 1) { const tt = g.L.reduce((t, e) => t + ((byE.get(e.id) || {}).total || 0), 0);
        const tr = el("tr", { class: "cq-g" + (g.falta ? " warn" : cerr ? " cl" : ""), title: "Abrir / cerrar" }, el("td", { colspan: 13 }, (cerr ? "▸ " : "▾ ") + g.ico + " " + (g.falta ? "Sin grupo asignado" : g.nom) + "  ·  " + g.L.length + " persona" + (g.L.length === 1 ? "" : "s") + "  ·  " + money(tt)));
        tr.onclick = () => { if (st.qnCerr.has(g.k)) st.qnCerr.delete(g.k); else st.qnCerr.add(g.k); render(); }; tb.append(tr); }
      g.L.forEach(e => { const n = nQ++; if (!cerr) filaQN(byE.get(e.id), n); }); });
    function filaQN(x, n) {
      const nm = el("td", { style: "min-width:190px" }, el("div", { class: "nm", text: fullName(x.e) }), el("div", { class: "sub", text: x.e.categoria || "" }));
      if (x.sinConfig) nm.append(el("div", { class: "sub" }, el("span", { class: "pill warn", text: "Falta sueldo o reparto" })));
      nm.querySelector(".sub").prepend(el("button", { type: "button", class: "cq-rk " + (cuadOf(x.e) ? "a" : "x"), title: "Grupo de " + fullName(x.e), text: cuadOf(x.e) ? "✏️ grupo" : "⚠️ Asignar", onclick: () => openCuad(x.e, true) }));
      if (x.nota) nm.append(el("div", { class: "sub", text: "Nota: " + x.nota }));
      const inc = [x.f ? x.f + " F" + (x.fj ? " (" + x.fj + " just.)" : "") : "", x.nl ? x.nl + " NL" : "", x.vac ? x.vac + " V" : "", x.ret ? x.ret + " R" : "", x.sal ? x.sal + " salida" + (x.sal > 1 ? "s" : "") : "", x.sinReg ? "⚠ " + x.sinReg + " sin registro (no se pagan)" : ""].filter(Boolean);
      const aj = [x.he ? "+" + money(x.heImp) + " H.E. (" + num(x.he, 1) + " h)" : "", x.descMin ? "−" + money(x.descMin) + " retardos/salidas" : "", x.bono ? "+" + money(x.bono) + " bono" : "", x.prest ? "+" + money(x.prest) + " préstamo" : "", x.desc ? "−" + money(x.desc) + " descuento" : ""].filter(Boolean);
      const acts = el("td", { class: "num", style: "white-space:nowrap" }, el("button", { class: "btn ghost small", type: "button", text: "Expediente", onclick: () => A.openExp(x.e) }));
      if (!lock) acts.append(" ", el("button", { class: "btn ghost small", type: "button", text: "Ajustes", onclick: () => dlgAjuste(x) }));
      tb.append(el("tr", null, el("td", { class: "mono", text: String(n + 1) }), nm, ...(() => { const RS = resumenReparto(x.P); return [el("td", { style: "min-width:110px" }, ...(RS ? RS.div.map(t => el("div", { class: "sub", text: t })) : ["—"])), el("td", { style: "min-width:170px" }, ...(RS ? RS.obras.map(t => el("div", { class: "sub", text: t })) : [el("span", { class: "pill warn", text: "Sin reparto" })]))]; })(),
        el("td", { class: "num", text: money(x.sq) }), el("td", { class: "num" }, el("b", { text: String(x.dias) }), el("div", { class: "sub", title: x.lab + " días laborados de 15", text: "/15 · " + x.lab + " lab." })), el("td", null, tiraEl(x), ...inc.map(t => el("div", { class: "sub", text: t }))),
        el("td", { class: "num" }, ...(aj.length ? aj.map(t => el("div", { class: "sub", text: t })) : ["—"])), viaTd(x, lock),
        el("td", { class: "num" }, el("b", { text: money(x.total) })), el("td", { class: "num" }, el("div", { text: x.fiscal ? money(x.fiscal) : "—" }), x.fiscalAjustado ? el("div", { class: "sub", style: "color:#A12A1F", title: "Santander normal: " + money(x.fiscalQ) + ". No alcanzó lo trabajado.", text: "ajustado" }) : null), el("td", { class: "num", text: money(x.est) }), acts));
    }
    if (L.length) { const S = k => Lv.reduce((t, x) => t + x[k], 0);
      tb.append(el("tr", { class: "sumrow" }, el("td"), el("td", { text: "Total · " + Lv.length + " persona(s)" + (sol ? " (filtro)" : "") }), el("td"), el("td"), el("td", { class: "num", text: money(S("sq")) }), el("td"), el("td"),
        el("td", { class: "num", text: money(S("heImp") - S("descMin") + S("bono") + S("prest") - S("desc")) }), el("td", { class: "num", text: S("via") ? money(S("via")) : "—" }), el("td", { class: "num", text: money(S("total")) }), el("td", { class: "num", text: money(S("fiscal")) }), el("td", { class: "num", text: money(S("est")) }), el("td"))); }
  }
  /* ---------- pantalla: Nómina quincenal ---------- */
  function render() {
    const root = $("#q-root"); if (!root || !st.isAdmin) return;
    if (root.dataset.armado !== "1") armar(root);
    const Q = calcQ(st.q.id), aut = st.qAut[st.q.id], lock = !!(aut && aut.autorizado);
    $("#q-lbl").textContent = qLbl(st.q.id);
    $("#q-pago").textContent = "Pago: " + fmtD(Q.r.pago) + " · diario = sueldo ÷ 15";
    estadoBox($("#q-status"), Q, aut, lock);
    /* KPIs */
    globos($("#q-kpis"), Q);
    /* tabla completa: una sola lista; la obra y los porcentajes van en su columna */
    filasNomina($("#q-body"), Q, lock); if (full && full.open) pintaFull();
    { const sel = $("#q-rep-ob"), v = sel.value; sel.innerHTML = ""; sel.append(el("option", { value: "", text: "Reporte general" })); obrasConCosto(Q).forEach(o => sel.append(el("option", { value: o, text: "Reporte de " + obraName(o) }))); sel.value = [...sel.options].some(o => o.value === v) ? v : ""; }
    /* reparto del costo */
    const rb = $("#q-rep"); rb.innerHTML = "";
    const R = {}; Q.cargos.forEach(c => { const k = (c.ob || "") + "|" + (c.ob ? "" : c.div); const o = R[k] = R[k] || { ob: c.ob, div: c.ob ? (obraDiv(c.ob) || c.div) : c.div, res: 0, adm: 0 }; if (c.tipo === "quincenal") o.res += c.monto; else o.adm += c.monto; });
    const RL = Object.values(R).sort((a, b) => (a.ob ? 0 : 1) - (b.ob ? 0 : 1) || (a.ob ? obraName(a.ob) : divLbl(a.div)).localeCompare(b.ob ? obraName(b.ob) : divLbl(b.div), "es"));
    RL.forEach(o => rb.append(el("tr", null, el("td", { class: "nm", text: o.ob ? obraName(o.ob) : "Oficina central (sin obra)" }), el("td", { text: divLbl(o.div) }),
      el("td", { class: "num", text: o.res ? money(o.res) : "—" }), el("td", { class: "num", text: o.adm ? money(o.adm) : "—" }), el("td", { class: "num", text: money(o.res + o.adm) }))));
    if (!RL.length) rb.append(el("tr", null, el("td", { colspan: 5, class: "empty", text: "Sin reparto todavía." })));
    else { const tr = RL.reduce((t, o) => t + o.res, 0), ta = RL.reduce((t, o) => t + o.adm, 0); rb.append(el("tr", { class: "sumrow" }, el("td", { text: "Total (incluye comisión)" }), el("td"), el("td", { class: "num", text: money(tr) }), el("td", { class: "num", text: money(ta) }), el("td", { class: "num", text: money(tr + ta) }))); }
    /* Santander */
    const sb = $("#q-san"); sb.innerHTML = ""; const F = Q.rows.filter(x => x.fiscal > 0);
    F.forEach(x => sb.append(el("tr", null, el("td", { class: "nm", text: fullName(x.e) }), el("td", { text: x.e.categoria || "" }), el("td", { text: x.grupo === "admon" ? "Gabinete" : obraName(x.grupo) }), el("td", { class: "num", text: money(x.fiscal) }))));
    sb.append(el("tr", { class: "sumrow" }, el("td", { text: F.length + " persona(s)" }), el("td"), el("td"), el("td", { class: "num", text: money(Q.T.fiscal) })));
  }
  function btnArmado(txt, conf, fn) { const b = el("button", { class: "btn small", type: "button", text: txt }); b.onclick = async () => { if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = conf; return; } b.disabled = true; try { await fn(); } catch (x) { toast(writeErr(x)); } finally { b.disabled = false; } }; return b; }
  function armar(root) {
    root.dataset.armado = "1";
    root.append(
      el("div", { class: "sheet-head" }, el("div", null, el("h2", { text: "Nómina quincenal" }), el("p", { text: "Administración (gabinete), residentes, supervisión y directores. Se paga el 15 y el último día de cada mes. Las faltas, retardos, salidas anticipadas, horas extra y vacaciones salen de la lista de asistencia de cada obra; el residente o encargado la llena. El costo se carga a costos indirectos de cada obra según el reparto de cada persona." })),
        el("div", { class: "dlg-actions" }, el("button", { class: "btn ghost", type: "button", text: "↻ Jalar lista de asistencia", title: "Vuelve a leer la lista de asistencia quincenal de todas las obras", onclick: () => { subQ(); render(); toast("Lista de asistencia actualizada."); } }),
          el("button", { class: "btn ghost", type: "button", text: "Ver lista de asistencia", onclick: () => { const m = $("#a-modo"); if (m) m.value = "quincenal"; A.showSheet("asistencia"); A.renderAll(); } }),
          el("button", { class: "btn ghost", type: "button", text: "⛶ Pantalla completa", onclick: () => abrirFull() }),
          el("select", { id: "q-rep-ob", "aria-label": "Reporte general o por obra", style: "width:auto" }),
          el("button", { class: "btn", type: "button", id: "q-rep-b", text: "Reporte (PDF)" }), el("button", { class: "btn ghost", type: "button", id: "q-imp-b", text: "Importar desde Excel" }), el("input", { type: "file", id: "q-file", accept: ".xlsx,.xls", hidden: true }))),
      el("div", { class: "bar" }, el("div", { class: "f" }, el("label", { text: "Quincena" }), el("div", { class: "week-nav" }, el("button", { class: "btn ghost small", type: "button", id: "q-prev", "aria-label": "Quincena anterior", text: "◀" }), el("span", { class: "week-lbl", id: "q-lbl" }), el("button", { class: "btn ghost small", type: "button", id: "q-next", "aria-label": "Quincena siguiente", text: "▶" }), el("button", { class: "btn ghost small", type: "button", id: "q-hoy", text: "Actual" }))),
        el("div", { class: "f" }, el("span", { class: "hint", id: "q-pago" }))),
      el("div", { id: "q-status" }), el("div", { class: "qg", id: "q-kpis" }), el("div", { class: "cq-bar", id: "q-cq", style: "margin-top:10px" }),
      el("div", { class: "tscroll" }, el("table", { class: "t" }, el("thead", null, el("tr", null, ...["#", "Colaborador", "División", "Obras (% del sueldo)", "Sueldo quincenal", "Días pagados", "Asistencia de la quincena (lista)", "Ajustes", "🧳 Viáticos", "Total", "Santander", "Estrategia", ""].map((t, i) => el("th", { class: [4, 5, 7, 8, 9, 10, 11].includes(i) ? "num" : null, text: t })))), el("tbody", { id: "q-body" }))),
      el("div", { class: "k-sec" }, el("div", { class: "k-sec-head" }, el("div", null, el("h3", { text: "Reparto del costo · Centro de costos" }), el("p", { class: "hint", text: "Residentes y supervisión: a costos indirectos de su obra (oficina de campo). Gabinete: oficina central, repartido por división y obra como lo capture Sanay en cada expediente. Incluye la comisión de lo pagado por estrategia." }))),
        el("div", { class: "tscroll" }, el("table", { class: "t" }, el("thead", null, el("tr", null, el("th", { text: "Obra" }), el("th", { text: "División" }), el("th", { class: "num", text: "Residentes / supervisión" }), el("th", { class: "num", text: "Administración" }), el("th", { class: "num", text: "Total" }))), el("tbody", { id: "q-rep" })))),
      el("div", { class: "k-sec" }, el("div", { class: "k-sec-head" }, el("div", null, el("h3", { text: "Nómina fiscal · Santander" }), el("p", { class: "hint", text: "Lo que se deposita por Santander a cada persona; no genera comisión." }))),
        el("div", { class: "tscroll" }, el("table", { class: "t" }, el("thead", null, el("tr", null, el("th", { text: "Colaborador" }), el("th", { text: "Puesto" }), el("th", { text: "Grupo" }), el("th", { class: "num", text: "Santander" }))), el("tbody", { id: "q-san" })))));
    $("#q-prev").onclick = () => { st.q.id = qMove(st.q.id, -1); subQ(); render(); };
    $("#q-next").onclick = () => { st.q.id = qMove(st.q.id, 1); subQ(); render(); };
    $("#q-hoy").onclick = () => { st.q.id = qidOf(iso(new Date())); subQ(); render(); };
    $("#q-rep-b").onclick = () => openReport(repQ($("#q-rep-ob").value));
    $("#q-imp-b").onclick = () => $("#q-file").click();
    $("#q-file").onchange = ev => { const f = ev.target.files[0]; ev.target.value = ""; if (f) importar(f); };
  }
  async function autorizar(Q) {
    const nombre = "Manuel Castillo";
    await st.db.collection("autorizacionQuincenas").doc(Q.id).set({ autorizado: true, por: st.uid || null, porNombre: nombre || "Manuel", en: new Date().toISOString(), qid: Q.id, ini: Q.r.ini, fin: Q.r.fin, pago: Q.r.pago, pct: Q.pct,
      totales: Q.T, lineas: Q.rows.map(x => ({ empId: x.e.id, nombre: fullName(x.e), puesto: x.e.categoria || "", grupo: x.grupo, dias: x.dias, f: x.f, total: x.total, fiscal: x.fiscal, est: x.est, com: x.com })),
      cargos: Q.cargos.map(c => ({ tipo: c.tipo, ob: c.ob || "", div: c.div || "", monto: c.monto, detalle: c.detalle })) });
    toast("Quincena autorizada: " + money(Q.T.costo) + ". Ya se refleja en el Centro de costos.");
  }
  function dlgAjuste(x) {
    const d = el("dialog"); const f = el("form", { class: "dlg" }); d.append(f);
    const a = (((st.qDocs[st.q.id] || {}).ajustes) || {})[x.e.id] || {};
    const inp = (lbl, k) => { const i = el("input", { type: "number", min: "0", step: "0.01", inputmode: "decimal", value: a[k] ? String(a[k]) : "" }); return [el("div", { class: "f" }, el("label", { text: lbl }), i), i]; };
    const [fb, ib] = inp("Bono extra de esta quincena", "bono"), [fp, ip] = inp("Préstamo (se suma al pago)", "prestamo"), [fd, id] = inp("Descuento (abono a préstamo, otro)", "descuento");
    const nt = el("input", { maxlength: "160", value: a.nota || "" });
    f.append(el("h3", { text: fullName(x.e) }), el("p", { class: "hint", text: qLbl(st.q.id) + (x.P && x.P.bonoQ ? " · bono fijo de " + money(x.P.bonoQ) + " ya incluido" : "") }), fb, fp, fd, el("div", { class: "f" }, el("label", { text: "Nota" }), nt),
      el("div", { class: "dlg-actions" }, el("button", { class: "btn ghost", type: "button", text: "Cancelar", onclick: () => d.close() }), el("button", { class: "btn", type: "submit", text: "Guardar" })));
    f.onsubmit = async ev => { ev.preventDefault();
      const v = { bono: r2(Number(ib.value) || 0), prestamo: r2(Number(ip.value) || 0), descuento: r2(Number(id.value) || 0), nota: nt.value.trim() };
      try { await st.db.collection("quincenas").doc(st.q.id).set({ qid: st.q.id, ajustes: { [x.e.id]: v } }, { merge: true }); d.close(); toast("Ajustes guardados."); } catch (e) { toast(writeErr(e)); } };
    d.addEventListener("close", () => d.remove()); document.body.append(d); d.showModal();
  }

  /* ---------- expediente: sueldo y reparto ---------- */
  async function guardarSueldo(empId, sueldo, emp) {
    const P = st.nq[empId] || {}, ant = Number(P.sueldoQ) || 0;
    let cargos = (P.cargos && P.cargos.length) ? JSON.parse(JSON.stringify(P.cargos)) : cargosDefault(emp, sueldo);
    const S = sumaCargos(cargos); if (S > 0 && Math.abs(S - sueldo) > 0.004) cargos.forEach(c => c.monto = r2(c.monto * sueldo / S)); if (cargos.length === 1) cargos[0].monto = sueldo;
    const hist = (P.hist || []).slice(-80); if (ant !== sueldo) hist.push({ t: new Date().toISOString(), txt: ant ? "Sueldo quincenal " + money(ant) + " → " + money(sueldo) : "Alta en nómina quincenal con " + money(sueldo) });
    await st.db.collection("nominaQ").doc(empId).set({ ...P, sueldoQ: r2(sueldo), cargos, hist, actualizado: new Date().toISOString() });
  }
  function seccionExp(e) {
    const P = st.nq[e.id] || { sueldoQ: 0, fiscalQ: 0, bonoQ: 0, cargos: [] };
    const sec = el("section", { class: "x-sec" }); sec.append(el("h3", { text: "Nómina quincenal · sueldo y reparto del costo" }));
    const obrasOpts = () => st.obras.filter(o => o.id !== GEN && o.activa !== false).sort((a, b) => obraName(a.id).localeCompare(obraName(b.id), "es"));
    let C = JSON.parse(JSON.stringify((P.cargos && P.cargos.length) ? P.cargos : cargosDefault(e, Number(P.sueldoQ) || 0)));
    const fisc = el("input", { type: "number", min: "0", step: "0.01", value: String(P.fiscalQ || 0) }), bono = el("input", { type: "number", min: "0", step: "0.01", value: String(P.bonoQ || 0) });
    const tot = el("b"), lista = el("div", { class: "qc-list" }), err = el("p", { class: "err", hidden: true });
    const pinta = () => {
      lista.innerHTML = ""; tot.textContent = money(sumaCargos(C)) + " quincenal · diario " + money(sumaCargos(C) / 15);
      C.forEach((c, i) => {
        const row = el("div", { class: "card", style: "padding:10px;margin:8px 0;display:grid;gap:8px" });
        const dest = el("select"); dest.append(el("option", { value: "admon", text: "Administración (gabinete) · oficina central" })); obrasOpts().forEach(o => dest.append(el("option", { value: "o:" + o.id, text: obraName(o.id) + " · indirecto de obra" })));
        dest.value = c.t === "obra" ? "o:" + c.ob : "admon";
        dest.onchange = () => { C[i] = dest.value === "admon" ? { t: "admon", monto: c.monto, div: { hotel: 50, industrial: 50 }, obras: { hotel: [], industrial: [] } } : { t: "obra", ob: dest.value.slice(2), monto: c.monto }; pinta(); };
        const mo = el("input", { type: "number", min: "0", step: "0.01", value: String(c.monto || 0), style: "max-width:140px" }); mo.oninput = () => { c.monto = Number(mo.value) || 0; tot.textContent = money(sumaCargos(C)) + " quincenal · diario " + money(sumaCargos(C) / 15); };
        const del = el("button", { class: "btn ghost small", type: "button", text: "Quitar", onclick: () => { C.splice(i, 1); pinta(); } });
        row.append(el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;align-items:end" }, el("div", { class: "f", style: "flex:1;min-width:220px" }, el("label", { text: "Se carga a" }), dest), el("div", { class: "f" }, el("label", { text: "Monto quincenal" }), mo), C.length > 1 ? del : null));
        if (c.t === "admon") {
          c.div = c.div || { hotel: 50, industrial: 50 }; c.obras = c.obras || { hotel: [], industrial: [] };
          const dvs = el("div", { style: "display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))" });
          ["hotel", "industrial"].forEach(dk => {
            const box = el("div", { style: "border:1px solid var(--line);padding:8px" }), pi = el("input", { type: "number", min: "0", max: "100", step: "1", value: String(c.div[dk] ?? 0), style: "max-width:80px" });
            pi.oninput = () => { c.div[dk] = Number(pi.value) || 0; };
            box.append(el("div", { style: "display:flex;gap:8px;align-items:center" }, el("b", { text: DIVS[dk] }), pi, el("span", { text: "% del sueldo" })));
            const L = c.obras[dk] = c.obras[dk] || [];
            L.forEach((x, j) => { const s2 = el("select"); s2.append(el("option", { value: "", text: "Elige obra…" })); obrasOpts().forEach(o => s2.append(el("option", { value: o.id, text: obraName(o.id) }))); s2.value = x.ob || ""; s2.onchange = () => x.ob = s2.value;
              const p2 = el("input", { type: "number", min: "0", max: "100", step: "1", value: String(x.pct || 0), style: "max-width:70px" }); p2.oninput = () => x.pct = Number(p2.value) || 0;
              box.append(el("div", { style: "display:flex;gap:6px;align-items:center;margin-top:6px" }, s2, p2, el("span", { text: "%" }), el("button", { class: "btn ghost small", type: "button", text: "×", "aria-label": "Quitar obra", onclick: () => { L.splice(j, 1); pinta(); } }))); });
            box.append(el("button", { class: "btn ghost small", type: "button", text: "+ Obra", style: "margin-top:6px", onclick: () => { L.push({ ob: "", pct: 0 }); pinta(); } }),
              el("p", { class: "hint", style: "margin:4px 0 0", text: "Reparte el " + DIVS[dk] + " entre obras (debe sumar 100 %). Si no eliges obras, queda en oficina central de " + DIVS[dk] + "." }));
            dvs.append(box); });
          row.append(dvs);
        }
        lista.append(row);
      });
    };
    pinta();
    const guardar = el("button", { class: "btn", type: "button", text: "Guardar sueldo y reparto" });
    guardar.onclick = async () => { err.hidden = true;
      const prob = []; if (!C.length) prob.push("agrega a dónde se carga el sueldo"); if (!(sumaCargos(C) > 0)) prob.push("el sueldo quincenal debe ser mayor a 0");
      C.forEach(c => { if (c.t === "obra" && !c.ob) prob.push("elige la obra"); if (c.t === "admon") { const sd = pctN(c.div.hotel) + pctN(c.div.industrial); if (Math.abs(sd - 100) > 0.01) prob.push("Hotelería + Industrial deben sumar 100 % (hoy " + sd + " %)");
        ["hotel", "industrial"].forEach(dk => { const L = (c.obras[dk] || []).filter(x => x.ob || x.pct); const s = L.reduce((t, x) => t + pctN(x.pct), 0); if (L.some(x => !x.ob)) prob.push("elige la obra en " + DIVS[dk]); if (L.length && Math.abs(s - 100) > 0.01) prob.push("las obras de " + DIVS[dk] + " deben sumar 100 % (hoy " + s + " %)"); c.obras[dk] = L; }); } });
      const fq = r2(Number(fisc.value) || 0), sq = r2(sumaCargos(C)); if (fq > sq) prob.push("Santander no puede ser mayor al sueldo");
      if (prob.length) { err.textContent = "Revisa: " + [...new Set(prob)].join("; ") + "."; err.hidden = false; return; }
      const ant = st.nq[e.id] || {}, hist = (ant.hist || []).slice(-80), cambios = [];
      if ((Number(ant.sueldoQ) || 0) !== sq) cambios.push("sueldo " + money(ant.sueldoQ || 0) + " → " + money(sq)); if ((Number(ant.fiscalQ) || 0) !== fq) cambios.push("Santander " + money(ant.fiscalQ || 0) + " → " + money(fq));
      const bq = r2(Number(bono.value) || 0); if ((Number(ant.bonoQ) || 0) !== bq) cambios.push("bono fijo " + money(ant.bonoQ || 0) + " → " + money(bq));
      if (JSON.stringify(ant.cargos || []) !== JSON.stringify(C)) cambios.push("reparto: " + destinoTxt({ cargos: C }));
      if (cambios.length) hist.push({ t: new Date().toISOString(), txt: cambios.join(" · ") });
      guardar.disabled = true;
      try { await st.db.collection("nominaQ").doc(e.id).set({ sueldoQ: sq, fiscalQ: fq, bonoQ: bq, cargos: C, hist, actualizado: new Date().toISOString() }); toast("Nómina quincenal guardada: " + fullName(e) + "."); }
      catch (x) { err.textContent = writeErr(x); err.hidden = false; } finally { guardar.disabled = false; } };
    sec.append(el("div", { class: "x-grid" }, el("div", null, el("span", { class: "label", text: "Sueldo quincenal (suma del reparto)" }), tot)),
      el("div", { class: "fgrid", style: "margin-top:8px" }, el("div", { class: "f" }, el("label", { text: "Santander · nómina fiscal por quincena" }), fisc), el("div", { class: "f" }, el("label", { text: "Bono fijo por quincena" }), bono)),
      el("span", { class: "label", style: "display:block;margin-top:10px", text: "¿A dónde se carga el costo?" }), lista,
      el("button", { class: "btn ghost small", type: "button", text: "+ Otra obra o administración", onclick: () => { C.push({ t: "obra", ob: "", monto: 0 }); pinta(); } }),
      err, el("div", { class: "dlg-actions" }, guardar));
    const H = (P.hist || []).slice().reverse();
    if (H.length) sec.append(el("span", { class: "label", style: "display:block;margin-top:12px", text: "Historial de sueldo quincenal" }), el("ul", { class: "x-tl" }, ...H.slice(0, 20).map(h => el("li", null, el("span", { class: "mono", text: fmtD(String(h.t).slice(0, 10)) }), " · " + h.txt))));
    return sec;
  }

  /* ---------- Pagos › De la quincena: cómo sale el dinero, autorización, reporte y Excel de dispersión ---------- */
  function divFrac(P) { const C = (P && P.cargos) || []; const S = sumaCargos(C); const out = { hotel: 0, industrial: 0 }; if (!S) return { hotel: .5, industrial: .5 };
    C.forEach(c => { const p = (Number(c.monto) || 0) / S; if (c.t === "obra") { out[obraDiv(c.ob) || "hotel"] += p; return; } const D = c.div || {}, sd = pctN(D.hotel) + pctN(D.industrial) || 100; out.hotel += p * pctN(D.hotel) / sd; out.industrial += p * pctN(D.industrial) / sd; }); return out; }
  function pagosQ(Q) {
    const by = (k, f) => Q.rows.reduce((t, x) => { const d = divFrac(x.P); return { hotel: t.hotel + x[k] * d.hotel * (f || 1), industrial: t.industrial + x[k] * d.industrial * (f || 1) }; }, { hotel: 0, industrial: 0 });
    const san = by("fiscal"), est = by("est"), com = by("com");
    const nS = Q.rows.filter(x => x.fiscal > 0).length, nE = Q.rows.filter(x => x.est > 0).length;
    return [{ t: "Santander · nómina fiscal", h: "Monto fijo por persona; no genera comisión", by: san, tot: Q.T.fiscal, res: nS + " persona(s)" },
      { t: "Transferencia por estrategia", h: "Se manda a la dispersora: monto + comisión", by: { hotel: est.hotel + com.hotel, industrial: est.industrial + com.industrial }, com, tot: r2(Q.T.est + Q.T.com), res: nE + " persona(s) · comisión " + money(Q.T.com) }];
  }
  function renderPagosQ() {
    const root = $("#pq-root"); if (!root || !st.isAdmin) return;
    if (root.dataset.armado !== "1") { root.dataset.armado = "1";
      root.append(el("div", { class: "sheet-head" }, el("div", null, el("h2", { text: "Pagos de la quincena" }), el("p", { text: "Nómina quincenal de administración, residentes y directores: lo que sale por Santander (fiscal, fijo) y por estrategia (con comisión). Manuel autoriza; después se imprime el reporte para contabilidad y se descarga el Excel de dispersión para Dulce." })),
          el("div", { class: "dlg-actions" }, el("button", { class: "btn", type: "button", text: "🏦 Resumen por cuenta", title: "Formato final para Sanay", onclick: () => openReport(repCuentasQ()) }), el("button", { class: "btn ghost", type: "button", text: "Reporte de pagos (PDF)", onclick: () => openReport(repPagosQ()) }), el("button", { class: "btn ghost", type: "button", text: "Excel de dispersión", onclick: () => excelDispQ() }), el("button", { class: "btn ghost", type: "button", text: "Ver nómina quincenal", onclick: () => A.showSheet("quincena") }))),
        el("div", { class: "bar" }, el("div", { class: "f" }, el("label", { text: "Quincena de pago" }), el("div", { class: "week-nav" },
          el("button", { class: "btn ghost small", type: "button", "aria-label": "Quincena anterior", text: "◀", onclick: () => { st.q.id = qMove(st.q.id, -1); subQ(); renderTodo(); } }), el("span", { class: "week-lbl", id: "pq-lbl" }),
          el("button", { class: "btn ghost small", type: "button", "aria-label": "Quincena siguiente", text: "▶", onclick: () => { st.q.id = qMove(st.q.id, 1); subQ(); renderTodo(); } }),
          el("button", { class: "btn ghost small", type: "button", text: "Actual", onclick: () => { st.q.id = qidOf(iso(new Date())); subQ(); renderTodo(); } })))),
        el("div", { id: "pq-status" }), el("div", { class: "qg", id: "pq-kpis" }),
        el("div", { class: "k-sec" }, el("h3", { text: "¿Cómo sale el dinero esta quincena?" }), el("div", { class: "tscroll", style: "margin-top:8px" }, el("table", { class: "t" }, el("thead", null, el("tr", null, ...["Forma de pago", "Hotelería", "Industrial", "Total", "Qué incluye"].map((t, i) => el("th", { class: i && i < 4 ? "num" : null, text: t })))), el("tbody", { id: "pq-res" })))),
        el("div", { class: "k-sec" }, el("h3", { text: "Por persona" }), el("div", { class: "tscroll", style: "margin-top:8px" }, el("table", { class: "t" }, el("thead", null, el("tr", null, ...["Colaborador", "Días pagados", "Santander", "Estrategia", "Comisión", "Total a dispersar", "Cuenta para dispersión"].map((t, i) => el("th", { class: i && i < 6 ? "num" : null, text: t })))), el("tbody", { id: "pq-per" })))));
    }
    const Q = calcQ(st.q.id), aut = st.qAut[st.q.id], lock = !!(aut && aut.autorizado);
    $("#pq-lbl").textContent = qLbl(st.q.id) + " · pago " + fmtD(Q.r.pago);
    estadoBox($("#pq-status"), Q, aut, lock); globos($("#pq-kpis"), Q);
    const rb = $("#pq-res"); rb.innerHTML = ""; const C = pagosQ(Q);
    C.forEach(c => rb.append(el("tr", null, el("td", null, el("div", { class: "nm", text: c.t }), el("div", { class: "sub", text: c.h })), el("td", { class: "num", text: money(c.by.hotel) }), el("td", { class: "num", text: money(c.by.industrial) }), el("td", { class: "num nm", text: money(c.tot) }), el("td", { class: "sub", text: c.res }))));
    rb.append(el("tr", { class: "sumrow" }, el("td", { text: "TOTAL QUE SALE ESTA QUINCENA" }), el("td", { class: "num", text: money(C.reduce((t, c) => t + c.by.hotel, 0)) }), el("td", { class: "num", text: money(C.reduce((t, c) => t + c.by.industrial, 0)) }), el("td", { class: "num", text: money(Q.T.costo) }), el("td")));
    const pb = $("#pq-per"); pb.innerHTML = "";
    Q.rows.forEach(x => { const cu = x.e.cuenta ? (x.e.banco ? x.e.banco + " · " : "") + x.e.cuenta + (x.e.titularCuenta ? " · " + x.e.titularCuenta : "") : null;
      pb.append(el("tr", null, el("td", null, el("div", { class: "nm", text: fullName(x.e) }), el("div", { class: "sub", text: x.e.categoria || "" })), el("td", { class: "num", text: String(x.dias) }), el("td", { class: "num", text: x.fiscal ? money(x.fiscal) : "—" }),
        el("td", { class: "num" }, el("div", { text: money(x.est) }), x.contra ? el("div", { class: "sub", style: "color:#A12A1F", text: "saldo en contra " + money(x.contra) }) : null), el("td", { class: "num", text: x.com ? money(x.com) : "—" }), el("td", { class: "num nm", text: money(x.costo) }),
        el("td", null, cu ? el("span", { class: "sub", text: cu }) : el("span", { class: "pill warn", text: "Sin cuenta: captúrala en su expediente" })))); });
  }
  function estadoBox(sx, Q, aut, lock) {
    sx.innerHTML = ""; const box = el("div", { class: "notice" + (lock ? " pg-ok" : " bad") });
    if (lock) { box.append(el("b", { text: "Quincena autorizada" }), " por " + (aut.porNombre || "Manuel") + " el " + fechaHora(aut.en) + " · total " + money(aut.totales ? aut.totales.costo : Q.T.costo) + ". Se cargó al Centro de costos. ");
      if (aut.totales && Math.abs(aut.totales.costo - Q.T.costo) > 0.5) box.append(el("div", { class: "err", text: "Ojo: los montos cambiaron después de autorizar (hoy suman " + money(Q.T.costo) + ")." }));
      if (st.isOwner) box.append(btnArmado("Reabrir para cambios", "¿Reabrir? Se quita la autorización", async () => { await st.db.collection("autorizacionQuincenas").doc(st.q.id).delete(); toast("Quincena reabierta."); })); }
    else { const sinC = Q.rows.filter(x => x.sinConfig).length, sinR = Q.rows.filter(x => x.sinReg).length;
      box.append(el("b", { text: "Pendiente de autorizar. " }), "Revisa la lista de asistencia, ajustes y cuentas de cada persona." + (sinC ? " Hay " + sinC + " persona(s) sin sueldo o reparto." : "") + (sinR ? " " + sinR + " persona(s) tienen días sin registro en la lista." : "") + " ");
      if (st.isOwner) box.append(btnArmado("Autorizar quincena (" + money(Q.T.costo) + ")", "Confirmar autorización de " + money(Q.T.costo), () => autorizar(Q)));
      else box.append(el("span", { class: "sub", text: " Solo Manuel puede autorizar." })); }
    sx.append(box);
  }
  async function excelDispQ() {
    const dl = window.CASYCO_API && window.CASYCO_API.use ? await window.CASYCO_API.use("downloads") : null; if (!dl) { toast("La descarga no está disponible en esta vista."); return; }
    const Q = calcQ(st.q.id), tit = "NÓMINA QUINCENAL · " + qLbl(st.q.id).toUpperCase() + " · PAGO " + fmtD(Q.r.pago);
    const E = Q.rows.filter(x => x.est > 0).sort((a, b) => sortName(a.e).localeCompare(sortName(b.e), "es")), F = Q.rows.filter(x => x.fiscal > 0).sort((a, b) => sortName(a.e).localeCompare(sortName(b.e), "es"));
    const disp = r2(E.reduce((t, x) => t + x.est, 0)), com = r2(E.reduce((t, x) => t + x.com, 0));
    const sheets = [{ name: "ESTRATEGIA", rows: [[tit], ["NOMBRE", "CLABE", "BANCO", "MONTO"], ...E.map(x => [x.e.titularCuenta || fullName(x.e).toUpperCase(), x.e.cuenta || "SIN CUENTA", x.e.banco || (A.cuentaInfo && x.e.cuenta ? A.cuentaInfo(x.e.cuenta).banco || "" : ""), x.est]), [], ["", "", "TOTAL DEPOSITADO", r2(disp + com)], ["", "-", "COMISION", com], ["", "-", "MONTO POR DISPERSION", disp]] },
      { name: "SANTANDER", rows: [[tit], ["EMPLEADO", "CURP", "CUENTA", "MONTO"], ...F.map(x => [fullName(x.e).toUpperCase(), x.e.curp || "", x.e.cuenta || "", x.fiscal]), [], ["", "", "TOTAL", r2(F.reduce((t, x) => t + x.fiscal, 0))]] }];
    try { await dl.save({ filename: "Dispersion_quincena_" + st.q.id + ".xlsx", data: A.xlsxBlob(sheets) }); toast("Excel de dispersión descargado."); } catch (x) { toast(x && x.code === "declined" ? "Descarga cancelada." : "No se pudo descargar el Excel."); }
  }
  function repPagosQ() {
    const id = st.q.id; return { titulo: "Pagos de la quincena", file: "Pagos_quincena_" + id, build: async logo => {
      const Q = calcQ(id), C = pagosQ(Q);
      const res = C.map(c => ({ cells: [c.t, money(c.by.hotel), money(c.by.industrial), money(c.tot), c.res] })).concat([{ cls: "rp-t", cells: ["TOTAL QUE SALE", money(C.reduce((t, c) => t + c.by.hotel, 0)), money(C.reduce((t, c) => t + c.by.industrial, 0)), money(Q.T.costo), ""] }]);
      const per = Q.rows.map(x => ({ cells: [fullName(x.e), x.dias, x.fiscal ? money(x.fiscal) : "—", money(x.est) + (x.contra ? " (en contra " + money(x.contra) + ")" : ""), x.com ? money(x.com) : "—", money(x.costo)] }))
        .concat([{ cls: "rp-t", cells: ["TOTAL", "", money(Q.T.fiscal), money(Q.T.est), money(Q.T.com), money(Q.T.costo)] }]);
      return repShell({ titulo: "AUTORIZACIÓN DE PAGOS DE LA QUINCENA", sub: qLbl(id) + " · pago " + fmtD(Q.r.pago), kpi: [["Santander", money(Q.T.fiscal)], ["Estrategia", money(Q.T.est)], ["Comisión", money(Q.T.com)], ["Total a dispersar", money(Q.T.costo)]],
        body: secHTML("¿Cómo sale el dinero?", tblHTML([{ t: "Forma de pago" }, { t: "Hotelería", c: "n" }, { t: "Industrial", c: "n" }, { t: "Total", c: "n" }, { t: "Qué incluye" }], res))
          + secHTML("Por persona", tblHTML([{ t: "Colaborador" }, { t: "Días", c: "n" }, { t: "Santander", c: "n" }, { t: "Estrategia", c: "n" }, { t: "Comisión", c: "n" }, { t: "Total", c: "n" }], per)),
        firmas: [[st.rep.reviso, "ELABORÓ"], [st.rep.contab, "RECIBE CONTABILIDAD"], [st.rep.autorizo, "AUTORIZÓ"]],
        foot: "Santander = nómina fiscal fija de cada persona; las faltas y descuentos se ajustan en lo que se paga por estrategia. La comisión se calcula solo sobre lo de estrategia." }, logo); } };
  }

  /* ---------- Resumen de pagos por cuenta de la quincena (formato para Sanay; va aparte del semanal) ---------- */
  function repCuentasQ() {
    const id = st.q.id; return { titulo: "Resumen de pagos por cuenta · quincena", file: "Resumen_pagos_por_cuenta_quincena_" + id, build: async logo => {
      const Q = calcQ(id), pT = num(Q.pct * 100, 1) + "%", aut = (st.qAut || {})[id];
      const parte = (k, d) => Q.rows.map(x => ({ x, v: r2(x[k] * divFrac(x.P)[d]) })).filter(y => y.v > 0);
      const CU = [{ t: "Santander fiscal", h: "Sin comisión · monto fijo por persona", col: "#E07B39", k: "fiscal", com: false },
        { t: "Banorte", h: "Estrategia · con comisión " + pT, col: "#1F3A5F", k: "est", com: true }].map(c => {
        const by = {}; ["hotel", "industrial"].forEach(d => { const L = parte(c.k, d); const base = r2(L.reduce((t, y) => t + y.v, 0)); by[d] = { L, base, com: c.com ? r2(base * Q.pct) : 0 }; });
        const base = r2(by.hotel.base + by.industrial.base), com = r2(by.hotel.com + by.industrial.com); return { ...c, by, base, com, total: r2(base + com) }; });
      const act = CU.filter(c => c.total > 0), total = r2(act.reduce((t, c) => t + c.total, 0)), pc = v => total ? v / total * 100 : 0;
      const est = '<div class="rp-blk" style="border:2px solid #1a1a1a;padding:8px 10px;font-weight:700;letter-spacing:.5px">' + (aut && aut.autorizado ? "QUINCENA AUTORIZADA por " + esc(st.rep.autorizo) + " · " + esc(fechaHora(aut.en)) : "PENDIENTE DE AUTORIZACIÓN — no dispersar hasta que Manuel autorice") + "</div>";
      const big = '<div style="text-align:center;margin:8px 0 4px"><div style="font-size:12px;color:#555;letter-spacing:.5px">TOTAL QUE SALE ESTA QUINCENA</div><div style="font-size:30px;font-weight:800">' + money(total) + '</div><div style="font-size:11px;color:#555">incluye ' + money(act.reduce((t, c) => t + c.com, 0)) + " de comisión " + pT + "</div></div>";
      const bar = '<div style="display:flex;height:24px;border-radius:6px;overflow:hidden;margin:6px 0">' + act.map(c => '<div style="width:' + pc(c.total).toFixed(2) + "%;background:" + c.col + '"></div>').join("") + '</div><div style="display:flex;flex-wrap:wrap;gap:6px 14px;font-size:11px">' + act.map(c => '<span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + c.col + ';margin-right:5px"></i>' + esc(c.t) + " · " + num(pc(c.total), 1) + "%</span>").join("") + "</div>";
      const cards = '<div style="display:grid;grid-template-columns:repeat(' + (act.length || 1) + ',1fr);gap:8px;margin-top:12px">' + act.map(c => '<div style="border:1px solid #ccc;border-top:5px solid ' + c.col + ';border-radius:8px;padding:8px 10px"><div style="font-size:11px;color:#555">' + esc(c.t) + '</div><div style="font-size:18px;font-weight:700">' + money(c.total) + '</div><div style="font-size:10.5px;color:#555">' + (c.com ? money(c.base) + " + comisión " + money(c.com) : esc(c.h)) + '</div><div style="font-size:10.5px;color:#555;margin-top:3px">Hotelería ' + money(c.by.hotel.base + c.by.hotel.com) + " · Industrial " + money(c.by.industrial.base + c.by.industrial.com) + "</div></div>").join("") + "</div>";
      const B = CU[1]; const fR = ["hotel", "industrial"].filter(d => B.by[d].base > 0).map(d => ({ cells: ["Banorte", divLbl(d), money(B.by[d].base), money(B.by[d].com), money(B.by[d].base + B.by[d].com)] }));
      if (fR.length) fR.push({ cls: "rp-t", cells: [{ v: "TOTAL A FACTURAR", span: 2 }, money(B.base), money(B.com), money(B.total)] });
      let body = est + secHTML("Total de la quincena por cuenta", big + bar + cards) + (fR.length ? secHTML("Para facturar (Banorte, comisión " + pT + ")", tblHTML([{ t: "Cuenta" }, { t: "División" }, { t: "Monto", c: "n" }, { t: "Comisión", c: "n" }, { t: "Total a facturar", c: "n" }], fR)) : "");
      act.forEach((c, i) => { const rows = []; ["hotel", "industrial"].forEach(d => { const x = c.by[d]; if (!x.L.length) return; rows.push({ cls: "rp-s", cells: [divLbl(d).toUpperCase(), "", ""] });
          x.L.sort((a, b) => sortName(a.x.e).localeCompare(sortName(b.x.e), "es")).forEach(y => { const f = divFrac(y.x.P)[d]; rows.push({ cells: [fullName(y.x.e), f < .999 ? num(f * 100, 0) + "% de " + money(y.x[c.k]) : "", money(y.v)] }); });
          if (x.com) rows.push({ cells: ["Comisión " + pT, "sobre " + money(x.base), money(x.com)] }); rows.push({ cls: "rp-s", cells: [{ v: "Subtotal " + divLbl(d), span: 2 }, money(x.base + x.com)] }); });
        rows.push({ cls: "rp-t", cells: [{ v: "TOTAL " + c.t.toUpperCase(), span: 2 }, money(c.total)] });
        body += secHTML((i + 1) + " · " + c.t + " — " + c.h, tblHTML([{ t: "Colaborador" }, { t: "Nota" }, { t: "Monto", c: "n" }], rows)); });
      return repShell({ titulo: "RESUMEN DE PAGOS POR CUENTA · QUINCENA", sub: qLbl(id) + " · pago " + fmtD(Q.r.pago), body,
        firmas: [[st.rep.reviso, "ELABORÓ"], [st.rep.contab, "RECIBE PARA DISPERSIÓN"], [st.rep.autorizo, "AUTORIZÓ"]],
        foot: "Resumen propio de la nómina quincenal (no se mezcla con los pagos de la semana). Lo de administración se reparte entre Hotelería e Industrial con el % de cada colaborador." }, logo); } };
  }

  /* ---------- reporte de la quincena (formato DIC) ---------- */
  function repQ(obra) {
    if (obra) return repQObra(obra);
    const id = st.q.id; return { titulo: "Nómina quincenal", land: true, file: "Nomina_quincenal_" + id, build: async logo => {
      const Q = calcQ(id), m = v => v ? money(v) : "—";
      const H = [{ t: "#" }, { t: "Colaborador" }, { t: "Puesto" }, { t: "División" }, { t: "Obras (% del sueldo)" }, { t: "Sueldo quinc.", c: "n" }, { t: "Días", c: "n" }, { t: "Ajustes", c: "n" }, { t: "Viáticos", c: "n" }, { t: "Santander", c: "n" }, { t: "Total estrategia", c: "n" }, { t: "Firma" }];
      const L = Q.rows.slice().sort((a, b) => (a.grupo === "admon" ? 0 : 1) - (b.grupo === "admon" ? 0 : 1) || (a.grupo === "admon" ? "" : obraName(a.grupo)).localeCompare(b.grupo === "admon" ? "" : obraName(b.grupo), "es") || sortName(a.e).localeCompare(sortName(b.e), "es"));
      const S = k => L.reduce((t, x) => t + x[k], 0);
      const rows = L.map((x, n) => { const aj = r2(x.heImp - x.descMin + x.bono + x.prest - x.desc); return { cells: [n + 1, fullName(x.e), x.e.categoria || "", ...(() => { const RS = resumenReparto(x.P); return RS ? [RS.div.join(" · "), RS.obras.join(" · ")] : ["—", "Sin reparto"]; })(), money(x.sq), x.dias + (x.f ? " (" + x.f + " F)" : ""), aj ? (aj > 0 ? "+" : "−") + money(Math.abs(aj)) : "—", x.via ? money(x.via) : "—", m(x.fiscal), money(x.est), ""] }; });
      rows.push({ cls: "rp-s", cells: [{ v: "Totales", span: 5 }, money(S("sq")), "", money(r2(S("heImp") - S("descMin") + S("bono") + S("prest") - S("desc"))), S("via") ? money(S("via")) : "—", money(S("fiscal")), money(S("est")), ""] });
      rows.push({ cls: "rp-t", cells: [{ v: "Total a transferir por estrategia (+ " + num(Q.pct * 100, 1) + "% comisión)", span: 10 }, money(r2(S("est") * (1 + Q.pct))), ""] });
      let body = secHTML("Nómina quincenal completa", tblHTML(H, rows, { empty: "Sin personal en nómina quincenal." }));
      const R = {}; Q.cargos.forEach(c => { const k = c.ob ? obraName(c.ob) : "Oficina central · " + divLbl(c.div); R[k] = (R[k] || 0) + c.monto; });
      body += secHTML("Reparto del costo (Centro de costos, con comisión)", tblHTML([{ t: "Obra / oficina" }, { t: "Monto", c: "n" }], Object.keys(R).sort().map(k => ({ cells: [k, money(R[k])] })).concat([{ cls: "rp-t", cells: ["TOTAL", money(Q.T.costo)] }])));
      const F = Q.rows.filter(x => x.fiscal > 0);
      body += secHTML("Nómina fiscal · Santander", tblHTML([{ t: "Colaborador" }, { t: "Puesto" }, { t: "Santander", c: "n" }], F.map(x => ({ cells: [fullName(x.e), x.e.categoria || "", money(x.fiscal)] })).concat([{ cls: "rp-t", cells: [{ v: "TOTAL SANTANDER", span: 2 }, money(Q.T.fiscal)] }])));
      return repShell({ titulo: "NÓMINA QUINCENAL · CONTROL INTERNO", sub: qLbl(id), land: true,
        kv: [["Periodo:", fmtD(Q.r.ini) + " al " + fmtD(Q.r.fin) + " · pago " + fmtD(Q.r.pago)], ["Cálculo:", "diario = sueldo ÷ 15 · hora = diario ÷ 8 · hora extra = hora × 2"], ["Estado:", st.qAut[id] ? "Autorizada" : "Pendiente de autorizar"]],
        kpi: [["Total quincena", money(Q.T.total)], ["Santander", money(Q.T.fiscal)], ["Estrategia", money(Q.T.est)], ["Comisión", money(Q.T.com)], ["Total a dispersar", money(Q.T.costo)]],
        body, firmas: [[st.rep.reviso, "ELABORÓ"], [st.rep.contab, "REVISÓ"], [st.rep.autorizo, "AUTORIZÓ"]],
        foot: "Total = días pagados × diario + horas extra − retardos y salidas + bono + préstamo − descuento. Santander = nómina fiscal; el resto se paga por estrategia más comisión." }, logo); } };
  }

  /* reporte de una obra: su gente completa y la parte proporcional de administración que le toca */
  function repQObra(ob) {
    const id = st.q.id; return { titulo: "Nómina quincenal · " + obraName(ob), land: true, file: "Nomina_quincenal_" + id + "_" + obraName(ob).replace(/\W+/g, "_"), build: async logo => {
      const Q = calcQ(id), L = Q.rows.map(x => ({ x, f: fracObra(x.P, ob) })).filter(y => y.f > 0).sort((a, b) => (a.x.grupo === "admon" ? 1 : 0) - (b.x.grupo === "admon" ? 1 : 0) || sortName(a.x.e).localeCompare(sortName(b.x.e), "es"));
      const H = [{ t: "#" }, { t: "Colaborador" }, { t: "Puesto" }, { t: "Tipo" }, { t: "% a esta obra", c: "n" }, { t: "Días", c: "n" }, { t: "Total quincena", c: "n" }, { t: "Santander", c: "n" }, { t: "Estrategia", c: "n" }, { t: "Comisión", c: "n" }, { t: "Costo para la obra", c: "n" }];
      const T = { total: 0, fiscal: 0, est: 0, com: 0, costo: 0 };
      const rows = L.map((y, n) => { const x = y.x, k = v => r2(v * y.f); ["total", "fiscal", "est", "com", "costo"].forEach(c => T[c] += k(x[c]));
        return { cells: [n + 1, fullName(x.e), x.e.categoria || "", x.grupo === "admon" ? "Administración (proporcional)" : "Personal de la obra", num(y.f * 100, 1) + " %", x.dias, money(k(x.total)), k(x.fiscal) ? money(k(x.fiscal)) : "—", money(k(x.est)), k(x.com) ? money(k(x.com)) : "—", money(k(x.costo))] }; });
      rows.push({ cls: "rp-t", cells: [{ v: "TOTAL " + obraName(ob).toUpperCase(), span: 6 }, money(T.total), money(T.fiscal), money(T.est), money(T.com), money(T.costo)] });
      const obraL = L.filter(y => y.x.grupo !== "admon"), admL = L.filter(y => y.x.grupo === "admon"), sum = A2 => A2.reduce((t, y) => t + y.x.costo * y.f, 0);
      return repShell({ titulo: "NÓMINA QUINCENAL · " + obraName(ob).toUpperCase(), sub: qLbl(id), land: true,
        kv: [["Periodo:", fmtD(Q.r.ini) + " al " + fmtD(Q.r.fin) + " · pago " + fmtD(Q.r.pago)], ["Incluye:", "el personal quincenal de la obra completo y la parte proporcional de administración (gabinete) que se carga a esta obra"], ["Estado:", st.qAut[id] ? "Autorizada" : "Pendiente de autorizar"]],
        kpi: [["Personal de la obra", money(sum(obraL))], ["Administración proporcional", money(sum(admL))], ["Costo total para la obra", money(T.costo)]],
        body: secHTML("Detalle por persona", tblHTML(H, rows, { empty: "Esta obra no tiene nómina quincenal cargada." })), firmas: [[st.rep.reviso, "ELABORÓ"], [st.rep.contab, "REVISÓ"], [st.rep.autorizo, "AUTORIZÓ"]],
        foot: "Montos proporcionales al % del sueldo de cada persona que se carga a esta obra (según su reparto en el expediente). Costo para la obra = Santander + estrategia + comisión." }, logo); } };
  }

  /* ---------- importar desde el Excel de nómina quincenal ---------- */
  const TIT = /^(ing|lic|arq|c\.p|cp|dr|mtro|sr|sra)(\.\s*|\s+)/i;
  const cap = t => String(t || "").toLowerCase().replace(/(^|\s)\S/g, s => s.toUpperCase());
  function partirNombre(t) { const w = String(t || "").replace(TIT, "").replace(/\./g, " ").trim().split(/\s+/).filter(Boolean).map(cap);
    if (w.length >= 4) return { nombre: w.slice(0, w.length - 2).join(" "), apPaterno: w[w.length - 2], apMaterno: w[w.length - 1] };
    if (w.length === 3) return { nombre: w[0], apPaterno: w[1], apMaterno: w[2] }; if (w.length === 2) return { nombre: w[0], apPaterno: w[1], apMaterno: "" }; return { nombre: w[0] || "", apPaterno: "", apMaterno: "" }; }
  const NOTOK = ["ing", "lic", "arq", "cp", "dr", "mtro", "sr", "sra", "de", "la", "del"];
  const toks = t => norm(String(t || "").replace(TIT, "")).replace(/[^a-z ]/g, " ").split(/\s+/).filter(x => x.length > 1 && !NOTOK.includes(x));
  const mismo = (a, b) => { const A = toks(a), B = toks(b); if (A.length < 2 || B.length < 2) return false; const [s, l] = A.length <= B.length ? [A, B] : [B, A]; return s.every(x => l.includes(x)) || s.filter(x => l.includes(x)).length >= 3; };
  function obraDeEtiqueta(lbl) { const t = toks(lbl).filter(x => !["obra", "de", "la", "el", "oc", "hhb"].includes(x)); if (/admin|gabinete/.test(norm(lbl))) return "admon";
    let best = "", bs = 0; st.obras.filter(o => o.id !== GEN).forEach(o => { const h = norm(obraName(o.id) + " " + o.id + " " + (o.nombre || "") + " " + (o.clave || "")); let s = t.filter(x => h.includes(x)).length;
      if (/oc\b/.test(norm(lbl)) && /oc/.test(o.id)) s += .5; if (/acabados/.test(h) && !/acabados/.test(norm(lbl))) s -= .5; if (s > bs) { bs = s; best = o.id; } }); return best; }
  async function importar(file) {
    if (!window.XLSX) { toast("No se pudo cargar el lector de Excel. Revisa tu conexión."); return; }
    let wb; try { wb = XLSX.read(await file.arrayBuffer(), { type: "array" }); } catch (e) { toast("No se pudo leer el archivo."); return; }
    const per = [];
    wb.SheetNames.filter(n => !/santander|total|gasto|pendiente|^hoja/i.test(n)).forEach(n => {
      const A2 = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" });
      const hi = A2.findIndex(r => r.some(c => /^empleado$/i.test(String(c).trim()))); if (hi < 0) return;
      const H = A2[hi].map(c => norm(String(c)).trim()); const col = re => H.findIndex(h => re.test(h));
      const cE = col(/^empleado/), cP = col(/^puesto/), cD = col(/salario diario/), cS = col(/santander/), cB = col(/^bono/), cQ = col(/salario (semanal|quincenal)/);
      let grupo = "", etiqueta = "";
      for (let i = hi + 2; i < A2.length; i++) { const r = A2[i]; const nm = String(r[cE] || "").trim(), b = String(r[cE - 1] || "").trim();
        if (!nm && b && isNaN(Number(b))) { etiqueta = b; grupo = obraDeEtiqueta(b); continue; }
        if (!nm || /total/i.test(nm)) { if (/total de nomina/i.test(r.join(" "))) break; continue; }
        const diario = Number(r[cD]) || 0, sq = diario ? r2(diario * 15) : r2(Number(r[cQ]) || 0); if (!(sq > 0)) continue;
        per.push({ nombre: nm, puesto: String(r[cP] || "").trim(), etiqueta, grupo, sueldo: sq, fiscal: r2(Number(r[cS]) || 0), bono: cB >= 0 ? r2(Number(r[cB]) || 0) : 0, hoja: n }); } });
    if (!per.length) { toast("No encontré personas en el archivo (busco las hojas con la columna «Empleado»)."); return; }
    /* juntar a la misma persona que aparece en varios grupos */
    const P = []; per.forEach(x => { const y = P.find(z => mismo(z.nombre, x.nombre)); if (!y) { P.push({ nombre: x.nombre, puesto: x.puesto, fiscal: x.fiscal, bono: x.bono, partes: [{ etiqueta: x.etiqueta, grupo: x.grupo, monto: x.sueldo }] }); return; }
      if (x.nombre.length > y.nombre.length) y.nombre = x.nombre; y.fiscal = Math.max(y.fiscal, x.fiscal); y.bono = Math.max(y.bono, x.bono); y.partes.push({ etiqueta: x.etiqueta, grupo: x.grupo, monto: x.sueldo }); });
    P.forEach(x => { x.match = st.emps.find(e => e.estado !== "baja" && mismo(fullName(e), x.nombre)) || null; x.ok = true; });
    vistaImport(P, file.name);
  }
  function vistaImport(P, archivo) {
    const d = el("dialog", { class: "xl" }), f = el("form", { class: "dlg" }); d.append(f);
    const ob = () => st.obras.filter(o => o.id !== GEN && o.activa !== false).sort((a, b) => obraName(a.id).localeCompare(obraName(b.id), "es"));
    const tb = el("tbody");
    P.forEach(x => { const chk = el("input", { type: "checkbox", checked: true, "aria-label": "Importar " + x.nombre }); chk.onchange = () => x.ok = chk.checked;
      const partes = el("td"); x.partes.forEach(p => { const s = el("select"); s.append(el("option", { value: "admon", text: "Administración" })); ob().forEach(o => s.append(el("option", { value: o.id, text: obraName(o.id) })));
        s.style.minWidth = "180px"; s.value = p.grupo || "admon"; s.onchange = () => p.grupo = s.value; partes.append(el("div", { style: "display:flex;gap:6px;align-items:center;margin:2px 0" }, el("span", { class: "sub", text: (p.etiqueta || "—") + " →" }), s, el("span", { class: "mono", text: money(p.monto) }))); });
      tb.append(el("tr", null, el("td", null, chk), el("td", null, el("div", { class: "nm", text: x.nombre }), el("div", { class: "sub", text: x.puesto })), partes,
        el("td", { class: "num", text: money(x.partes.reduce((t, p) => t + p.monto, 0)) }), el("td", { class: "num", text: x.fiscal ? money(x.fiscal) : "—" }), el("td", { class: "num", text: x.bono ? money(x.bono) : "—" }),
        el("td", null, x.match ? el("span", { class: "pill warn", title: "Se cambia a nómina quincenal", text: "Ya existe: " + fullName(x.match) + (esQ(x.match) ? "" : " (semanal)") }) : el("span", { class: "pill ok", text: "Nuevo" })))); });
    const msg = el("p", { class: "err", hidden: true });
    f.append(el("h3", { text: "Importar nómina quincenal · " + archivo }),
      el("p", { class: "hint", text: "Revisa a dónde va cada persona. Si alguien ya existe (por ejemplo un residente que estaba en nómina semanal) se cambia a quincenal y se conserva su expediente. El gabinete entra 50 % Hotelería / 50 % Industrial; después ajústalo por persona en su expediente. Las hojas de Santander, totales y gastos no se importan." }),
      el("div", { class: "tscroll", style: "max-height:60vh" }, el("table", { class: "t" }, el("thead", null, el("tr", null, ...["", "Persona", "Se carga a", "Sueldo quincenal", "Santander", "Bono fijo", ""].map(t => el("th", { text: t })))), tb)),
      msg, el("div", { class: "dlg-actions" }, el("button", { class: "btn ghost", type: "button", text: "Cancelar", onclick: () => d.close() }), el("button", { class: "btn", type: "submit", text: "Importar " + P.length + " persona(s)" })));
    f.onsubmit = async ev => { ev.preventDefault(); const L = P.filter(x => x.ok); const btn = f.querySelector("button[type=submit]"); btn.disabled = true; let n = 0;
      try { for (const x of L) {
          const cargos = x.partes.map(p => p.grupo === "admon" || !p.grupo ? { t: "admon", monto: p.monto, div: { hotel: 50, industrial: 50 }, obras: { hotel: [], industrial: [] } } : { t: "obra", ob: p.grupo, monto: p.monto });
          const mayor = cargos.slice().sort((a, b) => b.monto - a.monto)[0]; /* pasa lista donde está la mayor parte de su sueldo */
          const lista = (mayor.t === "obra" ? mayor.ob : OFI()) || (cargos.find(c => c.t === "obra") || {}).ob || (st.obras.find(o => o.id !== GEN) || {}).id || "";
          let id;
          if (x.match) { id = x.match.id; await st.db.collection("empleados").doc(id).update({ tipoNomina: "quincenal", sueldoSemanal: 0, sueldoFiscal: 0, categoria: x.puesto || x.match.categoria || "", actualizado: new Date().toISOString() });
            A.logChange({ id }, "Edición de datos", "Pasa a nómina quincenal (importado de " + archivo + ")", null); }
          else { const nn = partirNombre(x.nombre); const ref = await st.db.collection("empleados").add({ ...nn, categoria: x.puesto || "Administración", sueldoSemanal: 0, obraId: lista, fechaIngreso: "", obrasAsignadas: [], tipoNomina: "quincenal", estado: "activo", fechaBaja: null, motivoBaja: "", revisar: "Capturar fecha de ingreso", creado: new Date().toISOString() });
            id = ref.id; A.logChange({ id }, "Alta", "Alta en nómina quincenal (importado de " + archivo + ")", null); }
          const sq = r2(cargos.reduce((t, c) => t + c.monto, 0)), ant = st.nq[id] || {};
          await st.db.collection("nominaQ").doc(id).set({ sueldoQ: sq, fiscalQ: x.fiscal, bonoQ: x.bono, cargos, hist: (ant.hist || []).concat([{ t: new Date().toISOString(), txt: "Importado de " + archivo + ": sueldo " + money(sq) + (x.fiscal ? " · Santander " + money(x.fiscal) : "") + (x.bono ? " · bono " + money(x.bono) : "") }]), actualizado: new Date().toISOString() });
          n++; }
        d.close(); toast(n + " persona(s) importadas a la nómina quincenal."); }
      catch (e) { msg.textContent = "Se importaron " + n + ". Error: " + writeErr(e); msg.hidden = false; } finally { btn.disabled = false; } };
    d.addEventListener("close", () => d.remove()); document.body.append(d); d.showModal();
  }

  /* ---------- proyección de nómina ---------- */
  const mesDe = f => String(f).slice(0, 7);
  const sabados = (y, m) => { let n = 0; const last = new Date(y, m, 0).getDate(); for (let d = 1; d <= last; d++) if (new Date(y, m - 1, d).getDay() === 6) n++; return n; };
  function historia() {
    const H = {}; const h = k => H[k] = H[k] || { sem: 0, semFis: 0, q: 0, qFis: 0, com: 0, caja: 0, gf: 0, nSem: 0, nQ: 0 };
    const SEM = []; /* semanas autorizadas: lo que realmente se pagó, leído de cada concepto */
    Object.entries(st.pagosAut || {}).forEach(([wk, a]) => { if (!a || !a.autorizado || !/^\d{4}-\d{2}-\d{2}$/.test(wk)) return; const sab = iso(addDays(parse(wk), 5)); const x = h(mesDe(sab));
      const pc = a.pctCom != null && a.pctCom !== "" ? Number(a.pctCom) : pctCom(); let nom = 0, fis = 0, caja = 0, gf = 0, com = 0;
      Object.entries(a.formas || {}).forEach(([k, v]) => { if (!v || ["sig", "no"].includes(v.forma)) return; const m = Number(v.monto) || 0; const base = k.replace(/^arr:[^:]+:/, "");
        if (/^nomf:/.test(base)) { nom += m; fis += m; } else if (/^nom:/.test(base)) nom += m; else if (/^caja:/.test(base)) caja += m; else if (/^(gf|otro):/.test(base)) gf += m;
        if (v.forma === "est" || v.forma === "sancom") com += m * pc; });
      x.sem += nom; x.semFis += fis; x.caja += caja; x.gf += gf; x.com += com; x.nSem++; SEM.push({ wk, nom, fis, caja, gf }); });
    H.__sem = SEM.sort((a, b) => a.wk.localeCompare(b.wk));
    Object.values(st.qAut || {}).forEach(a => { if (!a || !a.autorizado || !a.pago) return; const x = h(mesDe(a.pago)); const t = a.totales || {};
      x.q += Number(t.total) || 0; x.qFis += Number(t.fiscal) || 0; x.com += Number(t.com) || 0; x.nQ++; });
    return H;
  }
  function vigente() {
    const pct = pctCom(); let S = 0, SF = 0, nS = 0, Q = 0, QF = 0, nQ = 0;
    st.emps.filter(e => e.estado !== "baja").forEach(e => { if (esQ(e)) { const P = st.nq[e.id] || {}; Q += (Number(P.sueldoQ) || 0) + (Number(P.bonoQ) || 0); QF += Number(P.fiscalQ) || 0; nQ++; }
      else { S += Number(e.sueldoSemanal) || 0; SF += Math.min(Number(e.sueldoFiscal) || 0, Number(e.sueldoSemanal) || 0); nS++; } });
    return { pct, S, SF, nS, Q, QF, nQ };
  }
  function proyeccion() {
    const H = historia(), V = vigente(), hoy = new Date(), mesHoy = iso(hoy).slice(0, 7);
    const SEM = H.__sem || []; delete H.__sem;
    const meses = Object.keys(H).filter(k => k < mesHoy).sort();
    const ult = meses.slice(-3);
    /* nómina semanal por semana: promedio real de las últimas 8 semanas autorizadas (faltas, horas extra, gente que de verdad trabaja);
       sin historia suficiente, la nómina vigente (sueldos de todo el personal activo) */
    const U8 = SEM.slice(-8), usaHist = U8.length >= 2;
    const semW = usaHist ? U8.reduce((t, x) => t + x.nom, 0) / U8.length : V.S, semWF = usaHist ? U8.reduce((t, x) => t + x.fis, 0) / U8.length : V.SF;
    const cajaW = usaHist ? U8.reduce((t, x) => t + x.caja, 0) / U8.length : 0, gfW = usaHist ? U8.reduce((t, x) => t + x.gf, 0) / U8.length : 0;
    const fac = V.S > 0 ? semW / V.S : 1;
    const prom = k => ult.length ? ult.reduce((t, m) => t + H[m][k], 0) / ult.length : 0;
    const out = [];
    for (let i = 0; i < 3; i++) { const d = new Date(hoy.getFullYear(), hoy.getMonth() + i, 1), y = d.getFullYear(), m = d.getMonth() + 1, ns = sabados(y, m);
      const sem = semW * ns, semFis = semWF * ns, q = V.Q * 2, qFis = V.QF * 2, caja = cajaW * ns, gf = gfW * ns || prom("gf");
      const com = (Math.max(0, sem - semFis) + Math.max(0, q - qFis) + caja + gf) * V.pct;
      out.push({ k: y + "-" + pad(m), y, m, ns, sem: r2(sem), q: r2(q), fis: r2(semFis + qFis), com: r2(com), caja: r2(caja), gf: r2(gf), total: r2(sem + q + com + caja + gf) }); }
    return { H, V, meses, ult, fac, out, usaHist, nHist: U8.length, semW, semWF, cajaW, gfW };
  }
  function renderProy() {
    const root = $("#pr-root"); if (!root || !st.isAdmin) return;
    if (root.dataset.armado !== "1") { root.dataset.armado = "1";
      root.append(el("div", { class: "sheet-head" }, el("div", null, el("h2", { text: "Proyección de nómina" }), el("p", { text: "Cuánto dinero hay que asegurar cada mes para la nómina semanal (obra), la quincenal (administración), la comisión de estrategia, la caja chica y los gastos fijos. La semanal sale de lo que realmente se ha autorizado; la quincenal, de los sueldos vigentes (altas, bajas y cambios de sueldo de hoy)." })),
        el("div", { class: "dlg-actions" }, el("button", { class: "btn", type: "button", id: "pr-rep", text: "Reporte (PDF)" }))),
        el("div", { id: "pr-sem" }),
        el("h3", { style: "margin:18px 0 8px", text: "📅 Proyección por mes" }),
        el("div", { class: "qg", id: "pr-kpis" }), el("div", { id: "pr-chart", style: "background:#fff;border:1px solid var(--line);padding:14px;margin-bottom:12px" }),
        el("div", { class: "tscroll" }, el("table", { class: "t" }, el("thead", null, el("tr", null, ...["Mes", "", "Nómina semanal · obra", "Nómina quincenal · administración", "de eso Santander", "Comisión", "Caja chica", "Gastos fijos", "Total a asegurar"].map((t, i) => el("th", { class: i > 1 ? "num" : null, text: t })))), el("tbody", { id: "pr-body" }))),
        el("p", { class: "hint", id: "pr-nota" }));
      $("#pr-rep").onclick = () => openReport(repProy()); }
    const X = proyeccion(), V = X.V;
    renderProySem(X);
    if (st.isOwner) guardarCalendario(X);
    const sig = X.out[1] || X.out[0];
    gl($("#pr-kpis"), [["👷", "Personal semanal", String(V.nS), "activos (obra)"], ["🧮", "Semanal vigente", money(V.S), "por semana, todos los activos"], ["📋", "Semanal real", X.usaHist ? money(X.semW) : "Sin historia", X.usaHist ? "promedio por semana autorizada" : "se arma al autorizar"],
      ["🗂️", "Personal quincenal", String(V.nQ), "administración y residentes"], ["🗓️", "Quincenal vigente", money(V.Q), "por quincena"], ["💰", "Próximo mes · " + MESL[sig.m - 1], money(sig.total), "total a asegurar", "fuerte"]]);
    const tb = $("#pr-body"); tb.innerHTML = "";
    const fila = (lbl, tag, r, cls) => tb.append(el("tr", { class: cls || null }, el("td", { class: "nm", style: "white-space:nowrap" }, ...String(lbl).split(" · ").map((t, i) => el("div", { class: i ? "sub" : null, text: t }))), el("td", null, el("span", { class: "pill " + (tag === "Real" ? "ok" : tag === "En curso" ? "warn" : "idle"), text: tag })),
      ...[r.sem, r.q, r.fis, r.com, r.caja, r.gf, r.total].map(v => el("td", { class: "num", text: money(v) }))));
    X.meses.slice(-6).forEach(k => { const h = X.H[k], [y, m] = k.split("-").map(Number); fila(MESL[m - 1] + " " + y, "Real", { sem: h.sem, q: h.q, fis: h.semFis + h.qFis, com: h.com, caja: h.caja, gf: h.gf, total: h.sem + h.q + h.com + h.caja + h.gf }); });
    X.out.forEach((r, i) => fila(MESL[r.m - 1] + " " + r.y + " · " + r.ns + " semanas y 2 quincenas", i === 0 ? "En curso" : "Proyección", r, "sumrow"));
    /* gráfica */
    const G = X.meses.slice(-6).map(k => { const h = X.H[k], [y, m] = k.split("-").map(Number); return { l: MESES[m - 1] + " " + String(y).slice(2), v: h.sem + h.q + h.com + h.caja + h.gf, p: false }; }).concat(X.out.map(r => ({ l: MESES[r.m - 1] + " " + String(r.y).slice(2), v: r.total, p: true })));
    const mx = Math.max(1, ...G.map(g => g.v)), ch = $("#pr-chart"); ch.innerHTML = "";
    ch.append(el("div", { style: "font-weight:700;margin-bottom:8px", text: "Nómina total por mes · real y proyectada" }));
    const bars = el("div", { style: "display:flex;gap:12px;align-items:flex-end;height:180px;border-bottom:1px solid #999;padding:0 4px" });
    G.forEach(g => bars.append(el("div", { style: "flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;min-width:40px" },
      el("span", { style: "font-size:11px;font-weight:700;margin-bottom:3px;white-space:nowrap", text: "$" + num(g.v / 1000, 0) + "k" }),
      el("div", { title: money(g.v), style: "width:100%;max-width:56px;height:" + Math.max(2, g.v / mx * 150) + "px;" + (g.p ? "background:repeating-linear-gradient(45deg,#fff,#fff 4px,#bbb 4px,#bbb 8px);border:2px solid #111" : "background:#111") }))));
    ch.append(bars, el("div", { style: "display:flex;gap:12px;padding:4px 4px 0" }, ...G.map(g => el("div", { style: "flex:1;min-width:40px;text-align:center;font-size:12px", text: g.l }))),
      el("div", { class: "hint", style: "margin-top:6px", text: "■ Real (pagado y autorizado)   ▨ Proyección" }));
    $("#pr-nota").textContent = "Cómo se calcula: nómina semanal, caja chica y gastos fijos = promedio de lo realmente autorizado en las últimas " + (X.nHist || 8) + " semanas × semanas (sábados) del mes" + (X.usaHist ? "" : " (todavía no hay 2 semanas autorizadas: se usa la nómina vigente de todo el personal activo, " + money(V.S) + " por semana)") + "; nómina quincenal = sueldos quincenales vigentes con bono fijo × 2 (se actualiza sola con altas, bajas y cambios de sueldo); comisión " + num(V.pct * 100, 1) + "% sobre lo que se paga por estrategia (sin Santander). La historia mensual se arma con lo que se vaya autorizando.";
  }

  /* ---------- nómina semanal al 100 % (solo Dirección y RH) ----------
     Se arma con la LISTA DE ASISTENCIA de la semana: entra solo la gente que el residente cargó en la lista
     (cualquier registro en la semana), y a cada quien se le cuenta la semana completa (sin faltas, retardos ni horas extra).
     El lunes a la 1:00 p.m. la lista ya está cargada (se cierra a las 10:00) y la proyección queda firme.
     El personal activo que no está en la lista de esta semana NO entra; sale aparte para revisarlo.
     Santander = parte fiscal de cada quien (máximo su sueldo); el resto va por estrategia + comisión. */
  st.prS = st.prS || { mon: null, marks: {}, carg: {}, div: "", ob: "" };
  const HORA_PROY = 13; /* lunes 1:00 p.m. */
  /* la lista de la semana de cada obra, en vivo (conforme los residentes la cargan, la proyección se actualiza sola) */
  let prT = null;
  function cargaLista(wk, obras) {
    const k = wk + "|" + obras.join(","); if (st.prS.key === k) return;
    (st.prS.unsubs || []).forEach(u => { try { u(); } catch (e) {} }); st.prS.unsubs = []; st.prS.key = k;
    const M = st.prS.marks[wk] = {}; let n = 0;
    const pinta = () => { clearTimeout(prT); prT = setTimeout(() => renderProySem(), 250); };
    obras.forEach(o => { try { st.prS.unsubs.push(st.db.collection("semanas").doc(o + "__" + wk).onSnapshot(d => { M[o] = d.exists ? ((d.data() || {}).marcas || {}) : {}; if (++n >= obras.length || M.__ok) { M.__ok = true; pinta(); } }, () => { M[o] = {}; if (++n >= obras.length) { M.__ok = true; pinta(); } })); } catch (e) { M[o] = {}; n++; } });
    if (!obras.length) M.__ok = true;
  }
  const enLista = (mk, id) => Object.values((mk || {})[id] || {}).some(x => x && x.c);
  function proySem(mon, M) {
    const pct = pctCom(), R = {}, SIN = {}, emps = st.emps.filter(e => !esQ(e) && e.estado !== "baja" && A.activeIn(e, mon));
    emps.forEach(e => { const ob = e.obraId || "sin";
      if (!M || !enLista(M[ob], e.id)) { (SIN[ob] = SIN[ob] || []).push(e); return; }
      const r = R[ob] = R[ob] || { ob, n: 0, S: 0, F: 0, cuad: {}, emps: [] };
      const sw = Number(e.sueldoSemanal) || 0, fis = Math.min(Number(e.sueldoFiscal) || 0, sw); r.n++; r.S += sw; r.F += fis; r.emps.push(e);
      const c = cuadOf(e) || "⚠️ Sin cuadrilla"; const q = r.cuad[c] = r.cuad[c] || { n: 0, S: 0 }; q.n++; q.S += sw; });
    Object.values(R).forEach(r => { r.E = r2(r.S - r.F); r.C = r2(r.E * pct); r.T = r2(r.S + r.C); r.div = r.ob === GEN ? "" : obraDiv(r.ob); r.sin = (SIN[r.ob] || []).length; });
    return { pct, rows: Object.values(R).sort((a, b) => b.T - a.T), sin: SIN };
  }
  function renderProySem(X) {
    const box = $("#pr-sem"); if (!box) return;
    if (!["dueno", "rh"].includes(st.rolRh)) { box.innerHTML = ""; return; }
    if (!st.prS.mon) st.prS.mon = mondayOf(new Date());
    const mon = st.prS.mon, wk = iso(mon);
    const obrasAll = [...new Set(st.obras.filter(o => o.activa !== false && o.estado !== "cerrada").map(o => o.id).concat(st.emps.filter(e => !esQ(e) && e.estado !== "baja").map(e => e.obraId).filter(Boolean)))].sort();
    cargaLista(wk, obrasAll); const M0 = st.prS.marks[wk], M = M0 && M0.__ok ? M0 : null;
    const P = proySem(mon, M), ahora = new Date(), lunHora = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate(), HORA_PROY, 0, 0);
    const futura = wk > iso(mondayOf(ahora)), firme = ahora >= lunHora;
    const filas = P.rows.filter(r => !st.prS.div || r.div === st.prS.div);
    const T = filas.reduce((t, r) => { t.n += r.n; t.S += r.S; t.F += r.F; t.E += r.E; t.C += r.C; t.T += r.T; return t; }, { n: 0, S: 0, F: 0, E: 0, C: 0, T: 0 });
    const sinObras = Object.entries(P.sin).filter(([ob]) => !st.prS.div || (ob === GEN ? "" : obraDiv(ob)) === st.prS.div).map(([ob, L]) => ({ ob, L, con: !!P.rows.find(r => r.ob === ob) }));
    const nSin = sinObras.reduce((a, x) => a + x.L.length, 0);
    const H = historia(), SEM = (H.__sem || []), prev = SEM.find(x => x.wk === iso(addDays(mon, -7)));
    box.innerHTML = "";
    const nav = el("div", { class: "week-nav" }, el("button", { class: "btn ghost small", type: "button", text: "◀", "aria-label": "Semana anterior", onclick: () => { st.prS.mon = addDays(mon, -7); renderProySem(); } }),
      el("span", { class: "week-lbl", text: "Semana " + A.isoWeek(mon) + " · " + fmtD(wk) + " al " + fmtD(iso(addDays(mon, 5))) }),
      el("button", { class: "btn ghost small", type: "button", text: "▶", "aria-label": "Semana siguiente", onclick: () => { st.prS.mon = addDays(mon, 7); renderProySem(); } }),
      el("button", { class: "btn ghost small", type: "button", text: "Actual", onclick: () => { st.prS.mon = mondayOf(new Date()); renderProySem(); } }));
    const pill = (t, v) => el("button", { type: "button", class: st.prS.div === v ? "on" : "", text: t, onclick: () => { st.prS.div = v; renderProySem(); } });
    box.append(el("div", { class: "sheet-head", style: "margin-bottom:8px" }, el("div", null, el("h3", { style: "margin:0", text: "💵 Nómina semanal proyectada · escenario 100 %" }),
      el("p", { class: "hint", style: "margin:4px 0 0", text: "Solo Dirección y RH. Se arma con la lista de asistencia de la semana: entra solo la gente que el residente cargó en la lista, contada con la semana completa (sin faltas, retardos ni horas extra). Queda firme el lunes a la 1:00 p.m. El viernes, con las faltas reales, la nómina baja a lo que de verdad se paga." })), nav));
    if (!M) { box.append(el("p", { class: "hint", text: "Cargando la lista de asistencia de la semana…" })); return; }
    if (futura) box.append(el("div", { class: "notice", style: "margin-bottom:8px" }, el("b", { text: "📅 Semana próxima: " }), "la proyección se arma el lunes " + fmtD(wk) + " a la 1:00 p.m., cuando los residentes ya cargaron su lista."));
    else if (!firme) box.append(el("div", { class: "notice warn", style: "margin-bottom:8px" }, el("b", { text: "⏳ Preliminar: " }), "la lista del lunes se cierra a las 10:00 a.m. y la proyección queda firme hoy a la 1:00 p.m. Por ahora solo cuenta lo que ya se cargó."));
    else box.append(el("div", { class: "notice ok", style: "margin-bottom:8px" }, el("b", { text: "✅ Proyección de la semana " + A.isoWeek(mon) + ": " }), "con la lista cargada desde el lunes " + fmtD(wk) + "."));
    const kp = el("div"); box.append(kp);
    gl(kp, [["💵", "Nómina al 100 %", money(T.T), T.n + " personas en lista", "fuerte"], ["🏦", "Santander (fiscal)", money(T.F), ""], ["🔀", "Estrategia + comisión " + num(P.pct * 100, 1) + " %", money(T.E + T.C), "estrategia " + money(T.E)],
      ["👷", "Personal en lista", String(T.n), nSin ? nSin + " activos sin lista (no entran)" : "todos los activos están en lista"],
      ["📊", "Semana anterior (real)", prev ? money(prev.nom) : "—", prev ? (T.T && prev.nom ? (T.T >= prev.nom ? "+" : "") + num((T.T / prev.nom - 1) * 100, 1) + " % vs. 100 %" : "") : "sin semana autorizada"]]);
    box.append(el("div", { class: "cq-bar", style: "margin:10px 0 8px" }, el("b", { style: "margin-right:4px", text: "Por obra" }), pill("Todas", ""), pill("🏨 Hotelería", "hotel"), pill("🏭 Industrial", "industrial")));
    const tb = el("tbody");
    if (!filas.length) tb.append(el("tr", null, el("td", { colspan: 7, class: "empty", text: futura ? "Todavía no hay lista de esta semana." : "Ninguna obra ha cargado su lista de esta semana." })));
    if (!filas.some(r => r.ob === st.prS.ob)) st.prS.ob = (filas[0] || {}).ob || "";
    filas.forEach(r => { const sel = r.ob === st.prS.ob, pz = (obraOf(r.ob) || {}).estado === "pausada";
      const tr = el("tr", { style: "cursor:pointer" + (sel ? ";background:#eef4fc" : ""), title: "Ver por cuadrilla", onclick: () => { st.prS.ob = r.ob; renderProySem(); } },
        el("td", null, el("div", { class: "nm", text: (r.ob === "sin" ? "Sin obra" : obraName(r.ob)) + (pz ? " · ⏸️ pausada" : "") }), el("div", { class: "sub", text: r.ob === GEN ? "General CASYCO · varias obras" : (DIVS[r.div] || "Sin división") })),
        el("td", { class: "num" }, el("b", { text: String(r.n) })), el("td", null, r.sin ? el("span", { class: "pill warn", title: (P.sin[r.ob] || []).map(fullName).join(", "), text: "⚠️ " + r.sin + " activo" + (r.sin === 1 ? "" : "s") + " sin lista" }) : el("span", { class: "pill ok", text: "✅ todos en lista" })),
        el("td", { class: "num", text: money(r.F) }), el("td", { class: "num", text: money(r.E) }), el("td", { class: "num", text: money(r.C) }), el("td", { class: "num" }, el("b", { text: money(r.T) })));
      tb.append(tr); });
    tb.append(el("tr", { class: "sumrow" }, el("td", { text: "Total de la semana" }), el("td", { class: "num", text: String(T.n) }), el("td", { text: filas.length + " obra" + (filas.length === 1 ? "" : "s") + " con lista" }), el("td", { class: "num", text: money(T.F) }), el("td", { class: "num", text: money(T.E) }), el("td", { class: "num", text: money(T.C) }), el("td", { class: "num", text: money(T.T) })));
    box.append(el("div", { class: "tscroll" }, el("table", { class: "t" }, el("thead", null, el("tr", null, ...["Obra", "En lista", "Activos sin lista", "Santander (fiscal)", "Estrategia", "Comisión", "Total al 100 %"].map((t, i) => el("th", { class: i === 1 || i > 2 ? "num" : null, text: t })))), tb)));
    /* obras sin lista esta semana: no entran a la proyección */
    const sinL = sinObras.filter(x => !x.con && x.ob !== "sin");
    if (sinL.length) box.append(el("details", { style: "margin-top:10px" }, el("summary", { style: "cursor:pointer;font-weight:700", text: "⏸️ Obras sin lista esta semana (no entran a la proyección) · " + sinL.length }),
      el("div", { class: "tscroll", style: "margin-top:6px" }, el("table", { class: "t" }, el("thead", null, el("tr", null, el("th", { text: "Obra" }), el("th", { class: "num", text: "Activos en el registro" }), el("th", { text: "Estado" }))),
        el("tbody", null, ...sinL.sort((a, b) => b.L.length - a.L.length).map(x => { const o = obraOf(x.ob) || {}; return el("tr", null, el("td", { class: "nm", text: obraName(x.ob) }), el("td", { class: "num", text: String(x.L.length) }),
          el("td", { class: "sub", text: o.estado === "pausada" ? "⏸️ Pausada" + (o.estadoMotivo ? " · " + o.estadoMotivo : "") : "Sin lista cargada esta semana (si ya no hay gente ahí, dales de baja o cámbialos de obra en el Registro general)" })); })))),
      el("p", { class: "hint", text: "Estas personas siguen activas en el Registro general pero nadie las puso en la lista de esta semana." })));
    const R = filas.find(r => r.ob === st.prS.ob);
    if (R) { const cb = el("tbody"); Object.entries(R.cuad).sort((a, b) => (a[0].startsWith("⚠️") ? 1 : 0) - (b[0].startsWith("⚠️") ? 1 : 0) || b[1].S - a[1].S).forEach(([c, q]) => cb.append(el("tr", null, el("td", { text: c }), el("td", { class: "num", text: String(q.n) }), el("td", { class: "num", text: money(q.S) }), el("td", { class: "num", text: money(r2(q.S * (R.S ? R.T / R.S : 1))) }))));
      box.append(el("h4", { style: "margin:14px 0 6px", text: "👥 " + (R.ob === "sin" ? "Sin obra" : obraName(R.ob)) + " por cuadrilla (al 100 %)" }),
        el("div", { class: "tscroll" }, el("table", { class: "t" }, el("thead", null, el("tr", null, el("th", { text: "Cuadrilla" }), el("th", { class: "num", text: "Personas" }), el("th", { class: "num", text: "Sueldo semanal" }), el("th", { class: "num", text: "Con comisión" }))), cb)),
        el("p", { class: "hint", text: "Toca otra obra de la tabla para ver sus cuadrillas." })); }
  }
  /* calendario general del portal (solo Manuel): pagos de nómina estimados de los próximos 3 meses */
  let ultCal = "";
  function guardarCalendario(X) {
    const V = X.V, pct = V.pct, hoy = new Date(), ev = [];
    const semana = r2((X.semW + X.cajaW + X.gfW) + (Math.max(0, X.semW - X.semWF) + X.cajaW + X.gfW) * pct), quin = r2(V.Q + Math.max(0, V.Q - V.QF) * pct);
    for (let d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()); d < new Date(hoy.getFullYear(), hoy.getMonth() + 3, 1); d = addDays(d, 1)) {
      const f = iso(d), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      if (d.getDay() === 6 && semana > 0) ev.push({ f, t: "Nómina semanal (obra) estimada " + money(semana), m: semana });
      if ((d.getDate() === 15 || d.getDate() === last) && quin > 0) ev.push({ f, t: "Nómina quincenal estimada " + money(quin), m: quin }); }
    const data = { eventos: ev, actualizado: iso(hoy) }, k = JSON.stringify(ev); if (k === ultCal || !st.db) return; ultCal = k;
    st.db.collection("proyeccion").doc("nomina").set(data).catch(() => {});
  }
  function repProy() { return { titulo: "Proyección de nómina", land: true, file: "Proyeccion_nomina_" + iso(new Date()), build: async logo => {
    const X = proyeccion(), H = [{ t: "Mes" }, { t: "Tipo" }, { t: "Semanal · obra", c: "n" }, { t: "Quincenal · admón.", c: "n" }, { t: "Santander", c: "n" }, { t: "Comisión", c: "n" }, { t: "Caja chica", c: "n" }, { t: "Gastos fijos", c: "n" }, { t: "Total", c: "n" }];
    const rows = X.meses.slice(-6).map(k => { const h = X.H[k], m = Number(k.slice(5)); return { cells: [MESL[m - 1] + " " + k.slice(0, 4), "Real", money(h.sem), money(h.q), money(h.semFis + h.qFis), money(h.com), money(h.caja), money(h.gf), money(h.sem + h.q + h.com + h.caja + h.gf)] }; })
      .concat(X.out.map((r, i) => ({ cls: "rp-s", cells: [MESL[r.m - 1] + " " + r.y, i ? "Proyección" : "En curso", money(r.sem), money(r.q), money(r.fis), money(r.com), money(r.caja), money(r.gf), money(r.total)] })));
    return repShell({ titulo: "PROYECCIÓN DE NÓMINA", sub: "Elaborada el " + fmtD(iso(new Date())), land: true,
      kv: [["Nómina semanal vigente:", money(X.V.S) + " por semana · " + X.V.nS + " personas"], ["Nómina quincenal vigente:", money(X.V.Q) + " por quincena · " + X.V.nQ + " personas"], ["Nómina semanal real promedio:", X.usaHist ? money(X.semW) + " por semana (últimas " + X.nHist + " semanas autorizadas)" : "sin historia"]],
      kpi: X.out.map(r => [MESL[r.m - 1] + " " + r.y, money(r.total)]), body: secHTML("Real y proyectado", tblHTML(H, rows)), firmas: [[st.rep.reviso, "ELABORÓ"], [st.rep.contab, "REVISÓ"], [st.rep.autorizo, "AUTORIZÓ"]],
      foot: $("#pr-nota") ? $("#pr-nota").textContent : "" }, logo); } }; }

  function renderTodo() { render(); renderProy(); if ($("#pg-modo") && $("#pg-modo").value === "quincena") renderPagosQ(); }
  return { init, render: renderTodo, renderPagosQ, guardarSueldo, seccionExp, calcQ, qidOf, qRange, renderAsisQ };
};
})();
