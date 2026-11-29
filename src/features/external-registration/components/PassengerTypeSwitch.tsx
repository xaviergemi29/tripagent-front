"use client";

import { User, Smile } from "lucide-react";
import { PASSENGER_TYPE, type PassengerType } from "@/shared/constants/domain.constants";

export type PassengerCategory = PassengerType;

interface PassengerTypeSwitchProps {
  value: PassengerCategory;
  onChange: (value: PassengerCategory) => void;
}

export function PassengerTypeSwitch({ value, onChange }: PassengerTypeSwitchProps) {
  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-semibold text-slate-700">Categoría de Viajero</span>

      <div className="grid grid-cols-2 rounded-xl border border-slate-200/80 bg-slate-100 p-1">
        {/* Opción Adulto */}
        <button
          type="button"
          onClick={() => onChange(PASSENGER_TYPE.ADULT)}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg text-base transition-all duration-200 ${
            value === PASSENGER_TYPE.ADULT
              ? "bg-indigo-600 font-bold text-white shadow-xs"
              : "font-medium text-slate-600 hover:text-slate-900"
          }`}
        >
          <User className="h-5 w-5" />
          <span>Adulto</span>
        </button>

        {/* Opción Niño */}
        <button
          type="button"
          onClick={() => onChange(PASSENGER_TYPE.CHILD)}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg text-base transition-all duration-200 ${
            value === PASSENGER_TYPE.CHILD
              ? "bg-indigo-600 font-bold text-white shadow-xs"
              : "font-medium text-slate-600 hover:text-slate-900"
          }`}
        >
          <Smile className="h-5 w-5" />
          <span>Niño</span>
        </button>
      </div>
    </div>
  );
}
