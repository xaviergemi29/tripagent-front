import { z } from "zod";

/**
 * Espejo de `shared/utils/vehicle-layout.util.ts` de la API (croquis de vehículo).
 * Celdas: null (vacío o cubierto por un WC), "AISLE" (pasillo), texto (asiento de pasajero,
 * formato anterior), { type: "SEAT", label, kind } (`kind` siempre "PASSENGER": el staff no tiene
 * asiento fijo, la agencia bloquea los suyos en cada tour), { type: "DRIVER" } (operador) y
 * { type: "WC", rowSpan?, colSpan? }.
 */
export const SEAT_KINDS = ["PASSENGER"] as const;

export const layoutCellSchema = z.union([
  z.null(),
  z.string(),
  z.object({
    type: z.literal("SEAT"),
    label: z.string(),
    kind: z.enum(SEAT_KINDS).default("PASSENGER"),
  }),
  z.object({ type: z.literal("DRIVER") }),
  z.object({
    type: z.literal("WC"),
    rowSpan: z.number().int().optional(),
    colSpan: z.number().int().optional(),
  }),
]);

export const layoutMapSchema = z.array(z.array(layoutCellSchema));

/** Capacidad calculada por la API: asientos del croquis; el operador y el WC nunca cuentan. */
export const vehicleCapacityOutputSchema = z.object({
  total: z.number(),
  passenger: z.number(),
});

/** Plantilla del catálogo global (`GET /vehicle-templates`). */
export const vehicleTemplateOutputSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
  description: z.string(),
  layoutMap: layoutMapSchema,
  capacity: vehicleCapacityOutputSchema,
});

export type SeatKind = (typeof SEAT_KINDS)[number];
export type LayoutCell = z.input<typeof layoutCellSchema> | undefined;
export type LayoutMap = LayoutCell[][];
export type VehicleCapacityOutput = z.infer<typeof vehicleCapacityOutputSchema>;
export type VehicleTemplateOutput = z.infer<typeof vehicleTemplateOutputSchema>;
