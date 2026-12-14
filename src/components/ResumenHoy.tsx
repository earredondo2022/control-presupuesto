"use client";

import { useState } from "react";
import { describirDia, mesDe, nombreMes, resumenMes } from "@/lib/compromisos";
import { formatoCLP, hoyISO, type Configuracion, type Movimiento } from "@/lib/tipos";
import { saldoAl } from "@/lib/saldos";
import MontoDelMes from "./MontoDelMes";
import VentanaPago, { type PagoPendiente } from "./VentanaPago";

/**
 * Resumen de arriba: cuánto hay hoy en los bancos y cuánto falta pagar este mes.
 * Al tocar cada uno se despliega el detalle; desde los pendientes se puede registrar el pago.
 */
export default function ResumenHoy({
  config,
  movs,
  onMovs,
  onConfig,
}: {
  config: Configuracion;
  movs: Movimiento[];
  onMovs: (m: Movimiento[]) => void;
  onConfig: (c: Configuracion) => void;
}) {
  const hoy = hoyISO();
  const mesHoy = mesDe(hoy);
  const [abierto, setAbierto] = useState<"bancos" | "pendientes" | null>(null);
  const [pago, setPago] = useState<PagoPendiente | null>(null);

  const bancos = config.cuentas
    .map((c) => ({ ...c, saldo: saldoAl(c, movs, hoy) }))
    .filter((c) => !c.archivada || c.saldo !== 0)
    .sort((a, b) => b.saldo - a.saldo);
  const total = bancos.reduce((s, c) => s + c.saldo, 0);

  const mes = resumenMes(config, movs, mesHoy, hoy);
  const pendientes = mes.items.filter((i) => i.estado !== "pagado");
  const porPagar = pendientes.filter((i) => i.compromiso.tipo === "gasto");
  const porRecibir = pendientes.filter((i) => i.compromiso.tipo === "ingreso");
  const alternar = (q: "bancos" | "pendientes") => setAbierto(abierto === q ? null : q);

  const Lista = ({ titulo, items }: { titulo: string; items: typeof pendientes }) =>
    items.length ? (
      <div>
        <p className="mb-1 text-xs text-slate-400">{titulo}</p>
        <ul className="divide-y divide-slate-700">
          {items.map((i) => {
            const c = i.compromiso;
            const cuenta = config.cuentas.find((x) => x.id === c.cuentaId)?.nombre;
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{c.nombre}</p>
                  <p className={`text-[11px] ${i.estado === "atrasado" ? "text-rose-300" : "text-slate-400"}`}>
                    {describirDia(c)}
                    {cuenta && ` · ${cuenta}`}
                    {c.cuotas && i.cuota !== null && ` · cuota ${i.cuota}/${c.cuotas.total}`}
                    {i.estado === "atrasado" && " · vencido"}
                  </p>
                </div>
                <MontoDelMes item={i} mes={mesHoy} config={config} onConfig={onConfig} />
                <button
                  onClick={() => setPago({ item: i, mes: mesHoy })}
                  className="rounded-full bg-emerald-700 px-3 py-1 text-xs"
                >
                  {c.tipo === "ingreso" ? "Recibir" : "Pagar"}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ) : null;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => alternar("bancos")}
          aria-expanded={abierto === "bancos"}
          className={`rounded-2xl p-3 text-center ${abierto === "bancos" ? "bg-slate-700" : "bg-slate-800"}`}
        >
          <p className="text-[11px] text-slate-400">En tus bancos hoy</p>
          <p className={`text-lg font-semibold ${total < 0 ? "text-rose-300" : ""}`}>{formatoCLP(total)}</p>
          <p className="text-[10px] text-slate-500">{abierto === "bancos" ? "▲ ocultar" : "▼ ver cada banco"}</p>
        </button>
        <button
          onClick={() => alternar("pendientes")}
          aria-expanded={abierto === "pendientes"}
          className={`rounded-2xl p-3 text-center ${abierto === "pendientes" ? "bg-slate-700" : "bg-slate-800"}`}
        >
          <p className="text-[11px] text-slate-400 first-letter:uppercase">Pendiente de {nombreMes(mesHoy, false)}</p>
          <p className={`text-lg font-semibold ${mes.porPagar ? "text-rose-300" : "text-emerald-400"}`}>{formatoCLP(mes.porPagar)}</p>
          <p className="text-[10px] text-slate-500">
            {abierto === "pendientes"
              ? "▲ ocultar"
              : porPagar.length
                ? `▼ ${porPagar.length} pago${porPagar.length === 1 ? "" : "s"}`
                : "✓ todo pagado"}
          </p>
        </button>
      </div>

      {abierto === "bancos" && (
        <ul className="divide-y divide-slate-700 rounded-2xl bg-slate-800 px-4 py-1 text-sm">
          {bancos.map((c) => (
            <li key={c.id} className="flex justify-between py-2">
              <span>
                {c.nombre}
                {c.esCuentaSueldo && <span className="ml-1 text-xs text-slate-500">(sueldo)</span>}
              </span>
              <span className={c.saldo < 0 ? "text-rose-300" : ""}>{formatoCLP(c.saldo)}</span>
            </li>
          ))}
          <li className="flex justify-between py-2 font-semibold">
            <span>Total</span>
            <span className={total < 0 ? "text-rose-300" : "text-emerald-400"}>{formatoCLP(total)}</span>
          </li>
        </ul>
      )}

      {abierto === "pendientes" && (
        <div className="space-y-3 rounded-2xl bg-slate-800 p-4">
          {pendientes.length ? (
            <>
              <Lista titulo={`Por pagar · ${formatoCLP(mes.porPagar)}`} items={porPagar} />
              <Lista titulo={`Por recibir · ${formatoCLP(mes.porRecibir)}`} items={porRecibir} />
              <p className="border-t border-slate-700 pt-2 text-xs text-slate-400">
                Después de pagar todo te quedarían {formatoCLP(total - mes.porPagar + mes.porRecibir)} en tus bancos.
              </p>
            </>
          ) : (
            <p className="text-sm text-emerald-400">✓ No te queda nada pendiente este mes.</p>
          )}
        </div>
      )}

      {pago && (
        <VentanaPago
          pago={pago}
          config={config}
          movs={movs}
          hoy={hoy}
          onMovs={onMovs}
          onConfig={onConfig}
          onCerrar={() => setPago(null)}
        />
      )}
    </div>
  );
}
