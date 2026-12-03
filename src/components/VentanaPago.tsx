"use client";

import { useState } from "react";
import { nuevoId } from "@/lib/almacen";
import { mesRealDe, nombreMes, sumarMeses, type ItemMes } from "@/lib/compromisos";
import { fechaLarga } from "@/lib/fechas";
import { formatoCLP, type Configuracion, type Movimiento } from "@/lib/tipos";
import { campo, soloDigitos } from "./comunes";

export interface PagoPendiente {
  item: ItemMes;
  /** Mes del presupuesto al que corresponde (puede diferir del mes real si "cuenta para el mes siguiente") */
  mes: string;
}

/** Fecha sugerida para registrar el pago: el día del compromiso, sin pasar de hoy */
function fechaSugerida(p: PagoPendiente, hoy: string) {
  const c = p.item.compromiso;
  const mes = mesRealDe(c, p.mes);
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  const dia = c.diaVariable ? ultimo : Math.min(c.diaDelMes, ultimo);
  const fecha = `${mes}-${String(dia).padStart(2, "0")}`;
  return fecha > hoy ? hoy : fecha;
}

/**
 * Ventana para registrar el pago (o cobro) de un compromiso con el monto real,
 * que puede variar un poco (por ejemplo, dividendos en UF).
 */
export default function VentanaPago({
  pago,
  config,
  movs,
  hoy,
  onMovs,
  onConfig,
  onCerrar,
}: {
  pago: PagoPendiente;
  config: Configuracion;
  movs: Movimiento[];
  hoy: string;
  onMovs: (m: Movimiento[]) => void;
  onConfig: (c: Configuracion) => void;
  onCerrar: () => void;
}) {
  const c = pago.item.compromiso;
  const [monto, setMonto] = useState(pago.item.monto);
  const [fecha, setFecha] = useState(() => fechaSugerida(pago, hoy));
  const [cuentaId, setCuentaId] = useState(c.cuentaId ?? "");
  const [actualizarEsperado, setActualizarEsperado] = useState(true);
  const esIngreso = c.tipo === "ingreso";
  const descripcion = c.cuotas && pago.item.cuota ? `${c.nombre} (cuota ${pago.item.cuota}/${c.cuotas.total})` : c.nombre;
  const cuentas = config.cuentas.filter((x) => !x.archivada);
  const diferencia = monto - pago.item.monto;

  /** El compromiso ya no corre: termina el mes anterior a este, conservando sus pagos */
  const terminar = () => {
    const desde = nombreMes(pago.mes);
    if (!confirm(`¿Dar por terminado "${c.nombre}"? Desde ${desde} ya no aparecerá como pendiente. Sus pagos anteriores se conservan.`)) return;
    onConfig({
      ...config,
      compromisos: config.compromisos.map((x) => (x.id === c.id ? { ...x, fin: sumarMeses(pago.mes, -1) } : x)),
    });
    onCerrar();
  };

  const guardar = () => {
    if (monto <= 0 || !cuentaId) return;
    onMovs([
      {
        id: nuevoId(),
        fecha,
        tipo: c.tipo,
        monto,
        cuentaId,
        categoria: c.categoria,
        descripcion,
        compromisoId: c.id,
        textoOriginal: `(${esIngreso ? "recibido" : "pagado"} desde la app)`,
        creadoEn: new Date().toISOString(),
      },
      ...movs,
    ]);
    if (actualizarEsperado && monto !== c.monto) {
      onConfig({ ...config, compromisos: config.compromisos.map((x) => (x.id === c.id ? { ...x, monto } : x)) });
    }
    onCerrar();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={esIngreso ? "Registrar ingreso" : "Registrar pago"}
        className="w-full max-w-md space-y-3 rounded-t-2xl bg-slate-800 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <p className="text-xs text-slate-400">{esIngreso ? "Registrar ingreso" : "Registrar pago"}</p>
          <h2 className="font-semibold">{descripcion}</h2>
          <p className="text-xs text-slate-400">Monto esperado: {formatoCLP(pago.item.monto)}</p>
        </div>

        <label className="block text-xs text-slate-400">
          Monto {esIngreso ? "recibido" : "pagado"}
          <input
            className={`${campo} text-xl font-semibold ${esIngreso ? "text-emerald-400" : "text-rose-300"}`}
            inputMode="numeric"
            autoFocus
            value={monto ? monto.toLocaleString("es-CL") : ""}
            onChange={(e) => setMonto(soloDigitos(e.target.value))}
          />
        </label>
        {diferencia !== 0 && monto > 0 && (
          <p className="text-xs text-amber-300">
            {diferencia > 0 ? "+" : "−"}
            {formatoCLP(Math.abs(diferencia))} respecto de lo esperado
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-slate-400">
            Fecha
            <input type="date" className={campo} value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value || fecha)} />
          </label>
          <label className="text-xs text-slate-400">
            Cuenta
            <select className={campo} value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>
              <option value="">— Elegir —</option>
              {cuentas.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-xs text-slate-400 first-letter:uppercase">{fechaLarga(fecha)}</p>

        {monto !== c.monto && monto > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={actualizarEsperado} onChange={(e) => setActualizarEsperado(e.target.checked)} />
            Usar {formatoCLP(monto)} como monto esperado de los próximos meses
          </label>
        )}

        <div className="flex gap-2 pt-1">
          <button onClick={onCerrar} className="flex-1 rounded-xl bg-slate-700 py-3">
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={monto <= 0 || !cuentaId}
            className="flex-1 rounded-xl bg-emerald-600 py-3 font-medium disabled:opacity-50"
          >
            ✓ {esIngreso ? "Recibido" : "Pagado"}
          </button>
        </div>
        <button onClick={terminar} className="w-full py-1 text-xs text-amber-300">
          {esIngreso ? "Ya no llega" : "Ya no se paga"}: dar por terminado
        </button>
      </div>
    </div>
  );
}
