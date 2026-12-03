"use client";

import { useState } from "react";
import { cuotaEnMes, describirFrecuencia, mesDe } from "@/lib/compromisos";
import { fechaLarga } from "@/lib/fechas";
import { formatoCLP, type Configuracion, type Movimiento } from "@/lib/tipos";

const soloDigitos = (v: string) => parseInt(v.replace(/\D/g, "") || "0", 10);

const TIPO = {
  gasto: { texto: "Gasto", efecto: "Restó de tu cuenta" },
  ingreso: { texto: "Ingreso", efecto: "Sumó a tu cuenta" },
  traspaso: { texto: "Traspaso entre mis cuentas", efecto: "Movió plata entre tus bancos; no cambió tu total" },
} as const;

/**
 * Detalle completo de un registro, para desplegar justo debajo de él (como "En tus bancos hoy").
 * Se usa en las listas de movimientos, en los gastos variables y en los pagos de la Proyección.
 */
export default function DetalleRegistro({
  m,
  config,
  onBorrar,
  onCambiar,
}: {
  m: Movimiento;
  config: Configuracion;
  onBorrar?: (id: string) => void;
  /** Si se entrega, permite corregir el monto del registro */
  onCambiar?: (m: Movimiento) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [nuevoMonto, setNuevoMonto] = useState(m.monto);
  const t = TIPO[m.tipo];
  const cuenta = (id: string | null | undefined) => config.cuentas.find((c) => c.id === id)?.nombre ?? "Sin cuenta";
  const compromiso = config.compromisos.find((c) => c.id === m.compromisoId);
  const cuota = compromiso ? cuotaEnMes(compromiso, mesDe(m.fecha)) : null;
  const dictado = m.textoOriginal && !m.textoOriginal.startsWith("(") ? m.textoOriginal : null;
  const comoSeRegistro = m.textoOriginal?.startsWith("(") ? m.textoOriginal.slice(1, -1) : dictado ? "dictado o escrito" : null;
  const creado = m.creadoEn && !Number.isNaN(Date.parse(m.creadoEn)) ? new Date(m.creadoEn) : null;

  const filas: [string, React.ReactNode][] = [
    ["Tipo", t.texto],
    [
      "Monto",
      <span key="monto" className="inline-flex items-center gap-2">
        {formatoCLP(m.monto)}
        {onCambiar && !editando && (
          <button
            onClick={() => {
              setNuevoMonto(m.monto);
              setEditando(true);
            }}
            className="rounded-full bg-slate-700 px-2 py-0.5 text-xs"
          >
            ✎ Cambiar
          </button>
        )}
      </span>,
    ],
    ["Fecha", <span key="f" className="inline-block first-letter:uppercase">{fechaLarga(m.fecha)}</span>],
    ...(m.tipo === "traspaso"
      ? ([
          ["Desde", cuenta(m.cuentaId)],
          ["Hacia", cuenta(m.cuentaDestinoId)],
        ] as [string, React.ReactNode][])
      : ([
          ["Cuenta", cuenta(m.cuentaId)],
          ["Categoría", m.categoria],
        ] as [string, React.ReactNode][])),
    [
      "Compromiso",
      compromiso ? (
        <span key="c">
          {compromiso.nombre}
          <span className="block text-xs text-slate-400">
            {describirFrecuencia(compromiso)}
            {compromiso.cuotas && cuota ? ` · cuota ${cuota} de ${compromiso.cuotas.total}` : ""}
            {compromiso.monto !== m.monto ? ` · esperado ${formatoCLP(compromiso.monto)}` : ""}
          </span>
        </span>
      ) : m.compromisoId ? (
        "(eliminado)"
      ) : null,
    ],
    ["Fijo o variable", m.tipo === "traspaso" ? null : compromiso || m.compromisoId ? "Fijo (compromiso)" : "Variable (solo esta vez)"],
    ["Descripción", m.descripcion],
    ["Lo que dijiste", dictado ? <span key="d" className="italic">“{dictado}”</span> : null],
    ["Cómo se registró", comoSeRegistro],
    ["Registrado el", creado ? creado.toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short" }) : null],
  ];

  return (
    <div className="mt-2 rounded-xl bg-slate-900 px-3 py-2 text-sm" onClick={(e) => e.stopPropagation()}>
      <p className="pb-1 text-xs text-slate-400">{t.efecto}</p>
      <dl className="divide-y divide-slate-800">
        {filas
          .filter(([, v]) => v)
          .map(([etiqueta, valor]) => (
            <div key={etiqueta} className="flex justify-between gap-3 py-1.5">
              <dt className="shrink-0 text-slate-400">{etiqueta}</dt>
              <dd className="text-right">{valor}</dd>
            </div>
          ))}
      </dl>
      {editando && onCambiar && (
        <div className="mt-2 space-y-2 rounded-lg bg-slate-800 p-2">
          <label className="block text-xs text-slate-400">
            Monto correcto
            <input
              className="mt-1 w-full rounded-lg bg-slate-900 p-2 text-base font-semibold"
              inputMode="numeric"
              autoFocus
              value={nuevoMonto ? nuevoMonto.toLocaleString("es-CL") : ""}
              onChange={(e) => setNuevoMonto(soloDigitos(e.target.value))}
            />
          </label>
          <div className="flex gap-2">
            <button onClick={() => setEditando(false)} className="flex-1 rounded-lg bg-slate-700 py-2 text-sm">
              Cancelar
            </button>
            <button
              onClick={() => {
                if (nuevoMonto > 0) onCambiar({ ...m, monto: nuevoMonto });
                setEditando(false);
              }}
              disabled={nuevoMonto <= 0}
              className="flex-1 rounded-lg bg-emerald-700 py-2 text-sm font-medium disabled:opacity-50"
            >
              Guardar
            </button>
          </div>
        </div>
      )}
      {onBorrar && (
        <button
          onClick={() => confirm(`¿Borrar "${m.descripcion}" por ${formatoCLP(m.monto)}?`) && onBorrar(m.id)}
          className="mt-2 w-full rounded-lg bg-slate-800 py-2 text-sm text-rose-300"
        >
          Borrar este registro
        </button>
      )}
    </div>
  );
}
