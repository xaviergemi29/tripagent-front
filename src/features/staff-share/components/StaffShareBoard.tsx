"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { MinorTravelAlert } from "@/components/shared/MinorTravelAlert";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  BOARDING_FILTER_LABELS,
  BOARDING_FILTERS,
  getDefaultBoardingFilter,
  type BoardingFilter,
} from "@/features/boarding/utils/boarding.util";
import { TOUR_TEMPORAL_STATUS } from "@/shared/constants/domain.constants";
import { formatPickupTime } from "@/shared/utils/tour-date.util";
import type { StaffShareOutput } from "../schemas/staff-share.schema";
import {
  buildStaffShareView,
  rowMatchesFilters,
  sortStaffRows,
  STAFF_LIST_ORDER_LABELS,
  STAFF_LIST_ORDERS,
  type StaffListOrder,
  type StaffShareFilters,
  type StaffShareRow,
} from "../utils/staff-share-view.util";
import { StaffBoardingProgress } from "./StaffBoardingProgress";
import { StaffPassengerCard } from "./StaffPassengerCard";
import { StaffShareSeatMap } from "./StaffShareSeatMap";

type StaffShareTab = "list" | "map";

/** Cuánto dura el anillo del asiento al venir del pase de lista. */
const SEAT_FOCUS_MS = 4000;

interface StaffShareBoardProps {
  data: StaffShareOutput;
  /** El enlace venció o fue reemplazado (404 al actualizar): solo consulta. */
  isLinkGone: boolean;
  onToggleBoarding: (row: StaffShareRow, boarded: boolean) => void;
}

const pillClass = (active: boolean) =>
  cn(
    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
    active
      ? "border-indigo-600 bg-indigo-600 text-white"
      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
  );

/**
 * Pantalla operativa del coordinador: progreso, filtros globales (búsqueda y punto de abordaje) y
 * dos vistas de los mismos datos: "Pase de lista" (tarjetas) y "Croquis del vehículo".
 */
export function StaffShareBoard({ data, isLinkGone, onToggleBoarding }: StaffShareBoardProps) {
  const hasVehicle = data.vehicle !== null;
  const status = data.tour.temporalStatus;
  const [tab, setTab] = useState<StaffShareTab>(
    hasVehicle && status === TOUR_TEMPORAL_STATUS.UPCOMING ? "map" : "list",
  );
  const [filters, setFilters] = useState<StaffShareFilters>({ pointCode: null, query: "" });
  const [stateFilter, setStateFilter] = useState<BoardingFilter>(() =>
    getDefaultBoardingFilter(status),
  );
  const [order, setOrder] = useState<StaffListOrder>("seat");
  const [focusedSeat, setFocusedSeat] = useState<string | null>(null);
  const [selectedSeat, setSelectedSeat] = useState<string | null>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Lleva el asiento resaltado al centro de la pantalla cuando el croquis ya está dibujado.
  useEffect(() => {
    if (tab !== "map" || !focusedSeat) return;
    document
      .querySelector(`[data-seat-label="${CSS.escape(focusedSeat)}"]`)
      ?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, [tab, focusedSeat]);
  useEffect(() => () => clearTimeout(focusTimer.current), []);

  const view = buildStaffShareView(data);
  const total = view.rows.length;
  const boarded = view.rows.filter((row) => row.passenger.boardedAt !== null).length;
  const isFiltering = filters.pointCode !== null || filters.query.trim() !== "";
  const filteredRows = view.rows.filter((row) => rowMatchesFilters(row, filters));
  const missingCount = filteredRows.filter((row) => row.passenger.boardedAt === null).length;
  const boardedCount = filteredRows.length - missingCount;
  const listRows = sortStaffRows(
    filteredRows.filter((row) =>
      stateFilter === "all"
        ? true
        : stateFilter === "missing"
          ? row.passenger.boardedAt === null
          : row.passenger.boardedAt !== null,
    ),
    order,
  );
  const highlightedLabels = isFiltering
    ? new Set(
        filteredRows.flatMap((row) => (row.passenger.seatLabel ? [row.passenger.seatLabel] : [])),
      )
    : null;
  const withHotel =
    new Set(view.rows.flatMap((row) => row.passenger.rooms.map((room) => room.hotelName))).size > 1;
  const canMark = data.canMarkBoarding && !isLinkGone;
  const selectedRow = selectedSeat ? (view.seatsByLabel.get(selectedSeat)?.row ?? null) : null;

  const showSeatOnMap = (seatLabel: string) => {
    setTab("map");
    setFocusedSeat(seatLabel);
    clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(() => setFocusedSeat(null), SEAT_FOCUS_MS);
  };

  const cardProps = {
    agencyName: data.agency.name,
    tourTitle: data.tour.title,
    withHotel,
    onToggleBoarding: canMark ? onToggleBoarding : undefined,
  };

  const readOnlyMessage = isLinkGone
    ? "Este enlace ya venció o fue reemplazado por uno nuevo. Pide el enlace actualizado a la agencia para seguir pasando lista."
    : data.canMarkBoarding
      ? null
      : status === TOUR_TEMPORAL_STATUS.FINISHED || status === TOUR_TEMPORAL_STATUS.CANCELLED
        ? "El viaje ya terminó: la lista es de solo consulta."
        : "La agencia pausó los cambios: puedes consultar la lista, pero no marcar el abordaje.";

  const tabClass = (active: boolean) =>
    cn(
      "flex-1 rounded-lg py-2.5 text-sm font-semibold transition-colors",
      active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700",
    );

  return (
    <div className="space-y-4">
      {data.hasMinors && <MinorTravelAlert />}

      {readOnlyMessage && (
        <p
          role={isLinkGone ? "alert" : "note"}
          className={cn(
            "rounded-xl border px-3 py-2 text-sm",
            isLinkGone
              ? "border-amber-200 bg-amber-50 text-amber-800"
              : "border-slate-200 bg-slate-50 text-slate-600",
          )}
        >
          {readOnlyMessage}
        </p>
      )}

      <StaffBoardingProgress boarded={boarded} total={total} />

      <div className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Buscar por pasajero, titular o asiento"
            placeholder="Buscar pasajero, titular o asiento"
            value={filters.query}
            onChange={(event) => setFilters({ ...filters, query: event.target.value })}
            className="h-11 rounded-xl bg-white px-9 text-base"
          />
          {filters.query && (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={() => setFilters({ ...filters, query: "" })}
              className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>

        {data.boardingPoints.length > 0 && (
          <div
            role="group"
            aria-label="Filtrar por punto de abordaje"
            className="flex gap-2 overflow-x-auto pb-1"
          >
            <button
              type="button"
              aria-pressed={filters.pointCode === null}
              className={pillClass(filters.pointCode === null)}
              onClick={() => setFilters({ ...filters, pointCode: null })}
            >
              Todos
            </button>
            {data.boardingPoints.map((point) => (
              <button
                key={point.code}
                type="button"
                aria-pressed={filters.pointCode === point.code}
                className={pillClass(filters.pointCode === point.code)}
                onClick={() => setFilters({ ...filters, pointCode: point.code })}
              >
                {point.code} · {point.location}
                {point.time ? ` (${formatPickupTime(point.time)})` : ""}
              </button>
            ))}
          </div>
        )}
      </div>

      <div role="tablist" aria-label="Vista" className="flex gap-1 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          role="tab"
          id="staff-tab-list"
          aria-selected={tab === "list"}
          aria-controls="staff-panel-list"
          className={tabClass(tab === "list")}
          onClick={() => setTab("list")}
        >
          Pase de lista
        </button>
        {hasVehicle && (
          <button
            type="button"
            role="tab"
            id="staff-tab-map"
            aria-selected={tab === "map"}
            aria-controls="staff-panel-map"
            className={tabClass(tab === "map")}
            onClick={() => setTab("map")}
          >
            Croquis del vehículo
          </button>
        )}
      </div>

      {tab === "map" && data.vehicle ? (
        <div role="tabpanel" id="staff-panel-map" aria-labelledby="staff-tab-map">
          <StaffShareSeatMap
            layoutMap={data.vehicle.layoutMap}
            seatsByLabel={view.seatsByLabel}
            highlightedLabels={highlightedLabels}
            focusedLabel={focusedSeat}
            onSelectSeat={setSelectedSeat}
          />
        </div>
      ) : (
        <div
          role="tabpanel"
          id="staff-panel-list"
          aria-labelledby="staff-tab-list"
          className="space-y-3"
        >
          {!hasVehicle && (
            <p
              role="note"
              className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
            >
              Este viaje aún no tiene vehículo asignado: por ahora solo está disponible la lista.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Filtrar por abordaje" className="flex gap-2">
              {BOARDING_FILTERS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={stateFilter === option}
                  className={pillClass(stateFilter === option)}
                  onClick={() => setStateFilter(option)}
                >
                  {BOARDING_FILTER_LABELS[option]} (
                  {option === "missing"
                    ? missingCount
                    : option === "boarded"
                      ? boardedCount
                      : filteredRows.length}
                  )
                </button>
              ))}
            </div>
            <div role="group" aria-label="Ordenar lista" className="ml-auto flex gap-1">
              {STAFF_LIST_ORDERS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={order === option}
                  className={cn(
                    "rounded-lg px-2.5 py-1.5 text-xs font-semibold",
                    order === option ? "bg-slate-200 text-slate-900" : "text-slate-500",
                  )}
                  onClick={() => setOrder(option)}
                >
                  {STAFF_LIST_ORDER_LABELS[option]}
                </button>
              ))}
            </div>
          </div>

          {listRows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
              {total === 0
                ? "Este viaje aún no tiene pasajeros registrados."
                : stateFilter === "missing" && !isFiltering && boarded === total
                  ? "¡Ya abordaron todos!"
                  : "Ningún pasajero coincide con los filtros."}
            </p>
          ) : (
            <ul className="space-y-2">
              {listRows.map((row) => (
                <StaffPassengerCard
                  key={row.passenger.boardingKey}
                  row={row}
                  {...cardProps}
                  onShowSeat={hasVehicle ? showSeatOnMap : undefined}
                />
              ))}
            </ul>
          )}
        </div>
      )}

      <Sheet open={selectedRow !== null} onOpenChange={(open) => !open && setSelectedSeat(null)}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-3xl">
          <SheetHeader>
            <SheetTitle>Asiento {selectedSeat}</SheetTitle>
            <SheetDescription>Datos del pasajero y acciones directas.</SheetDescription>
          </SheetHeader>
          {selectedRow && (
            <ul className="px-4 pb-6">
              <StaffPassengerCard row={selectedRow} {...cardProps} className="border-0 p-0" />
            </ul>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
