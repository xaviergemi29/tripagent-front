import { describe, expect, it } from "vitest";
import {
  buildBedDeletionTarget,
  buildHotelDeletionTarget,
  buildRoomDeletionTarget,
  getLodgingTabBadgeCount,
  getHotelAssignedIds,
  getHotelStaffAssigned,
  getHotelStaffPending,
  getRoomBeds,
  removeHotelFromLodging,
  buildRoomingListText,
  removeBedFromRoom,
  removeRoomFromLodging,
  getRoomDescription,
  getRoomDisplayName,
  buildStayLabel,
  countLodgingPendingPassengers,
  filterRooms,
  findFreeMatrimonialBed,
  getFreeBeds,
  getRoomTitles,
  getUnassignedPassengers,
  groupUnassignedPassengers,
} from "../lodging.util";
import {
  makeHotel,
  makeLodging,
  makePassenger,
  makeRoom,
  PASSENGERS,
  ROOMS,
} from "./lodging.fixtures";

describe("hospedaje: pendientes de la insignia", () => {
  it("sin hoteles usa los pasajeros activos del dashboard", () => {
    expect(countLodgingPendingPassengers(undefined, 7)).toBe(7);
    expect(countLodgingPendingPassengers({ hotels: [], passengers: PASSENGERS }, 7)).toBe(7);
  });

  it("con hoteles cuenta a quien no tiene cama en al menos uno", () => {
    const withBed = makeLodging([
      makeRoom("r1", { slots: [{ slotIndex: 1, bookingPassengerId: "p1", isStaff: false }] }),
    ]);
    expect(countLodgingPendingPassengers(withBed, 99)).toBe(2);

    const twoHotels = {
      passengers: PASSENGERS,
      hotels: [
        makeHotel([
          makeRoom("a", {
            capacity: 4,
            slots: [1, 2, 3].map((i) => ({
              slotIndex: i,
              bookingPassengerId: `p${i}`,
              isStaff: false,
            })),
          }),
        ]),
        makeHotel(
          [makeRoom("b", { slots: [{ slotIndex: 1, bookingPassengerId: "p1", isStaff: false }] })],
          {
            id: "h2",
          },
        ),
      ],
    };
    // p2 y p3 no tienen cama en el segundo hotel.
    expect(countLodgingPendingPassengers(twoHotels, 0)).toBe(2);
  });
});

describe("hospedaje: títulos y camas", () => {
  it("numera por posición entre las habitaciones con las mismas camas", () => {
    const titles = getRoomTitles([
      makeRoom("x", { singleBeds: 2, position: 3 }),
      makeRoom("y", { matrimonialBeds: 1, position: 1 }),
      makeRoom("z", { singleBeds: 2, position: 2 }),
      makeRoom("w", { matrimonialBeds: 1, singleBeds: 1, position: 4 }),
    ]);
    expect(titles).toEqual({
      y: "Matrimonial #1",
      z: "Doble · 2 individuales #1",
      x: "Doble · 2 individuales #2",
      w: "Triple · 1 matrimonial + 1 individual #1",
    });
  });

  it("2 individuales nunca se muestran como matrimonial", () => {
    const room = makeRoom("a", { singleBeds: 2 });
    expect(getRoomTitles([room])).toEqual({ a: "Doble · 2 individuales #1" });
    expect(getRoomDescription(room)).toBe("2 camas individuales · 2 personas");
  });

  it("lista las camas libres con su etiqueta por disposición", () => {
    const rooms = [
      makeRoom("r2", {
        matrimonialBeds: 1,
        singleBeds: 1,
        slots: [{ slotIndex: 1, bookingPassengerId: "p1", isStaff: false }],
      }),
    ];
    expect(getFreeBeds(rooms)).toEqual([
      {
        roomId: "r2",
        slotIndex: 2,
        label: "Triple · 1 matrimonial + 1 individual #1 · Cama matrimonial 1 · lado B",
      },
      {
        roomId: "r2",
        slotIndex: 3,
        label: "Triple · 1 matrimonial + 1 individual #1 · Cama individual 1",
      },
    ]);
  });

  it("busca una cama matrimonial con sus 2 lugares libres en cualquier habitación", () => {
    expect(findFreeMatrimonialBed(ROOMS)).toEqual({ roomId: "r1", slotIndexes: [1, 2] });
    const occupied = [
      makeRoom("r1", { slots: [{ slotIndex: 1, bookingPassengerId: "p1", isStaff: false }] }),
    ];
    expect(findFreeMatrimonialBed(occupied)).toBeUndefined();
    expect(findFreeMatrimonialBed([makeRoom("s", { singleBeds: 2 })])).toBeUndefined();
    // La segunda cama matrimonial de una habitación con la primera ocupada.
    const twoBeds = [
      makeRoom("d", {
        matrimonialBeds: 2,
        singleBeds: 1,
        slots: [{ slotIndex: 2, bookingPassengerId: "p1", isStaff: false }],
      }),
    ];
    expect(findFreeMatrimonialBed(twoBeds)).toEqual({ roomId: "d", slotIndexes: [3, 4] });
  });

  it("filtra habitaciones por camas", () => {
    const occupied = [
      makeRoom("r1", { slots: [{ slotIndex: 1, bookingPassengerId: "p1", isStaff: false }] }),
    ];
    expect(filterRooms(ROOMS, "ALL")).toHaveLength(3);
    expect(filterRooms(ROOMS, "WITH_MATRIMONIAL")).toHaveLength(1);
    expect(filterRooms(ROOMS, "ONLY_SINGLES")).toHaveLength(2);
    expect(filterRooms(occupied, "FREE_BEDS")).toHaveLength(1);
  });
});

describe("hospedaje: pasajeros sin cama", () => {
  it("excluye a quien ya tiene cama en el hotel", () => {
    const hotel = makeHotel([
      makeRoom("r1", { slots: [{ slotIndex: 1, bookingPassengerId: "p3", isStaff: false }] }),
    ]);
    expect(getUnassignedPassengers(hotel, PASSENGERS).map((p) => p.bookingPassengerId)).toEqual([
      "p1",
      "p2",
    ]);
  });

  it("agrupa por reserva (2 o más pasajeros en el tour), titular primero y con su total", () => {
    const { groups, individuals } = groupUnassignedPassengers(PASSENGERS);
    expect(groups).toHaveLength(1);
    expect(groups[0].groupLabel).toBe("Familia Pérez");
    expect(groups[0].total).toBe(2);
    expect(individuals.map((p) => p.fullName)).toEqual(["Marta Ruiz"]);

    // Si uno del grupo ya tiene cama, el otro sigue en su grupo ("1 de 2 sin cama").
    const afterOne = groupUnassignedPassengers(
      PASSENGERS.filter((p) => p.bookingPassengerId !== "p2"),
      PASSENGERS,
    );
    expect(afterOne.groups).toHaveLength(1);
    expect(afterOne.groups[0].passengers).toHaveLength(1);
    expect(afterOne.groups[0].total).toBe(2);
    expect(afterOne.individuals.map((p) => p.fullName)).toEqual(["Marta Ruiz"]);
  });

  it("dentro del grupo el titular va primero", () => {
    const family = [
      makePassenger("c1", "Hijo Pérez", { bookingId: "bx", groupLabel: "Ana Pérez" }),
      makePassenger("t1", "Ana Pérez", {
        bookingId: "bx",
        groupLabel: "Ana Pérez",
        isTitular: true,
      }),
    ];
    const { groups } = groupUnassignedPassengers(family);
    expect(groups[0].passengers.map((p) => p.fullName)).toEqual(["Ana Pérez", "Hijo Pérez"]);
  });
});

describe("hospedaje: fechas y texto del rooming list", () => {
  it("arma la estancia con las fechas del tour y las noches", () => {
    expect(buildStayLabel("2026-11-14T06:00:00.000Z", "2026-11-16")).toMatch(/\(2 noches\)$/);
    expect(buildStayLabel("2026-11-14T06:00:00.000Z", "2026-11-15")).toMatch(/\(1 noche\)$/);
    expect(buildStayLabel("2026-11-14T06:00:00.000Z", null)).not.toMatch(/noche/);
  });

  it("genera el texto con número de cuarto o título, estado y pasajeros", () => {
    const hotel = makeHotel([
      makeRoom("r1", {
        position: 1,
        slots: [
          { slotIndex: 1, bookingPassengerId: "p1", isStaff: false },
          { slotIndex: 2, bookingPassengerId: "p2", isStaff: false },
        ],
      }),
      makeRoom("r2", { singleBeds: 2, position: 2, roomNumber: "102" }),
    ]);
    const text = buildRoomingListText({
      tourTitle: "Huasteca Potosina",
      hotel,
      stayLabel: "14 nov – 16 nov (2 noches)",
      passengers: PASSENGERS,
    });
    expect(text.split("\n")).toEqual([
      "ROOMING LIST - HUASTECA POTOSINA",
      "Hotel: Hotel Sierra (14 nov – 16 nov (2 noches))",
      "----------------------------------------",
      "• Matrimonial #1 (1 cama matrimonial · 2 personas):",
      "  - Ana Pérez, Luis Pérez",
      "• Hab. 102 (2 camas individuales · 2 personas):",
      "  - Sin asignar",
    ]);
  });
});

describe("hospedaje: eliminar camas y habitaciones", () => {
  it("nombre con número de cuarto", () => {
    expect(getRoomDisplayName("Doble · 2 individuales #1", "102")).toBe(
      "Doble · 2 individuales #1 · Hab. 102",
    );
    expect(getRoomDisplayName("Doble · 2 individuales #1", null)).toBe("Doble · 2 individuales #1");
  });

  it("eliminar una cama individual baja un lugar y recorre las siguientes", () => {
    const room = makeRoom("r1", {
      singleBeds: 3,
      slots: [
        { slotIndex: 1, bookingPassengerId: "p1", isStaff: false },
        { slotIndex: 2, bookingPassengerId: "p2", isStaff: false },
        { slotIndex: 3, bookingPassengerId: "p3", isStaff: false },
      ],
    });
    const next = removeBedFromRoom(room, 2);
    expect(next.capacity).toBe(2);
    expect(next.singleBeds).toBe(2);
    expect(next.slots).toEqual([
      { slotIndex: 1, bookingPassengerId: "p1", isStaff: false },
      { slotIndex: 2, bookingPassengerId: "p3", isStaff: false },
    ]);
    expect(getRoomTitles([next])).toEqual({ r1: "Doble · 2 individuales #1" });
  });

  it("eliminar un lugar de una matrimonial quita la cama completa (2 lugares)", () => {
    const room = makeRoom("r1", {
      matrimonialBeds: 1,
      singleBeds: 1,
      slots: [
        { slotIndex: 1, bookingPassengerId: "p1", isStaff: false },
        { slotIndex: 2, bookingPassengerId: "p2", isStaff: false },
        { slotIndex: 3, bookingPassengerId: "p3", isStaff: false },
      ],
    });
    const next = removeBedFromRoom(room, 2);
    expect(next.capacity).toBe(1);
    expect(next.matrimonialBeds).toBe(0);
    expect(next.singleBeds).toBe(1);
    expect(next.slots).toEqual([{ slotIndex: 1, bookingPassengerId: "p3", isStaff: false }]);
    expect(getRoomTitles([next])).toEqual({ r1: "Individual #1" });
  });

  it("objetivos de eliminación: matrimonial con 2 ocupantes, individual libre y habitación", () => {
    const room = makeRoom("r1", {
      matrimonialBeds: 1,
      singleBeds: 1,
      roomNumber: "102",
      slots: [
        { slotIndex: 1, bookingPassengerId: "p1", isStaff: false },
        { slotIndex: 2, bookingPassengerId: "p2", isStaff: false },
      ],
    });
    expect(buildBedDeletionTarget(room, "Triple #1", 2, PASSENGERS)).toEqual({
      roomId: "r1",
      roomName: "Triple #1 · Hab. 102",
      slotIndex: 2,
      bedName: "cama matrimonial 1",
      slotsCount: 2,
      staffCount: 0,
      assignedPassengers: [
        { id: "p1", fullName: "Ana Pérez" },
        { id: "p2", fullName: "Luis Pérez" },
      ],
    });
    const single = buildBedDeletionTarget(room, "Triple #1", 3, PASSENGERS);
    expect(single).toMatchObject({
      bedName: "cama individual 1",
      slotsCount: 1,
      assignedPassengers: [],
    });
    expect(buildRoomDeletionTarget(room, "Triple #1")).toEqual({
      roomId: "r1",
      roomName: "Triple #1 · Hab. 102",
      totalBeds: 3,
      assignedPassengersCount: 2,
      assignedStaffCount: 0,
    });
  });

  it("removeRoomFromLodging conserva el hotel aunque quede sin habitaciones", () => {
    const next = removeRoomFromLodging(makeLodging([makeRoom("r1")]), "r1");
    expect(next.hotels).toHaveLength(1);
    expect(next.hotels[0].rooms).toEqual([]);
    expect(next.totalRooms).toBe(0);
    expect(next.totalCapacity).toBe(0);
  });
});

describe("hospedaje: insignia de la pestaña y eliminar hotel", () => {
  it("la insignia se oculta (0) sin hoteles o sin datos y cuenta pendientes con hotel", () => {
    expect(getLodgingTabBadgeCount(undefined, 7)).toBe(0);
    expect(getLodgingTabBadgeCount({ hotels: [], passengers: PASSENGERS }, 7)).toBe(0);
    expect(getLodgingTabBadgeCount(makeLodging([makeRoom("r1")]), 99)).toBe(3);
  });

  it("buildHotelDeletionTarget cuenta habitaciones y pasajeros con cama", () => {
    const hotel = makeHotel([
      makeRoom("r1", { slots: [{ slotIndex: 1, bookingPassengerId: "p1", isStaff: false }] }),
      makeRoom("r2", { singleBeds: 2 }),
    ]);
    expect(buildHotelDeletionTarget(hotel)).toEqual({
      hotelId: "h1",
      hotelName: "Hotel Sierra",
      totalRooms: 2,
      assignedPassengersCount: 1,
      assignedStaffCount: 0,
    });
  });

  it("removeHotelFromLodging quita el hotel y recalcula totales", () => {
    const lodging = {
      ...makeLodging([makeRoom("r1")]),
      hotels: [makeHotel([makeRoom("r1")]), makeHotel([makeRoom("r2")], { id: "h2" })],
    };
    const result = removeHotelFromLodging(lodging, "h1");
    expect(result.hotels.map((hotel) => hotel.id)).toEqual(["h2"]);
    expect(result.totalRooms).toBe(1);
    expect(result.totalCapacity).toBe(2);
  });

  it("el Rooming List incluye estancia y horarios solo si existen", () => {
    const base = {
      tourTitle: "Huasteca",
      stayLabel: "",
      passengers: PASSENGERS,
    };
    const plain = buildRoomingListText({ ...base, hotel: makeHotel([]) });
    expect(plain).not.toMatch(/Estancia:|Horarios:/);
    const withNotes = buildRoomingListText({
      ...base,
      hotel: makeHotel([], {
        stayNotes: "Noche del 14 al 15 nov",
        checkInNotes: "Check-in 15:00 · Check-out 12:00",
      }),
    });
    expect(withNotes.split("\n").slice(0, 4)).toEqual([
      "ROOMING LIST - HUASTECA",
      "Hotel: Hotel Sierra",
      "Estancia: Noche del 14 al 15 nov",
      "Horarios: Check-in 15:00 · Check-out 12:00",
    ]);
  });
});

describe("hospedaje: staff anónimo", () => {
  const staff = (slotIndex: number) => ({ slotIndex, bookingPassengerId: null, isStaff: true });

  it("el Rooming List rotula 'Staff' en las camas de staff", () => {
    const hotel = makeHotel([
      makeRoom("r1", {
        slots: [{ slotIndex: 1, bookingPassengerId: "p1", isStaff: false }, staff(2)],
      }),
      makeRoom("r2", { singleBeds: 2, position: 2, slots: [staff(1)] }),
    ]);
    const text = buildRoomingListText({
      tourTitle: "Huasteca",
      hotel,
      stayLabel: "",
      passengers: PASSENGERS,
    });
    expect(text).toContain("  - Ana Pérez, Staff");
    expect(text).toContain("  - Staff");
    expect(text).not.toContain("Sin asignar\n  - Staff");
  });

  it("la insignia solo cuenta pasajeros sin cama (el staff no entra)", () => {
    const lodging = makeLodging(
      [makeRoom("r1", { singleBeds: 3, slots: [staff(1), staff(2)] })],
      PASSENGERS,
      2,
    );
    expect(getLodgingTabBadgeCount(lodging, 99)).toBe(3);
    const hotel = lodging.hotels[0];
    expect(getHotelAssignedIds(hotel).size).toBe(0);
    expect(getHotelStaffAssigned(hotel)).toBe(2);
    expect(getHotelStaffPending(hotel, 3)).toBe(1);
    expect(getHotelStaffPending(hotel, 1)).toBe(0);
  });

  it("las camas de staff no están libres y no se ofrecen para asignar", () => {
    const room = makeRoom("r1", { singleBeds: 2, slots: [staff(1)] });
    expect(getRoomBeds(room)[0]).toMatchObject({ isStaff: true, isOccupied: true });
    expect(getFreeBeds([room]).map((bed) => bed.slotIndex)).toEqual([2]);
  });

  it("eliminar cama, habitación y hotel cuenta el staff aparte de los pasajeros", () => {
    const room = makeRoom("r1", {
      matrimonialBeds: 1,
      slots: [{ slotIndex: 1, bookingPassengerId: "p1", isStaff: false }, staff(2)],
    });
    expect(buildBedDeletionTarget(room, "M #1", 1, PASSENGERS)).toMatchObject({
      staffCount: 1,
      assignedPassengers: [{ id: "p1", fullName: "Ana Pérez" }],
    });
    expect(buildRoomDeletionTarget(room, "M #1")).toMatchObject({
      assignedPassengersCount: 1,
      assignedStaffCount: 1,
    });
    expect(buildHotelDeletionTarget(makeHotel([room]))).toMatchObject({
      assignedPassengersCount: 1,
      assignedStaffCount: 1,
    });
  });

  it("al eliminar una cama, los lugares siguientes conservan isStaff y bookingPassengerId", () => {
    const room = makeRoom("r1", {
      singleBeds: 3,
      slots: [
        { slotIndex: 1, bookingPassengerId: "p1", isStaff: false },
        staff(2),
        { slotIndex: 3, bookingPassengerId: "p2", isStaff: false },
      ],
    });
    expect(removeBedFromRoom(room, 1).slots).toEqual([
      staff(1),
      { slotIndex: 2, bookingPassengerId: "p2", isStaff: false },
    ]);
  });
});
