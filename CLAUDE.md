@AGENTS.md

# tripagent-front — Reglas y patrones del frontend

> Contexto global (producto, contrato front-back, reglas de negocio numeradas, deuda) en `../CLAUDE.md`. Repo Git independiente: no hagas commit, push ni pull sin que el usuario lo pida.
> Este archivo contiene **solo reglas vigentes**. El historial (qué se corrigió, cuándo y por qué) está en `docs/historial-claude-front.md` y en `../reporte-mvp.md`: consúltalos solo si necesitas el motivo de una regla.
> **Next.js 16 rompe compatibilidad** (ver `AGENTS.md`): consulta `node_modules/next/dist/docs/` antes de usar una API de Next. El middleware es `src/proxy.ts` (exporta `proxy()`); `params` y `searchParams` son `Promise`.

## Stack

Next.js 16.4.5 (App Router, `reactCompiler: true`) · React 19.2.4 · TypeScript estricto (alias `@/*` → `src/*`) · TanStack Query 5 (`staleTime` 5 min, sin refetch al enfocar) · TanStack Table · axios (`apiClient`) · react-hook-form + Zod 4 · Tailwind 4 (tema en `globals.css`, sin `tailwind.config`) · shadcn (`radix-nova`) en `components/ui` · lucide, sonner · jsPDF + autotable · `libphonenumber-js` 1.13.15 exacta (misma que la API) · driver.js 1.10.2 exacta · Vitest + Testing Library + jsdom (compila con el React Compiler).

No agregues dependencias sin justificarlo; fija versiones con al menos dos semanas de antigüedad.

## Scripts y entorno

`npm run dev` (`-H 0.0.0.0 -p 3000`) · `lint` · `test:run` · `build` · `format` / `format:check` (Prettier 100 columnas). Tras cambiar un contrato: lint + test:run + build.

- `NEXT_PUBLIC_API_URL` (incluye `/api`; por defecto `http://localhost:3001/api`): se lee **solo** en `src/lib/api-config.ts` (`API_BASE_URL`).
- `NEXT_PUBLIC_SUPPORT_WHATSAPP` (opcional): solo en `src/lib/support-config.ts`; sin ella no se dibujan botones de soporte (nunca un número falso).
- `INTERNAL_PROXY_SECRET` (opcional, **de servidor**, nunca `NEXT_PUBLIC_`): mismo valor que en la API; `src/lib/forwarded-client-ip.ts` reenvía la IP del visitante en los fetch de servidor (`/s/[token]`, `/p/[id]`, `/register`). Requisitos de hosting: `../auditoria-seguridad-infraestructura.md` §E.

## Estructura

```
src/
├── proxy.ts                  # protege /tours*, /travelers*, /settings*, /pdf-tour* (solo verifica la cookie)
├── app/                      # SOLO enrutado y composición
│   ├── (auth)/login, (auth)/registro          # login; alta de agencia (pública)
│   ├── (marketing)/terminos, privacidad, contacto   # páginas públicas de TripAgent
│   ├── (dashboard)/tours, tours/new, tours/[id] (Centro de Control), tours/[id]/edit, travelers, settings
│   ├── register/             # Magic Link (Server Component, ?token=)
│   ├── p/[id]/               # folleto público (Server Component)
│   ├── s/[token]/            # enlace de staff de solo lectura (Server Component)
│   └── pdf-tour/[id]/        # lista de abordaje imprimible (croquis + lista por asiento + por punto)
├── features/<dominio>/{components,hooks,schemas,constants,utils}
│   auth · notifications · legal · tours · tour-dashboard (header, passengers, finance, seating, manifest, mobile)
│   statements (PDF) · travelers · external-registration (Magic Link) · public-tours (folleto)
│   staff-share · settings (agency, branding, subscription) · onboarding (driver.js) · vehicles (croquis genérico)
├── components/{ui (shadcn), layout (Sidebar, Header, public/), shared}
├── lib/{api-client, api-config, api-error, support-config, forwarded-client-ip, utils}
└── shared/{api (query-keys, invalidate-booking-change, fetch-all-pages), constants/domain.constants, schemas, utils, utils/config}
```

Sin carpetas `mocks/`: los datos de prueba viven en cada `__tests__/`.

## Arquitectura

- `app/` solo compone; lógica y UI en `features/`. Componentes de presentación por props; contenedores con hooks.
- `shared/`, `components/` y `lib/` **no importan de `features/`**. Una feature puede usar otra **sin ciclos**; lo común va a `shared/` o a una feature propia (como `statements`).
- Cada hook vive en la feature cuya pantalla lo usa (las acciones del operador están en `tour-dashboard/hooks` aunque llamen a `/bookings`).
- Escritorio y celular: variantes dedicadas (`components/mobile/*`, `*MobileCardList`) que **comparten el estado** del contenedor (una sola `activeTab`, filtros con `useDashboardFilters`, acciones del grupo con `useTravelerGroupActions` + `TravelerGroupDialogs`). No dupliques `useState` por tamaño de pantalla.
- Server Component → Client Component: solo props serializables (nunca funciones). jsdom no detecta este error.
- `useSearchParams` exige `<Suspense>` (ver `settings/page.tsx`).

## Datos y caché (TanStack Query)

- Query keys **solo** desde `shared/api/query-keys.ts`; nunca declaradas en un hook.
- Red: `apiClient.get<never, T>(url)` (el segundo genérico es el tipo ya desenvuelto).
- `onSuccess`: invalidar + `toast.success`; `onError`: `toast.error(…, { description: error.message })` con `ApiError`.
- Optimista (`onMutate` / `cancelQueries` / `setQueriesData` / rollback) en asientos, viajeros y tours.
- **Mutaciones de reservas** (apartado, cancelar, agregar/liberar lugar, baja, transferir, abono, anulación, cancelar tour): `invalidateBookingChange(queryClient, tourId?)`. Toda mutación nueva de reservas debe usarla.
- `TOUR_DASHBOARD_KEYS` cuelga de `["tour-dashboard"]`, no de `["tours"]`: cualquier mutación que cambie algo visible en el Centro de Control (incluida la edición del tour) invalida `TOUR_DASHBOARD_KEYS.detail(tourId)`. `useUpdateTraveler` y `useDeleteTraveler` invalidan `TOUR_DASHBOARD_KEYS.all`.
- Listas paginadas (`/tours`, `/travelers`): `fetchAllPages` (el interceptor pierde `pagination`) y filtro en el cliente.

## Cliente HTTP (`lib/api-client.ts`)

- `withCredentials`, timeout 10 s; subidas de archivos con `timeout: UPLOAD_TIMEOUT_MS` (120 s).
- El interceptor devuelve `response.data?.data ?? response.data`.
- 401 (salvo `/auth/login`) → `location.replace("/login?expired=true")`. Logout también con navegación dura: nunca `router.push/replace` para salir de la sesión.
- Errores normalizados a `ApiError { status, message, code, issues, availableSeats }` (+ `assignedStaffSeats`, `requestedStaffCapacity`, `releasableSeatLabels` solo en el 409 `STAFF_SEATS_EXCEED_CAPACITY`). **No es `Error`**: usa `isApiError` / `isNotFoundError` (`lib/api-error.ts`), nunca `instanceof Error`. Para decidir qué mostrar compara `code` (p. ej. `CONFLICT_CODES`), nunca el texto.

## Páginas públicas

- Server Components con `fetch(\`${API_BASE_URL}/…\`, { cache: "no-store" })` directo (no `apiClient`), con `getForwardedClientIpHeaders()`; las interacciones van en Client Components hijos con `apiClient` + React Query.
- Cascarón `components/layout/public/` (`PublicBookingLayout`, header con `AgencyLogo`, píldora de estado, pie "Potenciado por TripAgent"). Server-safe.
- `/register` elige la vista con `FlowViews[flowState]`; errores de `validate` con `describeValidationError`. El Magic Link **no vence**.
- `/p/[id]`: CTA "Iniciar Reserva" (`PreBookingDialog`, decide con `error.code`: `CAPACITY_EXCEEDED`, `BOOKINGS_CLOSED`, `ALREADY_BOOKED`) y WhatsApp. `BrochureAvailability` con cuatro niveles. Sin búsqueda pública de WhatsApp. Estado del folleto y mensaje de WhatsApp en `public-tours/utils/brochure-whatsapp.util.ts` (`getBrochureBookingState`: Finalizado > Reservas en pausa > Agotado > disponible; `buildBrochureWhatsAppUrl`: reservar / "¿Podrían avisarme si se libera algún lugar?" / próximas salidas / información para reservar, sin mencionar la pausa); el modal usa el mismo mensaje para "agotado" y "cerrado".
- Metadata: plantilla `"%s · TripAgent"`, `lang="es-MX"`; páginas cliente ponen el título en un `layout.tsx` del segmento; `/register` y `/s` con `noindex`.

## Formularios (reglas del React Compiler)

- Datos de la API → opción `values` de `useForm` (+ `resetOptions: { keepDirtyValues: true }` si se puede estar editando). **Nunca** `useEffect(() => form.reset(data))`.
- `useFormState({ control })` **antes** de cualquier `return` temprano; nunca `form.formState` después de uno.
- `useWatch`, nunca `watch()` / `form.watch()` (un componente con `watch()` no se compila).
- Sin `useMemo` / `useCallback` manuales; sin `useEffect` + `setState` para derivar estado (calcúlalo en el render o ajusta estado durante el render).
- Formularios en diálogos: componente interno dentro de `DialogContent` (Radix lo desmonta al cerrar) para partir de `defaultValues`.
- Schemas en `features/<x>/schemas/*.schema.ts`; tipos con `z.infer` / `z.input` / `z.output`. Nombres: `XInput` (lo que se envía), `XFormInput` (formulario distinto del cuerpo), `XOutput` (respuestas); `xInputSchema` / `xOutputSchema`. Nunca `DTO`, `Payload`, `Body`, `Result`, `FormValues`.
- Los schemas del front **replican las reglas de la API**: si cambias una, cámbiala en ambos repos.
- Campos numéricos controlados: `NumericInput` (`components/shared`). `<input type="number">` nativo: `onWheel={blurNumberInputOnWheel}`.
- Campos con `id` + `<Label htmlFor>`; texto `text-base sm:text-sm` (evita el zoom de iOS).
- `PhoneField` con `autoComplete="off"` salvo el WhatsApp propio del titular, la pre-reserva y la agencia.

## Componentes y UI

- Estados: diccionarios de `shared/utils/config/status-dictionaries.config.ts` (`PAYMENT_STATUS_DICT`, `PAYMENT_METHOD_DICT`, `PASSENGER_ROLE_DICT`, …).
- **Enums de dominio:** nunca como texto. Tupla para Zod (`z.enum(CURRENCIES)`), tipo (`Currency`) y objeto para comparar (`PASSENGER_ROLE.TITULAR`), desde `shared/constants/domain.constants.ts`.
- Confirmaciones destructivas: `ConfirmDialog`. Drawers: `Sheet` de Radix (`side="right"`), nunca un `div` fijo.
- Logo de agencia: `AgencyLogo`. WhatsApp: `WhatsAppIcon` (nunca `MessageCircle` ni emojis).
- Colores de acciones de la fila de pasajeros: `ROW_ACTION_TONE` (`traveler-row-cells.tsx`), única definición.
- Botones de solo ícono con `aria-label`.
- Consulta fallida sin datos → `QueryErrorState` (sin texto técnico; `resourceName` + `resourceArticle`); con datos en caché se siguen mostrando. 404 real ≠ error (`isNotFoundError`).
- Componentes base: agrégalos con shadcn antes de crearlos a mano. Paleta `slate`/`indigo-600` + `emerald`/`amber`/`red` para estados; tarjetas `rounded-xl|2xl` con borde `slate-200`. Textos en español de México.

## Utilidades obligatorias

- **Importes:** `formatCurrency(value, { currency })` con la divisa real (`$1,000.00 MXN`). Nunca `toLocaleString`/`Intl.NumberFormat` ni el código concatenado a mano. El LTV se muestra por divisa (`lifetimeValueByCurrency`).
- **Fechas sin hora** (`YYYY-MM-DD`): `formatLocalDate`, `formatSpanishLongDate`, `parseDateOnly`; **nunca** `new Date(str)`. Hoy en CDMX: `getTodayInMexico`. **Horas (12 h, "6:00 PM")**: toda hora mostrada pasa por `formatPickupTime` ("HH:mm" → "6:00 PM"; vacía o inválida → "--:--") o, para timestamps, `formatInstantTime(value, timeZone?)` / `formatShortDateTime` / `formatMexicoDateTime`; nunca `toLocaleTimeString` ni `hour:` sueltos. Los `<input type="time">` siguen en "HH:mm". Punto de abordaje en una línea: `formatBoardingPointLabel` (separa el "ubicación (HH:mm)" guardado). Hora de salida: `getEarliestBoardingTime`. Relativo: `formatRelativeTime`.
- **Teléfonos** (E.164 + país): captura con `PhoneField` + `refinePhone` + `toE164`; precarga con `parseStoredPhone`; mostrar con `formatPhoneForDisplay`; `tel:` con `buildTelUrl`; `wa.me` **siempre** con `buildWhatsAppUrl` (pasa el número tal como está guardado; nunca antepongas la lada).
- **Enlaces:** `buildMagicLinkUrl`, `buildBrochureUrl`, `buildStaffShareUrl`, `buildApiPublicFileUrl` (archivos de la API en `<origen>/public/…`, sin `/api`) en `shared/utils/share-links.util.ts`.
- **Búsquedas:** `matchesSearch` (sin acentos ni mayúsculas; teléfonos por dígitos).
- Bancos: `formatClabeForDisplay` (3-3-11-1), `maskCardNumber`, `formatBankNameForDisplay` / `formatAccountHolderForDisplay` ("Banco/Titular sin capturar" en cuentas migradas). Magic Link: `BankTransferDetails` dibuja un bloque por cuenta (banco, titular y CLABE; **nunca** número de tarjeta, OBS-030). Colores: `hexToRgb`. Portapapeles: `copyToClipboard`.

## Reglas que calcula la API (no recalcular en el front)

Derecho a asiento (`hasSeatRight`, `requiredDeposit`), estado de la reserva (`bookingStatus`), estado de pago, saldos, saldo a favor (`refundableSurplus`), retenciones, ocupación y capacidad vendible (`occupancy`, `availability`), `temporalStatus`, montos de reembolso (`refunds`), `isReadOnly` de la suscripción y `pendingDeposit` de las notificaciones. El front solo los muestra. Única excepción: vistas previas en formularios con espejos de la API (`previewBookingResolution` de `booking-resolution.util.ts`, "Lugares disponibles para venta").

## Modos de solo consulta

- **Modo Auditoría** (tour FINALIZADO o CANCELADO): `TourDashboardView` apaga acciones sin pasar el callback (`onX={isAuditMode ? undefined : …}`); `SeatMapCanvas readOnly`; sin cambio de vehículo también EN CURSO con unidad (`canChangeVehicle`). Editar tour: `isTourReadOnly`. Excepción: reembolsos en CANCELADO.
- **Solo Lectura por suscripción:** `useSubscriptionAccess()` → usa **`canWrite`** para ocultar/deshabilitar (falso mientras carga). `isAuditMode` del Centro de Control ya lo incluye. `/tours/new` y `/tours/[id]/edit` en `WritableAccountGuard`. Banner `SubscriptionReadOnlyBanner` en el layout del panel. Contraseña y Suscripción siguen operativas.

## Funcionalidades: dónde está cada cosa

- **Centro de Control** (`TourDashboardView`): pestaña única; `focusBookingId` (`?bookingId=`) lleva a Pasajeros sin filtros, recarga el dashboard si la reserva no está en caché, hace scroll y resalta 4 s; al terminar quita el parámetro (`router.replace`). Asientos en vivo con `applyLiveSeats`.
- **Carga del Centro de Control:** primera carga con `DashboardLoadingSkeleton` (tabla en escritorio, tarjetas en celular). Baja de acompañante y cancelación total llevan `mutationKey: MUTATION_KEYS.bookingGroupChange` (con `bookingId` en las variables); `useSyncingBookingIds` deriva qué grupos dibujar como skeleton (`SyncingGroupRow` / `SyncingBookingCard`) mientras la mutación o la recarga del dashboard siguen en curso. Toda mutación de grupo nueva que cambie datos de una reserva debe usar esa clave.
- **Acciones del grupo:** agregar lugar, liberar lugar, transferir (`TransferPassengerModal`) y cancelar lugares con **un solo modal de resolución** (`BookingResolutionDialog`, modos `REMOVE_PASSENGER` / `CANCEL_BOOKING`): baja de acompañante (botón de la fila), baja del titular (menú ⋮ "Dar de baja": con acompañantes, primero "Elige al nuevo titular" → `usePromoteTitular`, con los menores (`companions[].isMinor` de la API) deshabilitados y, si todos lo son, "Cancelar la reserva completa" (`cancelBookingInstead`); sin ellos, cancelación total) y cancelación total (Drawer). Con "disponible" (pagado neto − cargos vigentes) > 0: presets Retener / Transferir a la reserva (no en cancelación total; oculta los montos y los deja en 0) / Devolver, montos combinables (solo Retener y Devolver), en USD equivalente MXN de la retención y pesos + TC de la devolución, motivo; topes: baja ≤ min(disponible, precio pactado), cancelación total = disponible. Sin disponible: confirmación simple con body `{}`. Body = `BookingResolutionInput` (sin `penaltyAmount`). No se cierra mientras guarda.
- **Abonos y reembolsos en USD** (`RegisterPaymentModal`, RB-PAG-004): pesos (`collectedAmount`) → tipo de cambio (≤ 4 decimales) → tarjeta USD (`amount`) con cálculo en vivo (`convertMxnToUsd`) y desglose de saldos; "Ajustar centavos" la vuelve editable; recalcula solo al cambiar pesos o TC (en el `onValueChange`, sin efectos). Subtítulo con `holderName`. Reglas en `buildPaymentFormSchema({ isUSD })`; MXN sin cambios.
- **Enviar por WhatsApp** (`SendBookingWhatsAppAction` + `shared/utils/booking-whatsapp.util.ts`): reservas `AWAITING_REGISTRATION`/`PENDING` con Magic Link; anticipo pendiente; todas las cuentas de `agency.bankAccounts` (numeradas si hay varias), sin tarjeta; `PENDING` = recordatorio de pago.
- **Notificaciones** (`NotificationCenter` en el `Header` global): polling 45 s + `refetchOnWindowFocus`/`refetchOnReconnect`; refetch con skeleton al abrir; botón directo "Enviar acceso por WhatsApp" en `PRE_BOOKING` accionables (campo vivo `booking`), oculto sin `canWrite`; el ítem tiene el área principal y el enlace como hermanos (nunca `<a>` dentro de `<button>`).
- **Hospedaje** (`tour-dashboard/components/lodging`, `lodging.util.ts`, `useLodging`, `lodging.schema.ts`): pestaña solo en tours de varios días (`tourHasLodgingNights`). `GET /lodging/:tourId` → `HotelEmptyState` o `LodgingBoard` (hotel activo, KPIs, `UnassignedSidebar`, `RoomGrid`/`RoomCard`); `RoomRegistrationModal` registra habitación por habitación con steppers de camas matrimoniales (0..2, 2 personas c/u) e individuales (0..4, 1 c/u; máx. 6 personas): arranca sin camas elegidas (nada se crea por omisión), muestra el nombre derivado, íconos por cama y un resumen "Habitación n: …" antes de agregar, y envía `rooms: [{ matrimonialBeds, singleBeds, quantity }]` agrupando las idénticas (`groupRoomsByBeds`). **Modelo por camas, no por tipo:** `shared/utils/lodging-beds.util.ts` es el único módulo (capacidad, límites, nombre `getRoomKindName` —"Doble · 2 individuales", "Triple · 1 matrimonial + 1 individual"…—, `describeBeds`, etiqueta de lugar `getSlotLabel`: matrimoniales primero, la cama i = lugares 2i−1 y 2i, "lado A/B", y después las individuales). El título es "{nombre} #n" (n por configuración de camas, `getRoomTitles`); `roomType` de la API es heredado y **nunca se usa para mostrar** (tablero, Rooming List, `formatBoardingRoom` del pase de lista y enlace de staff). Asignar/desasignar camas, número de cuarto inline (sin estado Consultada/Confirmada en la UI desde el 2026-11-23) son mutaciones optimistas de `useLodging` (la API decide capacidad y 409; un pasajero tiene una cama por hotel). Eliminar cama (`DELETE .../beds/:slotIndex`, baja `capacity` y recorre las siguientes; solo con `capacity > 1`) o habitación (`DELETE .../rooms/:roomId`) pasa por `DeleteBedModal`/`DeleteRoomModal` (base `DeleteLodgingDialog`; al confirmar se cierran y `LodgingBoard` revalida que la cama siga igual antes de enviar); "camas" = `room.capacity` (lugares), nunca `slots.length`; eliminar un lugar quita la **cama completa** (matrimonial = 2 lugares; `removeBedFromRoom` espeja la API, `DeleteBedModal` dice cuántos lugares y quién queda sin cama) y se oculta con una sola cama; "Asignar pareja juntos" usa una cama matrimonial con sus 2 lugares libres en cualquier habitación (`findFreeMatrimonialBed`). Un hotel sin habitaciones sigue mostrando el tablero. Todas las mutaciones de hospedaje usan `MUTATION_KEYS.lodgingChange(tourId)`: solo la última en vuelo recarga y solo con ninguna otra se restaura la foto; la mutación sigue `pending` hasta la recarga. `useLodgingActivity` da `busyRoomIds` (la `RoomCard` bloquea sus acciones, `aria-busy`, y sus camas salen del panel sin cama), `registeringRooms` (marcadores) e `isUpdating` (KPIs y estado `role=status`). Pestañas del Centro de Control: `DashboardTabsList` (`role=tablist/tab`, flechas). Badge de la pestaña = `countLodgingPendingPassengers`. Sin teléfono, check-in ni fechas por hotel (la estancia es la del tour) ni IA. Con `readOnly` (Modo Auditoría o sin `canWrite`) solo se consulta y se copia el Rooming List (`buildRoomingListText`).
- **Lista de abordaje** (`/pdf-tour/[id]`): hoja 1 croquis (`ManifestSeatMap`, `VehicleLayoutGrid size="print"`) + leyenda P1…Pn; salto de página; hoja 2 lista por asiento (`ManifestSeatTable`); luego por punto. Lógica en `boarding-sheet.util.ts`. Sin datos financieros.
- **Pase de lista de abordaje** (`features/boarding`, RB-MAN-002): `BoardingList` presentacional (contador, búsqueda, filtros Faltan/Abordados/Todos, botón grande) con dos contenedores: `TourBoardingPanel` (pestaña "Abordaje" del Centro de Control; `readOnly = isAuditMode`) y `StaffBoardingPanel` (pestaña "Pase de lista" de `/s/[token]`, arranca con los datos del servidor). Marcas optimistas con rollback; polling de 15 s; el enlace identifica pasajeros con `boardingKey`, nunca ids.
- **Menores** (regla 28 de `../CLAUDE.md`): `MinorTravelAlert` y `MinorBadge` (`components/shared/MinorTravelAlert.tsx`, texto legal único) con `hasMinors` / `isMinor` de la API; en el registro del Magic Link se calcula en vivo de los acompañantes (`hasReachedAge`). Pre-reserva: casilla obligatoria `adultDeclarationAccepted`.
- **Enlace de staff** (`/s/[token]`, `features/staff-share`, `StaffShareDialog`, `useStaffShare`): sin montos, teléfonos, correos ni contactos de emergencia (el schema los descarta). Oculto en Modo Auditoría; en Solo Lectura solo se comparte uno existente. Regla 26 de `../CLAUDE.md`.
- **Asientos por reserva y staff:** `groupSeatPassengers` (`utils/booking-group.util.ts`: titular primero, reservas con pendientes antes) → `SeatGroupCard` (conteo "N viajeros", progreso "x de N con asiento", Asignar/Mover; volver a tocar suelta). Escritorio: `SeatPassengersPanel` (también en Modo Auditoría, sin botones); celular: `VehicleAssignedView` con hoja inferior (`Sheet side="bottom"`), barra fija de quién se sienta y scroll al croquis. Staff: `StaffSeatsSection` + `getStaffSeatSummary` (`utils/staff-seats.util.ts`, "Staff asignado: X de Y" = bloqueos; el croquis ya no trae asientos de staff); "Asignar asiento a staff" activa `isPickingStaffSeat` (estado de `TourDashboardView`, excluyente con `pendingSeatPassengerId`) en croquis y selector de libres; bloquea/libera con `PATCH /seats/...` (`BLOCKED`/`AVAILABLE`); deshabilitado al cupo.
- **Indicador de reserva:** `BookingGroupMarker` (`components/booking-group`: inicial del titular + color estable por `bookingId`, `getBookingGroupTone`) es el único en Asientos, Staff y Hospedaje (`UnassignedSidebar` agrupa por reserva con "n de N sin cama" pasando `allPassengers`; camas de `RoomCard` y `AssignPassengerPopover` con "Titular"/"Grupo de X").
- **Croquis:** `VehicleLayoutGrid` dibuja cualquier `layoutMap` (no hay componentes por modelo). `SeatMapCanvas` no dibuja sin asientos cargados. Capacidad siempre de `vehicle.capacity` (no cuentes celdas). `VehicleSelectionModal`: catálogo + unidades anteriores.
- **Estado de cuenta PDF** (`features/statements/pdf`): un solo generador para cliente (`buildMagicLinkStatement`) y operador (`downloadOperatorStatement`); recibe todo por props; "Cuentas Bancarias Oficiales" con todas las cuentas (`bankAccounts`; el recuadro crece y pasa completo a otra página si no cabe); **nunca imprime la tarjeta**; solo abonos válidos; referencia capturada con cualquier método (vacía → "- Sin referencia -"); `toPdfSafeText`.
- **Libro contable de la reserva** (`ledger` del titular, `payments[].type` PAYMENT/REFUND/VOID + `voidedPaymentId`, `metrics.cashSummary`): el abono anulado se reconoce por un VOID con `voidedPaymentId` (nunca por el texto de la referencia). Fila y tarjeta: solo totales + `RetentionChargeBadge` ("Retención $X", `retainedPenaltyTotal`) y `RefundableSurplusBadge`. Drawer: 3 métricas (Total reserva con "lugares + retención", Pagado neto, Saldo pendiente/a favor), `BookingLedgerTimeline` cronológica (abonos + verde, cargos + ámbar con pasajero, devoluciones − azul, VOID y cargos anulados tachados; usuario y referencia), anular abono y anular cargo (`VoidChargeModal` → `useVoidCharge`, motivo 3–300), "+ Registrar Abono" y "Registrar Devolución" (con saldo a favor; activa o cancelada; `canVoidPayments`). `CashSummaryCard` plegable en Pasajeros (obligaciones vs. caja; columna MXN en USD).
- **Estado de cuenta del cliente** (`statement` del Magic Link en PENDING_PAYMENT —en la raíz—, PARTIAL_PAYMENT, PAID y CANCELLED; `bookingStatementOutputSchema`): `BookingStatementBreakdown` (`components/shared`) con Conceptos (lugares × precio + cargos = total) y Movimientos de caja (abonos − devoluciones = pagado neto) + saldo; cargos sin nombre. El PDF recibe lo mismo en `financials.ledger` (`StatementLedger`; sección "CONCEPTOS Y MOVIMIENTOS DE CAJA" antes de los abonos): cliente desde `statement`, operador desde `titular.ledger`. `CancelledBookingView` muestra los montos agregados (`refund`: abonado, retenido, devuelto, por devolver) cancele la agencia o el cliente. La referencia del abono se muestra en el Drawer y en "Tus abonos registrados".
- **Configuración:** pestañas `TAB_ITEMS`; Agencia (perfil en `PATCH /agencies`, sin datos bancarios; sección independiente "Cuentas bancarias" `bank-accounts/` con `useBankAccounts` y `AGENCY_BANK_ACCOUNT_KEYS`: hasta `AGENCY_BANK_ACCOUNTS_MAX`, alta/edición en `BankAccountFormDialog` —`bankAccountFormSchema`, espejo de la API; CLABE obligatoria, tarjeta opcional, separadores quitados antes de validar—, borrado con `ConfirmDialog`; toda mutación invalida también `AGENCY_KEYS`), Políticas (≤ `POLICIES_MAX_LENGTH`), Identidad visual, Seguridad, Suscripción (todo de `GET /agencies/subscription`; baja programada con `CancelSubscriptionDialog` y reactivar, solo `AGENCY_ROLE.ADMIN`; fechas de corte con `formatSubscriptionDate`).
- **Formulario de tour:** `buildTourFormSchema(originalDepartureDate, { agencyHasClabe })`; moneda y precio congelados con `hasPayments`; el folleto se sube después de guardar (si falla, no se duplica el tour); `BankAccountQuickModal` (`POST /agencies/bank-accounts`) sin salir del formulario. "Tiene cuenta para transferencias" = `agency.bankAccounts.length > 0` en todo el front (nunca campos bancarios sueltos de la agencia). Wizard de 4 pasos (`Stepper` de `components/ui/stepper.tsx`; campos por paso en `utils/tour-form-steps.util.ts`): "Siguiente" hace `trigger` solo del paso; la regla de métodos de cobro (error de raíz, que react-hook-form descarta al enviar) se revisa aparte con `hasPaymentMethodsIssue` al avanzar del Paso 3 y antes de guardar; un error al guardar lleva al paso con `findFirstStepWithError`. "Siguiente" y "Guardar" son botones con `key` distinto (nunca el mismo `<button>` cambiando de `type`) y el envío se ignora 600 ms tras llegar al último paso (clic doble). Al editar, todos los pasos completos. Un 409 `STAFF_SEATS_EXCEED_CAPACITY` al editar abre `ReleaseStaffSeatsDialog` (elegir al menos `assigned − requested` de `releasableSeatLabels`) y reenvía con `releaseStaffSeats` (`useUpdateTour` no hace toast de ese código e invalida `TOUR_SEAT_KEYS`). El Paso 4 cierra con `TourSummary` (solo lectura con `useWatch`; "Todo configurado" = `formState.isValid`; cupo = capacidad − staff, rotulado "asientos para staff", nunca "cortesía"; duración con `getTourDuration`).
- **Correo opcional** (Magic Link titular y acompañante adulto, Editar viajero, transferencia): etiqueta "Correo electrónico (opcional)"; vacío se acepta, con texto debe ser válido ("Correo electrónico inválido"); Editar viajero manda `null` al vaciarlo (adulto). Con Niño el correo sigue oculto.
- **Magic Link (verificación del titular):** `PENDING_REGISTRATION` → `PendingRegistrationView` (cliente): sin sesión, `TourSummaryCard` + `HolderVerificationCard` inline (nunca Dialog; `holderHint.maskedName`, país inicial `meta.agency.phoneCountry`, ayuda por WhatsApp solo con `meta.agency.phone`; el nombre real solo tras el 200 de `verify-holder`). Sesión y borrador en `utils/registration-storage.util.ts` (`localStorage` por **token** del Magic Link, try/catch, sesión ≤ 24 h con respaldo en memoria, borrador con `expiresAt` a 7 días, sin la casilla, recortado a `reservedSeats` y sin pisar lo bloqueado del backend, con aviso "Tu avance se guarda solo en este navegador…"; `RegistrationDataCleanup` lo borra (con la sesión) al cargar cualquier estado distinto de `PENDING_REGISTRATION`; `useSyncExternalStore`, en servidor un aviso de carga). `X-Holder-Token` en `lookup-traveler` y el registro; 401 `HOLDER_TOKEN_INVALID` o 403 `HOLDER_PHONE_MISMATCH` → se borra la sesión y vuelve la tarjeta (el borrador se conserva); éxito o 409 borran ambos. `apiClient` no manda al login los 401 de `/magic-tokens/*` y `/bookings/public/*`. Códigos en `HOLDER_ERROR_CODE`. Los demás estados nunca piden verificación.
- **Magic Link (registro paso a paso):** una persona por pantalla ("Paso X de N": Titular, Acompañante n, Revisa y confirma; en la revisión cada tarjeta lleva el nombre completo como título y badges "Titular"/"Acompañante n" + Adulto/Menor); todos los pasos montados y los inactivos con `hidden`; "Siguiente" hace `trigger` solo del paso (`mainClient` o `companions.n`) y lleva al primer error del bloque `ACTIVE_STEP_ATTRIBUTE`; `RegistrationFooter` muestra "Completar Registro" solo en la revisión (en los demás pasos, `stepLabel`); un envío inválido salta al paso del primer error. WhatsApp del titular = el verificado, bloqueado (también el país). Fecha de nacimiento con `BirthDateSelect` (Día/Mes/Año, días reales y bisiestos; nunca `<input type="date">` en el registro). Atajo grupal por acompañante: una casilla "Usar el mismo punto de abordaje y contacto de emergencia del titular" (desmarcada al restaurar un borrador con datos propios). Ergonomía: etiquetas visibles, controles ≥ 48 px y `text-base`. Solo se bloquean los campos que llegaron guardados; acompañantes indexados por `field.id`; casilla única de declaración y aviso (`PoliciesCheckbox` + `PoliciesConsentModal`); **ningún campo de salud** (regla 25); `RegistrationFooter` con "Anticipo hoy". "Completar Registro" no se deshabilita por validez: un envío inválido avisa dónde está el error (toast con Titular / Acompañante N) y lleva al primero (`FormFieldError` + `scrollToFirstFormError`; todo error del formulario usa `FormFieldError`). Teléfonos cruzados (WhatsApp ↔ emergencia): se revalida el otro solo si ya tiene valor o error (`revalidateIfFilled`, nunca `deps`, que marcaría un campo vacío al que el viajero aún no llega); la búsqueda por WhatsApp (acompañantes) solo completa lo que falta; titular menor de 18: error que bloquea (`hasReachedAge` + `MINOR_HOLDER_ERROR`, espejo de la API); nombres con `trim` antes de `min`; al cambiar Adulto/Niño se revalidan solo los campos que ya tenían error. Un 400 de validación de la API se muestra con un texto genérico (`describeRegisterError`); un 409 recarga la página.
- **Magic Link (vistas de pago y pase):** los pasajeros se listan y cuentan con `getActivePassengersTitularFirst` (`shared/utils/passenger-status.util.ts`): solo `ACTIVE` (o sin `status`), titular primero. La usan `BookingSuccessView`, `PartialPaymentView`, `PaidBookingView` y `buildMagicLinkStatement`. En "Abono parcial": la insignia del grupo sigue `bookingStatus` ("Confirmados" solo con `CONFIRMED`), el porcentaje es 100 solo sin saldo (con saldo, máximo 99), los abonos se numeran en el orden de `buildStatementPayments` (el del PDF) y sin teléfono de la agencia no se ofrece WhatsApp.
- **Guías interactivas** (driver.js): pasos en `onboarding/constants/guided-tours.ts` con `data-tour={TOUR_TARGET.X}`; sube `version` para volver a mostrarlas.

## Rutas y sesión

- `PROTECTED_PREFIXES` del proxy y las rutas con `Cache-Control: no-store` de `next.config.ts` deben coincidir. Páginas públicas (`/registro`, `/terminos`, `/privacidad`, `/contacto`, `/register`, `/p`, `/s`) fuera de esa lista.
- Encabezados de seguridad en `next.config.ts` (`X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`); probados en `src/__tests__/next-config.security.test.ts`. `allowedDevOrigins` es la IP de la red local del desarrollador.
- Sesión: `useSession()` (`GET /auth/me`). Sin guarda de roles en la UI.

## Pruebas

- Junto al código en `__tests__/`. Todo formulario tiene al menos una prueba que llena, valida y envía.
- Las pruebas compilan con el React Compiler: un mock de un hook debe incluir todo lo que el componente importa (p. ej. `useIsSavingSeat` con `useTourSeats`, `useSubscriptionAccess` con `canWrite`).
- En jsdom, `NumericInput` se prueba con `fireEvent.change` y revisando `.value`.
- Server Components async: ver el patrón de `app/s/[token]/__tests__`.
