# Reporte funcional y visual: Centro de Control del tour y tabla de reservas

> **Para:** equipo de diseño y producto de TripAgent.
> **Qué es:** una descripción de lo que el operador ve y puede hacer hoy en el **Centro de Control** (`/tours/[id]`) y en su **tabla de viajeros y reservas**. Todo sale del código del frontend (`tripagent-front`, rama `main`, 2026-12-03), no de los nombres de los componentes.
> **Para qué:** revisar flujos, textos y mensajes, y encontrar oportunidades de simplificar.
> **Alcance:** solo análisis. No se modificó código.
> **Actualización (2026-12-03, tarde):** se alinearon con el código las secciones 1.7.1, 1.7.2, 1.10.3, 2.5.6 y «Anular cargo» (2.6), y se marcaron en la sección 4 los hallazgos ya resueltos. El resto describe el código de `06bf0cf` y no se ha vuelto a auditar.

**Convenciones del documento**

- Los textos entre comillas (« » o `"…"`) aparecen **tal cual** en la interfaz, con sus mayúsculas, signos y emojis.
- `{variable}` marca un dato que cambia (nombre, monto, número).
- **Tooltip** = globo que aparece al pasar el cursor (componente `Tooltip` de Radix). **Title** = globo nativo del navegador (atributo `title`, más lento y sin estilo). Los diferencio porque se ven distinto.
- «Escritorio» = pantallas `md` (≥ 768 px) en adelante. «Celular» = por debajo de `md`. Son dos vistas dibujadas por separado que comparten el mismo estado (pestaña activa, filtros y diálogos).
- Los montos se muestran con `formatCurrency`, p. ej. «$1,500.00 MXN».

---

## Índice

1. [Panel de control (Centro de Control)](#1-panel-de-control-centro-de-control)
   1. [Entrada, carga y errores](#11-entrada-carga-y-errores)
   2. [Mapa de la pantalla](#12-mapa-de-la-pantalla)
   3. [Encabezado](#13-encabezado)
   4. [Aviso de tour cancelado](#14-aviso-de-tour-cancelado)
   5. [Tarjetas de indicadores (KPI)](#15-tarjetas-de-indicadores-kpi)
   6. [Pestañas](#16-pestañas)
   7. [Pestaña Pasajeros: bloques sobre la tabla](#17-pestaña-pasajeros-bloques-sobre-la-tabla)
   8. [Pestaña de Asientos (resumen)](#18-pestaña-de-asientos-resumen)
   9. [Pestaña Hospedaje (resumen)](#19-pestaña-hospedaje-resumen)
   10. [Modales que se abren desde el encabezado](#110-modales-que-se-abren-desde-el-encabezado)
   11. [Modos de solo consulta](#111-modos-de-solo-consulta)
   12. [Llegada desde una notificación](#112-llegada-desde-una-notificación)
   13. [Guía interactiva](#113-guía-interactiva)
2. [Tabla de viajeros y reservas](#2-tabla-de-viajeros-y-reservas)
   1. [Estructura y columnas](#21-estructura-y-columnas)
   2. [Tipos de fila](#22-tipos-de-fila)
   3. [Estados que muestra la tabla](#23-estados-que-muestra-la-tabla)
   4. [Columna Acciones: qué aparece y cuándo](#24-columna-acciones-qué-aparece-y-cuándo)
   5. [Cada acción, paso a paso](#25-cada-acción-paso-a-paso)
   6. [Drawer financiero (detalle de la reserva)](#26-drawer-financiero-detalle-de-la-reserva)
   7. [Estados vacíos, de carga y de sincronización](#27-estados-vacíos-de-carga-y-de-sincronización)
   8. [Vista de celular: tarjetas de reserva](#28-vista-de-celular-tarjetas-de-reserva)
3. [Matriz de disponibilidad de acciones](#3-matriz-de-disponibilidad-de-acciones)
4. [Observaciones para la revisión de diseño](#4-observaciones-para-la-revisión-de-diseño)
5. [Índice de archivos](#5-índice-de-archivos)

---

## 1. Panel de control (Centro de Control)

El Centro de Control es la pantalla operativa de **un tour**: desde ella se ven la ocupación, la cobranza y la logística, y se administran reservas, pagos, asientos y hospedaje.

- **Ruta:** `/tours/[id]` → `src/app/(dashboard)/tours/[id]/page.tsx` (título de la pestaña del navegador: «Centro de Control · TripAgent»).
- **Contenedor:** `TourDashboardView` (`src/features/tour-dashboard/components/TourDashboardView.tsx`).
- **Datos:** un solo endpoint agregado, `GET /api/dashboards/:tourId` (hook `useTourDashboardByTourId`, caché de 5 minutos). Trae el tour, las métricas, los grupos de reserva (`travelers`), las reservas canceladas por el cliente (`cancelledTravelers`), los reembolsos (`refunds`), el vehículo, el enlace de staff y la cancelación. Todos los cálculos de dinero, estados y derechos de asiento los hace la API; el frontend solo los muestra.
- **Datos adicionales:** `GET /agencies` y `GET /agencies/branding` (para el estado de cuenta PDF y el mensaje de WhatsApp), `GET /agencies/subscription` (Modo Solo Lectura), `GET /seats/:tourId/seats` (asientos en vivo, solo con vehículo) y `GET /lodging/:tourId` (solo en tours de varios días).

### 1.1 Entrada, carga y errores

| Situación                                                | Qué se ve                                                                                                                                          | Componente                                                       |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| El `id` de la URL no es un UUID                          | Página 404 de Next                                                                                                                                 | `page.tsx` (`notFound()`)                                        |
| Primera carga                                            | Esqueleto (tabla en escritorio, tarjetas en celular). Accesible como «Cargando pasajeros»                                                          | `DashboardLoadingSkeleton` (`passengers/PassengersSkeleton.tsx`) |
| La API responde 404 (tour inexistente o de otra agencia) | Tarjeta con el título **«Tour no encontrado»** y el texto «Es posible que se haya eliminado o que el enlace esté incompleto.» No ofrece reintentar | `TourDashboardView`                                              |
| Cualquier otro error sin datos en caché                  | Estado de error genérico con el título «No pudimos cargar esta información» y un botón para reintentar (recurso: «el Centro de Control»)           | `QueryErrorState`                                                |
| Falla una recarga pero hay datos en caché                | Se siguen mostrando los datos anteriores, sin aviso                                                                                                | —                                                                |

En **celular**, arriba de todo aparece una barra con el botón **«Volver a Lista de Tours»** (ícono `ChevronLeft`) que lleva a `/tours`. En escritorio no existe ese botón: se navega con la barra lateral.

### 1.2 Mapa de la pantalla

**Escritorio**

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ENCABEZADO (fondo blanco)                                                    │
│  {Título del tour} (?)          [Compartir lista de abordaje] [Inscribir     │
│  📅 Salida: … → Regreso: …  (píldora de duración)      viajero]  [⋮]          │
│                                                                              │
│  ┌ OCUPACIÓN & CUPOS ┐  ┌ FINANZAS & COBRANZA ┐  ┌ ASIGNACIÓN PENDIENTE ┐    │
│  └───────────────────┘  └─────────────────────┘  └──────────────────────┘    │
├──────────────────────────────────────────────────────────────────────────────┤
│ [Aviso rojo "Tour cancelado"]  ← solo si la agencia canceló el tour          │
│ PESTAÑAS: Lista de Pasajeros y Reservas | Mapa de Asientos … | Hospedaje     │
│                                                                              │
│ (Pestaña Pasajeros)                                                          │
│  ▸ Corte de caja (plegable)                                                  │
│  ▸ Reembolsos (solo si hay reservas canceladas con dinero)                   │
│  [Buscar…] [Pagos ▾] [Formularios ▾] [Asientos ▾]                            │
│  TABLA DE VIAJEROS Y RESERVAS (sección 2)                                    │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Celular** (columna única, máximo 512 px)

```
← Volver a Lista de Tours
{Título del tour}                                   (?)
📅 Salida / 📅 Regreso / (duración)
[Inscribir viajero] [Lista abordaje] [⋮]
[Aviso "Tour cancelado"]
Tarjeta OCUPACIÓN & CUPOS
Tarjeta FINANZAS & COBRANZA
Tarjeta LOGÍSTICA DE ASIENTOS
[ Pasajeros | Asientos | Hospedaje ]   ← pestañas tipo segmento
Corte de caja · Reembolsos · Filtros
Tarjetas de reserva (sección 2.8)
"Mostrando N reservas principales"
```

Orden de lectura distinto: en escritorio los KPI forman parte del encabezado blanco; en celular van después del aviso de cancelación.

### 1.3 Encabezado

Componentes: `TourDashboardHeader` (escritorio) y `MobileHeader` (celular), ambos en `components/header/` y `components/mobile/`.

#### Título y guía

- **Título:** el nombre del tour (`h1`).
- **Botón «?»** (ícono `CircleHelp`, componente `GuidedTourButton` con `variant="icon"`), junto al título.
  - **Tooltip:** «Ver guía de este panel» (también es su `aria-label`).
  - **Acción:** cambia a la pestaña de Pasajeros y vuelve a iniciar la guía interactiva (ver 1.13).

#### Fechas (`TourDateRange`)

| Caso                                    | Escritorio                                                                                  | Celular                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Tour de varios días                     | Ícono `CalendarRange` + «Salida: {fecha con año}» → «Regreso: {fecha con año}» en una línea | Dos líneas alineadas: «Salida:» (ícono `CalendarRange`) y «Regreso:» (ícono `CalendarCheck`), sin flecha |
| Ida y vuelta el mismo día               | Solo «Salida: …»                                                                            | Igual                                                                                                    |
| Sin fecha de regreso (tours anteriores) | Solo «Salida: …»                                                                            | Igual                                                                                                    |
| Sin fecha de salida                     | «Salida: Fecha por definir»                                                                 | Igual                                                                                                    |

Después de las fechas va una **píldora gris** con la duración (`formatTourDurationBadge`, p. ej. días y noches). No se muestra hora de salida: el tour solo guarda la fecha; las horas son por punto de abordaje.

#### Botones de acción

| Botón (escritorio)                              | Botón (celular)     | Ícono              | Aparece cuando                                                                                         | Acción                                                        |
| ----------------------------------------------- | ------------------- | ------------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| «Compartir lista de abordaje» (contorno índigo) | «Lista abordaje»    | `ClipboardCheck`   | El tour **no** está FINALIZADO ni CANCELADO **y** (la cuenta puede escribir **o** ya existe un enlace) | Abre el diálogo «Lista de abordaje para coordinador» (1.10.2) |
| «Inscribir viajero» (índigo sólido)             | «Inscribir viajero» | `UserPlus`         | Fuera de Modo Auditoría (1.11)                                                                         | Abre el modal de inscripción directa (1.10.1)                 |
| `⋮` (contorno)                                  | `⋮`                 | `EllipsisVertical` | Fuera de Modo Auditoría                                                                                | Abre el menú «Más opciones del tour»                          |

Detalles:

- **Punto verde** en «Compartir lista de abordaje» / «Lista abordaje»: aparece cuando hay un enlace de staff vigente (no vencido). Lector de pantalla: «Enlace vigente». No tiene tooltip.
- **«Inscribir viajero» deshabilitado** cuando el tour no tiene lugares libres. En escritorio muestra el _title_ nativo «El tour no tiene lugares disponibles»; en celular se deshabilita sin explicación.
- **Menú `⋮`** (`TourActionsMenu`, `aria-label` «Más opciones del tour»): tiene una sola opción, en rojo, **«Cancelar tour»** (ícono `CalendarX2`), que abre el diálogo de 1.10.3. Si no se puede cancelar, el botón `⋮` no se dibuja.
- Si no hay ninguna acción disponible (tour cerrado), en escritorio desaparece todo el grupo de botones.

### 1.4 Aviso de tour cancelado

Componente: `CancelledTourBanner`. Solo aparece si la agencia canceló el tour (`tour.cancellation`). Recuadro rojo con ícono `CalendarX2` (`role="status"`):

- Título: «Tour cancelado · {motivo}». Motivos posibles (`TOUR_CANCELLATION_REASON_DICT`):
  - «Condiciones climatológicas adversas»
  - «Motivos de seguridad / Cierre carretero»
  - «Cupo mínimo no alcanzado»
  - «Causa de fuerza mayor de la agencia»
- Texto: «Cancelado el {fecha y hora}. Solo se pueden registrar reembolsos.»
- Si existe nota interna: «**Nota interna:** {nota}».

### 1.5 Tarjetas de indicadores (KPI)

Escritorio: `TourDashboardHeader`. Celular: `MobileKpiCards`. Los valores salen de `metrics` del dashboard y de `getFinanceKpis` (`utils/finance-kpis.util.ts`).

#### KPI 1. Ocupación y cupos

| Elemento       | Escritorio                                                                                                                                 | Celular                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Título         | «OCUPACIÓN & CUPOS» (ícono `Users` en recuadro índigo)                                                                                     | «OCUPACIÓN & CUPOS» (ícono `Users` en círculo gris)                                            |
| Cifra          | «{ocupados}» grande + «/ {capacidad vendible}»                                                                                             | «{ocupados} / {capacidad vendible}»                                                            |
| Porcentaje     | Insignia «{n}%»: índigo hasta 70 %, verde de 71 a 99 %, roja en 100 % o más                                                                | Insignia «{n}%», siempre índigo                                                                |
| Barra          | Mismo color que la insignia, tope visual en 100 %                                                                                          | Siempre índigo                                                                                 |
| Texto inferior | Capacidad 0: «⚠️ Asigna un vehículo para fijar cupo»; con lugares: «{n} lugares libres para vender»; lleno: «Cupo completo (100% vendido)» | Siempre «{n} lugares libres para vender» (sin los otros dos casos; el número no se limita a 0) |

«Ocupados» incluye todas las reservas no canceladas, hayan pagado o no (regla 12). La capacidad vendible es la capacidad total menos el staff.

#### KPI 2. Finanzas y cobranza

- Título: «FINANZAS & COBRANZA» (ícono `Banknote`).
- Cifra principal: lo cobrado neto (abonos − devoluciones) y debajo «Cobrado hasta hoy».
- Dos renglones (`FinanceKpiLines`):
  1. Según el caso:
     - Hay saldo pendiente: «Te deben por cobrar: {monto}» (ámbar).
     - Hay reservas y todas están liquidadas: «Reservas actuales liquidadas ($0 por cobrar)» (verde).
     - No hay reservas: «Aún sin reservas por cobrar» (gris).
  2. «Si llenas el tour (100%): {monto proyectado}».
- **Tooltips (solo escritorio).** Los dos renglones aparecen subrayados con puntos y muestran su tooltip al pasar el cursor o al enfocarlos con el teclado:
  - Renglón 1: «Saldo pendiente de liquidar de los viajeros que ya tienen lugar apartado en este tour.»
  - Renglón 2: «Total que juntarías si se venden todos los lugares disponibles del tour.»
  - En celular no hay tooltips.

#### KPI 3. Asientos

| Elemento | Escritorio                                                                                                                 | Celular                                             |
| -------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Título   | «ASIGNACIÓN PENDIENTE» (ícono `Bus`)                                                                                       | «LOGÍSTICA DE ASIENTOS» (ícono `BusFront`)          |
| Cifra    | «{n}» + «Sin Asiento»                                                                                                      | «{n} Sin Asiento»                                   |
| Estado   | 0 pendientes: «100% asignados» (verde, ícono `CheckCircle2`); si no: «Faltan {n} por asignar» (ámbar, ícono `AlertCircle`) | Solo si hay pendientes: «⚠️ Faltan {n} por asignar» |
| Pie      | «Asignados: **{a}** de **{t}** pasajeros»                                                                                  | «Asignados: {a} de {t} pasajeros»                   |

Esta tarjeta aparece aunque el tour no use asientos (modalidad sin transporte).

### 1.6 Pestañas

Escritorio: `TourTabsNav` (subrayado). Celular: `MobileTabsNav` (segmentos). Ambos usan `DashboardTabList` (`role="tablist"`, se navega con flechas, Inicio y Fin). La pestaña inicial es Pasajeros.

| Pestaña   | Texto en escritorio                                                                                                    | Texto en celular        | Contador                                                                                      | Aparece cuando                                                |
| --------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Pasajeros | «Lista de Pasajeros y Reservas» (`Users`)                                                                              | «Pasajeros» (`Users`)   | Pasajeros con derecho a asiento (`logistics.total`)                                           | Siempre                                                       |
| Asientos  | Sin vehículo: «Croquis de Asientos (Sin vehículo)»; con vehículo: «Mapa de Asientos • {vehículo} ({asientos})» (`Bus`) | «Asientos» (`Armchair`) | «{asignados}/{total}»                                                                         | El tour requiere asientos (`requiresSeats`, o tiene vehículo) |
| Hospedaje | «Hospedaje» (`Bed`)                                                                                                    | «Hospedaje» (`Bed`)     | Insignia rosa «{n} pendientes» (en celular solo «{n}»), solo con al menos un hotel registrado | Tour de varios días (`tourHasLodgingNights`)                  |

Si el tour deja de tener noches mientras la pestaña Hospedaje está activa, se muestra Pasajeros.

### 1.7 Pestaña Pasajeros: bloques sobre la tabla

En este orden: Corte de caja → Reembolsos → Filtros → Tabla (sección 2).

#### 1.7.1 Corte de caja (`CashSummaryCard`)

- Bloque plegable (`<details>`), cerrado por defecto y **abierto** en un tour cancelado (`defaultOpen`). No aparece si la API no envía `cashSummary`.
- Cabecera: ícono `Landmark` + «Corte de caja» y a la derecha «Neto cobrado: **{monto}**» con un `ChevronDown` que gira al abrir.
- Al abrir, dos subtarjetas (cifras con `tabular-nums`):
  - **«Ventas y retenciones»** («Lo que corresponde cobrar por lugares y penalizaciones»): «Lugares vendidos», «Retenciones».
  - **«Dinero en caja»** («Entradas y salidas reales en tus cuentas»): «Abonos recibidos» (+, verde), «Devoluciones» (−, rojo si hay) y «Neto cobrado» (total, con borde superior).
- En tours en USD se agrega una columna con el equivalente en pesos; «Lugares vendidos» muestra «—» en esa columna.

#### 1.7.2 Reembolsos (`RefundsPanel` + `RefundDrawer`)

Solo aparece si hay reservas canceladas con dinero abonado (en la práctica, cuando la agencia canceló el tour).

- Cabecera: ícono `RotateCcw` + «Reembolsos» y debajo «Solo se muestran las reservas en las que hubo abonos registrados.». A la derecha: «1 reembolso pendiente: **{total}**» / «{n} reembolsos pendientes: **{total}**», o la píldora verde (`CheckCircle2`) «Todos los reembolsos están registrados».
- Cada fila (botón completo): avatar con las iniciales del titular; nombre; «Abonó {monto}» + « · Retención {monto}» (si hay) + « · Reembolsado {monto}» (si hay); a la derecha, siempre un importe alineado, la insignia y `ChevronRight`.
  - Importe e insignia: por devolver (negro) + «Por reembolsar» (ámbar); lo reembolsado (verde) + «Reembolsado» (verde); $0.00 (gris) + «Retenido» (gris).
- **Clic en una fila → `RefundDrawer`** (panel lateral derecho):
  - Encabezado: nombre y «Reserva cancelada · {WhatsApp}». Botón cerrar (`X`, «Cerrar»).
  - Sección «Devolución»: tarjeta principal «Saldo por devolver» (roja si queda saldo, verde si no) y debajo «Abonado», «Retenido» (si hay) y «Devuelto».
  - Botón **«Registrar devolución»** (`RotateCcw`) si queda saldo y se pueden registrar reembolsos (no en un tour FINALIZADO ni en Solo Lectura). Abre `RegisterPaymentModal` en modo reembolso (2.5.4).
  - Sin saldo: «Reembolso completo: ya se devolvió todo el saldo disponible de esta reserva.» o, si todo quedó retenido, «No hay saldo por devolver: lo abonado corresponde a retenciones por bajas anteriores.»
  - «Historial de movimientos»: etiqueta «Abono» / «Devolución» / «Anulación», método • fecha, la referencia si existe y el monto con signo.

#### 1.7.3 Barra de filtros

Escritorio: `TravelersTableToolbar`. Celular: `MobileFilters`. El estado es uno solo (`useDashboardFilters`).

| Filtro   | Opciones en escritorio                                                  | Opciones en celular                                                 | Regla                                                                                                                                                   |
| -------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Búsqueda | Placeholder «Buscar viajero o teléfono...» (ícono `Search`)             | Igual                                                               | Nombre (sin acentos ni mayúsculas) o teléfono (solo dígitos) del titular **o** de cualquier acompañante                                                 |
| Pagos    | «Pagos: Todos», «Sin Pago», «Abono Parcial», «Liquidados», «Canceladas» | «Pagos: Todos», «Liquidados», «Con Saldo», «Sin Pago», «Canceladas» | Estado de pago del grupo (`resolveGroupPaymentStatus`). **«Canceladas»** cambia la lista: muestra las reservas que canceló el cliente, en solo consulta |
| Registro | «Formularios: Todos», «Pendientes (Alerta)», «Completos»                | «Form: Todos», «Completos», «Pendientes»                            | El grupo está completo solo si el titular y todos los acompañantes lo están                                                                             |
| Asientos | «Asientos: Todos», «Sin Asignar», «Asignados»                           | «Asientos: Todos», «Con Asiento», «Sin Asiento»                     | «Sin asignar» = basta un integrante sin asiento; «Asignados» = todos tienen asiento                                                                     |

Con «Canceladas» solo se aplica la búsqueda; los filtros de registro y asiento se ignoran. Los filtros se ven aunque el tour no use asientos.

### 1.8 Pestaña de Asientos (resumen)

Componentes: `DesktopSeatingTab` (escritorio) y `MobileSeatsTab` (celular, con `NoVehicleView` y `VehicleAssignedView`).

- **Sin vehículo:** invita a elegir una unidad; abre `VehicleSelectionModal`.
- **Con vehículo:**
  - `VehicleStatusBanner`: «Vehículo asignado: {nombre}» y, si se permite, cambiar de vehículo (en celular, confirmación `ChangeVehicleAlert`: «Actualizar vehículo», «Selecciona la nueva distribución para este viaje.», «Sí, cambiar vehículo»).
  - `SeatMapCanvas`: croquis interactivo (`VehicleLayoutGrid`). Se elige un pasajero y luego un asiento.
  - `SeatPassengersPanel`: «Pasajeros por reserva» y «Faltan por acomodar: {n}». Cada reserva es una tarjeta (`SeatGroupCard`) con botones «Asignar» y los _aria-label_ «Asignar asiento a {nombre}» y «Mover a {nombre} de asiento».
  - `StaffSeatsSection`: «Staff», «Faltan {n}» o «Completo», botón «Asignar asiento a staff», y los avisos «Asiento {x} reservado para staff.», «Asiento {x} liberado para pasajeros.», «Este tour no tiene lugares de staff. Auméntalos al editar el tour.», «No quedan asientos libres en el vehículo.».
- **Conflicto al asignar** (`utils/seat-conflict.util.tsx`), con `ConfirmDialog`:
  - Asiento bloqueado para staff: título «El asiento {x} está reservado para staff», botón «Usar este asiento».
  - Asiento ocupado: título «El asiento {x} ya está ocupado», botón «Reasignar asiento».
  - Botón secundario «Elegir otro asiento».
- **`VehicleSelectionModal`:** «Asignar vehículo al tour» / «Cambiar vehículo del tour», «Catálogo TripAgent», «Capacidad del tour:», «Total de asientos ocupados:», botón «Asignar vehículo» / «Confirmar cambio». Bloquea opciones con «No alcanza: requiere {n} lugares ({ocupados} ocupados + {staff} staff).».
- Endpoints: `GET /seats/:tourId/seats`, `PATCH /seats/:tourId/seats/:seatLabel`, `PATCH /tours/:id/vehicle`, `GET /vehicle-templates`.
- Solo pueden recibir asiento los grupos con el **anticipo cubierto** (`hasSeatRight`, regla 8).

Toasts del vehículo: «Vehículo asignado correctamente.» o «Vehículo asignado. La capacidad del tour se ajustó a {n} lugares.», con la descripción «{n} pasajero(s) volvieron a "Faltan por acomodar" y {n} bloqueo(s) de staff se quitaron porque su asiento no existe en la nueva unidad.». Error: «Error al asignar el vehículo».

### 1.9 Pestaña Hospedaje (resumen)

Componentes en `components/lodging/` (`LodgingTabContent`, `HotelEmptyState`, `LodgingBoard`, `RoomCard`, `UnassignedSidebar`, `RoomRegistrationModal`, `EditHotelModal` y los modales de borrado).

- Sin hoteles: `HotelEmptyState`, con «Registra las habitaciones que consultaste o confirmaste con el hotel para empezar a asignar a tus viajeros cuando se registren.» y el botón «Agregar primer hotel y habitaciones».
- Con hoteles: tablero con KPI, lista de pasajeros sin cama (agrupados por reserva y con el staff del tour) y cuadrícula de habitaciones por camas (matrimoniales e individuales).
- Toasts: «Habitaciones agregadas a {hotel}», «Cama eliminada», «Habitación eliminada», «Hotel actualizado», «Hotel eliminado» (con «{n} pasajero(s) regresó/regresaron a "Pasajeros sin habitación"») y sus errores «No se pudo …».
- Endpoints: `GET/POST/PATCH/DELETE /lodging/:tourId/...` (regla 27).
- En Modo Auditoría o Solo Lectura solo se consulta y se copia o envía el Rooming List.

### 1.10 Modales que se abren desde el encabezado

#### 1.10.1 «Inscribir viajero» (`DirectEnrollmentModal`)

- Encabezado fijo: «Inscribir viajero» / «Registra al grupo con sus datos completos.»
- Asistente de 4 pasos. En escritorio se usa el `Stepper` «Titular → Acompañantes → Confirmar»; en celular, «Paso X de 4» con barra de progreso.
  1. **Titular:** «WhatsApp del titular *» con botón «Buscar» (placeholder «2281234567»), «Nombre completo *» (placeholder «Ej. Carlos Pérez»), «Fecha de nacimiento *», «Correo electrónico (opcional)», «Punto de abordaje del titular *» (si el tour tiene puntos) y contacto de emergencia.
     - Al buscar: tarjeta de carga, aviso «Viajero nuevo» o «Viajero encontrado». Mensajes: «Si ya viajó con tu agencia, lo encontramos y llenamos sus datos.», «Ya tenemos datos guardados. Completa únicamente los campos que faltan abajo.», «Sus datos ya están completos en tu directorio. Revisa y continúa.».
     - Toast: «Viajero encontrado» / «Datos autocompletados desde el historial.».
     - Errores: «El titular debe tener 18 años o más.», «Esta persona ya tiene lugar en este tour».
  2. **Acompañantes:** «¿Viaja solo o con acompañantes?», tarjetas por acompañante (Adulto o Menor; «Menos de 18 años.»; «WhatsApp *» en adultos o «WhatsApp (opcional)» en menores; «Punto de abordaje del acompañante *» o la casilla «mismo que el titular»). Avisos de cupo: «Puedes agregar 1 acompañante más con el último lugar disponible.» y «Ya ocupaste todos los lugares disponibles para este grupo.».
  3. **Confirmar:** resumen con las insignias «Titular», «Adulto» y «Acompañante», «Total del viaje» y «Anticipo requerido».
  4. **Listo:** «¡Viajeros inscritos en el tour!», «{n} viajeros», insignia «Confirmada» o «Pendiente de anticipo», lista de nombres, «Total … · Anticipo …» y «Los asientos ya se pueden asignar en el croquis del vehículo.» o «Los asientos en el croquis del vehículo se asignan cuando se cubra el anticipo.». Botones «Enviar enlace por WhatsApp», «Copiar enlace» y «Cerrar».
- Pie: «Cancelar» / «Anterior» / «Siguiente» / «Confirmar inscripción».
- Errores dentro del modal (`describeDirectEnrollmentError`): «Ya no alcanzan los lugares: solo quedan {n}. Quita acompañantes para continuar.», «{mensaje de la API} Quítala del grupo para continuar.», «Este tour ya no está disponible.», «No se pudo inscribir al grupo. Intenta de nuevo.».
- Endpoints: `POST /bookings/:tourId/direct-enrollment` y `GET /travelers?tourId=` (búsqueda).

#### 1.10.2 «Lista de abordaje para coordinador» (`StaffShareDialog`)

- Título: «Lista de abordaje para coordinador». Descripción: «Comparte el enlace y el PIN con tu coordinador o guía. Desde su celular podrá pasar lista, ver el croquis, consultar adeudos y contactar pasajeros sin crear cuenta.»
- **Sin enlace:** botón «Generar enlace» (`Link2`) → `POST /tours/:id/staff-share`. Toast: «Enlace y PIN para staff listos».
- **Enlace vencido o sin PIN** (alerta ámbar):
  - Vencido: «Este enlace venció y ya no permite ver la lista de abordaje ni el croquis. Regenéralo para compartir uno nuevo.» (sin permiso: «… Pide a un administrador que lo regenere.»).
  - Sin PIN: «Este enlace se creó antes de activar el PIN de seguridad. Presiona «Regenerar enlace» para generar su PIN de 4 dígitos y habilitar el acceso.»
  - Botón «Regenerar enlace».
- **Enlace vigente:**
  - Campo de solo lectura con la URL y «Vigente hasta {fecha y hora} (hora CDMX)».
  - Tarjeta «PIN de acceso» con el PIN grande y el botón «Copiar PIN». Explicación: «**¿Cómo funciona el PIN?** Tu coordinador solo lo ingresa una vez en su celular y su acceso queda guardado por 48 horas. Si abre el enlace en otro teléfono o navegador, o si regeneras el enlace, tendrá que escribir el nuevo PIN.»
  - Botones: «Enviar por WhatsApp» (mensaje «Hola, te comparto la lista de abordaje y el croquis de \*{tour}\* ({fecha}):\n\nEnlace: {url}\nPIN de acceso: \*{pin}\*»), «Copiar enlace» y «Abrir enlace».
  - Con permiso de escritura: «Regenerar enlace» y «Desactivar enlace», cada uno con confirmación:
    - «¿Regenerar el enlace?» / «El enlace y el PIN anteriores dejarán de funcionar, también para quien ya los abrió. Úsalo si cambió el coordinador.» / «Regenerar».
    - «¿Desactivar el enlace?» / «El enlace dejará de mostrar la lista de abordaje y el croquis. Podrás generar uno nuevo cuando quieras.» / «Desactivar» (rojo) → `DELETE /tours/:id/staff-share`. Toast: «Enlace desactivado» / «El enlace y el PIN anteriores ya no sirven.».
- Toasts de copiado: «Enlace copiado», «PIN copiado», «No se pudo copiar el enlace», «No se pudo copiar el PIN».

#### 1.10.3 «Cancelar tour» (`CancelTourDialog`)

- Tres zonas: encabezado y pie fijos; solo el cuerpo hace scroll. No se cierra mientras cancela (Esc, clic afuera ni `X`).
- Encabezado: ícono `AlertTriangle` en círculo rojo + «Cancelar tour». Descripción: ««{tour}» se cancelará de forma definitiva. Esta acción no se puede deshacer.»
- Lista roja:
  - «• No hay reservas activas en este tour.» / «• Se cancelará 1 reserva activa sin cobrar penalización y se liberarán sus lugares.» / «• Se cancelarán {n} reservas activas sin cobrar penalización y se liberarán sus lugares.»
  - «• El folleto dejará de estar público y ya no se podrán registrar nuevos abonos en el tour.»
- Tarjeta «Dinero por devolver a viajeros» con **{monto}**: la misma cifra que calculará la API (Σ máx(0, `ledger.netPaid` − `ledger.chargesTotal`) de las reservas activas). Debajo, según el caso: el desglose «De los {cobrado} cobrados, se conservan {retenido} de retenciones por bajas anteriores. Registra cada entrega en «Reembolsos» conforme regreses el dinero.», «Corresponde al total abonado por las reservas activas. …» o el motivo de que no haya devoluciones.
- «Motivo de la cancelación *»: cuatro opciones (las de 1.4) con indicador de radio, en dos columnas en escritorio. Ayuda: «El viajero verá este motivo al abrir su enlace de reserva.»
- «Nota interna (opcional)» de una línea, placeholder «Ej. Protección Civil cerró el acceso a la sierra», con «Solo la ve tu equipo.» y un contador «{n} / 200».
- Pie: «Volver» y «Cancelar tour definitivamente» («Cancelando tour...»; deshabilitado sin motivo).
- `POST /tours/:id/cancel`. Toast: «Tour cancelado» con «Se cancelaron {n} reserva(s). Registra los reembolsos conforme los transfieras.» o «… No hay dinero por reembolsar.». Error: «No se pudo cancelar el tour».

### 1.11 Modos de solo consulta

| Modo                                          | Se activa cuando                                                                                                                                                         | Efecto en el Centro de Control                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Modo Auditoría** (`isAuditMode`)            | El tour está FINALIZADO o CANCELADO, **o** la cuenta está en Solo Lectura por suscripción (prueba vencida o pago pendiente; también mientras se consulta la suscripción) | Se ocultan «Inscribir viajero» y el menú `⋮`; en la tabla desaparecen WhatsApp, Transferir/Dar de baja, Dar de baja acompañante, Liberar lugar y «+ Agregar lugar»; la celda de asiento dice «Sin asiento» en lugar de «[ Asignar Asiento ]»; el Drawer no muestra «Peligro» ni permite anular; el croquis es de solo lectura; Hospedaje solo consulta |
| **Lista de canceladas** (filtro «Canceladas») | El operador elige «Canceladas» en Pagos                                                                                                                                  | La lista se comporta como en Modo Auditoría, salvo el Drawer, que permite **anular abonos y cargos** y **registrar devoluciones** si hay saldo a favor (si el tour no está en Auditoría)                                                                                                                                                               |
| **Tour EN CURSO**                             | Entre la salida y el regreso                                                                                                                                             | Todo sigue operable, salvo **cambiar de vehículo** si ya tenía uno                                                                                                                                                                                                                                                                                     |
| **Tour CANCELADO**                            | La agencia lo canceló                                                                                                                                                    | Modo Auditoría + aviso rojo + panel de Reembolsos operable (salvo en Solo Lectura)                                                                                                                                                                                                                                                                     |

La lista de abordaje se comparte si el tour no está cerrado; en Solo Lectura solo se ofrece si ya existía un enlace (se puede copiar, no regenerar ni desactivar).

### 1.12 Llegada desde una notificación

Una notificación de la campana lleva a `/tours/{id}?bookingId={reserva}`. Entonces:

1. Se activa la pestaña Pasajeros y se limpian los filtros.
2. Si la reserva no está en la caché, se recarga el dashboard una vez.
3. Se hace scroll hasta el grupo (fila en escritorio, tarjeta en celular) y se resalta 4 segundos (fondo índigo claro en la fila; borde y anillo índigo en la tarjeta).
4. Al terminar, se quita `?bookingId=` de la URL (un segundo clic en la misma notificación vuelve a resaltar).

### 1.13 Guía interactiva

`useGuidedTour(TOUR_DASHBOARD_GUIDED_TOUR)` con driver.js. Se abre sola la primera vez que el tour termina de cargar y se repite con el botón «?». Los pasos cuyo elemento no está en pantalla se omiten (p. ej. «Inscribir viajero» en Modo Auditoría).

| #   | Elemento señalado   | Título                            | Texto                                                                                                                                                                                            |
| --- | ------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | (ninguno)           | «Centro de Control»               | «Desde aquí operas toda la salida: reservas, cobranza, asientos y hospedaje.»                                                                                                                    |
| 2   | KPI                 | «Resumen del tour»                | «Monitorea lugares vendidos, lo cobrado frente a lo proyectado y cuántos pasajeros faltan por acomodar.»                                                                                         |
| 3   | «Inscribir viajero» | «Inscribe viajeros»               | ««Inscribir viajero» registra al titular y a sus acompañantes con sus datos completos y te da el enlace para enviárselo por WhatsApp.»                                                           |
| 4   | Pestañas            | «Pasajeros, asientos y hospedaje» | «Alterna entre la lista de pasajeros, el mapa de asientos del transporte y Hospedaje (en tours con pernocta) para asignar cuartos y copiar el Rooming List.»                                     |
| 5   | Filtros             | «Encuentra a un viajero»          | «Busca por nombre o teléfono y filtra por pagos, formularios o asientos.»                                                                                                                        |
| 6   | Tabla               | «Reservas y cobranza»             | «Cada fila agrupa al titular y sus acompañantes con asiento, abordaje y saldo. Despliega con la flecha izquierda para ver el detalle.»                                                           |
| 7   | Botón PDF           | «Estado de cuenta PDF»            | «Se activa en cuanto la reserva tiene abonos: descarga el comprobante con tu marca, pasajeros y pagos registrados.»                                                                              |
| 8   | Botón Magic Link    | «Copiar link del viajero»         | «Copia el enlace personal del cliente para que registre a su grupo y consulte su estado de cuenta o pase de abordaje. No vence.»                                                                 |
| 9   | Botón WhatsApp      | «Enviar por WhatsApp»             | «Abre WhatsApp con un mensaje listo con el Magic Link, el anticipo pendiente y tus datos de transferencia. Aparece en reservas pendientes de registro o de pago.»                                |
| 10  | Botón cartera       | «Registrar abonos y pagos»        | «Abre el detalle financiero para registrar abonos, consultar el historial o anular un pago mal capturado.»                                                                                       |
| 11  | Menú `⋮`            | «Más acciones»                    | «Usa «Transferir titularidad» para ceder la reserva. Al desplegar el grupo puedes dar de baja pasajeros, transferir lugares o liberar apartados pendientes.»                                     |
| 12  | Lista de abordaje   | «Lista de abordaje»               | «Comparte con tu guía o coordinador un enlace con PIN para ver el croquis del vehículo, ubicar pasajeros por punto de abordaje, consultar adeudos, contactarlos y pasar lista desde su celular.» |
| 13  | Botón «?»           | «Vuelve a ver esta guía»          | «Cuando quieras repasar esta pantalla, toca «Ver guía».»                                                                                                                                         |

Los pasos 7 a 11 señalan el primer botón de ese tipo que la guía encuentra en la lista (normalmente, el de la primera reserva que lo tiene).

---

## 2. Tabla de viajeros y reservas

Componente: `DashboardTravelerTable` (`components/passengers/`). Cada **reserva** es un grupo (`TravelerGroup`) encabezado por su **titular** (responsable financiero), con sus acompañantes y sus lugares todavía sin registrar. Las acciones del grupo viven en `useTravelerGroupActions` y sus diálogos en `TravelerGroupDialogs` (compartidos con el celular).

### 2.1 Estructura y columnas

| #   | Encabezado                                 | Contenido en la fila del titular                                                                                                            | Contenido en la fila de acompañante                                           | Contenido en lugar pendiente                                                            |
| --- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1   | _(sin título)_                             | Flecha `ChevronDown` para desplegar (solo en grupos de 2 o más; gira −90° cuando está cerrado)                                              | —                                                                             | —                                                                                       |
| 2   | «Viajero / Grupo»                          | Ícono `Users` (grupo, índigo) o `User` (individual, gris); nombre; si es grupo: «Titular» en gris y «Grupo: {N} viajeros ({R} registrados)» | Ícono `CornerDownRight`; nombre; «ACOMPAÑANTE DE {primer nombre del titular}» | Ícono `CornerDownRight`; «_Acompañante pendiente de registro_» y «LUGAR RESERVADO #{n}» |
| 3   | «Asiento» _(solo si el tour usa asientos)_ | Celda de asiento (2.3.4)                                                                                                                    | Celda de asiento (derecho del grupo)                                          | Celda de asiento (asigna con el id del titular)                                         |
| 4   | «Abordaje»                                 | «{ubicación} · {hora 12 h}» o «Por definir»                                                                                                 | Mismo formato o «—»                                                           | «—»                                                                                     |
| 5   | «Contacto»                                 | WhatsApp en formato de visualización (México nacional «228 123 4567», resto internacional)                                                  | WhatsApp o «—»                                                                | «—»                                                                                     |
| 6   | «Registro»                                 | Punto + «Completo» o «Pendiente»                                                                                                            | Igual                                                                         | Punto ámbar + «Pendiente»                                                               |
| 7   | «Estado Financiero»                        | Insignia de pago + saldo + avisos (2.3.2)                                                                                                   | «_Cubierto por titular_»                                                      | «_Cubierto por titular_»                                                                |
| 8   | «Acciones» (alineada a la derecha)         | Ver 2.4                                                                                                                                     | Ver 2.4                                                                       | Ver 2.4                                                                                 |

La tabla tiene scroll horizontal cuando no cabe.

### 2.2 Tipos de fila

1. **Fila del titular** (`TitularRow`). **Clic en cualquier parte** = desplegar o plegar el grupo (incluso en una reserva individual, aunque ahí no haya flecha). Los botones de acciones no propagan el clic.
2. **Fila de acompañante** (`CompanionRow`), visible al desplegar. **Clic** = abre el Drawer de ese pasajero (2.6), que para un acompañante solo muestra su WhatsApp.
3. **Lugar pendiente de registro** (`PendingSlotRow`): una fila por cada lugar apartado que el cliente aún no registró (`groupSize − 1 − acompañantes`). Sin clic.
4. **«+ Agregar lugar al grupo»** (`AddSlotRow`): última fila del grupo desplegado, solo si el registro del titular está «Pendiente» y fuera de Modo Auditoría.

### 2.3 Estados que muestra la tabla

#### 2.3.1 Estado de la reserva (`bookingStatus`, lo calcula la API)

| Estado                  | Significado                                                                             | Dónde se nota                                                                                   |
| ----------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `AWAITING_REGISTRATION` | Lugares apartados (normalmente desde el folleto); el cliente aún no llena el Magic Link | Registro «Pendiente»; aparece WhatsApp con el mensaje de registro; «+ Agregar lugar» disponible |
| `PENDING`               | Grupo registrado, sin el anticipo cubierto                                              | WhatsApp con el mensaje de recordatorio de pago                                                 |
| `CONFIRMED`             | Registrado y con anticipo cubierto                                                      | Sin WhatsApp; el asiento se puede asignar                                                       |
| `CANCELLED`             | La canceló el cliente o el operador                                                     | Solo con el filtro «Canceladas»: insignia «CANCELADA» y «Retenido: {monto}»                     |

No existe una columna de estado de la reserva: se infiere de Registro, Estado Financiero y las acciones disponibles.

#### 2.3.2 Estado financiero (columna «Estado Financiero»)

Insignia (`FinancialStatusBadge`, regla `resolveGroupPaymentStatus`):

| Insignia        | Color | Condición                                            |
| --------------- | ----- | ---------------------------------------------------- |
| «LIQUIDADO»     | Verde | La API dice `PAID`, o hay dinero abonado y saldo ≤ 0 |
| «ABONO PARCIAL» | Azul  | Hay dinero abonado (o la API dice `PARTIAL`)         |
| «SIN PAGO»      | Gris  | Ningún abono (incluye `REFUNDED` sin dinero)         |

Debajo de la insignia, en este orden:

1. «Debe: {saldo}» (con saldo > 0) o «Sin adeudos».
2. **Antigüedad del apartado** (`UnpaidHoldAge`, ícono `Clock`), solo si no hay ningún abono y hay saldo. Se actualiza cada minuto:
   - «Apartado hace menos de 1 hora sin pago»
   - «Apartado hace {n} hora(s) sin pago»
   - «Apartado hace {d} día(s) y {h} hora(s) sin pago» / «Apartado hace {d} días sin pago»
   - Desde las **48 h** el texto se pinta en rojo. Es solo visual: nada se cancela solo (regla 13).
3. «Retención {monto}» (insignia ámbar, ícono `Receipt`) si la reserva tiene retenciones por bajas.
4. «A devolver: {monto}» (insignia ámbar, ícono `RotateCcw`) si lo pagado supera el total (saldo a favor del cliente).

Reserva cancelada (filtro «Canceladas»): insignia gris «CANCELADA» y «Retenido: {monto}».

#### 2.3.3 Registro (columna «Registro»)

- «Completo»: punto verde, texto verde.
- «Pendiente»: punto **rojo parpadeante**, texto rojo (titular y acompañantes). En los lugares pendientes el punto es ámbar y fijo.
- La API marca «Pendiente» a todo el grupo mientras la reserva está en `AWAITING_REGISTRATION`; después, «Completo».

#### 2.3.4 Asiento (columna «Asiento», `SeatCell`)

| Caso                                               | Qué se ve                                                                                                                                                                  |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Con anticipo cubierto y asiento                    | Cuadro índigo con la etiqueta del asiento («12»)                                                                                                                           |
| Con anticipo cubierto, sin asiento, operable       | Insignia clicable «[ Asignar Asiento ]»                                                                                                                                    |
| Con anticipo cubierto, sin asiento, Modo Auditoría | «Sin asiento» en gris                                                                                                                                                      |
| Sin anticipo cubierto, pero con asiento asignado   | Insignia ámbar `AlertTriangle` + «{asiento}» + «Asiento asignado sin anticipo cubierto» (y el mismo texto como _title_). El sistema no libera el asiento (decisión del PM) |
| Sin anticipo cubierto y sin asiento                | Píldora ámbar con candado `Lock` + «Requiere anticipo»                                                                                                                     |

**Clic en «[ Asignar Asiento ]»:** guarda al pasajero como «pendiente de asiento» y:

- sin vehículo → abre `VehicleSelectionModal`; al asignar uno, salta a la pestaña de Asientos;
- con vehículo → cambia a la pestaña de Asientos con ese pasajero preseleccionado.

### 2.4 Columna Acciones: qué aparece y cuándo

Todos los botones de icono del titular miden 36 × 36 px, tienen un color propio (`ROW_ACTION_TONE`) y un **tooltip** oscuro arriba (retraso de 150 ms).

#### Fila del titular (de izquierda a derecha)

| #   | Ícono                          | Tooltip exacto                                                                                                                                                                                                  | Color      | Aparece cuando                                                                                                              | Acción                                                                                   |
| --- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1   | `FileDown`                     | «Descargar Comprobante PDF»                                                                                                                                                                                     | Azul cielo | La reserva tiene dinero registrado (`paidAmount > 0` o estado de pago ≠ PENDING). También en Modo Auditoría y en canceladas | Genera y descarga el estado de cuenta PDF (2.5.1)                                        |
| 2   | WhatsApp (`WhatsAppIcon`)      | Registro pendiente: «Enviar link y datos de pago por WhatsApp». Pago pendiente: «Enviar recordatorio de pago por WhatsApp». Sin WhatsApp válido: «El titular no tiene un WhatsApp válido» (botón deshabilitado) | Verde      | Fuera de Modo Auditoría **y** la reserva tiene Magic Link **y** está en `AWAITING_REGISTRATION` o `PENDING`                 | Abre WhatsApp con un mensaje preparado (2.5.2)                                           |
| 3   | `Link2`                        | «Copiar link del viajero»                                                                                                                                                                                       | Índigo     | La reserva tiene Magic Link. También en Modo Auditoría                                                                      | Copia el enlace (2.5.3)                                                                  |
| 4   | `Wallet`                       | «Registrar abonos y pagos»                                                                                                                                                                                      | Esmeralda  | Siempre                                                                                                                     | Abre el Drawer financiero del titular (2.6)                                              |
| 5   | `MoreVertical` (redondo, gris) | _Sin tooltip_ (`aria-label` «Más acciones del titular»)                                                                                                                                                         | Gris       | Fuera de Modo Auditoría                                                                                                     | Menú con «Transferir titularidad» (`ArrowLeftRight`) y «Dar de baja» (`UserMinus`, rojo) |

#### Fila de acompañante

| Ícono                    | Tooltip                                                                  | Aparece cuando          | Acción                                       |
| ------------------------ | ------------------------------------------------------------------------ | ----------------------- | -------------------------------------------- |
| `UserMinus` (rojo suave) | «Dar de baja pasajero» (tooltip **y** _title_ nativo con el mismo texto) | Fuera de Modo Auditoría | Abre el modal de baja (2.5.6)                |
| `MoreVertical`           | _Sin tooltip_ (`aria-label` «Más acciones del acompañante»)              | Fuera de Modo Auditoría | Menú con una sola opción: «Transferir lugar» |

#### Lugar pendiente de registro

| Ícono                                    | Ayuda                                                                       | Aparece cuando                                                        | Acción                                        |
| ---------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------- |
| `Trash2` (gris, rojo al pasar el cursor) | Solo _title_ nativo: «Liberar lugar apartado» (sin tooltip ni `aria-label`) | Fuera de Modo Auditoría. Se deshabilita mientras se libera otro lugar | Abre «¿Liberar este lugar reservado?» (2.5.8) |

#### Fila «+ Agregar lugar al grupo»

Botón de texto índigo con `UserPlus` + «+ Agregar lugar al grupo» + píldora verde «{n} libres en tour». Se deshabilita sin lugares libres o mientras se agrega otro. Sin tooltip. Abre «¿Agregar un lugar a la reserva?» (2.5.7).

### 2.5 Cada acción, paso a paso

#### 2.5.1 Descargar Comprobante PDF

- Función: `downloadOperatorStatement` (`utils/statement-agency.util.ts`), generador `features/statements/pdf/payment-receipt.pdf.ts` (jsPDF, en el navegador). **No hay endpoint**: usa los datos del dashboard, de la agencia (`GET /agencies`) y de su marca (`GET /agencies/branding`).
- Si los datos de la agencia aún no llegaron: toast de error «Aún no tenemos los datos de tu agencia (nombre, cuenta bancaria y logo) para el estado de cuenta.» y se vuelven a pedir. El operador debe intentarlo otra vez.
- Si falla la generación: «No se pudo generar el estado de cuenta. Intenta de nuevo.»
- Nota de nombre: el botón dice «Comprobante PDF», la guía «Estado de cuenta PDF» y el documento se titula «Estado de Cuenta».

#### 2.5.2 Enviar por WhatsApp

- Componente: `SendBookingWhatsAppAction`; mensaje: `buildBookingWhatsAppMessage` (`shared/utils/booking-whatsapp.util.ts`). Abre `https://wa.me/{número}?text=…` en otra pestaña. No llama a la API.
- **Anticipo del mensaje** = anticipo requerido − lo ya abonado (nunca negativo).
- **Mensaje de registro** (`AWAITING_REGISTRATION`):

  ```
  ¡Hola {nombre}! Ya apartamos tus lugares para el tour "{tour}".

  Entra a tu portal para registrar los datos de tus acompañantes y elegir tu punto de abordaje:
  {Magic Link}

  Para asegurar tus lugares, el anticipo es de {monto}.        ← solo si hay anticipo
  ```

- **Mensaje de pago** (`PENDING`):

  ```
  ¡Hola {nombre}! Gracias por completar tu registro para el tour "{tour}".

  Para confirmar tus lugares solo falta tu anticipo de {monto}.   (o "…solo falta tu pago.")

  En tu portal puedes consultar tu estado de cuenta y las opciones de pago:
  {Magic Link}
  ```

- **Cuentas bancarias** (si la agencia tiene): «Datos para transferencia:» (una) o «Puedes transferir a cualquiera de estas cuentas:» con «Cuenta 1:», «Cuenta 2:»; por cuenta «Banco: …», «Titular: …», «CLABE: … (3-3-11-1)» y «Tarjeta: …» si existe.
- Cierre: en `PENDING` agrega «Si ya realizaste tu pago, envíanos tu comprobante por este medio.»; siempre «Cualquier duda, aquí estamos. ¡Gracias!».
- Sin WhatsApp válido (menos de 8 dígitos o «Sin teléfono»): el botón se ve atenuado, no es clicable y su tooltip lo explica.

#### 2.5.3 Copiar Magic Link

- `copyMagicLink` copia `{origen}/register?token={token}`.
- Toast: «Enlace copiado» o «Error al copiar».
- El enlace no vence (regla 4). Sirve para registrar al grupo, ver el estado de cuenta y el pase de abordaje.

#### 2.5.4 Registrar abonos y pagos → Drawer financiero

Abre `TravelerDetailDrawer` (2.6). Desde ahí:

- **«+ Registrar Abono»** → `RegisterPaymentModal` (modo abono).
- **«Registrar Devolución»** → `RegisterPaymentModal` (modo reembolso).

**`RegisterPaymentModal`, tour en MXN**

- Título: «Registrar Abono» / «Registrar Reembolso». Subtítulo: «El saldo pendiente actual es de {saldo}» / «Saldo a reembolsar al cliente: {saldo}».
- «Monto a abonar (MXN) \*» / «Monto reembolsado (MXN) \*» (precargado con el saldo; en una corrección, con el monto anulado).
- «Método de cobro» / «Método de devolución»: «Efectivo», «SPEI / Transf.», «Tarjeta». No ofrece «Otro».
- «Notas o Referencia (Opcional)». Placeholder: «Ej. Terminación 4599» (abono) o «Ej. SPEI devolución por mal clima – Ref: 98123» (reembolso).
- Botones «Cancelar» y «Guardar Abono» (verde) / «Guardar Reembolso» (rojo), con «Guardando...» mientras envía. El botón principal se deshabilita mientras el formulario no es válido o el monto supera el tope.
- Errores en vivo: «El abono no puede superar el saldo pendiente de {monto}», «El reembolso no puede superar {monto}», «Ingresa un monto», «El monto debe ser mayor a $0», «Selecciona un método».

**`RegisterPaymentModal`, tour en USD** (regla 6)

- Insignia «Tour en USD»; subtítulo con el nombre del titular; botón `X` para cerrar.
- «Saldo pendiente actual:» / «Saldo a reembolsar:» en USD.
- «1. Monto recibido (MXN) \*» / «1. Monto devuelto (MXN) \*», «2. Tipo de cambio aplicado \*» (placeholder «18.00»), «3. Monto a acreditar en la reserva (USD)» / «3. Monto a descontar del saldo (USD)».
- El tercero se calcula solo («Cálculo en vivo»); «Ajustar centavos» lo vuelve editable («Ajustado a mano») y «Volver al cálculo ({monto})» lo restablece.
- Resumen: «Recibes {MXN} a T.C. ${tc} → Se abonan {USD}.» (o «Devuelves … Se descuentan …») y tres cifras: «Saldo anterior» / «Abono aplicado» / «Nuevo saldo» (o «Por reembolsar» / «Reembolso» / «Restante»).
- Ayuda: «Se calcula con los pesos y el tipo de cambio. Puedes ajustar los centavos antes de guardar.» Errores: «Ingresa el monto en pesos», «Ingresa el tipo de cambio», «Máximo 2 decimales», «Máximo 4 decimales».

Endpoint: `POST /payments/:bookingId/payments` (`type: PAYMENT | REFUND`). Toasts: «Abono registrado correctamente» / «Reembolso registrado correctamente»; errores «Error al registrar el abono» / «Error al registrar el reembolso» con el mensaje de la API o «Revisa los datos e intenta de nuevo.».

#### 2.5.5 Transferir titularidad / Transferir lugar

- Desde `⋮` del titular («Transferir titularidad») o del acompañante («Transferir lugar»). Modal: `TransferPassengerModal`.
- Encabezado: etiqueta «TITULAR» o «ACOMPAÑANTE», título «Transferir titularidad» / «Transferir lugar» y «El lugar de **{nombre}** pasará a otra persona. Se conservan el asiento y el precio acordado.»
- Mientras carga el tour, esqueleto («Cargando formulario»); si falla, error compacto con reintento («información del tour»).
- Formulario:
  1. (Solo titular) aviso ámbar: «El saldo abonado y el enlace de acceso de la reserva pasarán a esta nueva persona.»
  2. «WhatsApp \*» (o «WhatsApp (opcional)» para un menor), placeholder «2281458920». Al escribir, busca en el directorio:
     - «Buscando en tu directorio de viajeros...»
     - Ayuda: «Si ya viajó con la agencia, cargaremos sus datos.» (acompañante: «… Si es menor sin celular, déjalo vacío.»)
     - Mismo número actual: «Es el mismo número actual: solo se actualizarán los datos y su enlace seguirá funcionando.» (acompañante: «… solo se actualizarán sus datos.»)
     - Encontrado: «Datos cargados de **{nombre}**» (+ «Menor registrado») y el botón «Es otra persona (limpiar datos)».
     - Ya inscrito en el tour: «**{nombre}** ya está registrado en este tour. Usa otro número o elige a otra persona.» (bloquea).
     - Menor como titular: «Este número pertenece a un menor registrado ({nombre}). El titular de la reserva debe ser adulto.» (bloquea).
     - Tras limpiar: «Datos borrados. Escribe otro número.» (acompañante: «… o, si es un menor sin celular propio, marca Menor y deja el WhatsApp vacío.»)
  3. «Tipo de pasajero \*»: «Adulto» / «Menor». El titular no puede ser Menor («El titular debe ser adulto: es el responsable financiero.»). Con fecha guardada se fija: «Según su fecha de nacimiento registrada.»
  4. «Nombre completo \*» (placeholder «Ej. Carlos Mendoza») y, en adultos, «Correo electrónico (opcional)» (placeholder «correo@ejemplo.com»). Si vienen del directorio quedan bloqueados: «Los datos guardados en el directorio no cambian desde aquí; para corregirlos usa «Editar viajero».»
  5. Punto de abordaje (solo si el tour tiene puntos): acompañante con la casilla «Aborda en el mismo punto que el titular» («Punto del titular: …») o «Punto de abordaje \*»; titular con «Punto de abordaje \*» y «Solo actualiza el punto de abordaje del titular.»
  6. «Contacto de emergencia (opcional)», plegable: «Nombre del contacto», «Teléfono de emergencia».
- Botones: «Cancelar» y «Confirmar transferencia» (deshabilitado si el formulario no es válido, se está buscando o hay un bloqueo).
- Errores dentro del modal (`describeTransferError`): «Ese WhatsApp pertenece a un menor según su fecha de nacimiento. El titular de la reserva debe ser adulto: usa el número de una persona mayor de 18 años.», el primer error de validación o «Ocurrió un error al procesar la transferencia. Intenta de nuevo.». Los campos señalados por la API se marcan. Sin toast de error.
- Éxito: `PATCH /bookings/:bookingId/transfer`. Toast «Titularidad transferida» o «Lugar transferido»; si cambió el WhatsApp del titular, «Se generó un nuevo link; el anterior ya no funciona.» y el modal muestra:
  - «Titularidad transferida. Se generó un nuevo link y el anterior ya no funciona. Compártelo con el nuevo titular.»
  - El enlace con un botón de copiar («Copiar enlace»), «Cerrar» y «Enviar por WhatsApp» (mensaje: «¡Hola! Ahora eres titular de la reserva. Consulta tu estado de cuenta y boletos aquí: {enlace}»).

#### 2.5.6 Dar de baja (acompañante o titular) y cancelar la reserva

Un solo modal: `BookingResolutionDialog`, en dos modos.

**¿Cómo se llega?**

| Origen                                                | Resultado                                                                          |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Botón `UserMinus` de un acompañante                   | Modo «baja» de ese acompañante                                                     |
| `⋮` del titular → «Dar de baja», **con** acompañantes | Primero el paso «Elige al nuevo titular»; después, modo «baja» del antiguo titular |
| `⋮` del titular → «Dar de baja», **sin** acompañantes | Modo «cancelación total»                                                           |
| Drawer → «Cancelar Reserva Completa (Todos)»          | Modo «cancelación total»                                                           |

**Paso previo: «Elige al nuevo titular»** (ícono `Crown`)

- Mismo cascarón de tres zonas que el modo baja (encabezado y pie fijos).
- «{nombre} es el titular. Antes de darlo de baja, elige qué acompañante será el responsable de la reserva (debe ser mayor de edad).»
- Lista de acompañantes como opciones de radio; los menores aparecen atenuados con «(Menor de edad — no puede ser titular)».
- Si todos son menores: «Todos los acompañantes son menores de edad: no hay a quién nombrar titular. Para dar de baja a {nombre}, cancela la reserva completa.» y el botón rojo **«Cancelar la reserva completa»** (pasa al modo cancelación total).
- Botones: «Cancelar» y «Asignar titular y continuar» («Asignando...»).
- `PATCH /bookings/:id/titular`. Toast «Nuevo titular asignado» (+ «Se generó un nuevo link; el anterior ya no funciona.» si cambió el WhatsApp). Error: «No se pudo cambiar el titular» (se queda en este paso).

**Modo baja / cancelación** (ícono `UserMinus` rojo)

- Tres zonas: encabezado fijo (ícono, título, descripción y `X`), cuerpo con scroll y pie fijo con el aviso de error o guía y los botones.
- Título: «¿Dar de baja a {nombre}?» o «¿Cancelar la reserva completa?».
- Descripción:
  - Baja con asiento: «Su lugar se descuenta del total de la reserva y el asiento #{x} queda libre en el croquis del vehículo.»
  - Baja sin asiento: «Su lugar se descuenta del total de la reserva.»
  - Cancelación: «Se cancelan todos los viajeros del grupo de {titular} y se liberan sus lugares y asientos en el croquis del vehículo.»
- **Sin dinero disponible** (pagado neto − retenciones ≤ 0): «Esta reserva no tiene pagos disponibles para retener o devolver: el lugar se libera sin cargos.»
- **Con dinero disponible:**
  - «Dinero disponible en la reserva: **{monto}**» + « · Tope máximo para esta baja: {tope}.» (baja con tope menor), « (tope máximo para esta baja).» (baja con tope igual) o « (debe repartirse por completo entre retención y devolución).» (cancelación).
  - «¿QUÉ HACEMOS CON EL DINERO?»: tarjetas con ícono y subtítulo: «Dejar saldo en la reserva» («Cubre a quienes sí viajan»; no en cancelación total), «Retener como penalización» («La agencia conserva todo o parte») y «Devolver al cliente» («Regresar dinero por transferencia o efectivo»). En celular, cada tarjeta lleva un círculo tipo radio. Al elegir una se precargan los montos.
  - Opción inicial: en la baja, «Dejar saldo en la reserva» ya viene elegida (insignia «Por defecto»); en la cancelación total no hay opción elegida.
  - Panel explicativo (cambia al elegir, señalar o enfocar una tarjeta): explica con nombres y montos qué pasa con el dinero (lo que se queda abonado al lugar del titular, el reparto mixto, el reparto completo o lo que falta repartir en una cancelación total).
  - Campos (con Retener o Devolver): «Retención ({moneda})», «Devolución ({moneda})» con la ayuda «Déjalo en $0.00 si no regresarás dinero al cliente.»; en USD, «Equivalente en pesos de la retención (MXN)»; con devolución, «Método de devolución» (Transferencia, Efectivo, Tarjeta, Otro), «Referencia (opcional)» y, en USD, «Pesos devueltos (MXN)» y «Tipo de cambio (MXN/USD)».
  - «Nota o motivo interno (opcional)» (una línea, 300 caracteres). Con Retener, aviso: «El motivo es solo una nota informativa para el historial. Si vas a regresar dinero al cliente, ingrésalo en el campo Devolución ({moneda}) de arriba para que se descuente de caja.»
- **Vista previa** (siempre, «Así quedará la cuenta de la reserva»): «Total de la reserva {antes} → {después}», «Incluye retención {monto}» (si hay), «Pagado neto {antes} → {después}» y «Saldo pendiente por cobrar» (naranja), «Saldo a favor por devolver» (azul) o «Saldo (Reserva liquidada)» (verde).
- Errores (en vivo, en el pie; el botón de confirmar queda deshabilitado): «Retención + devolución no puede superar {tope}.», «Retención + devolución debe sumar {monto} (todo lo disponible).», «Los montos no pueden ser negativos.», «Ingresa el equivalente en pesos de la retención.», «Ingresa los pesos devueltos.», «Ingresa el tipo de cambio (máximo 4 decimales).». Sin opción elegida (cancelación total), guía neutra: «Elige si retienes el dinero como penalización o lo devuelves al cliente.»
- Botones: «Volver» y «Confirmar baja» / «Confirmar cancelación» («Guardando...»). No se cierra mientras guarda (ni con Esc ni con clic afuera).
- Endpoints:
  - Baja: `PATCH /bookingPassengers/:bookingId/passengers/:travelerId/cancel`.
  - Cancelación total: `PATCH /bookings/:bookingId/cancel-full`.
  - Body: `{ resolutionType?, retentionAmount?, retentionMxnEquivalent?, refund?, reason? }`.
- Mientras se procesa y se recarga, el grupo se dibuja como esqueleto («Actualizando reserva»).
- Toasts:
  - Baja: «Pasajero dado de baja» / «El asiento ha sido liberado.»; error «Error al dar de baja» (o «No se pudo cancelar al pasajero.»).
  - Cancelación: «Reserva cancelada por completo»; error «No se pudo cancelar la reserva».
  - Si queda saldo a favor (en lugar del toast de éxito de la baja): «Queda un saldo a favor de {monto}. Regístralo con "Registrar Devolución" en el estado de cuenta.»

#### 2.5.7 + Agregar lugar al grupo

- Modal `AddPassengerDialog` (ícono `UserPlus`): título «¿Agregar un lugar a la reserva?» con la píldora «{n} lugares libres en el tour».
- Texto: «Se apartará 1 lugar adicional en la reserva de **{titular}**. El costo unitario de este tour (**{precio pactado}**) se sumará a la deuda pendiente de la reserva.»
- Recuadro informativo (`Info`): «El enlace que ya le compartiste a **{primer nombre}** por WhatsApp se actualizará automáticamente para que puedan llenar los datos de esta persona.»
- Botones: «Cancelar» y «Confirmar y sumar lugar (+ {precio})» («Sumando lugar...»); deshabilitado sin lugares libres.
- `POST /bookings/:bookingId/add-passenger`. Toast «Acompañante agregado» / «El saldo pendiente ha sido ajustado.»; error «Error al agregar pasajero» (o «Verifica la disponibilidad de lugares.»).

#### 2.5.8 Liberar lugar apartado

- Modal `ReleaseSlotDialog` (ícono `AlertTriangle` en recuadro rosa, centrado): «¿Liberar este lugar reservado?»
- «Se liberará **1 lugar** del grupo de **{titular}** y se restará del saldo total de su reserva. El cupo volverá a estar disponible para la venta.»
- Nota (`MessageSquare`): «Si el cliente desea registrar a otra persona después, indícale que te notifique por WhatsApp para apartar un nuevo lugar.»
- Botones: «Cancelar» y «Liberar lugar» (rosa, `Trash2`; «Liberando...»). Si falla, el diálogo queda abierto.
- `DELETE /bookings/:bookingId/pending-slots`. Toast «Cupo liberado» / «El lugar ha regresado al inventario y el saldo se ajustó.»; error «Error al eliminar el acompañante» (o «No se pudo eliminar el acompañante»).

### 2.6 Drawer financiero (detalle de la reserva)

Componente: `TravelerDetailDrawer` (`components/finance/`), panel lateral derecho (`Sheet`), ancho máximo 448 px; en celular ocupa toda la pantalla.

- **Encabezado:** ícono `User`, nombre, «TITULAR DE RESERVA» o «ACOMPAÑANTE», botón cerrar (`X`, «Cerrar»).
- **«LOGÍSTICA Y CONTACTO»:** «WhatsApp: {número}». Es lo único que ve un acompañante.
- **«ESTADO DE CUENTA»** (solo titular), con la insignia «Cotizado en USD» en tours en dólares:
  - Tres cifras: «Total reserva» (debajo «{N} × {precio}» o «{lugares} lugares + {retención} retención»), «Pagado neto» (verde) y «Saldo pendiente» (naranja) o «Saldo a favor» (azul).
  - Bloque «A DEVOLVER AL TITULAR» (si hay saldo a favor): monto y «Lo pagado supera el total de la reserva.», con el botón **«Registrar Devolución»** (`RotateCcw`) si se permiten correcciones.
  - Botón **«+ Registrar Abono»** (verde) si el saldo es mayor que 0.
  - **«HISTORIAL DE MOVIMIENTOS»** (`BookingLedgerTimeline`), en orden cronológico:
    - «Abono» (+ verde), «Devolución» (− azul), «Anulación de abono» (− gris) y cargos de retención (+ ámbar, con «Pasajero: {nombre}», motivo y «Equivalente: …» en USD).
    - Cada movimiento: «Ref.: {referencia}», «{método} • {fecha} • {usuario}» y, en USD, «Equivalente: {MXN} • TC {tc} MXN/USD». Métodos: «EFECTIVO», «SPEI», «TARJETA», «OTRO».
    - Lo anulado aparece tachado con la etiqueta «Anulado».
    - Botones: papelera `Trash2` en cada abono vigente (_title_ «Anular este abono», `aria-label` «Anular abono») y `Ban` en cada cargo vigente (_title_ y `aria-label` «Anular cargo»). Solo si se permiten correcciones.
    - Sin movimientos: «Aún no hay movimientos.»
- **«PELIGRO»** (ícono `AlertTriangle`; solo titular, fuera de Modo Auditoría y si la reserva no está cancelada): botón **«Cancelar Reserva Completa (Todos)»** → modo cancelación total (2.5.6). Al terminar se cierra el Drawer.

**Anular abono** (`VoidPaymentModal`)

- Título «Anular Abono». Texto: «¿Deseas anular este abono de **{monto}**?» y «Se descontarán **{monto}** de los pagos de **{nombre}** y se guardará el registro del movimiento.»
- En una reserva cancelada agrega: «La reserva está cancelada: la retención se ajustará a lo que realmente se pagó.»
- Botones: «Confirmar anulación» («Anulando...») y, si la reserva no está cancelada, «Anular y volver a capturar» (`RefreshCw`), que anula y abre «Registrar Abono» precargado con el mismo monto y método.
- `POST /payments/:bookingId/payments/:paymentId/void` (motivo enviado: «Anulación directa» o «Anulación para corrección»). Toast «Abono anulado exitosamente»; error «Error al anular el abono» (o «No se pudo anular el registro.»).

**Anular retención** (`VoidChargeModal`, se abre con el botón «Anular cargo» del historial)

- Ícono `ShieldOff` en círculo ámbar. Título «Anular retención». Subtítulo: «Reserva de {titular} · Perdonar o corregir penalización» (o «Perdonar o corregir penalización aplicada» sin titular).
- Texto: «La retención de **{monto}** (baja de {pasajero}) se restará del total de la reserva.» y el recuadro «Qué pasa al confirmar: baja lo que el cliente debe pagar (o queda saldo a favor si ya había liquidado). No registra salida de efectivo ni devolución; el movimiento anulado queda en el historial para auditoría.»
- «Motivo de la anulación» («Obligatorio», 3 a 300 caracteres; error «Escribe el motivo (mínimo 3 caracteres)»), con «Mínimo 3 caracteres · Queda visible en el historial» y contador «{n}/300».
- Botones «Volver» y «Anular retención» («Anulando...»). No se cierra mientras anula.
- `POST /bookings/:id/charges/:chargeId/void`. Toast «Cargo anulado»; error «No se pudo anular el cargo».

### 2.7 Estados vacíos, de carga y de sincronización

| Situación                        | Texto                                                                                                  | Extra                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| El tour no tiene reservas        | «Aún no hay viajeros registrados en este tour.»                                                        | —                                        |
| Los filtros no dejan ninguna     | «No se encontraron viajeros con los filtros actuales.»                                                 | Botón «Limpiar filtros»                  |
| Filtro «Canceladas» sin reservas | «No hay reservas canceladas por el cliente en este tour.»                                              | Botón «Limpiar filtros»                  |
| Celular, sin resultados          | «No se encontraron reservas con los filtros actuales.»                                                 | Sin botón para limpiar                   |
| Baja o cancelación en curso      | El grupo se reemplaza por un esqueleto («Actualizando reserva») hasta que llega el dashboard recargado | `SyncingGroupRow` / `SyncingBookingCard` |

### 2.8 Vista de celular: tarjetas de reserva

`MobilePassengersList` dibuja una `BookingCard` por reserva y al final «Mostrando {n} reservas principales». Comparte acciones y diálogos con escritorio. No hay que desplegar nada: los acompañantes y los lugares pendientes siempre se ven.

Estructura de la tarjeta:

1. **Cabecera:** círculo con iniciales, nombre (hasta 2 líneas), «Titular» (grupo) o «Viajero Individual». A la derecha, estado:
   - «LIQUIDADO» (verde) + «Sin adeudos»
   - «ABONO PARCIAL» o «SIN PAGO» (ámbar) + «Debe: {saldo}»
   - «CANCELADA» (gris) + «Retenido: {monto}»
2. Avisos: antigüedad del apartado, «Retención …» (no en canceladas) y «A devolver: …».
3. **Cuadro Asiento / Registro** (solo si el tour usa asientos): igual que en escritorio, con «[ Asignar Asiento ]» y «Completo» / «Pendiente» (texto ámbar con punto rojo). **Si el tour no usa asientos, el estado del registro no aparece en la tarjeta.**
4. **Abordaje y contacto:** `MapPin` + punto o «Por definir»; `Phone` + número; a la derecha dos accesos: «📞» (`tel:`) y el ícono de WhatsApp (abre el chat sin mensaje).
5. **Acompañantes:** «↳ {nombre}», «ACOMPAÑANTE DE {primer nombre}», asiento o «[ Asignar ]», «_Cubierto por titular_» y, fuera de Modo Auditoría, `UserMinus` («Dar de baja a {nombre}») y `⋮` («Transferir lugar»). Tocar a un acompañante **no** abre el Drawer.
6. **Lugares pendientes:** «Acompañante pendiente de registro» / «LUGAR RESERVADO #{n}» y papelera («Liberar lugar apartado»).
7. «+ Agregar lugar al grupo» con «{n} libres» (mismas condiciones que en escritorio).
8. **Botonera inferior:** `FileText` (PDF), WhatsApp (con tooltip), `Link2` (Magic Link), `WalletCards` (Drawer) y, a la derecha, `⋮` del titular. **Solo el botón de WhatsApp tiene tooltip**; los demás solo `aria-label`.

---

## 3. Matriz de disponibilidad de acciones

✅ visible y activa · ⛔ visible pero deshabilitada · — oculta

| Acción                                 | Operable (PRÓXIMO / EN CURSO)                                    | Tour FINALIZADO                 | Tour CANCELADO   | Cuenta en Solo Lectura                                 | Filtro «Canceladas»  |
| -------------------------------------- | ---------------------------------------------------------------- | ------------------------------- | ---------------- | ------------------------------------------------------ | -------------------- |
| Inscribir viajero                      | ✅ (⛔ sin lugares)                                              | —                               | —                | —                                                      | (encabezado igual)   |
| Compartir lista de abordaje            | ✅                                                               | —                               | —                | Solo si ya existe enlace (sin regenerar ni desactivar) | igual                |
| Cancelar tour (`⋮`)                    | ✅                                                               | —                               | —                | —                                                      | igual                |
| Descargar PDF                          | ✅ con dinero registrado                                         | ✅                              | ✅               | ✅                                                     | ✅                   |
| Enviar por WhatsApp                    | ✅ si `AWAITING_REGISTRATION`/`PENDING` (⛔ sin WhatsApp válido) | —                               | —                | —                                                      | —                    |
| Copiar Magic Link                      | ✅                                                               | ✅                              | ✅               | ✅                                                     | ✅                   |
| Abrir Drawer (cartera)                 | ✅                                                               | ✅                              | ✅               | ✅                                                     | ✅                   |
| Transferir / Dar de baja titular (`⋮`) | ✅                                                               | —                               | —                | —                                                      | —                    |
| Dar de baja acompañante                | ✅                                                               | —                               | —                | —                                                      | —                    |
| Transferir lugar                       | ✅                                                               | —                               | —                | —                                                      | —                    |
| Liberar lugar pendiente                | ✅                                                               | —                               | —                | —                                                      | —                    |
| + Agregar lugar                        | ✅ si registro pendiente (⛔ sin lugares)                        | —                               | —                | —                                                      | —                    |
| [ Asignar Asiento ]                    | ✅ con anticipo cubierto                                         | «Sin asiento»                   | «Sin asiento»    | «Sin asiento»                                          | «Sin asiento»        |
| Drawer: + Registrar Abono              | ✅ con saldo > 0                                                 | ✅ con saldo > 0 (ver obs. 4.3) | ✅ con saldo > 0 | ✅ con saldo > 0                                       | ✅ con saldo > 0     |
| Drawer: Registrar Devolución           | ✅ con saldo a favor                                             | —                               | —                | —                                                      | ✅ con saldo a favor |
| Drawer: Anular abono / cargo           | ✅                                                               | —                               | —                | —                                                      | ✅                   |
| Drawer: Cancelar Reserva Completa      | ✅                                                               | —                               | —                | —                                                      | —                    |
| Panel Reembolsos: Registrar reembolso  | (no aparece)                                                     | —                               | ✅               | —                                                      | —                    |

Cuándo existe cada condición:

- **Con dinero registrado:** `paidAmount > 0` o estado de pago distinto de PENDING.
- **Anticipo cubierto:** `hasSeatRight`, lo calcula la API.
- **Lugares libres:** capacidad vendible − ocupados > 0.

---

## 4. Observaciones para la revisión de diseño

Son hallazgos del análisis, **no cambios**. Algunos pueden ser decisiones intencionales; se listan para discutirlos con el equipo. Los marcados **Resuelto** se verificaron en el código el 2026-12-03 (tarde).

### 4.1 Textos y nombres inconsistentes

1. **Resuelto** (`06bf0cf`: opciones únicas en `constants/dashboard-filters.ts`). **Filtros distintos según la pantalla:** escritorio «Abono Parcial» / celular «Con Saldo»; «Formularios: Todos» / «Form: Todos»; «Pendientes (Alerta)» / «Pendientes»; «Sin Asignar» y «Asignados» / «Sin Asiento» y «Con Asiento». El orden de las opciones también cambia.
2. **Resuelto** (`06bf0cf`: escritorio = celular). **KPI de asientos con dos nombres:** «ASIGNACIÓN PENDIENTE» (escritorio) y «LOGÍSTICA DE ASIENTOS» (celular).
3. **Un documento, tres nombres:** «Descargar Comprobante PDF» (botón), «Estado de cuenta PDF» (guía) y «Estado de Cuenta» (el PDF).
4. **Mayúsculas mezcladas:** «Registrar Abono», «Registrar Devolución», «Registrar reembolso», «Cancelar Reserva Completa (Todos)», «Sin Pago», «Liquidados».
5. **Parcial** («Registrar devolución» en el Drawer y en `RefundDrawer` desde `8d3d7ff`). **Devolución y reembolso** se usan como sinónimos («Registrar Devolución» en el Drawer, «Registrar reembolso» en el panel de Reembolsos, «Registrar Reembolso» como título del modal).
6. **Botón para salir sin guardar:** «Cancelar», «Volver» o «Cerrar», según el modal. En «Cancelar tour» y en las bajas, «Cancelar» sería ambiguo, por eso usan «Volver»; los demás no siguen esa regla.
7. **Toasts que no describen la acción:**
   - Agregar un lugar dice «Acompañante agregado», aunque solo se aparta un lugar vacío.
   - Liberar un lugar pendiente que falla dice «Error al eliminar el acompañante».
8. **Placeholders de teléfono** sin lada ni formato: «2281234567» e «2281458920» (todo teléfono es E.164 con país, regla 21).
9. **Resuelto** (sin emojis en la UI). **Emojis como íconos:** «⚠️» en los KPI y «📞» en la tarjeta de celular. El resto de la interfaz usa íconos de lucide.

### 4.2 Tooltips e íconos

1. **Tooltips desiguales:**
   - En el titular, los cuatro botones de icono tienen tooltip, pero `⋮` no.
   - En el acompañante, el tooltip de «Dar de baja pasajero» se repite con el _title_ nativo.
   - La papelera de «Liberar lugar apartado» solo tiene _title_ nativo, sin tooltip ni `aria-label`.
   - En celular, solo el botón de WhatsApp tiene tooltip.
   - «Inscribir viajero» deshabilitado explica el motivo con un _title_ nativo en escritorio y con nada en celular.
2. **Íconos distintos para la misma acción:** `FileDown` (escritorio) vs `FileText` (celular) para el PDF; `Wallet` vs `WalletCards` para pagos; `Bus` vs `BusFront` y `Armchair` para asientos.
3. **Estado «Pendiente» con tres colores:** punto rojo parpadeante (titular y acompañantes en escritorio), punto ámbar fijo (lugares pendientes) y texto ámbar con punto rojo (celular).
4. **«Requiere anticipo» y «Asiento asignado sin anticipo cubierto»** usan el mismo ámbar, aunque el segundo es una alerta y el primero un estado normal.

### 4.3 Flujos y comportamiento

1. **El clic en la fila del titular despliega el grupo**, pero el Drawer solo se abre con la cartera. En cambio, el clic en un acompañante abre el Drawer, que para él solo muestra el WhatsApp.
2. **Interacción oculta en reservas individuales:** una reserva de 1 lugar con el registro pendiente no tiene flecha, pero al hacer clic en la fila aparece «+ Agregar lugar al grupo».
3. **Resuelto** (`getPaymentBlockReason`, `utils/payment-access.util.ts`). **«+ Registrar Abono» del Drawer no se oculta en Modo Auditoría** ni en reservas canceladas: aparece si el saldo es mayor que 0 y la API lo rechaza (409). Ya está registrado como deuda en `../CLAUDE.md` (sección G, «Reserva cancelada con saldo en el Drawer»), pero también afecta a tours FINALIZADOS y a la cuenta en Solo Lectura.
4. **La insignia «Reembolsado» nunca aparece en la tabla:** la regla de la insignia reduce `REFUNDED` a «Sin Pago».
5. **Métodos de pago desiguales:** registrar un abono ofrece «Efectivo», «SPEI / Transf.» y «Tarjeta»; la devolución dentro de una baja agrega «Otro».
6. **El celular no muestra el registro** cuando el tour no usa asientos (el dato vive en el cuadro Asiento / Registro).
7. **Resuelto** (`getOccupancyKpi` en escritorio y celular). **El KPI de ocupación en celular** no tiene los colores de 70 % y 100 %, ni los textos «Asigna un vehículo…» y «Cupo completo…», y puede mostrar un número negativo de lugares libres.
8. **Resuelto** (`requiresSeats`). **El KPI de asientos** aparece aunque el tour no use asientos (modalidad sin transporte).
9. **Resuelto** (`23caab2`: botón directo «Registrar abono», `canOfferDirectPayment`). **La acción más usada queda escondida:** registrar un abono exige abrir el Drawer (cartera) y después pulsar «+ Registrar Abono» (dos pasos).
10. **«Cancelar Reserva Completa» existe en dos lugares** (Drawer y `⋮` → «Dar de baja» sin acompañantes) con textos distintos.
11. **El filtro «Canceladas» está dentro de Pagos**, aunque cambia toda la lista (otro conjunto de reservas, en solo consulta).
12. **Resuelto** (`8d3d7ff`, OBS-049; PQ-C6 Opción A). **«Dinero cobrado por reembolsar» puede anunciar más de lo que se va a devolver** (verificado en la API el 2026-12-03; OBS-049 y PQ-C6 de `../reporte-mvp.md`). Detalle y ejemplo en [4.4](#44-hallazgo-verificado-el-monto-de-cancelar-tour).
13. **No hay una columna de estado de la reserva** (`AWAITING_REGISTRATION`, `PENDING`, `CONFIRMED`): el operador lo deduce de Registro, Estado Financiero y los botones visibles.

### 4.4 Hallazgo verificado: el monto de «Cancelar tour»

> **Resuelto el 2026-12-03 (`8d3d7ff`).** El PM eligió la Opción A (PQ-C6): el diálogo ahora muestra «Dinero por devolver a viajeros» con la misma fórmula que la API y el desglose de las retenciones conservadas (ver 1.10.3). Lo que sigue documenta el hallazgo original.

**Qué calcula cada parte**

| Dónde                                        | Número                          | Cómo se calcula                                                                                                                                                                                     |
| -------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Diálogo «Cancelar tour» (`CancelTourDialog`) | «Dinero cobrado por reembolsar» | `metrics.revenue.collected`: suma de lo **pagado neto** de las reservas activas (`api:dashboard.service.ts`, `collectedRevenue += amountPaid` de las reservas no canceladas)                        |
| API al confirmar (`POST /tours/:id/cancel`)  | `refundableTotal`               | Cancela cada reserva activa sin penalización nueva y suma su **saldo a favor**: pagado neto **menos** las retenciones que ya tenía (`api:tours.service.ts`, `cancelTour` → `applyFullCancellation`) |

La cancelación del tour no anula las retenciones previas (cargos `CANCELLATION_RETENTION` por la baja de un acompañante), así que siguen restando. Las reservas que el cliente canceló antes no entran en ninguno de los dos números.

**Ejemplo paso a paso** (tour «Huasteca», $1,500 por lugar)

1. **Ana** aparta 2 lugares (ella y Leo), $3,000, y abona $1,500.
2. Leo se da de baja y el operador retiene $500. La reserva de Ana queda en 1 lugar ($1,500) + retención ($500) = $2,000; pagado $1,500; por cobrar $500.
3. **Beto** aparta 1 lugar ($1,500) y abona $1,000.
4. Llueve y el operador abre «Cancelar tour». El diálogo dice «• Dinero cobrado por reembolsar: **$2,500.00 MXN**» ($1,500 + $1,000).
5. El operador confirma. La API cancela las dos reservas:

   | Reserva   | Pagado | Retención anterior | Por reembolsar |
   | --------- | ------ | ------------------ | -------------- |
   | Ana       | $1,500 | $500               | **$1,000**     |
   | Beto      | $1,000 | —                  | **$1,000**     |
   | **Total** |        |                    | **$2,000**     |

6. El toast solo dice «Se cancelaron 2 reserva(s). Registra los reembolsos conforme los transfieras.» (sin monto).
7. El panel «Reembolsos» muestra «2 pendiente(s): **$2,000.00**» y en la fila de Ana «Abonó $1,500 · Retención $500».

**Efecto:** el diálogo anunció $500 más de lo que la agencia va a devolver, justo antes de una acción irreversible. Sin retenciones anteriores (si Leo se hubiera ido sin penalización), ambos montos coinciden.

**Decisión pendiente (PQ-C6).** La regla 18 dice que cuando la agencia cancela el tour «se reembolsa todo», pero la API conserva las retenciones previas:

- **A. Conservar la retención** (comportamiento actual): basta con que el diálogo muestre la cifra de la API, Σ máx(0, `ledger.netPaid` − `ledger.chargesTotal`) de las reservas activas, de preferencia con el desglose «$2,500 cobrados − $500 de retenciones = $2,000 por reembolsar». Solo cambia el front.
- **B. Devolver todo:** la API anularía las retenciones al cancelar el tour (Ana recibiría $1,500). Cambia `tripagent-api` y la regla 18.

**Recomendación:** A. Corrige el monto engañoso sin tocar reglas de dinero, y si el PM elige B, el diálogo seguirá cuadrando porque usaría la misma fórmula que la API.

---

## 5. Índice de archivos

Rutas relativas a `src/`.

| Tema                          | Archivo(s)                                                                                                                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Página                        | `app/(dashboard)/tours/[id]/page.tsx`                                                                                                                                                                                |
| Contenedor                    | `features/tour-dashboard/components/TourDashboardView.tsx`                                                                                                                                                           |
| Encabezado y KPI (escritorio) | `components/header/TourDashboardHeader.tsx`, `TourDateRange.tsx`, `TourActionsMenu.tsx`, `CancelledTourBanner.tsx`, `components/finance/FinanceKpiLines.tsx`, `utils/finance-kpis.util.ts`                           |
| Encabezado y KPI (celular)    | `components/mobile/MobileHeader.tsx`, `MobileKpiCards.tsx`                                                                                                                                                           |
| Pestañas                      | `components/header/TourTabsNav.tsx`, `DashboardTabsList.tsx`, `components/mobile/MobileTabsNav.tsx`, `constants/dashboard-tabs.ts`                                                                                   |
| Filtros                       | `components/passengers/TravelersTableToolbar.tsx`, `components/mobile/MobileFilters.tsx`, `hooks/useDashboardFilters.ts`, `utils/dashboard-travelers.util.ts`                                                        |
| Tabla                         | `components/passengers/DashboardTravelerTable.tsx`, `TravelerGroup.tsx`, `TitularRow.tsx`, `CompanionRow.tsx`, `PendingSlotRows.tsx`, `traveler-row-cells.tsx`                                                       |
| Insignias                     | `UnpaidHoldAge.tsx`, `SeatWithoutDepositBadge.tsx`, `RetentionChargeBadge.tsx`, `RefundableSurplusBadge.tsx` (en `components/passengers/`), `shared/utils/config/status-dictionaries.config.ts`                      |
| Acciones del grupo            | `hooks/useTravelerGroupActions.ts`, `components/passengers/TravelerGroupDialogs.tsx`                                                                                                                                 |
| Diálogos del grupo            | `AddPassengerDialog.tsx`, `ReleaseSlotDialog.tsx`, `BookingResolutionDialog.tsx`, `TransferPassengerModal.tsx` (en `components/passengers/`), `utils/booking-resolution.util.ts`, `utils/transfer-error.util.ts`     |
| WhatsApp                      | `components/passengers/SendBookingWhatsAppAction.tsx`, `shared/utils/booking-whatsapp.util.ts`                                                                                                                       |
| Dinero                        | `components/finance/TravelerDetailDrawer.tsx`, `RegisterPaymentModal.tsx`, `BookingLedgerTimeline.tsx`, `VoidPaymentModal.tsx`, `VoidChargeModal.tsx`, `CashSummaryCard.tsx`, `RefundsPanel.tsx`, `RefundDrawer.tsx` |
| PDF                           | `utils/statement-agency.util.ts`, `features/statements/pdf/payment-receipt.pdf.ts`                                                                                                                                   |
| Inscripción directa           | `components/passengers/DirectEnrollmentModal.tsx`, `components/passengers/direct-enrollment/*`, `utils/direct-enrollment-errors.util.ts`                                                                             |
| Lista de abordaje             | `components/header/StaffShareDialog.tsx`, `hooks/useStaffShare.ts`                                                                                                                                                   |
| Cancelar tour                 | `components/header/CancelTourDialog.tsx`                                                                                                                                                                             |
| Celular                       | `components/mobile/MobilePassengersList.tsx`, `BookingCard.tsx`                                                                                                                                                      |
| Asientos                      | `components/seating/*`, `components/mobile/MobileSeatsTab.tsx`, `VehicleAssignedView.tsx`, `NoVehicleView.tsx`, `ChangeVehicleAlert.tsx`, `utils/seat-conflict.util.tsx`                                             |
| Hospedaje                     | `components/lodging/*`, `hooks/useLodging.ts`                                                                                                                                                                        |
| Hooks y endpoints             | `hooks/useTourDashboard.ts`, `useBookingActions.ts`, `usePayments.ts`, `useTourSeats.ts`                                                                                                                             |
| Guía                          | `features/onboarding/constants/guided-tours.ts`, `features/onboarding/components/GuidedTourButton.tsx`                                                                                                               |

Reglas de negocio citadas (numeradas en `../CLAUDE.md`, sección D): 4 (Magic Link), 6 (dinero), 7 (cancelaciones y libro contable), 8 (asientos y anticipo), 9 (estado temporal y Modo Auditoría), 12 (cupo), 13 (apartados sin pago), 14 (transferencia), 18 (cancelación del tour y reembolsos), 20 (Solo Lectura), 21 (teléfonos), 26 (lista de abordaje) y 27 (hospedaje).
