"use client";

import { useState } from "react";
import { nombreMes, type ItemMes } from "@/lib/compromisos";
import { formatoCLP, type Configuracion, type Mes } from "@/lib/tipos";
import { soloDigitos } from "./comunes";

/**
 * Monto de un compromiso en un mes, con ✎ para ajustarlo solo para ese mes
 * (por ejemplo, el dividendo que cambia con la UF). Los demás meses siguen con el monto habitual.
 */
export default function MontoDelMes({
  item,
  mes,
  config,
  onConfig,
}: {
  item: ItemMes;
  mes: Mes;
  config: Configuracion;
  onConfig: (c: Configuracion) => void;
}) {
  const c = item.compromiso;
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(item.monto);
  const ajustado = c.montosPorMes?.[mes] !== undefined;
  const color = c.tipo === "ingreso" ? "text-emerald-400" : "text-rose-300";

  const guardar = (nuevo: number | null) => {
    const montosPorMes = { ...(c.montosPorMes ?? {}) };
    if (nuevo === null || nuevo === c.monto) delete montosPorMes[mes];
    else montosPorMes[mes] = nuevo;
    onConfig({
      ...config,
      compromisos: config.compromisos.map((x) =>
        x.id === c.id ? { ...x, montosPorMes: Object.keys(montosPorMes).length ? montosPorMes : undefined } : x,
      ),
    });
    setEditando(false);
  };

  if (!editando) {
    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          setValor(item.monto);
          setEditando(true);
        }}
        className={`text-sm ${color} tabular-nums`}
        aria-label={`Cambiar el monto de ${nombreMes(mes, false)} de ${c.nombre}`}
        title={ajustado ? `Ajustado para ${nombreMes(mes, false)} (habitual ${formatoCLP(c.monto)})` : undefined}
      >
        {formatoCLP(item.monto)}
        <span className="ml-1 text-xs text-slate-400">{ajustado ? "✎•" : "✎"}</span>
      </button>
    );
  }

  return (
    <div className="basis-full space-y-2 rounded-lg bg-slate-900 p-2" onClick={(e) => e.stopPropagation()}>
      <label className="block text-xs text-slate-400">
        Monto de {nombreMes(mes, false)} (solo este mes)
        <input
          className={`mt-1 w-full rounded-lg bg-slate-800 p-2 text-base font-semibold ${color}`}
          inputMode="numeric"
          autoFocus
          value={valor ? valor.toLocaleString("es-CL") : ""}
          onChange={(e) => setValor(soloDigitos(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && valor > 0) guardar(valor);
            if (e.key === "Escape") setEditando(false);
          }}
        />
      </label>
      <p className="text-[11px] text-slate-500">Habitual: {formatoCLP(c.monto)}. Los demás meses no cambian.</p>
      <div className="flex gap-2">
        <button onClick={() => setEditando(false)} className="flex-1 rounded-lg bg-slate-700 py-2 text-sm">
          Cancelar
        </button>
        {ajustado && (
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
