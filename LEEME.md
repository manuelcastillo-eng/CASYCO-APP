# App CASYCO · Paquete para Supabase y GitHub (24-nov-2026)

Módulos: 1 Compras · 2 Recursos Humanos · 3 Administración de obra (antes Estimaciones) · 4 Vehículos · 5 Centro de costos (primera versión).

Portal + Compras + Recursos Humanos + Administración de obra + Vehículos en un solo repositorio (`manuelcastillo-eng/CASYCO-COMPRAS`).

## Qué cambió en esta versión

**Compras**
- Nuevo paso: **Autorizado · sin liberar** → Dirección marca por obra (o por OC) qué se paga → **Liberado · por pagar**. Contabilidad solo ve y paga lo liberado.
- **Orden de pago** en PDF por obra o general (OC, proveedor, razón social, banco, CLABE, totales y firmas), con botones para copiar el texto o abrirlo en el correo.
- Al registrar un pago se captura la **fecha real del pago**. El Resumen semanal y los saldos por quincena usan esa fecha; lo autorizado sin pagar se muestra como comprometido.
- Las OCs que ya estaban en «Autorizado · por pagar» siguen liberadas.
- Lee todas las OCs aunque pasen de 1,000 y tiene botones de Inicio y Salir hacia el portal.

**RH**
- **Vacaciones** en el expediente: calendario anual, saldo según LFT (art. 76), solicitar, autorizar, rechazar o cancelar. Al autorizar se marcan con «V» en la asistencia y cuentan como día pagado.
- **Salida anticipada** en la lista de asistencia: hora en que se fue, motivo y si está justificada. Se descuentan los minutos que salió antes (sin contar la comida) esté o no justificada; la justificación solo queda registrada. Queda en Incidencias y en el expediente.
- Lee todos los registros aunque pasen de 1,000.
- **Residentes sin montos:** en la lista de asistencia el residente ve días, faltas, retardos y horas extra, sin sueldos, descuentos ni importe de la obra; en su expediente tampoco ve sueldos. Sanay (RH), Dulce (consulta) y Dirección ven todo.

**Estimaciones**
- Al cargar aparece la leyenda grande **«Estimación cargada»** arriba del panel derecho; abajo, «Mis estimaciones» dice si ya se revisó y si ya hay **pago en cuenta**, y «Cobranza de mi obra» muestra lo cobrado, lo pendiente y el último pago del cliente (sin bancos ni facturas) para programar materiales y mano de obra. Requiere el SQL 12.
- La pestaña ahora es **Cargar estimación**: el encargado de obra sube el PDF (la app llena los datos de la carátula y el PDF se guarda) o hace un registro manual (anticipo / sin PDF). Ya no se firma al cargar.
- El encargado de obra solo ve el aviso «Estimación cargada» y la lista de lo que él subió (por revisar, revisada o firmada, y si ya se pagó).
- En **Registro** aparecen las cargas como «Por revisar». Desde ahí Manuel **firma** (el PDF firmado reemplaza al cargado y el original se conserva) o **valida** sin firmar.
- **Pagos**: Manuel o Dulce validan el pago por banco (Santander, Banorte, BBVA, otro) o en efectivo. Si es por banco, el **número de factura es obligatorio**. El estado de cuenta muestra todas las facturas y bancos de cada estimación.
- **Obras**: en Editar se capturan a mano cliente, contrato, anticipo, % de fondo de garantía, IVA, inicio, término y estado de la obra (lo que se escribe a mano manda sobre la carátula). Botón **Expediente** con el expediente completo de la obra para imprimir o guardar en PDF.

**Administración de obra · formato DIC y estado de cuenta por obra**
- Todo el módulo en grises y negros con el logo DIC.
- En Estado de cuenta, cada obra tiene el botón **Estado de cuenta de la obra** (también «Edo. cuenta» en Obras): hoja independiente para el cliente con contrato, estimado y % del contrato, por estimar, cobrado, por cobrar, anticipo por amortizar y fondo por recuperar.
- Gráficas: barra de avance del contrato (estimado y cobrado / por cobrar / estimado antes de la app / por estimar), barras de anticipo, fondo y cobranza, y curva de avance contra el importe del contrato. Botones Copiar resumen e Imprimir / guardar PDF.

**Módulo 5 · Centro de costos (Dirección y Contabilidad)**
- **Todas las obras**: contrato, estimado y avance, cobrado, por cobrar, costo directo, indirectos, utilidad a la fecha, margen y utilidad proyectada; imprimible.
- **Estado de la obra**: partidas como en el presupuesto de Odoo — directas (mano de obra, materiales, herramienta y equipo, seguridad e higiene, auxiliares, subcontratos) e indirectas (comisión de obra, oficina central, oficina de campo, préstamo interno) — con presupuesto, comprometido, ejercido, por ejercer y % ejercido; utilidad real y meta.
- De dónde sale lo ejercido: nómina autorizada en RH → mano de obra; caja chica y OCs de Vehículos → oficina de campo; OCs pagadas → materiales (cada OC se puede cambiar de partida); oficina central = % de lo cobrado; lo demás con «+ Movimiento».
- **Socios y reglas**: socios con su % y el reparto de la utilidad por obra; % general de oficina central.
- Importes sin IVA (OCs ÷ 1.16, cobros sin su IVA). Requiere el SQL 13.

**Compras**: el módulo ahora se llama solo «Compras».

**Administración de obra · Estado de cuenta de todas las obras**
- Botón «Todas las obras (PDF)» en Estado de cuenta: resumen de todas las obras y, en hojas siguientes, el estado de cuenta general de cada una, en un solo documento.

**Administración de obra · solo datos, sin PDF guardados**
- Los PDF de estimación **solo se leen** para sacar los datos (carátula); ya no se guardan en Supabase. La base se queda con puros datos.
- **Carga masiva por obra (solo datos)**: Dirección/Administración arrastra todas las carátulas de una obra; la app llena una tabla (obra, número, fecha, monto, amortización, fondo, material, subtotal, IVA, total, pagada y fecha de pago) para revisar y corregir, avisa las que ya están registradas y registra todo de un jalón.
- **Firmar**: desde Registro se elige el PDF que mandó el residente, se firma y el PDF firmado se **descarga** para mandarlo al cliente; en la app queda como Firmada.
- **Liberar espacio (PDF)** en Obras: borra de Supabase los PDF que se guardaron antes (pide escribir BORRAR); los datos de cada estimación se quedan.
- La firma de Manuel (`config/firma.png`) sí se queda en Storage.

**Administración de obra · Estado de cuenta general de obra**
- Botón «Estado de cuenta general» (en Estado de cuenta y en Obras › «Edo. general»): un solo documento en formato DIC, listo para imprimir o guardar en PDF, desde la primera estimación hasta el corte:
  carátula (contrato original, órdenes de cambio, importe contractual, anticipo), estado de cuenta del contrato (cobrado / pendiente / acumulado), monto y % por estimar, anticipo por amortizar,
  posición financiera con IVA y saldo a favor, relación de estimaciones con su estado de pago, amortización del anticipo y fondo de garantía acumulados (con conciliación contra la última carátula),
  estimaciones pendientes de pago con días, observaciones editables y firmas.
- En la ficha de la obra se agregaron RFC del cliente, supervisión y órdenes de cambio. Las estimaciones viejas se capturan con «Registro manual / historial» para que el estado general salga completo.
- Botones en negro con texto blanco.

**Módulo 4 · Vehículos (Carla)**
- Padrón: económico, placas, marca, modelo, año, serie, responsable, obra, km, estado (activo, en taller, baja). Si cambian las placas queda en la bitácora.
- Recordatorios: verificación (con el periodo que le toca por terminación de placa), tenencia, seguro, tarjeta de circulación y servicio por km o por meses.
- Bitácora por vehículo: km, servicios, reparaciones, llantas, averías, siniestros, multas; con costo, proveedor y obra que lo absorbe.
- Combustible y TAG: tarjetas (solo últimos 4 dígitos) asignadas a persona, vehículo y obra. «Compra y reparto de combustible» y «Saldo a TAGs»: Carla captura cuánto va a cada tarjeta (ej. $20,000 repartidos en 3 tarjetas) y a qué obra se carga.
- Proveedores: se dan de alta con cuentas SOLO en Compras › Catálogos; en Vehículos aparecen para elegirlos.
- Solicitudes a Compras: monto total de la compra y reparto por porcentaje entre las obras (sin vehículo; el combustible y TAG se asignan a cada tarjeta/chofer en «Compra y reparto»). Se pueden repartir en varias obras y generan sola UNA OC en Compras, sin Odoo (folio VEH-0001, obra «VARIAS OBRAS» con el reparto). Estado financiero, Resumen semanal y Depósitos y saldos la dividen en proporción por obra. Entran a «Por autorizar» de Dirección.
- Carla puede editar o cancelar la solicitud mientras la OC esté «por autorizar»; la OC se actualiza sola. Ya autorizada queda con candado: solo Dirección la regresa a «por autorizar» desde Compras.
- Conductores: el vehículo tiene un resguardo, pero en cada km y registro de bitácora se anota quién manejaba; en el reparto de combustible se elige el vehículo de cada tarjeta.
- Seguro y verificación: en la ficha, botón «Seguro y verificación» para cambiar fechas de verificación, tenencia, tarjeta de circulación, aseguradora, póliza, cobertura (amplia / limitada / RC) y teléfono de siniestros.
- Rendimientos: pestaña nueva con km recorridos, litros, km/l y costo por km por vehículo y mes; se alimenta del botón Km y de los tickets de carga (litros y km). También sale en el reporte mensual.
- Botones en negro con texto blanco.
- Reportes en formato DIC (logo, firmas, fondo blanco): por persona, detalle por tarjeta y TAG, por obra y por vehículo; se puede sacar el reporte de una sola persona.

**Obras unificadas (los tres módulos)**
- Una sola lista de obras con el mismo nombre corto en Compras, RH y Administración de obra (GP42, TACUBA 53, ACABADOS TACUBA, SMA, REFORMA, TXOCO, HGR HAMBURGO, SALTO…). Cuernavaca de RH = TXOCO; HGR y HGR-HAMBURGO = HGR HAMBURGO.
- La ficha completa (cliente, contrato, anticipo, nombre largo, clave, división, residente, fechas, estado) se edita en Administración de obra › Obras › Editar.
- Compras o RH pueden dar de alta una obra para no detenerse: aparece sola en los otros dos módulos y en Administración de obra para completar su ficha.
- Si cambias el nombre oficial, las OCs, depósitos, estimaciones y la obra de RH se actualizan solos.

**Depósitos y saldos ligado a Administración de obra y RH**
- Cada pago de estimación validado entra solo como cobro de la obra en su quincena (por fecha de pago).
- Mano de obra = nómina autorizada en RH «Pagos de la semana» (fecha = sábado de esa semana); si aún no hay, promedio de las últimas 4 quincenas, marcado como ESTIMADA. La caja chica autorizada también se descuenta.
- **Fórmula (nov-2026):** de cada depósito del cliente **con IVA completo** (anticipos incluidos) se descuenta: mano de obra (nómina semanal autorizada; si aún no hay, promedio de las últimas quincenas, marcada ESTIMADA), **oficina central 10 %**, **indirecto de campo 10 %**, **utilidad 15 %** y **regalías 5 % del subtotal sin IVA** = disponible para materiales. Luego se restan los materiales pagados **con IVA** (OCs y caja chica clasificada como material, herramienta, etc.). Los tres % los cambia Dirección en Depósitos y saldos.
- Gasolina, TAG y servicios de Vehículos, residentes y caja chica de campo **no** se restan aparte: los cubre el % de indirecto de campo. En cada obra se muestra lo real de la quincena para comparar.
- **Caja chica por partida:** el residente marca a qué se carga cada gasto (indirecto de campo, materiales, herramienta y equipo, seguridad e higiene, auxiliares u oficina central) y Sanay lo puede cambiar al revisar. **Otros pagos** de la semana (TAG, etc.) se pueden cargar a una obra y partida; si no, son oficina central.
- **Centro de costos › Indirectos:** % real de indirecto de campo y de oficina central contra el % cobrado, por obra y por mes, y si alcanza o se está tomando de la utilidad. La oficina central real (gabinete, renta, teléfono, gastos fijos) se reparte cada mes entre obras según lo cobrado (si no hubo cobros, según su costo directo).
- **Socios y reglas** (solo Manuel): utilidad apartada (15 % de cada depósito con IVA) por obra, por mes y por socio.
- **Regalías:** % por obra (5 % por omisión; solo Manuel lo cambia en Centro de costos › Estado de la obra › «Presupuesto y regalías») sobre el **subtotal sin IVA** de cada cobro. Se restan del disponible para materiales. Dulce las retira con una orden SE con partida **REGALÍAS**; la comisión de ese retiro se carga a la obra. Compras › Depósitos y saldos › **Regalías por retirar**: apartado − retirado, por obra (se puede fijar la fecha desde la que se cuentan).
- **Centro de costos con IVA:** cobrado, materiales y gastos con IVA (por estrategia, monto + 5 %); la nómina sin IVA. Contrato, estimado y presupuestos se capturan sin IVA y la app les suma el IVA para comparar (salvo mano de obra). Solo Manuel captura presupuestos y regalías.
- **Oficina central real:** 50 % Hotelería y 50 % Industrial; cada mitad entre las obras de su división según lo cobrado en el mes (obras sin división cuentan como Hotelería).
- Disponible para materiales = cobrado − mano de obra − caja chica − utilidad; menos materiales pagados = saldo.
- Los depósitos a mano siguen para dinero que no viene de una estimación.
- En Administración de obra › Obras se ven mano de obra (RH), materiales (Compras) y resultado por obra, y el expediente trae todo junto.

**Íconos**
- Cada módulo tiene su símbolo en el portal y en su encabezado: carrito (Compras), personas (RH), casco (Administración de obra), camioneta (Vehículos).

**Pantalla de globos en todos los módulos** (`globos.js`)
- RH, Administración de obra, Vehículos y Centro de costos abren con **«¿Qué quieres hacer?»**: un globo con ícono y descripción por cada sección que ese usuario puede ver, con su contador (personal activo, gastos de caja chica pendientes, incidencias del mes, estimaciones en registro, solicitudes abiertas).
- Al tocar un globo se abre la sección; el **título del módulo** (o el botón «atrás» del navegador) regresa a los globos. Cada sección tiene su dirección (`rh/index.html#asistencia`, `vehiculos/index.html#combustible`…).
- Si el usuario solo tiene una sección (por ejemplo el encargado de obra en Administración de obra), entra directo sin globos.
- Botón **«◀ Volver al menú»** debajo del título en cada sección de todos los módulos (también en Compras) para regresar a los globos.
- Corrección: el encargado de obra ya no ve las pestañas de Registro, Estado de cuenta y Obras en el encabezado.

**RH · Nómina quincenal (administración, residentes y directores)** · `rh/quincenal.js`
- Nuevo **tipo de nómina** en el alta y en la edición del colaborador (solo RH / Dirección): *Semanal · obra* (lo de siempre) o *Quincenal · administración*. En la plantilla se filtra por **Nómina: Obra · semanal / Administración · quincenal**.
- **Sueldos quincenales solo los ven Manuel, Dulce y Sanay.** Se guardan aparte (`nominaQ`); los residentes ven a la persona en su lista de asistencia, sin montos.
- **Lista de asistencia quincenal** (Lista de asistencia › Lista: *Quincenal*): **una sola lista con todo el personal quincenal** (gabinete, residentes y supervisión) por quincena (1–15 / 16–fin), con «todos A» por día y las columnas **División** (% Hotelería / Industrial) y **Obras (% del sueldo)**; RH cambia el reparto con «Editar reparto». Cada residente ve solo a la gente de sus obras. La llena **cada residente o encargado de obra**; el gabinete pasa lista en Oficina / Gastos generales. Faltas, vacaciones, retardos, salidas anticipadas (con AM / PM), horas extra, bajas automáticas y la regla del «San Lunes» funcionan igual. **De esta lista sale la nómina quincenal**: cada falta descuenta un día; el sábado NL tampoco se paga; domingos y días sin registro se pagan, pero los laborables sin registro salen como pendientes para RH.
- La lista semanal ya no muestra al personal quincenal: son dos listas separadas.
- Cálculo como el Excel de control interno: diario = sueldo ÷ 15 · hora = diario ÷ 8 · hora extra = hora × 2 · total = (15 − faltas) × diario + extras − retardos y salidas + bono fijo + bono extra + préstamo − descuento.
- **Santander**: monto fijo por quincena por persona (nómina fiscal); faltas y descuentos se ajustan primero en lo que se paga por estrategia (+ 5 %). **Nunca se deposita más de lo trabajado**: si lo ganado no alcanza para el Santander, también se ajusta el Santander (sale «ajustado») y estrategia queda en $0.
- **⛶ Pantalla completa**: toda la nómina a lo ancho de la pantalla (número, colaborador, división, obras con %, sueldo, días pagados, asistencia día por día, ajustes, total, Santander, estrategia), con filtro «Solo [obra]».
- **Reportes**: general o **por obra** (ej. GP42): la gente de la obra completa más la parte proporcional de administración que se le carga, con % a la obra, Santander, estrategia, comisión y costo para la obra.
- Resumen en globos en todo RH: Registro general, Caja chica, Nómina semanal, Nómina quincenal, Gastos fijos, Pagos, Expediente de colaboradores y Proyección de nómina.
- La Nómina quincenal muestra la **asistencia de cada persona día por día** (de la lista quincenal) y los días pagados que salen de ahí; botón «↻ Jalar lista de asistencia». Resumen en globos: personas, total, Santander, estrategia, comisión y total a dispersar.
- **Pagos › De la quincena** (la pestaña «Pagos» cambia entre semana y quincena): cómo sale el dinero (Santander / estrategia + comisión, por división), por persona con su cuenta, **autorización de Manuel**, **Reporte de pagos (PDF)** y **Excel de dispersión** para Dulce (hojas ESTRATEGIA y SANTANDER, con el mismo formato que el semanal).
- **Pestaña «Nómina quincenal»**: quincenas del 1 al 15 y del 16 al último día (pago el 15 y el último día), en una sola lista completa con las columnas **«División»** y **«Obras (% del sueldo)»** (ej. «Hotelería 50 % · Industrial 50 %» y «GP42 25 % · Tacuba 15 % · Reforma 10 % · Oficina central 50 %»), con ajustes por persona (bono extra, préstamo, descuento, nota), reparto del costo, lista de Santander y **Reporte (PDF)** en formato DIC. **Manuel autoriza** la quincena (se puede reabrir).
- **Reparto del costo** (en el expediente de cada persona, sección «Nómina quincenal»): residentes y supervisión → costos indirectos (oficina de campo) de la obra donde participan; si están en varias, se reparte por monto. Gabinete → % Hotelería / % Industrial y cada división entre obras (debe sumar 100 %); lo que no se reparte queda en oficina central y no se carga a obras. Una persona puede tener parte en administración y parte en obra (ej. Yonathan: gabinete y Estadio).
- **Importar desde Excel** (botón en la pestaña): lee el Excel de nómina quincenal (hojas con la columna «Empleado»; no las de Santander, totales ni gastos), junta a la misma persona aunque aparezca en dos grupos y, si ya existe en RH (por ejemplo un residente que estaba en nómina semanal), la cambia a quincenal conservando su expediente. Sueldo = salario diario × 15; Santander y bono (columna BONO) se toman del archivo.
- Al autorizar, la quincena se carga al **Centro de costos** (residentes → Oficina de campo; gabinete repartido → Oficina central) y a Depósitos y saldos. Requiere el **SQL 18**.
- Ranger, rentas, sindicato y abuelos se capturan en **Gastos fijos**.

**RH · Proyección de nómina** (pestaña nueva)
- Meses reales (lo autorizado) y proyección del mes en curso y los 2 siguientes: nómina semanal, quincenal, Santander, comisión, caja chica, gastos fijos y **total a asegurar**, con gráfica y reporte en PDF.
- Semanal, caja chica y gastos fijos = promedio de lo realmente autorizado en las últimas 8 semanas × semanas del mes. Quincenal = sueldos vigentes × 2 (cambia sola con altas, bajas y sueldos). La historia se arma con lo que se vaya autorizando desde ahora.

**RH · Orden de pestañas (del primer paso al último)**
- **Resumen de pagos por cuenta** (Pagos › De la semana, botón 🏦): formato final para Sanay con el que se hace la dispersión, basado en el resumen de la semana 47. Cuentas: **Banorte** (estrategia, +5 %), **Santander nominal** (+5 %, p. ej. Plaza‑Estadio), **Santander fiscal / CASYCO** (sin comisión), **Efectivo** y **Cuenta personal · Manuel** (sin comisión). Trae total, barra de %, tarjeta por cuenta, «Para facturar», cuadre de efectivo, notas (pendiente, retirado, forma de pago, corrección, aclaración), detalle por cuenta y división, y anexo de caja chica.
- **⚙️ Cuenta de cada obra** (filtro antes de pagar): la cuenta que se propone cada semana para la nómina de estrategia de cada obra; se puede cambiar solo para una semana (por ejemplo, Estadio en efectivo, sin comisión). Las semanas ya autorizadas no cambian. También ahí el **tope de efectivo** semanal ($200,000 por omisión).
- **5 · Otros pagos de la semana**: TAG, Silverado, reembolsos, con su cuenta. Un pago mixto (efectivo + cuenta) se captura con «+ efectivo» en el renglón.
- **Pagos › De la quincena** tiene su propio **Resumen por cuenta** (Santander fiscal y Banorte por división y por persona); no se mezcla con el semanal.
- Registro general → Lista de asistencia → Caja chica → **Nómina semanal** (colaboradores) → Nómina quincenal → Gastos fijos → Pagos → Configuración → Expediente de colaboradores → Proyección de nómina. Los globos del módulo siguen el mismo orden.
- Nómina semanal, Gastos fijos y Pagos usan el mismo resumen en globos que la nómina quincenal.

**RH · Días pagados de la nómina quincenal**
- Salen de la lista de asistencia quincenal: 15 − faltas (justificadas o no) − sábados NL − **días laborables ya pasados sin registro** − días antes del ingreso o después de la baja. Igual que en la semanal, lo que no está en la lista no se paga; el día de hoy todavía no cuenta como faltante. Retardos y salidas anticipadas se descuentan por minutos.

**Portal · Proyección de nómina en el calendario general (solo Manuel)**
- Cada vez que Manuel abre RH › Proyección de nómina se guardan los pagos estimados de los próximos 3 meses (nómina semanal cada sábado, quincenal el 15 y el último día) y aparecen en verde en el calendario del portal. Solo los ve Manuel.

**RH · Nombres de pestañas**
- «Plantilla e incidencias» ahora es **Expediente de colaboradores**; «Pagos de la semana» ahora es **Pagos** (de la semana o de la quincena).
- En el reporte de pagos semanal, la columna «Qué incluye» queda en un renglón (ej. «Nómina 4 · Nómina fiscal 4 · Caja chica 2»); el detalle se abre en pantalla.

**RH · Reglas de faltas (reglamento)**
- **Baja automática** con **3 faltas injustificadas en el mes** o **2 faltas injustificadas en la misma semana** (lunes a sábado). Queda la fecha, el motivo y el registro en el historial del colaborador.
- Las **faltas justificadas no cuentan** para la baja.
- **Regla contra el «San Lunes»** (por obra, en la ficha de la obra › Reglas): si falta el lunes, **justificada o no**, el sábado sale **NL** (no labora). La falta justificada sigue sin contar para la baja. Está pensada para GP42; se activa o quita por obra cuando Sanay defina si aplica a todas.
- En la app real hay que **marcar la casilla una vez en la ficha de GP42** (Configuración › Obras › GP42 › Reglas).

**RH · Salida anticipada y horas con AM / PM**
- Regla para todas las obras: si el colaborador se va **durante la comida o al terminarla** (por ejemplo 1:00 PM, 1:30 PM o 2:00 PM con comida de 1 a 2), se descuenta **desde la 1:00 PM** hasta la salida de la obra; la comida no se paga. Si se va antes de la comida, se descuenta desde que se fue, sin contar la hora de comida.
- La hora de llegada (retardo) y la hora en que se fue se capturan con **hora, minutos y AM / PM** (obligatorio elegir AM o PM) y se muestran como «3:00 PM».
- Si la hora queda antes de la entrada (por ejemplo 3:00 AM) o la llegada después de la salida, la app no la guarda y pide revisar AM / PM.

**Centro de costos · comisión de estrategia**
- La nómina y la caja chica que se pagan **por estrategia** cargan a la obra también su **comisión (5 % o el % configurado en RH)**, como renglón aparte «Comisión estrategia». Aplica también a las semanas ya autorizadas.
- Corrección: la parte de un pago mixto que se paga en **efectivo** y lo que **pasó a la semana siguiente** ahora sí llegan a su obra.
- Requiere correr el **SQL 17** (`supabase/17_flujo_comision.sql`).
- El combustible que Vehículos reparte entre varias obras llega al centro de cada obra en proporción (ya funcionaba; verificado).

**Compras · Pantalla de inicio y menús agrupados**
- Al entrar a Compras se abre **«¿Qué quieres hacer?»** (`compras/inicio.html`): globos grandes con contadores — Requisiciones (nuevas · en compras), Comparativos (abiertos), Órdenes de compra (por enviar · regresadas), Filtro de autorización (por autorizar · sin liberar · por pagar), **Finanzas** (Estado financiero, Resumen semanal, Depósitos y saldos), **Cuentas** (Santander, personal Manuel, Banorte), Calendario de compras, Reportes y Catálogos. Compras (Julieta, Fernanda) no ve Finanzas ni Cuentas.
- Dentro de cada pantalla las pestañas quedan en **menús desplegables**: «Requisiciones y órdenes ▾» (Requisiciones, Comparativos, Órdenes de compra, Reportes) · «Filtro de autorización» · «Finanzas ▾» · «Cuentas ▾» · «Catálogos». El menú es el mismo en el filtro y en órdenes (`compras/menu.js`).
- El **📅 Calendario de compras** se abre desde su globo en la pantalla de inicio o desde «Requisiciones y órdenes ▾». El título «Compras» regresa a la pantalla de inicio.
- Cada sección tiene su dirección (por ejemplo `compras/index.html#depositos` u `ordenes.html#cmp`), así que se puede guardar en favoritos.

**Compras · Comparativo de precios (`ordenes.html#cmp`)**
- Desde una requisición: **«⚖️ Comparar precios»**; o en blanco desde «Comparativos». Folio por obra: **CMP-SMA-001**.
- Hasta **3 proveedores** con los mismos productos: precio unitario por renglón, tiempo de entrega, condiciones de pago y vigencia. Se marca en verde el mejor precio de cada renglón y se muestra el **último precio** pagado (del catálogo).
- En «Se compra a» Compras elige el proveedor de cada renglón (sugiere el más barato). Si no elige el más barato, la **justificación es obligatoria** (por ejemplo tiempo de entrega). Lo decide Compras; Dirección autoriza las OCs en el filtro como siempre.
- **«Crear OCs con lo elegido»** arma una orden P por proveedor (misma requisición, mismo grupo) y el comparativo queda cerrado con sus OCs. Cada OC muestra liga a su comparativo.
- **PDF en formato DIC** (hoja horizontal) con el cuadro, la decisión, la justificación y firmas; también sale dentro del **📄 Expediente en PDF** de cada OC que salió del comparativo.
- Requiere volver a correr el **SQL 16** (registra la hora de creación y la bitácora de los comparativos).

**Compras · Requisiciones (paso 1, `compras/ordenes.html`, pestaña «Requisiciones»)**
- Flujo: **Requisición** (la sube el residente) → **Orden de compra** (Compras) → **Filtro de autorización** → **Pago**.
- El **residente** arma su requisición desde «Compras de mi obra» (`compras/residente.html`): **la hace ahí mismo** («+ Hacer requisición aquí») o sube su Excel/PDF (formato REQ-DIC v2.1). En los dos casos se abre el mismo formulario para revisar y corregir antes de mandar. **El archivo no se sube ni se guarda**: solo se leen los datos. Solo puede subir de sus obras.
- Al escribir el material se **autollena con el catálogo de Compras** (lo que ya se ha pedido y comprado) y sugiere «¿Es alguno de estos?» para que no se dupliquen productos con nombres distintos; al elegirlo pone también la unidad.
- La **prioridad** (rojo, naranja, amarillo, verde) siempre la elige el residente, aunque la requisición venga de Excel o PDF. Cada renglón tiene su columna de **observaciones** (por ejemplo «urge para el colado del jueves»); pasa tal cual a la orden de compra.
- Mientras Compras no la tome, el residente puede «Editar y reenviar» o cancelar.
- Si Compras la **devuelve**, el residente la ve en rojo con el motivo y la corrige con «Editar y reenviar».
- En cada orden de compra el residente ve **«Cambios respecto a tu requisición»**: cantidades o materiales que Compras cambió y renglones agregados (sin precios). Si Dirección **regresa la OC a Compras** para corregir, el residente ve el aviso y la fecha (no el motivo, que es interno) y después «corregida por Compras».
- La requisición queda con folio de obra y número: **GP42-072**. Si la vuelve a subir con el mismo número mientras Compras no la toma, la reemplaza (versión 2, 3…). Puede cancelarla antes de que Compras la tome.
- **Compras** (Julieta, Fernanda) la ve en «Requisiciones» con día y hora de subida, semáforo de prioridad y **tiempo de respuesta**. Marca los renglones y da «Crear OC con los renglones marcados»: una requisición puede ir en una o varias OCs (también con «Separar por proveedor»). Puede **devolverla al residente** con el motivo; el residente la corrige y la sube otra vez.
- Si la requisición llegó por otro lado, Compras la sube ahí mismo (queda marcada «subida por Compras»).
- **Registro de horas**: la base de datos pone la hora (no la computadora de quien captura, no se puede cambiar) en cada paso: requisición subida, tomada por Compras, OC creada, enviada al filtro, autorizada, liberada y pagada, y una **bitácora** de cada cambio (quién y cuándo). Se ve en la requisición, en la OC y en el seguimiento del residente.
- El residente ve cada requisición con su línea de tiempo: Subida → Recibida por Compras → Orden de compra → En filtro → Autorizada → Pagada.
- **PDF de requisición**: el residente (en cada requisición) y Compras (en el detalle) sacan el PDF con logo, datos, renglones, prioridad y firmas. Se genera de los datos cada vez; no se guarda ningún archivo.
- **Varios proveedores en un paso**: si los renglones de una OC tienen distintos proveedores, el botón dice «Separar y enviar al filtro (N OCs)»: arma una OC por proveedor y manda todas al filtro. Si quedaron OCs del mismo grupo en borrador, «Enviar las N de la requisición al filtro».
- **Compra general pagada por estrategia**: en una P se puede elegir «Estrategia · comisión 5 % (sin IVA)» en lugar de factura.
- **Órdenes de compra de Vehículos** (VEH, las genera Carla) también aparecen en la lista de Órdenes de compra (solo consulta; se autorizan en el filtro).
- **Factura y expediente**: columna «Factura» en la lista (Pedir al proveedor · Solicitada · Recibida en Drive · No aplica) y, dentro de cada OC, «Expediente de la OC»: liga a la carpeta de Drive de esa OC y casillas de qué documentos ya están ahí (cotización, factura PDF y XML, comprobante de pago). Los PDF **no** se guardan en la app: los documentos de la app (requisición, solicitud de cotización, OC autorizada con QR y hoja de control con tiempos y bitácora) se generan con «📄 Expediente en PDF» cuando se necesiten, y los del proveedor y el banco viven en Drive.
- **Recepción en obra**: el residente marca en «Compras de mi obra › Recepción de material en obra» lo que llegó de cada OC (completo o la cantidad que llegó, con nota). Compras lo ve en la columna «Llegó a obra», en el filtro «Material incompleto en obra» y dentro de la OC renglón por renglón. Las solicitudes por estrategia no se reciben en obra.
- **Compras confirma la recepción** de cada OC dentro de la orden («¿Llegó?» por renglón: llegó completo · llegó una parte y sigue pendiente · llegó una parte y ya no llega más · no llegó), con cantidad y nota; botón «✓ Todo llegó completo». La recepción queda **cerrada** cuando cada renglón llegó o Compras lo dio por terminado. Toda OC **pagada** sin recepción cerrada sale en el aviso amarillo de Órdenes de compra, en el filtro «Pagadas sin confirmar recepción» y en el Calendario de compras como rezago de Compras, hasta que se cierre.
- **Comprobante de pago**: al dar «Registrar pago» en el filtro se abre una pantalla para subir el comprobante (**solo PDF**, máximo 5 MB; si eligen otro tipo de archivo la app no lo acepta). Se guarda en el bucket privado «pagos» de Supabase (lo pueden ver Compras, Contabilidad y Dirección; solo Contabilidad y Dirección lo suben). Compras lo descarga con 🧾 en la lista de Órdenes de compra o dentro de la OC para mandarlo al proveedor, y sale como última hoja del «📄 Expediente en PDF». Si se registró sin comprobante, se sube después desde la OC o desde el filtro.
- En el Calendario de compras se agregan dos rezagos: «Material sin llegar completo a obra» (2 días después de la fecha de entrega, ya autorizada o pagada) y «Pagada sin factura» (5 días después del pago).
- **Avisos (campanita 🔔)** abajo a la derecha en el portal y en Compras, y un aviso arriba al entrar cuando hay algo nuevo; se revisa cada minuto:
    - Compras y Contabilidad: requisiciones nuevas de obra (y Compras: OCs que Dirección regresó para corregir).
    - Dirección: OCs nuevas por autorizar. Contabilidad: OCs liberadas por pagar.
    - «Nuevo» = llegó después de la última vez que abriste la campanita (se recuerda en ese navegador). Cada aviso lleva directo a la requisición u OC.
- **PDF desde el filtro**: en el filtro de autorización el folio de cada OC hecha en Órdenes de compra trae 📄; al tocarlo se abre la vista previa del PDF de esa OC y al cerrarla regresa al filtro.
- **Calendario de compras** (pestaña en Compras; lo ven Compras, Contabilidad y Dirección): calendario del mes con requisiciones subidas, fechas límite de entrega (vencidas, por vencer, enviadas a tiempo o tarde) y pagos; al tocar un día se ve el detalle. A un lado, **«Se está quedando rezagado»** por responsable:
    - Compras: requisiciones sin OC más de 24 h, OCs sin enviar con la entrega vencida, OCs regresadas sin corregir.
    - Dirección: OCs en filtro más de 2 días sin autorizar, autorizadas sin liberar más de 2 días.
    - Contabilidad: liberadas sin pagar más de 3 días.
    - Abajo, indicadores por comprador: OCs del mes, tiempo de requisición a OC, de OC a filtro, % a tiempo y vencidas. Los límites (24 h, 2 y 3 días) se ajustan en `REZ` dentro de `compras/ordenes.html`.

**Compras · Órdenes de compra (pestaña 0, `compras/ordenes.html`)**
- Fernanda, Julieta o Manuel suben la requisición del residente en **Excel o PDF** (formato REQ-DIC v2.1 en `formatos/`, el v2.0 o el anterior CS-V1.0): la app lee obra, número de requisición, residente, entrega, prioridad, fechas y renglones, y arma la OC. **El archivo no se guarda.** (Un PDF escaneado o foto no se puede leer: tiene que ser el PDF exportado desde Excel.)
- **El módulo Compras abre en la pantalla de inicio** (globos); desde ahí se entra a cada sección.
- **Tres tipos de orden, cada uno con su consecutivo** (se elige en «Tipo»; Vehículos lleva su propia serie):

    | Folio | Para qué | Quién |
    |---|---|---|
    | **P-0001** | Compras generales | Julieta, Fernanda, Dulce y Manuel |
    | **SE-001** | Solicitud por estrategia | Dulce y Manuel |
    | **OC-GP42-001** | Contratistas o proveedores de servicios, consecutivo por obra | Dulce y Manuel |
    | **VEH-001** | Vehículos: combustible, TAG, servicios, etc. (se genera en Vehículos) | Carla, Dulce y Manuel |

    - **P**: lleva número de requisición, solicitud de cotización e IVA (16 %, 8 % o sin IVA). Partidas: materiales, herramienta y equipo, seguridad, auxiliares, subcontratos.
    - **SE**: **sin IVA, con comisión del 5 %**. Cada renglón puede ir a cualquier partida: materiales, mano de obra, herramienta, seguridad, auxiliares, subcontratos, **indirecto de campo, indirecto de oficina o utilidad**. Lo que va a utilidad sale en Centro de costos como «Utilidad retirada», fuera del costo de la obra.
    - **OC-OBRA**: solo costo directo (materiales, mano de obra, herramienta y equipo, subcontratos). Se elige si se paga por **factura (IVA 16 %)** o por **estrategia (comisión 5 %)**.
    - SE y OC-OBRA **no llevan número de requisición ni solicitud de cotización**: el seguimiento es por obra.
    - **Abreviatura de la obra** para los folios OC-OBRA: se edita en Administración de obra › Obras («Abreviatura para folios»). Para una obra nueva la app sugiere una (p. ej. «Hotel Galerías Reforma» → HOTGR) y avisa si ya la usa otra obra. Las actuales: GP42, TAC53, TACAC, SMA, REF, TXOCO, HGR, HBXOC, HHB, SALTO, AISLA, ESTAD, HGPSJ, JURICA, OXXO, CMAN, LOCCOM, CUAUT, OFI.
    - Para arrancar P o SE en otro número: `select setval('public.p_folio_num', <número - 1>);` (o `se_folio_num`) en el SQL Editor.
- **Solicita**: menú con todos los residentes; primero aparece el encargado de la obra (catálogo único de obras) y se puede cambiar. **Entrega**: en obra o en almacén.
- **Prioridad con semáforo**: rojo (urgente, mismo día), naranja (alta, 2-3 días), amarillo (media, 3-5 días), verde (normal, más de 5 días). El color sube solo con los días contra el plazo (o contra la fecha requerida en obra) y se congela cuando la OC se manda al filtro («atendida en N días»). La lista ordena primero lo más urgente.
- Renglones: descripción, unidad, cantidad, P.U. sin IVA, partida de costo y **observaciones** para aclaraciones de Compras (ya no hay categoría ni especificación).
- **Ya no hay pestaña «Captura · Compras»**: toda OC se arma en Órdenes de compra y de ahí va directo al filtro. Una vez en el filtro, Compras ya no la cambia: si hay que corregir algo, Dirección da **«Regresar a Compras»** en el filtro y escribe qué corregir; Compras hace el cambio en la OC y da «Mandar corrección al filtro». La OC vuelve a «Por autorizar» con la etiqueta «Editada» y exactamente qué cambió, quién y cuándo. Autorizada o pagada, ya no se modifica (solo Dirección puede regresarla a «por autorizar»).
- Mientras sigan haciendo OCs en Odoo, en `config.js` se puede poner `capturaManual: true` para que reaparezca la pestaña «Captura manual (Odoo)»; el día del arranque se regresa a `false`.
- Pasos (P): Borrador → Cotización solicitada → Enviar al filtro; SE y OC-OBRA: Borrador → Enviar al filtro (crea la OC con el mismo folio, total con IVA y el subtotal por partida para Centro de costos) → autorización, liberación y pago como siempre.
- Documentos con formato DIC como Odoo: **Solicitud de cotización** y **Orden de compra** (carta vertical, logo, RFC, comprador, fechas, prioridad con color, tabla, totales, términos de pago).
- **OC con QR de verificación**: al mandarse al filtro, cada OC recibe un código; la OC impresa lleva un QR y el sello «AUTORIZADA · quién · fecha». El proveedor escanea el QR y ve en `compras/verificar.html` (sin usuario) que la OC es auténtica, si ya está autorizada y si ya se pagó. Solo ve folio, proveedor, obra, total y estado.
- **Una requisición, varios proveedores**: en cada renglón se puede poner su proveedor; «Separar por proveedor» deja una OC por proveedor (cada una con su folio y ligadas como «Misma requisición»). No se manda al filtro una OC con renglones de distintos proveedores.
- **Solicitud de cotización completa o dividida**: «Solicitud de cotización» pregunta si va la requisición completa a uno o varios proveedores (cada uno recibe todos los renglones, para comparar precios) o dividida según el «Proveedor del renglón» (cada uno recibe solo lo suyo). Sale una hoja por proveedor y la OC guarda a quién se le pidió y cuándo.
- **Precio de la última compra**: debajo de cada material ya comprado aparece «Última compra: $3.85 con MATERIALES LA CANTERA (02/10/2026)», el más barato si fue con otro proveedor, y cuánto sube o baja el P.U. que se está poniendo.
- **Regresadas para corregir**: en Órdenes de compra aparecen hasta arriba en rojo («Regresada · corregir») y en el tablero se cuentan aparte.
- **Productos ya comprados**: al escribir la descripción, la app sugiere los productos que ya existen («Ya existe: TABIQUE ROJO 7X14X28 · PZA · $3.90») para que todos usen el mismo nombre.
- Reportes: resumen por proveedor, por producto y **reporte de un proveedor** (sus OCs del periodo, incluidas las capturadas a mano, de Odoo o de Vehículos; pagado y por pagar; productos con P.U. promedio, mínimo y máximo). Todo se puede generar en PDF.
- Requiere el SQL 14 (folios y catálogos) y volver a correr el 13 (reparto por partida en Centro de costos).

**Pantalla de inicio · Calendario CASYCO**
- Todos entran a la pantalla de inicio (aunque tengan un solo módulo) y ven el calendario del mes: descansos obligatorios por ley en rojo (LFT art. 74), días sugeridos en amarillo (Jueves y Viernes Santo, 3 de mayo, 10 de mayo, 2 de noviembre, 12 de diciembre, 24 y 31 de diciembre), días otorgados por CASYCO en verde, avisos en azul y cumpleaños en morado («Cumpleaños de … · obra …»).
- RH y Dirección dan clic en un día para otorgarlo como descanso o poner un aviso.
- Los cumpleaños salen de la **fecha de nacimiento** del expediente en RH (campo nuevo junto a la CURP; si hay CURP se llena sola). Solo se muestra nombre, obra y día, sin año ni edad.

**Toda la app · mismo diseño y vista de impresión**
- Portal y los 5 módulos usan el mismo encabezado negro con el logo DIC, el ícono del módulo, usuario, Inicio/Salir y las mismas pestañas (`casyco.css` y `logo-dic.png` en la raíz; `config.js` los carga solo).
- Todos los botones «Imprimir / PDF» abren primero una **vista de impresión** en pantalla (hoja blanca tamaño carta) con «Imprimir / guardar PDF» y «Cerrar». Así se ve el documento aunque el navegador bloquee la impresión.

**Compras · panel de residentes**
- Los residentes entran a Compras en modo consulta (compras/residente.html): ven las OCs de su obra con su avance gráfico: subida por Compras → autorizada → liberada para pago → pagada, con fechas. No capturan nada. Requiere el SQL 12.

**Compras · OCs autorizadas**
- Una OC ya autorizada no se edita; solo Dirección puede regresarla a «por autorizar» (botón en Estado financiero). Las OCs de Vehículos se editan desde Vehículos.

**Compras · Depósitos y saldos**
- Ya no se capturan depósitos a mano: los saldos se arman solos con los cobros de Administración de obra, la nómina y caja chica de RH, la utilidad e indirectos y los materiales pagados. Los depósitos que se capturaron antes quedan guardados en Supabase pero ya no se suman.

**Portal**
- «Olvidé mi contraseña» ya pide la contraseña nueva al abrir la liga del correo.
- Aparece la tarjeta de Estimaciones.

## Paso 1 · Supabase (SQL Editor → New query → pegar → Run)

Corre solo los que falten, en este orden. Todos se pueden volver a correr.

| Archivo | Cuándo |
|---|---|
| `01_rh_estructura.sql` | Si RH no está cargado. Si ya lo está, basta con el 07. |
| `02_rh_datos_parte1..3.sql` | Solo la primera vez (copia al 28-oct). |
| `03_usuarios.sql` | Para dar o quitar accesos. OJO: reemplaza la lista completa de módulos de cada persona. |
| `04_estimaciones.sql` y `05_estimaciones_datos.sql` | Si Estimaciones no está cargado. |
| `06_arreglo_compras.sql` | Si la gente de Compras no podía entrar. |
| `07_cambios_compras_rh.sql` | **Siempre en esta versión** (permisos de vacaciones y revisión de permisos de Compras). |
| `08_estimaciones_residentes.sql` | **Siempre en esta versión** (encargados de obra en Estimaciones; da acceso a Dulce). Para cada encargado: créalo en Authentication y corre su renglón al final del archivo. |
| `09_obras_unificadas.sql` | **Siempre en esta versión**, después del 08 (catálogo único de obras, sincronización entre módulos y flujo para Depósitos y saldos). Al final muestra cómo quedó cada obra. |
| `10_vehiculos.sql` | **Siempre en esta versión**, después del 09 (Módulo 4; da acceso a Manuel y Dulce y deja a CARLA en «Quién solicita» de Compras). Para Carla: créala en Authentication y corre su renglón al final del archivo. |
| `12_residentes_compras.sql` | **Siempre en esta versión**, después del 09 (panel de residentes: compras de su obra en Compras y cobranza de su obra en Administración de obra; les agrega el módulo Compras en modo consulta). Al final lista a cada residente con sus obras: revisa que estén bien asignadas. |
| `13_centro_costos.sql` | **Siempre en esta versión**, después del 12 (Módulo 5; da acceso a Manuel y Dulce). |
| `14_ordenes_compra.sql` | **Siempre en esta versión**, después del 13 (folios P-0001, SE-001 y OC-GP42-001, abreviaturas de obra y catálogos para Órdenes de compra). Vuelve a correr también el **13** (ahora reparte las OCs por partida). |
| `15_calendario_socios.sql` | **Siempre en esta versión**, después del 14 (Calendario CASYCO en la pantalla de inicio con descansos, avisos y cumpleaños; socios al 25 % en Centro de costos). |
| `16_requisiciones.sql` | **Siempre en esta versión**, después del 15 (requisiciones que sube el residente; registro de día y hora del servidor y bitácora de requisiciones, órdenes de compra y filtro). |
| `17_flujo_comision.sql` | **Siempre en esta versión**, después del 16 (la comisión de estrategia de nómina y caja chica se carga a la obra; efectivo de pagos mixtos y arrastres llegan a su obra). |
| `19_materializacion.sql` | **Siempre en esta versión**, después del 18 (dirección de obra, requisiciones consecutivas y archivos del expediente). |
| `20_rh_incidencias.sql` | **Siempre en esta versión**, después del 19 (cumpleaños por obra para residentes, avisos de RH, justificantes de faltas, búsqueda por CURP y reingreso con el mismo expediente). |
| `18_nomina_quincenal.sql` | **Siempre en esta versión**, después del 17 (nómina quincenal: solo Dirección autoriza la quincena; se carga al Centro de costos y a Depósitos y saldos; la comisión también aplica a «Santander nominal»). Si ya lo habías corrido, córrelo otra vez (ahora también reparte la caja chica por partida, manda gastos fijos a oficina central y guarda los % de utilidad, oficina y campo). |
| `11_revision_proveedores.sql` | Opcional, solo lee: cuántos proveedores hay en el catálogo, cuáles están incompletos y cuáles aparecen en OCs sin estar en el catálogo. |

El 07 termina con una tabla: si `docs` o `roles` salen con `rls_activo = false` o «SIN POLÍTICAS», avísale a Claude antes de publicar.

Storage: sube solo `firma.png` a `estimaciones/config/firma.png`. Ya **no** se suben los PDF de `migracion/archivos/`; si ya los subiste, bórralos con «Liberar espacio (PDF)» en Administración de obra › Obras cuando los datos estén validados.

## Paso 2 · GitHub

1. Sube a la raíz del repositorio (incluye los nuevos `compras/residente.html`, `compras/ordenes.html`, `casyco.css` y `logo-dic.png`): `index.html`, `config.js`, `casyco.css`, `logo-dic.png`, `guard.js`, `.gitignore`, la carpeta `lib/` y las carpetas `compras/`, `rh/`, `estimaciones/`, `vehiculos/` y `centro/`.
2. `compras/index.html` reemplaza al `index.html` de Compras que estaba en la raíz.
3. Sube también a la raíz el ícono de la app (reemplaza los anteriores): `manifest.webmanifest`, `icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`, `favicon-32.png` y `favicon.ico`. Para instalarla: en iPhone, Safari → Compartir → «Agregar a pantalla de inicio»; en Mac, Safari → Archivo → «Agregar al Dock» (o Chrome → Instalar).
4. **No subas** `migracion/` (firma y PDF) ni los archivos de datos `02_*` y `05_*`: el repositorio es público. El `.gitignore` ya los excluye.
5. Commit → espera 1–2 min → abre `https://manuelcastillo-eng.github.io/CASYCO-COMPRAS/` y recarga con Ctrl + Shift + R.

## Pendientes

- Capturar la **fecha de ingreso** del personal: sin ella el expediente no puede calcular los días de vacaciones (hoy solo 2 de 139 activos la tienen).
- Decidir si los residentes ven todas las obras en RH (hoy solo las suyas).
- Vehículos: cargar el padrón real, tarjetas y TAG (Manuel manda la información en la semana).
- Decidir si el combustible y TAG por obra entra a Depósitos y saldos como indirecto (hoy entra cuando se paga la OC de la recarga, que ya va por obra).

## Cuentas personales (nov-2026)
- Al registrar un pago en Compras se elige: Santander, Banorte, Efectivo, **Cta. personal Manuel · Actinver / BBVA / Banorte** o **Cta. personal Jesús Castillo** (cuenta general, sin banco).
- Compras › **Cuentas personales**: una tarjeta por cuenta con lo pendiente por devolver y a qué banco se reembolsa; se puede filtrar por cuenta y el reporte sale por la cuenta elegida.
- Los pagos anteriores (antes «Cta. personal Manuel», sin banco) aparecen como «Manuel · sin banco (anteriores)» y se les puede asignar la cuenta desde la lista «Por devolver».

## Compras: materialización, dirección de obra y requisiciones consecutivas (SQL 19)
- **Correr `supabase/19_materializacion.sql`** después del 18.
- **📦 Materialización** (Compras › Requisiciones y órdenes › Materialización): por cada OC enviada al filtro muestra si tiene requisición, cotización (archivo del proveedor o comparativo), OC, comprobante de pago, factura PDF y XML, con % completo. Desde ahí se sube la factura, se pide al proveedor (📧 abre el correo y la marca «Solicitada»), se saca el **expediente completo en PDF** (requisición → solicitud de cotización → comparativo → cotización → OC → pago → factura → XML → hoja de control) y el **reporte de materialización**.
- En el expediente de cada OC: **subir cotización del proveedor, factura PDF y XML** (bucket privado «expedientes», hasta 10 MB). El XML se lee: UUID, emisor, total; avisa si el total o el RFC no cuadran con la OC.
- **Compras ya puede abrir** compras generales, solicitudes por estrategia (SE) y subcontratos / pago a contratista.
- **Compras puede modificar una OC ya enviada al filtro** mientras siga «por autorizar» («Guardar cambios en el filtro»; Dirección ve qué cambió). Ya autorizada o liberada, solo Dirección la regresa.
- **Dirección de la obra**: obligatoria al dar de alta una obra (RH, Compras › Catálogos o Administración de obra); sale en la solicitud de cotización y en la OC. Si una obra no la tiene, la OC lo avisa y se puede capturar ahí mismo; sin dirección no se manda al filtro ni se pide cotización (compras generales). Razón social y RFC del cliente se capturan en Administración de obra › Obras.
- **Requisiciones consecutivas**: el número lo pone el servidor al subirla (siguiente de la obra; no se repite). Compras › Requisiciones › «⚙️ Consecutivos» fija con qué número arranca cada obra. Al corregir una requisición devuelta se conserva su número.


## RH: reunión con RH (nov-2026, SQL 20)
- **Correr `supabase/20_rh_incidencias.sql`** después del 19. Para Camila: darle acceso a RH con rol **rh** (igual que Sanay) con «Invite user» y `dar_acceso`.
- **Calendario**: cada residente ve solo los cumpleaños del personal de sus obras. RH, Dirección, Compras y Contabilidad ven todos.
- **Faltas justificadas**: motivo *Enfermedad* o *Incapacidad IMSS* → «¿Presentó justificante?». Sí + foto o PDF = **se paga el día** (FJ con «$»). Sin justificante, o cualquier otro motivo justificado, no se paga. La injustificada no se paga. Los justificantes quedan en el bucket privado «rh-justificantes» y se ven desde Incidencias.
- **Quitar una falta**: una F ya guardada solo la quitan Sanay, Camila o Manuel. El residente usa «Pedir a RH que quite la falta» (sale «?» en la celda). Al quitarla, si había causado la **baja automática**, la baja se revierte con el mismo expediente, fecha de ingreso y antigüedad.
- **Deshacer baja (error)**: botón en Personal para RH/Manuel. **Reingreso**: ahora pide la obra a la que regresa y conserva el expediente.
- **Cuenta de terceros**: la cuenta propia del colaborador se guarda aparte; al elegir «¿A qué cuenta se le deposita?» ya no se borra (antes se sobrescribía). Para quien ya tenía cuenta de tercero, capturar su cuenta propia al editar.
- **Viáticos** (expediente › Bonos/préstamos/descuentos/viáticos): una vez, semanal, quincenal o mensual (primera semana del mes), con fecha final opcional y botón «Terminar». **No entran a la nómina**: salen en Pagos › Otros pagos, cargados a la obra como indirecto de campo.
- **Nuevo ingreso que abandona** (baja automática dentro de sus primeros 14 días): sus días trabajados **no entran a la nómina** hasta que Manuel decida «Pagar» o «No pagar» (campanita o Nómina semanal).
- **Incidencias de obra** (accidente, caída, fractura, seguridad e higiene): en el día asistido, «⚠️ Registrar incidencia de obra» + texto breve. La celda muestra «!».
- **🔔 Campanita de RH** (Sanay, Camila y Manuel): **toda falta que captura el residente** (y toda falta que causa baja automática, marcada en rojo) con «Quitar la falta (fue error)» o «Está bien»; incidencias de obra, solicitudes para quitar faltas y días por decidir.
- **Caja chica**: el residente ve sus gastos de las últimas 8 semanas con su estado (por validar, autorizado o rechazado y el motivo). RH ve un aviso de gastos por validar en otras semanas y Pagos avisa si hay gastos sin validar. Mientras no se validen no entran a Pagos ni al estado de cuenta.
- **Registro general con CURP**: fecha y estado de nacimiento y sexo son obligatorios en el alta; la CURP se calcula (16 caracteres) y se completan los 2 últimos del documento (se valida el dígito). Si la persona ya trabajó en CASYCO (cualquier obra) sale su expediente con el motivo de baja: si está activa no se puede dar de alta otra vez; si está de baja se reingresa con el **mismo expediente**. **No recontratable** (robo, falta de respeto…) se marca en la baja; el residente no puede reingresarlo, ni antes de **un mes** de la baja (baja 24 nov → desde 25 dic). RH o Manuel pueden autorizarlo.

## 🎨 Diseño azul (prueba, nov-2026)
- Botón **«🎨 Probar diseño azul»** en el encabezado de cada pantalla (y en el menú principal). Lo activa **cada persona en su dispositivo**; los demás siguen viendo el diseño de siempre. Se regresa con **«↩ Diseño clásico»**.
- Solo cambia la **pantalla** (colores azul y grises, esquinas redondeadas, botones en píldora). **Lo impreso, los PDF y los reportes formales de DIC no cambian.**
- Archivos: `tema-azul.css` (nuevo), `config.js`, `casyco.css` e `index.html`. No hay SQL.

## Ajustes 28-nov-2026
- **Diseño azul ya es el normal**; «↩ Diseño clásico» regresa al blanco y negro (por persona y dispositivo). Se corrigió texto del mismo color que las burbujas (botones dentro de tarjetas, calendario de compras y encabezados del comparativo).
- **Filtro de autorización**: el folio 📄 abre la OC en una ventana **solo para consulta** (PDF); ya no lleva a editar la OC. Los cambios y aclaraciones se hacen en Órdenes de compra.
- **Proveedores con referencia** (Cemex, Moctezuma…): en Catálogos › Proveedores, casilla «🔢 Esta cuenta lleva referencia» + la referencia. En el filtro (autorizar, liberar, por pagar) y en la orden de pago sale en **rojo** «Lleva referencia: …».
- **RH · Categoría**: se escribe libre y sugiere las que ya existen (si escribes «oficial alb» propone «Oficial albañil»; si ya existe, se guarda con el mismo nombre).
- **RH · CURP oficial**: botón «🔎 Consultar CURP oficial (gob.mx)» y «📎 Subir constancia CURP (PDF)»: la CURP se lee sola del PDF y la constancia queda en el expediente (sección Documentos). Usa el bucket «rh-justificantes» del SQL 20.
- **RH · Campanita**: «🔎 Ver detalle» (o tocar el título del aviso) abre la lista de esa obra y semana, marca al colaborador en amarillo y abre el día con la incidencia o la falta. El expediente muestra «Incidencias de obra y avisos» con su estado.

## 📷 Caja chica con foto del ticket (SQL 21 + función leer-ticket)
El residente toca «📷 Foto del ticket»: la app lee monto, fecha, negocio, folio y productos, llena el formulario y guarda la foto como comprobante. La captura a mano sigue igual. Sanay/Camila ven la foto y los productos al validar, y el **Reporte ejecutivo de caja chica** trae un **anexo con las fotos** numeradas igual que la relación. Avisa si se registra dos veces el mismo ticket.

Para activarlo en la app real (una sola vez):
1. **SQL**: correr `supabase/21_caja_tickets.sql` (bucket privado «caja-tickets»).
2. **Clave de la IA**: en https://console.anthropic.com crear cuenta de empresa, agregar método de pago y crear una **API key**. Revisar ahí la tarifa vigente (son centavos por ticket).
3. **Guardar la clave en Supabase** (nunca en config.js ni en GitHub): Supabase → Edge Functions → Secrets → `ANTHROPIC_API_KEY` = la clave. Opcional `TICKET_MODEL` (por defecto `claude-haiku-4-5`; si Anthropic cambia el nombre del modelo, se pone aquí el vigente).
4. **Publicar la función**: Supabase → Edge Functions → «Deploy a new function» → nombre `leer-ticket` → pegar el contenido de `supabase/functions/leer-ticket/index.ts` → Deploy.
5. Subir `rh/index.html` a GitHub.
Sin los pasos 2–4 la app funciona igual: la foto se guarda como comprobante y se captura a mano.
- **Por ahora está APAGADO** (decisión 29-nov): en `config.js`, `cajaFoto: false` y `cajaLeerTicket: false`. La caja chica se captura a mano como siempre. Para probarlo después: `cajaFoto: true` (solo foto como comprobante, sin costo) y, si se contrata la API, `cajaLeerTicket: true`.

## Cuentas personales: estado de cuenta por mes (30-nov-2026)
- Compras › Cuentas personales: filtros **📅 Mes** (fecha de pago) y **🏗️ Obra**, además de la cuenta.
- Con un mes elegido: **saldo anterior** (lo pendiente de meses pasados), **pagado en el mes**, **devuelto en el mes** y **por devolver al cierre** (incluye facturas de meses anteriores que no se han reembolsado). El estado de cuenta empieza con el saldo anterior y el reporte ejecutivo sale del mes y obra elegidos.
- **Marcar varias** y «✅ Registrar devolución» de todas juntas, con la **fecha en que te reembolsaron**. Lo que no se marca sigue pendiente.

## 💬 Chat por orden de compra (1-dic-2026, SQL 22)
- **Qué hace:** en el Filtro de autorización cada OC tiene un botón «💬 Preguntar». Dirección escribe su duda y a Compras (Julieta / Fernanda) le llega en la campanita 🔔; contestan desde la computadora o el celular, y pueden adjuntar 📎 la cotización en PDF o foto.
- **Etiquetas:** 🟠 «Con pregunta» (falta que Compras conteste) · 🟢 «Respondida» · ✅ «Resuelta» (la marca Dirección).
- **Candado:** si Dirección pica «Autorizar» con una pregunta sin contestar, la app pregunta si ya se lo explicaron (por ejemplo, por teléfono). Si dice que sí, autoriza y deja anotado en el chat «📞 Aclarado por teléfono»; si no, la OC espera la respuesta por escrito. Dentro del chat también está el botón «📞 Me lo explicaron por teléfono».
- **Historial:** los mensajes no se pueden editar ni borrar; quedan guardados con la OC.
- **Para activarlo:** correr `supabase/22_chat_oc.sql` y subir `compras/index.html`, `compras/chat-oc.js` y `compras/avisos.js`.

## 🚚 Vehículos: ajustes de la reunión con Vehículos (4-dic-2026, SQL 23)
- **Alta de vehículo:** ya no lleva «obra asignada» (un vehículo puede andar en varias obras o zonas). La **primera hoja de la póliza de seguro** (PDF o foto) es obligatoria al dar de alta; en la ficha se abre con «📄 Ver póliza».
- **Verificación:** dos fechas de aplicación al año (1er y 2º semestre). Se capturan a mano en «🗓️ Verificaciones»; al registrar la verificación en la bitácora queda marcada como hecha.
- **Solicitudes a Compras:** combustible y TAG se reparten entre obras como antes. Llantas, aceites, refacciones, servicios, etc. piden **el vehículo**; el reparto entre obras se queda igual (las obras pagan).
- **OC pagada:** Carla abre el **comprobante de pago** y sube la **factura PDF y XML**; queda en el mismo expediente de Materialización de Compras.
- **Chat y campanita 🔔:** Dirección pregunta en el filtro sobre una OC VEH y a Carla le llega en su campanita de Vehículos; ahí contesta. La campanita también avisa facturas pendientes, recordatorios vencidos e incidencias abiertas.
- **⚠️ Incidencias:** reporte breve (qué pasó, daños, lesionados, aseguradora, fotos) con folio INC-###, estado (abierta, en reparación, cerrada) y los gastos ligados («🛒 Solicitud de compra» desde el reporte). Se imprime en formato DIC.
- **📅 Calendario de vehículos:** verificaciones, seguros, tarjeta de circulación, tenencia, servicios por tocar e incidencias; lo ven Carla y Dirección.
- **Para activarlo:** correr `supabase/23_vehiculos_carla.sql` (después del 22) y subir `vehiculos/index.html`, `compras/chat-oc.js` y `globos.js`.

## 🔢 Folios de arranque (10-dic-2026, SQL 24)
- Requisiciones: todas las obras arrancan en la **300** (GP42-300, TXOCO-300…), también las obras nuevas.
- Órdenes de compra: **P-2500** (compras normales) · **SE-500** (estrategia) · **OC-<obra>-100** (contratistas, en todos los proyectos) · **VEH-100** (vehículos).
- Incidencias de vehículos: **INC-001**.
- Correr `supabase/24_folios_arranque.sql` después del 23 (junto con los 14 y 19 actualizados). Si se vuelve a correr no regresa ningún folio.

## 🔔 Campanita en todos los módulos y calendario operativo (10-dic-2026)
- La campanita (compras/avisos.js) ahora también está en Administración de obra y Centro de costos. A Dirección y Contabilidad les avisa de cada estimación que sube un encargado de obra («por revisar»); la liga abre Registro con el filtro «Por revisar». Al encargado de obra le avisa cuando su estimación ya fue revisada o firmada.
- El ícono de la campanita quedó centrado (también en Vehículos).
- Calendario del inicio: puntos morados = estimación cargada, y una tercera columna «Operativo del mes» con estimaciones cargadas, incidencias (de obra y de vehículos), nómina y preguntas/respuestas de las OCs. Cada quien ve solo lo que su usuario tiene permitido.
- Carátulas: la lectura acepta miles con punto o con coma (145,000.00 o 145.000,00).

## 👥 Usuarios del piloto y obras nuevas (10-dic-2026, SQL 25)
- Primero se invita a cada persona en Supabase → Authentication → Users → «Invite user»; luego se corre `supabase/25_usuarios_piloto.sql` (dice «⚠ FALTA INVITAR» a quien no esté invitado; se puede volver a correr).
- Columna nueva «saludo»: el nombre de la lista de Manuel que sale en «Hola, …» al entrar (Manolo, Lic. Dul Castillo, Sra. Sofia Jimenez…). El nombre completo de los usuarios que ya existían no cambia.
- Obras nuevas en Hotelería: RD225 (RD225), TESLA (TESLA), VALLE DE BRAVO (VALLE), ECDD Y PM (ECDD).
- Pendientes de alta: Ing. Eduardo Hernández (TESLA) e Ing. Alex Pastrana (VALLE DE BRAVO).
- Javier Barrera queda con todas las obras que existen al correr el archivo; si se abre una obra nueva, se vuelve a correr.

## 🎨 Diseño azul definitivo (10-dic-2026)
- El diseño azul es el de toda la app; se quitó el botón «Diseño clásico». Lo impreso y los reportes de DIC siguen en formato formal en blanco.
- Materialización: el expediente en PDF de cada OC lleva al final la hoja «Conversación de la orden de compra» con todo el chat (fecha, quién, mensaje, adjuntos y si se aclaró por teléfono).

## ⛽ Sí Vale y Control de TAG (10-dic-2026, SQL 26)
- Vehículos › Combustible y TAG › «⬆️ Estado de cuenta Sí Vale»: se sube el Excel «Detalle de movimientos» tal como se descarga de Sí Vale. No duplica si se sube dos veces; las tarjetas que no existan se dan de alta solas (revisar persona y centro de costo).
- «📄 Resumen de combustible»: por quincena, igual que el reporte de Karla: saldo solicitado (depósitos), total por tarjeta, por centro de costo (Hotelería / Estructura-Industrial) y el detalle global. Suma todos los cargos del estado de cuenta, también los rechazados (marcados en rojo), como lo hace Karla. Probado contra la 2ª quincena de noviembre: $52,106.75, igual al de Karla.
- «📄 Control de TAG»: monto inicial (saldo de arranque o saldo final del periodo anterior), recargas del periodo («Saldo a TAGs»), saldo final que captura Karla y monto gastado.
- `supabase/26_tarjetas_sivale_tag.sql` da de alta las 12 tarjetas de Sí Vale y los 17 TAG con su saldo al 30-nov-2026 (PROVISIONAL OFICINA arranca en $43.11: en el reporte de Karla venía $4,311.00, error de captura).
- Vehículos: los reportes (vehículos, Sí Vale, control de TAG, incidencias) usan el encabezado DIC igual que Compras (logo negro y datos de la empresa a la derecha, dirección al pie).
- Pestaña nueva «🏷️ TAG»: saldo estimado de cada TAG, «Recargar» (un TAG), «Recargar varios TAG» (con OC), «Reasignar» a otro vehículo o persona (queda en la bitácora) y el reporte «Control de TAG».
- Solicitudes a Compras › «📍 Seguimiento de compras»: la misma línea de tiempo que ven los residentes (subida, autorizada, liberada, pagada) para cada OC VEH, con chat, comprobante y factura. Requiere el SQL 23 actualizado (veh_estado_ocs con fecha de captura y de liberación).
- Vehículos: se quitó la pestaña «Rendimientos» (y el «Ticket de carga» de la ficha y la sección de rendimientos del reporte); llevar km y litros por carga no es práctico por ahora.

## 📄 Lector de cotizaciones con IA (10-dic-2026, función leer-cotizacion)
- Compras › editor de la OC › «📄 Leer cotización del proveedor» (junto a «+ Renglón»): se sube la cotización en PDF, Excel o foto y la IA lee proveedor, folio, renglones (cantidad, unidad, P.U., % de descuento) y totales.
- Ventana de revisión: cada renglón leído se manda a un renglón de la OC (la app los empareja por descripción), a uno nuevo o a «No usar». Precios con IVA incluido → la app les quita el IVA. Descuentos globales («Descuento por devolución…») se pueden repartir en los precios.
- La OC guarda los totales de la cotización y muestra «✓ cuadra» o «⚠ diferencia». No deja mandar al filtro si el total no cuadra (tolerancia $1 o 0.5 %) hasta que se corrija o se dé «Explicar diferencia». El archivo (PDF o foto) se guarda en el expediente como «Cotización del proveedor».
- Se prende con `leerCotizacion: true` en config.js, después de crear la función `leer-cotizacion` en Supabase (Edge Functions) y el secreto ANTHROPIC_API_KEY.

## 🤖 Alpha, asistente virtual de la app (10-dic-2026, SQL 27 + función alpha)
- Botón «🤖 Alpha» junto a la campanita en todos los módulos. Contesta dudas de uso («¿cómo obtengo la materialización de una OC?», «¿cómo cargo un personal nuevo?», «¿por qué no puedo modificar esta orden?») según el rol de quien pregunta y lo que tiene abierto.
- Lo que sabe está en `alpha/conocimiento.md`: para enseñarle algo nuevo se edita ese archivo y se sube a GitHub (no hay que tocar Supabase).
- `supabase/27_alpha.sql` crea la tabla alpha_preguntas: límite de 60 preguntas por persona al día y Dirección puede ver qué pregunta el equipo (para mejorar los manuales).
- Se prende con `alpha: true` en config.js, después de correr el SQL 27, crear la función `alpha` y el secreto ANTHROPIC_API_KEY.

## 💡 Frase del día (10-dic-2026)
- En el portal, debajo de «Hola, …», sale una frase de motivación. Es la misma para todo el equipo ese día y cambia a medianoche (50 frases que se van turnando).
- Para cambiarlas: editar `frases.js` (una frase por renglón, entre comillas) y subirlo a GitHub.

## 🧾 Nómina → órdenes de compra, reparto de efectivo y estado de cuenta (14-dic-2026, SQL 28)
- RH › Pagos de la semana: después de «Autorizar operación», Manuel ve «🧾 Órdenes de compra de nómina».
- Transferencias: cada partida que sale de Banorte o Santander es una OC: folio NAN<semana>-<clave> y concepto «PAGO MATERIAL NAN50 GP» (igual al concepto del banco). Los gastos fijos van juntos por división (GAAH hotelería, GAAI industrial). La clave de cada partida se cambia con ✏️ y se recuerda para las siguientes semanas (ej. Pedro acabados Tacuba → PATC). La nómina fiscal sin comisión va con su propia clave.
- «Sale de»: en cada OC se elige de qué cuenta sale (las cuentas se dan de alta en «⚙️ Cuentas bancarias», con la cuenta normal por forma de pago y la cuenta que recibe, ej. la dispersora).
- 💵 Reparto del efectivo: tabla con las partidas en efectivo y una columna por persona que recibe (Yonathan, Ing. Pedro, oficina…). Se escribe cuánto de cada partida entrega cada quien (se puede partir una partida entre varios). Cada persona es una OC NAN50-E1, E2… y su «Recibo de efectivo» con formato DIC, cantidad con letra y «Corresponde a» (ej. Rubén Darío $9,400 y San Jerónimo (parte) $20,000).
- 📒 Estado de cuenta de pagos: lo que de verdad salió en la semana, por cuenta de la que sale (concepto, partida, monto, cuenta que recibe), lo pendiente, el efectivo entregado y el resumen; al final, los comprobantes del banco que Dulce subió al pagar cada OC.
- «🏦 Resumen por cuenta» con el formato del resumen semanal y los logos de Banorte y Santander (formatos/logo-banorte.png y logo-santander.png).
- En Compras: Filtro › «🔒 RH · Nómina», solo Manuel y Dulce (SQL 28, también protege los comprobantes). Nacen autorizadas; Manuel libera y Dulce registra el pago con su comprobante. El centro de costos no las suma (la nómina ya viene de RH).
