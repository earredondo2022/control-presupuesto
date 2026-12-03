"use client";

import { useState } from "react";
import { aplicaEnMes, mesDe, nombreMes, sumarMeses, type ItemMes } from "@/lib/compromisos";
import { formatoCLP, hoyISO, type Configuracion, type Mes } from "@/lib/tipos";
import { soloDigitos } from "./comunes";

/**
 * Monto de un compromiso en un mes, con ✎ para cambiarlo (por ejemplo, el dividendo que va con la UF):
 * - solo para ese mes (los demás siguen con el monto habitual), o
 * - también para los meses siguientes (pasa a ser el nuevo monto habitual desde ese mes).
 */
export default function MontoDelMes({
  item,
  mes,
  config,
  onConfig,
  abierto = false,
  onCerrar,
}: {
  item: ItemMes;
  mes: Mes;
  config: Configuracion;
  onConfig: (c: Configuracion) => void;
  /** Mostrar el editor directamente (p. ej., al tocar una celda de la tabla) */
  abierto?: boolean;
  onCerrar?: () => void;
}) {
  const c = item.compromiso;
  const [editando, setEditando] = useState(abierto);
  const [valor, setValor] = useState(item.monto);
  const [siguientes, setSiguientes] = useState(false);
  const ajustado = c.montosPorMes?.[mes] !== undefined;
  const color = c.tipo === "ingreso" ? "text-emerald-400" : "text-rose-300";
  const nombre = nombreMes(mes, false);

  const cerrar = () => {
    setEditando(false);
    onCerrar?.();
  };

  const guardar = (nuevo: number | null) => {
    const montosPorMes = { ...(c.montosPorMes ?? {}) };
    let habitual = c.monto;
    if (nuevo !== null && siguientes) {
      // Nuevo monto habitual desde este mes: se quitan los ajustes de este mes en adelante…
      habitual = nuevo;
      for (const m of Object.keys(montosPorMes)) if (m >= mes) delete montosPorMes[m];
      // …y los meses anteriores que se ven en la proyección conservan el monto que tenían
      for (let m = sumarMeses(mesDe(hoyISO()), -2); m < mes; m = sumarMeses(m, 1)) {
        if (montosPorMes[m] === undefined && aplicaEnMes(c, m)) montosPorMes[m] = c.monto;
      }
    } else if (nuevo === null || nuevo === c.monto) {
      delete montosPorMes[mes];
    } else {
      montosPorMes[mes] = nuevo;
    }
    onConfig({
      ...config,
      compromisos: config.compromisos.map((x) =>
        x.id === c.id
          ? { ...x, monto: habitual, montosPorMes: Object.keys(montosPorMes).length ? montosPorMes : undefined }
          : x,
      ),
    });
    cerrar();
  };

  if (!editando) {
    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          setValor(item.monto);
          setSiguientes(false);
          setEditando(true);
        }}
        className={`text-sm ${color} tabular-nums`}
        aria-label={`Cambiar el monto de ${nombre} de ${c.nombre}`}
        title={ajustado ? `Ajustado para ${nombre} (habitual ${formatoCLP(c.monto)})` : undefined}
      >
        {formatoCLP(item.monto)}
        <span className="ml-1 text-xs text-slate-400">{ajustado ? "✎•" : "✎"}</span>
      </button>
    );
  }

  return (
    <div className="basis-full space-y-2 rounded-lg bg-slate-900 p-2 text-left" onClick={(e) => e.stopPropagation()}>
      <label className="block text-xs text-slate-400">
        Monto de {c.nombre} en {nombre}
        <input
          className={`mt-1 w-full rounded-lg bg-slate-800 p-2 text-base font-semibold ${color}`}
          inputMode="numeric"
          autoFocus
          value={valor ? valor.toLocaleString("es-CL") : ""}
          onChange={(e) => setValor(soloDigitos(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && valor > 0) guardar(valor);
            if (e.key === "Escape") cerrar();
          }}
        />
      </label>
      <label className="flex items-start gap-2 text-xs text-slate-300">
        <input type="checkbox" className="mt-0.5" checked={siguientes} onChange={(e) => setSiguientes(e.target.checked)} />
        <span>
          Usar también para los meses siguientes
          <span className="block text-[11px] text-slate-500">
            {siguientes
              ? `Será el nuevo monto habitual desde ${nombre} (antes ${formatoCLP(c.monto)}).`
              : `Solo ${nombre}. Los demás meses siguen con ${formatoCLP(c.monto)}.`}
          </span>
        </span>
      </label>
      <div className="flex gap-2">
        <button onClick={cerrar} className="flex-1 rounded-lg bg-slate-700 py-2 text-sm">
          Cancelar
        </button>
        {ajustado && !siguientes && (
          <button onClick={() => guardar(null)} className="flex-1 rounded-lg bg-slate-700 py-2 text-sm">
            Usar habitual
          </button>
        )}
        <button
          onClick={() => valor > 0 && guardar(valor)}
          disabled={valor <= 0}
          className="flex-1 rounded-lg bg-emerald-700 py-2 text-sm font-medium disabled:opacity-50"
        >
          Guardar
        </button>
      </div>
    </div>
  );
}
