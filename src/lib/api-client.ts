import axios, { AxiosError } from "axios";
import { API_BASE_URL, API_TIMEOUT_MS } from "./api-config";
import { parseApiIssues, type ApiIssue } from "./api-issue";

// Estructura de payload de error devuelta por Fastify / Zod / Custom Handlers
export interface FastifyErrorPayload {
  statusCode?: number;
  code?: string;
  error?: string;
  message?: string;
  issues?: unknown[];
  /** 409 `CAPACITY_EXCEEDED`: lugares que sí quedan en el tour. */
  availableSeats?: number;
  /** 409 `STAFF_SEATS_EXCEED_CAPACITY` (`PATCH /tours/:id`). */
  assignedStaffSeats?: number;
  requestedStaffCapacity?: number;
  releasableSeatLabels?: string[];
  /** 409 `VEHICLE_CAPACITY_INSUFFICIENT` / `MAX_CAPACITY_EXCEEDS_VEHICLE`. */
  passengerSeats?: number;
  occupiedSeats?: number;
  staffCapacity?: number;
  requiredSeats?: number;
  requestedMaxCapacity?: number;
  /** 409 `SEAT_ALREADY_OCCUPIED`: quién tiene el asiento. */
  occupantName?: string;
}

// Interfaz pública normalizada para captura de errores en React Query / Handlers
export interface ApiError {
  status: number;
  message: string;
  code?: string;
  /** Errores por campo de un 400 de validación (solo los bien formados). */
  issues?: ApiIssue[];
  /** 409 `CAPACITY_EXCEEDED`: lugares que sí quedan en el tour. */
  availableSeats?: number;
  /** 409 `STAFF_SEATS_EXCEED_CAPACITY`: asientos de staff asignados (croquis + bloqueos). */
  assignedStaffSeats?: number;
  /** 409 `STAFF_SEATS_EXCEED_CAPACITY`: cupo de staff que se intentó guardar. */
  requestedStaffCapacity?: number;
  /** 409 `STAFF_SEATS_EXCEED_CAPACITY`: bloqueos de staff que se pueden liberar (no los del croquis). */
  releasableSeatLabels?: string[];
  /** 409 `VEHICLE_CAPACITY_INSUFFICIENT` / `MAX_CAPACITY_EXCEEDS_VEHICLE`: asientos de pasajero de la unidad. */
  passengerSeats?: number;
  /** 409 `VEHICLE_CAPACITY_INSUFFICIENT`: lugares ocupados del tour. */
  occupiedSeats?: number;
  /** 409 `VEHICLE_CAPACITY_INSUFFICIENT`: lugares de staff del tour. */
  staffCapacity?: number;
  /** 409 `VEHICLE_CAPACITY_INSUFFICIENT`: asientos que necesita el tour (`staff + max(ocupados, 1)`). */
  requiredSeats?: number;
  /** 409 `MAX_CAPACITY_EXCEEDS_VEHICLE`: capacidad total que se intentó guardar. */
  requestedMaxCapacity?: number;
  /** 409 `SEAT_ALREADY_OCCUPIED`: nombre de quien ya tiene el asiento. */
  occupantName?: string;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT_MS,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.response.use(
  (response) => response.data?.data ?? response.data,
  (error: AxiosError<FastifyErrorPayload>) => {
    // 1. Manejo global de sesión expirada (401)
    if (error.response?.status === 401) {
      const requestUrl = error.config?.url || "";

      // Las rutas públicas del Magic Link responden 401 por la verificación del titular
      // (`HOLDER_MISMATCH`, `HOLDER_TOKEN_INVALID`): el viajero no tiene sesión de panel que expire.
      const isPublicMagicLinkRoute =
        requestUrl.includes("/magic-tokens/") || requestUrl.includes("/bookings/public/");

      if (!requestUrl.includes("/auth/login") && !isPublicMagicLinkRoute) {
        if (typeof window !== "undefined") {
          window.location.replace("/login?expired=true");
        }
      }
    }

    // 2. Extraer el payload del servidor si está disponible
    const responseData = error.response?.data;

    // Priorizamos .message sobre .error para evitar el texto genérico "Bad Request"
    let rawMessage =
      responseData?.message ||
      responseData?.error ||
      error.message ||
      "Error de conexión con el servidor";

    // 3. Limpieza de prefijos de validación de Fastify (Ej: "params/id El ID..." -> "El ID...")
    if (typeof rawMessage === "string" && rawMessage.includes(" ")) {
      const parts = rawMessage.split(" ");
      if (parts[0].includes("/")) {
        rawMessage = parts.slice(1).join(" ");
      }
    }

    // 4. Mapeo del objeto estandarizado ApiError
    const customError: ApiError = {
      status: error.response?.status || 500,
      message: rawMessage,
      code: responseData?.code,
      issues: parseApiIssues(responseData?.issues),
      availableSeats: responseData?.availableSeats,
      // Campos extra de un 409 `STAFF_SEATS_EXCEED_CAPACITY`; solo se copian si son del tipo esperado.
      ...(typeof responseData?.assignedStaffSeats === "number" && {
        assignedStaffSeats: responseData.assignedStaffSeats,
      }),
      ...(typeof responseData?.requestedStaffCapacity === "number" && {
        requestedStaffCapacity: responseData.requestedStaffCapacity,
      }),
      // Campos extra de los 409 del candado de capacidad tour ↔ vehículo.
      ...(typeof responseData?.passengerSeats === "number" && {
        passengerSeats: responseData.passengerSeats,
      }),
      ...(typeof responseData?.occupiedSeats === "number" && {
        occupiedSeats: responseData.occupiedSeats,
      }),
      ...(typeof responseData?.staffCapacity === "number" && {
        staffCapacity: responseData.staffCapacity,
      }),
      ...(typeof responseData?.requiredSeats === "number" && {
        requiredSeats: responseData.requiredSeats,
      }),
      ...(typeof responseData?.requestedMaxCapacity === "number" && {
        requestedMaxCapacity: responseData.requestedMaxCapacity,
      }),
      ...(typeof responseData?.occupantName === "string" && {
        occupantName: responseData.occupantName,
      }),
      ...(Array.isArray(responseData?.releasableSeatLabels) && {
        releasableSeatLabels: responseData.releasableSeatLabels.filter(
          (label): label is string => typeof label === "string",
        ),
      }),
    };

    return Promise.reject(customError);
  },
);
