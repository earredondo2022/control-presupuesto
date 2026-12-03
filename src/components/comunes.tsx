"use client";

import { useEffect, useState } from "react";
import { formatoCLP, type Configuracion, type Cuenta, type Movimiento } from "@/lib/tipos";

export const campo = "w-full rounded-lg bg-slate-900 p-2 text-base";

/** Saldo de una cuenta considerando los movimientos hasta una fecha (inclusive). */
export const saldoAl = (cuenta: Cuenta, movs: Movimiento[], hastaISO: string) =>
  cuenta.saldoInicial + movs.filter((m) => m.fecha <= hastaISO).reduce((s, m) => s + efectoEnCuenta(m, cuenta.id), 0);

/** Cuánto cambia el saldo de una cuenta por un movimiento (un traspaso resta en el origen y suma en el destino) */
export function efectoEnCuenta(m: Movimiento, cuentaId: string): number {
  if (m.tipo === "traspaso") return m.cuentaId === cuentaId ? -m.monto : m.cuentaDestinoId === cuentaId ? m.monto : 0;
  if (m.cuentaId !== cuentaId) return 0;
  return m.tipo === "ingreso" ? m.monto : -m.monto;
}

export const nombreCuenta = (config: Configuracion, id: string | null | undefined) =>
  config.cuentas.find((c) => c.id === id)?.nombre ?? "Sin cuenta";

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
              {m.tipo === "traspaso"
                ? `${m.fecha} · ${nombreCuenta(config, m.cuentaId)} → ${nombreCuenta(config, m.cuentaDestinoId)}`
                : `${m.fecha} · ${m.categoria} · ${nombreCuenta(config, m.cuentaId)}`}
            </p>
          </div>
          <span className={m.tipo === "ingreso" ? "text-emerald-400" : m.tipo === "traspaso" ? "text-sky-300" : "text-rose-300"}>
            {m.tipo === "ingreso" ? "+" : m.tipo === "traspaso" ? "↔ " : "−"}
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
