"use client";

import { useEffect, useState } from "react";
import { efectoEnCuenta } from "@/lib/saldos";
import { formatoCLP, type Configuracion, type Movimiento } from "@/lib/tipos";
import DetalleRegistro from "./DetalleMovimiento";

export const campo = "w-full rounded-lg bg-slate-900 p-2 text-base";

export const nombreCuenta = (config: Configuracion, id: string | null | undefined) =>
  config.cuentas.find((c) => c.id === id)?.nombre ?? "Sin cuenta";

export const soloDigitos = (v: string) => parseInt(v.replace(/\D/g, "") || "0", 10);

export function ListaMovimientos({
  config,
  movs,
  onBorrar,
  onCambiar,
  cuentaId,
  saldos,
}: {
  config: Configuracion;
  movs: Movimiento[];
  onBorrar?: (id: string) => void;
  onCambiar?: (m: Movimiento) => void;
  /** Lista de un banco: el signo de cada monto es el de esa cuenta (un traspaso que llega suma) */
  cuentaId?: string;
  /** Saldo de la cuenta después de cada movimiento, por id */
  saldos?: Record<string, number>;
}) {
  // Registro desplegado (al tocarlo se muestra su detalle debajo; al tocarlo de nuevo se cierra)
  const [abiertoId, setAbiertoId] = useState<string | null>(null);

  return (
    <ul className="divide-y divide-slate-800 rounded-2xl bg-slate-800/60">
      {movs.map((m) => {
        const abierto = abiertoId === m.id;
        return (
          <li key={m.id} className={`p-3 ${abierto ? "bg-slate-800" : ""}`}>
            <button
              onClick={() => setAbiertoId(abierto ? null : m.id)}
              aria-expanded={abierto}
              className="flex w-full items-center gap-3 text-left"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate">{m.descripcion}</p>
                <p className="text-xs text-slate-400">
                  {m.tipo === "traspaso"
                    ? `${m.fecha} · ${nombreCuenta(config, m.cuentaId)} → ${nombreCuenta(config, m.cuentaDestinoId)}`
                    : cuentaId // en la lista de un banco no se repite su nombre
                      ? `${m.fecha} · ${m.categoria}`
                      : `${m.fecha} · ${m.categoria} · ${nombreCuenta(config, m.cuentaId)}`}
                </p>
              </div>
              <span className="text-right">
                <MontoMovimiento m={m} cuentaId={cuentaId} />
                {saldos?.[m.id] !== undefined && (
                  <span className="block text-xs text-slate-500">Saldo {formatoCLP(saldos[m.id])}</span>
                )}
              </span>
              <span className="text-xs text-slate-500">{abierto ? "▲" : "▼"}</span>
            </button>
            {abierto && <DetalleRegistro m={m} config={config} onBorrar={onBorrar} onCambiar={onCambiar} />}
          </li>
        );
      })}
    </ul>
  );
}

/** Monto con su signo: "+" entra, "−" sale, "↔" traspaso. En la lista de un banco, el signo es el de esa cuenta. */
function MontoMovimiento({ m, cuentaId }: { m: Movimiento; cuentaId?: string }) {
  const color = m.tipo === "traspaso" ? "text-sky-300" : m.tipo === "ingreso" ? "text-emerald-400" : "text-rose-300";
  let signo = m.tipo === "ingreso" ? "+" : m.tipo === "traspaso" ? "↔ " : "−";
  if (cuentaId) {
    const entra = efectoEnCuenta(m, cuentaId) > 0;
    signo = (m.tipo === "traspaso" ? "↔ " : "") + (entra ? "+" : "−");
  }
  return (
    <span className={color}>
      {signo}
      {formatoCLP(m.monto)}
    </span>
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
