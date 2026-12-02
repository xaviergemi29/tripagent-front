import { staffShareOutputSchema, type StaffShareOutput } from "../schemas/staff-share.schema";

/** Sprinter reducida: chofer y asientos "1"…"4" y "10" (el "1" y el "4" bloqueados para staff). */
export const LAYOUT = [
  [{ type: "DRIVER" }, "AISLE", { type: "SEAT", label: "1", kind: "PASSENGER" }],
  [
    { type: "SEAT", label: "2", kind: "PASSENGER" },
    "AISLE",
    { type: "SEAT", label: "3", kind: "PASSENGER" },
  ],
  [
    { type: "SEAT", label: "4", kind: "PASSENGER" },
    "AISLE",
    { type: "SEAT", label: "10", kind: "PASSENGER" },
  ],
];

export const buildPayload = (overrides: Record<string, unknown> = {}) => ({
  tour: {
    title: "Zacatlán de las manzanas",
    departureDate: "2026-12-14",
    returnDate: "2026-12-15",
    temporalStatus: "PRÓXIMO",
  },
  agency: { name: "Viajes Xalapa", logoPath: null },
  expiresAt: "2026-12-16T05:59:00.000Z",
  vehicle: {
    name: "Sprinter 20",
    layoutMap: LAYOUT,
    capacity: { total: 5, passenger: 5 },
  },
  blockedSeats: ["1", "4"],
  boardingPoints: [
    { code: "P1", location: "Terminal CAXA", time: "06:00" },
    { code: "P2", location: "Plaza Cristal", time: "06:30" },
  ],
  canMarkBoarding: true,
  passengers: [
    {
      boardingKey: "key-luis",
      seatLabel: "10",
      fullName: "Luis Pérez Soto",
      holderName: "Ana Torres Ruiz",
      passengerType: "CHILD",
      isTitular: false,
      boardingPointCode: "P2",
      seatRightStatus: "PENDING_DEPOSIT",
      boardedAt: null,
      phone: null,
      holderPhone: "+522281110000",
      groupKey: "grupo-ana",
      currency: "MXN",
      bookingBalance: 1500,
      // Campos que la API no debe mandar: el schema los descarta.
      whatsappPhone: "+522281234567",
      amountPaid: 4321,
    },
    {
      boardingKey: "key-ana",
      seatLabel: "2",
      fullName: "Ana Torres Ruiz",
      holderName: "Ana Torres Ruiz",
      passengerType: "ADULT",
      isTitular: true,
      boardingPointCode: "P1",
      seatRightStatus: "CONFIRMED",
      boardedAt: null,
      phone: "+522281110000",
      holderPhone: "+522281110000",
      groupKey: "grupo-ana",
      currency: "MXN",
      bookingBalance: 500,
    },
    {
      boardingKey: "key-marta",
      seatLabel: null,
      fullName: "Marta Gómez",
      holderName: "Marta Gómez",
      passengerType: "ADULT",
      isTitular: true,
      boardingPointCode: "P1",
      seatRightStatus: "PENDING_DEPOSIT",
      boardedAt: null,
      phone: "+522289990000",
      holderPhone: "+522289990000",
      groupKey: "grupo-marta",
      currency: "MXN",
      bookingBalance: 800,
    },
  ],
  ...overrides,
});

/** Lo que el servidor entrega sin `X-Staff-Token`: solo la puerta del PIN. */
export const buildGate = () => {
  const { tour, agency, expiresAt } = buildPayload();
  return { requiresPin: true as const, tour, agency, expiresAt };
};

export const parsedPayload = (overrides: Record<string, unknown> = {}): StaffShareOutput =>
  staffShareOutputSchema.parse(buildPayload(overrides));
