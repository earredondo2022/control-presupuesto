"use client";

import { useEffect, useState } from "react";
import { formatoCLP, type Configuracion, type Cuenta, type Movimiento } from "@/lib/tipos";

export const campo = "w-full rounded-lg bg-slate-900 p-2 text-base";

/** Saldo de una cuenta considerando los movimientos hasta una fecha (inclusive). */
export const saldoAl = (cuenta: Cuenta, movs: Movimiento[], hastaISO: string) =>
  cuenta.saldoInicial +
  movs
    .filter((m) => m.cuentaId === cuenta.id && m.fecha <= hastaISO)
    .reduce((s, m) => s + (m.tipo === "ingreso" ? m.monto : -m.monto), 0);

export const soloDigitos = (v: string) => parseInt(v.replace(/\D/g, "") || "0", 10);

export function ListaMovimientos({
  config,
  movs,
  onBorrar,
}: {
  config: Configuracion;
  movs: Movimiento[];
  onBorrar?: (id: string) => void;
}) {
  return (
    <ul className="divide-y divide-slate-800 rounded-2xl bg-slate-800/60">
      {movs.map((m) => (
        <li key={m.id} className="flex items-center gap-3 p-3">
          <div className="min-w-0 flex-1">
            <p className="truncate">{m.descripcion}</p>
            <p className="text-xs text-slate-400">
              {m.fecha} · {m.categoria} · {config.cuentas.find((c) => c.id === m.cuentaId)?.nombre ?? "Sin cuenta"}
            </p>
          </div>
          <span className={m.tipo === "ingreso" ? "text-emerald-400" : "text-rose-300"}>
            {m.tipo === "ingreso" ? "+" : "−"}
            {formatoCLP(m.monto)}
          </span>
          {onBorrar && (
            <button
              onClick={() => confirm("¿Borrar este movimiento?") && onBorrar(m.id)}
              className="px-1 text-slate-500"
              aria-label="Borrar movimiento"
            >
              ✕
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Lista de palabras editable como texto separado por comas. Se guarda al salir del campo. */
export function CampoLista({
  valor,
  onCambio,
  placeholder,
  filas = 2,
}: {
  valor: string[];
  onCambio: (v: string[]) => void;
  placeholder?: string;
  filas?: number;
}) {
  const [texto, setTexto] = useState(valor.join(", "));
  useEffect(() => setTexto(valor.join(", ")), [valor]);
  return (
    <textarea
      className={`${campo} resize-none text-sm`}
      rows={filas}
      value={texto}
      placeholder={placeholder}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() =>
        onCambio(
          texto
            .split(",")
            .map((p) => p.trim())
            .filter(Boolean),
        )
      }
    />
  );
}
