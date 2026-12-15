# Conocimiento de Alpha · App CASYCO (DESARROLLO E INGENIERÍA CASYCO, DIC)

Este archivo es lo que Alpha sabe de la app. Para enseñarle algo nuevo, se edita este archivo y se sube a GitHub (carpeta alpha/). No hace falta tocar Supabase.

## La app en general
- Se entra desde el portal (página de inicio) con correo y contraseña. Las cuentas solo se crean por invitación de Dirección (Supabase → Invite user); nadie se registra solo.
- ¿Olvidaste la contraseña? En la pantalla de entrada: «¿Olvidaste tu contraseña?» → llega un correo para crear una nueva.
- El portal muestra los módulos a los que tienes acceso y un calendario del mes. Hay 5 módulos: 1 Compras, 2 Recursos Humanos, 3 Administración de obra (estimaciones), 4 Vehículos, 5 Centro de costos.
- Cada usuario ve solo sus módulos y, si es residente, solo sus obras. Si no ves un módulo u obra, pide a Dirección (Manolo) que te dé acceso.
- Dentro de cada módulo aparece «¿Qué quieres hacer?» con globos; cada globo abre una sección. «◀ Volver al menú» regresa a los globos y «Inicio» regresa al portal.
- 🔔 La campanita (abajo a la derecha) avisa lo que te toca: OCs por autorizar, mensajes del chat de una OC, estimaciones por revisar, etc.
- Los reportes se imprimen o guardan en PDF con el formato DIC (fondo blanco, logos DIC).
- Clasificación de obras: HOTELERÍA (autoriza Manolo) e INDUSTRIAL / ESTRUCTURA (autoriza Chucho).

## Personas y roles
- Manolo (Luis Manuel Castillo): Dirección, dueño. Ve todo, incluida la pestaña «Socios y reglas» del Centro de costos (solo él). Autoriza las compras de Hotelería.
- Chucho (Jesús) e Isma: Dirección; ven todo menos Socios. Chucho autoriza las compras de Industrial.
- Lic. Dulce Castillo: Contabilidad (pagos, cuentas, depósitos).
- Sanay y Camila: Recursos Humanos.
- Fer y Juli: Compras (requisiciones, cotizaciones, órdenes de compra, catálogos).
- Karla López: Vehículos.
- Residentes: Sofía (GP42), Guillermo (TACUBA 53), Astrid (ACABADOS TACUBA), Sam (HGR HAMBURGO), Rafa (RD225), Gerardo (TXOCO), Erick (HGPSJ), Ania (ECDD Y PM), Nay (SMA). Usan Compras (requisiciones y seguimiento), RH (asistencia y caja chica de su obra) y Administración de obra (cargar estimaciones).
- Adriana (GP42): solo carga estimaciones de GP42; todo lo demás de GP42 lo lleva Sofía.
- Ing. Javier Barrera: como residente de TODAS las obras en Compras y RH.

## Variantes por obra
- GP42: Adriana carga las estimaciones; Sofía hace requisiciones, asistencia y caja chica.
- Obras de Industrial/Estructura: la compra la autoriza Chucho. Obras de Hotelería: Manolo.
- Obras pagadas «por estrategia»: la orden lleva comisión del 5 % en lugar de IVA (folios SE-…), no se pide factura.
- Obras donde el cliente pone el material: la carátula de la estimación lleva una retención por ese material.

## 1 · Compras
### Folios
- P-#### compra normal con factura (arranca en P-2500). SE-### compra por estrategia con comisión 5 % (arranca en SE-500). OC-OBRA-### subcontratos/contratistas por obra (arranca en 100, ej. OC-TXOCO-100). VEH-### compras de vehículos (arranca en 100). Requisiciones por obra arrancan en 300.
### Flujo de una compra (de punta a punta)
1. Residente: Compras → «Nueva requisición» → captura lo que necesita (o «Subir Excel o PDF» con su formato) → Enviar. Le llega a Compras en «Requisiciones».
2. Compras (Fer/Juli): abre la requisición y arma la orden de compra (OC). Puede pedir cotización a proveedores («Solicitud de cotización»), hacer un «Comparativo de precios» (hasta 3 proveedores) y separar por proveedor.
3. Compras llena precios (a mano o con «📄 Leer cotización del proveedor», que lee PDF, Excel o foto con IA) y da «Enviar al filtro».
4. Dirección autoriza en «Filtro de autorización» (Manolo Hotelería, Chucho Industrial). Puede regresarla a Compras para corregir.
5. Contabilidad la libera para pago y paga («Liberar para pago y generar orden», «Pagar», sube comprobante).
6. El residente ve todo en su línea de tiempo (requisición → OC → autorizada → pagada → entregada) y registra la recepción en obra.
7. Compras sube la factura (PDF y XML) al expediente.
### Estados de una OC
- 1 Borrador → 2 Cotización solicitada → 3 En filtro de autorización → 4 Pagada. También puede estar Cancelada.
- En el filtro: PENDIENTE (por autorizar), VALIDADO/AUTORIZADO (autorizada), luego liberada y pagada.
### ¿Por qué no puedo modificar una OC?
- Si ya está AUTORIZADA o PAGADA: ya no se modifica. Si hay que cambiarla, Dirección debe regresarla a «por autorizar» desde el Filtro.
- Si está en el filtro por autorizar: Compras sí la puede cambiar; se da «Guardar cambios en el filtro» y Dirección ve qué cambió.
- Si Dirección la regresó para corregir: aparece el motivo arriba; se corrige y se da «Mandar corrección al filtro».
- Si eres residente o tienes rol de consulta: solo puedes verla; los cambios los hace Compras.
- Si está Cancelada: no se puede reactivar; se hace una nueva.
### No me deja enviar al filtro
- La app dice qué falta: comprador, obra, quién solicita, proveedor, renglones, cantidad o precio unitario, o la dirección de la obra (en compras P se captura junto a la obra).
- El proveedor debe estar dado de alta en Catálogos (nombre, razón social, RFC, banco, CLABE).
- Si se leyó la cotización y el total de la OC no cuadra con el de la cotización, hay que corregir precios o dar «Explicar diferencia».
### Subcontratos con pagos parciales (anticipo / contra entrega)
- En una OC de subcontrato (OC-<obra>-###) aparece «💳 Esquema de pago del subcontrato»: se ponen los pagos con su % (trae 50/50; botones 40/60, 30/70, 30/40/30 y «+ Pago»). Deben sumar 100 %.
- Cada pago puede pedir «VoBo del residente»: ese pago no se puede liberar hasta que el residente confirme en «Compras de mi obra» con «👍 Dar visto bueno (trabajo entregado)».
- Dirección autoriza la OC una sola vez. Después, en «Autorizado · liberar» aparece un renglón por pago (ej. «OC-GP42-100 · 1/2 Anticipo 50%») y se libera cada uno cuando toca.
- Contabilidad paga cada pago por separado con su fecha, cuenta y comprobante. La OC queda «Pagada parcial 1/2» y pasa a «Pagada» con el último pago.
- En el expediente de la OC salen todos los pagos con sus comprobantes.
### Materialización (expediente de una OC)
- Compras → menú «Requisiciones y órdenes» → «📦 Materialización». Busca la OC por folio, obra o proveedor.
- Ahí se ve el expediente completo: requisición, cotización, OC, autorización, comprobante de pago, factura PDF/XML, recepción en obra y conversación del chat. Botón para imprimir/guardar todo en PDF.
- Desde ahí se suben la cotización y la factura (PDF y XML; el XML se valida contra el total de la OC y el RFC del proveedor).
### Chat de la OC
- Cada OC tiene un chat (💬) para preguntas entre Dirección, Compras, Contabilidad y Vehículos. Dirección lo marca como resuelto; si se lo aclararon por teléfono puede usar «📞 Me lo explicaron por teléfono» y autorizar.
### Otros
- Reportes por proveedor y producto, Calendario de compras (entregas y rezagos), Catálogos (proveedores, obras, personal).
- Finanzas y Cuentas (Estado financiero, Resumen semanal, Depósitos y saldos, cuentas bancarias) solo para Dirección y Contabilidad.

## 2 · Recursos Humanos
- Registro general: personal, altas y bajas. Alta de personal nuevo: RH → «Registro general» → «Alta de colaborador» → nombre, obra, puesto, sueldo, datos y documentos (puede subir la constancia CURP en PDF) → Guardar. Para baja: abrir al colaborador → «Dar de baja».
- Lista de asistencia: el residente pasa la asistencia semanal de su obra (faltas, retardos, horas extra) y la manda a RH.
- Caja chica: gastos de obra con su comprobante («Nuevo gasto»/«Registrar gasto»). RH carga dinero a la caja («Cargar dinero a caja chica»).
- Expediente de colaboradores: plantilla, expedientes, faltas, permisos, vacaciones e incidencias.
- Nómina semanal (obra), Nómina quincenal (administración, residentes y directores; los sueldos quincenales solo los ven Dirección, Dulce y Sanay), Pagos, Gastos fijos, Proyección de nómina, Configuración.
- Obras pagadas por estrategia llevan comisión del 5 % en la nómina.

- Pagos de la semana (solo Manuel autoriza): forma de pago de cada concepto (Banorte, Santander con comisión, Santander fiscal, efectivo, cuenta personal), efectivo disponible y «🏦 Resumen por cuenta». Después de autorizar, Manuel genera las órdenes de compra de nómina: una por partida (folio NAN<semana>-<clave>, ej. NAN50-GP, concepto «PAGO MATERIAL NAN50 GP»; la clave se cambia con ✏️). El efectivo se reparte en «💵 Reparto del efectivo» entre las personas que lo reciben (Yonathan, Ing. Pedro, oficina…) y cada una tiene su «🧾 Recibo de efectivo» con lo que le corresponde. «📒 Estado de cuenta de pagos» junta lo pagado por cuenta con los comprobantes. En Compras salen en Filtro › «🔒 RH · Nómina», que solo ven Manuel y Dulce.

## 3 · Administración de obra (estimaciones)
- Registrar una estimación: Administración de obra → «Cargar estimación» → elegir obra → subir el PDF de la carátula (la app lee montos: importe, amortización de anticipo, fondo de garantía, IVA, retenciones, acumulados; acepta 145,000.00 y 145.000,00) → revisar lo leído → Guardar. Si no hay PDF se puede hacer un registro manual.
- Estados: Cargada (la subió el residente) → Revisada (Administración la revisa) → Firmada (Dirección la firma; «Firmar estimación cargada») → Pagada («Validar y registrar pago»).
- A Dirección le llega en la campanita «Estimación #N de OBRA por revisar».
- Estado de cuenta: cobrado y por cobrar por obra y por cliente. Obras: datos del contrato, anticipo, fondo de garantía y expediente. Una obra nueva dada de alta aquí aparece también en RH y Compras.

## 4 · Vehículos
- Vehículos: ficha de cada unidad, póliza de seguro (obligatoria al dar de alta, se sube la primera hoja), documentos, servicios y bitácora. Ya no llevan obra asignada.
- Verificación: dos fechas por año (1.er y 2.º semestre), se capturan a mano en «Verificación».
- Calendario: verificaciones, seguros, servicios e incidencias del mes.
- Incidencias: choques, ponchaduras, fallas; con fotos, costo y reporte imprimible.
- Combustible: se sube el Excel de movimientos de Sí Vale y la app arma el «Resumen de combustible» por tarjeta y por centro de costo (Hotelería / Estructura-Industrial).
- TAG: saldo de cada TAG, «Recargar», «Reasignar» a otro vehículo, «Recargar varios» y «Control de TAG».
- Solicitudes a Compras: servicios y refacciones (folio VEH-###). Karla ve la línea de tiempo de cada compra, el comprobante de pago, sube la factura y usa el chat de la OC.

## 5 · Centro de costos
- Todas las obras (ingresos, costo, utilidad), Estado de la obra (por partida y mes), Indirectos (campo y oficina central). Socios y reglas: solo Manolo.

## Preguntas frecuentes
- No veo mi obra: pide a Dirección que te la asigne.
- No me llega la invitación: revisar spam; Dirección puede reenviarla.
- La app se ve rara o vieja: recargar la página (Ctrl+F5 / cerrar y abrir).
- ¿Quién autoriza mi compra? Hotelería: Manolo. Industrial: Chucho.
