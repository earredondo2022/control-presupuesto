"use client";

import { useState } from "react";
import { nuevoId } from "@/lib/almacen";
import { cuotaEnMes, describirDia, describirFrecuencia, estaTerminado, mesDe, mesUltimaCuota, nombreMes, sumarMeses } from "@/lib/compromisos";
import { formatoCLP, hoyISO, type Compromiso, type Configuracion } from "@/lib/tipos";
import { CampoLista, campo, soloDigitos } from "./comunes";

const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export default function EditorCompromisos({
  config,
  onConfig,
}: {
  config: Configuracion;
  onConfig: (c: Configuracion) => void;
}) {
  const activas = config.cuentas.filter((c) => !c.archivada);
  const mesHoy = mesDe(hoyISO());
  const [terminando, setTerminando] = useState<string | null>(null);

  const cambiar = (id: string, cambios: Partial<Compromiso>) =>
    onConfig({ ...config, compromisos: config.compromisos.map((g) => (g.id === id ? { ...g, ...cambios } : g)) });

  const agregar = (tipo: "gasto" | "ingreso") =>
    onConfig({
      ...config,
      compromisos: [
        ...config.compromisos,
        {
          id: nuevoId(),
          nombre: tipo === "gasto" ? "Nuevo pago" : "Nuevo ingreso",
          alias: [],
          tipo,
          monto: 0,
          diaDelMes: 1,
          cuentaId: activas.find((c) => c.esCuentaSueldo)?.id ?? activas[0]?.id ?? null,
          categoria: tipo === "gasto" ? "Otros" : "Otros ingresos",
          frecuencia: "mensual",
        },
      ],
    });

  const grupos: [string, Compromiso[]][] = [
    ["Pagos", config.compromisos.filter((c) => c.tipo === "gasto")],
    ["Ingresos", config.compromisos.filter((c) => c.tipo === "ingreso")],
  ];

  const renderTarjeta = (c: Compromiso) => {
    const cuotaHoy = cuotaEnMes(c, mesHoy);
    const terminado = estaTerminado(c, mesHoy);
    const ultimoMes = !terminado && c.fin === mesHoy;
    return (
      <details key={c.id} className={`rounded-2xl bg-slate-800 ${c.pausado || terminado ? "opacity-60" : ""}`}>
        <summary className="flex cursor-pointer items-center justify-between gap-2 p-3">
          <span className="min-w-0">
            <span className="block truncate">{c.nombre}</span>
            <span className="block text-xs text-slate-400">
              {describirDia(c)} · {describirFrecuencia(c)}
              {c.cuotas && cuotaHoy !== null && ` · cuota ${Math.max(cuotaHoy, 0)}/${c.cuotas.total}`}
              {c.pausado && " · pausado"}
              {terminado && " · terminado"}
              {ultimoMes && " · último mes"}
            </span>
          </span>
          <span className={c.tipo === "ingreso" ? "text-emerald-400" : "text-rose-300"}>{formatoCLP(c.monto)}</span>
        </summary>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-700 p-3">
          <label className="col-span-2 text-xs text-slate-400">
            Nombre
            <input className={campo} value={c.nombre} onChange={(e) => cambiar(c.id, { nombre: e.target.value })} />
          </label>
          <label className="col-span-2 text-xs text-slate-400">
            Cómo lo nombras al hablar (separado por coma)
            <CampoLista valor={c.alias} onCambio={(alias) => cambiar(c.id, { alias })} placeholder="hipotecario 1505, dividendo" filas={1} />
          </label>
          <label className="text-xs text-slate-400">
            Tipo
            <select className={campo} value={c.tipo} onChange={(e) => cambiar(c.id, { tipo: e.target.value as Compromiso["tipo"] })}>
              <option value="gasto">Pago (resta)</option>
              <option value="ingreso">Ingreso (suma)</option>
            </select>
          </label>
          <label className="text-xs text-slate-400">
            Monto esperado
            <input
              className={campo}
              inputMode="numeric"
              value={c.monto ? c.monto.toLocaleString("es-CL") : ""}
              placeholder="0"
              onChange={(e) => cambiar(c.id, { monto: soloDigitos(e.target.value) })}
            />
          </label>
          <label className="text-xs text-slate-400">
            Día del mes
            <input
              className={`${campo} disabled:opacity-40`}
              type="number"
              min={1}
              max={31}
              disabled={c.diaVariable}
              value={c.diaDelMes}
              onChange={(e) => cambiar(c.id, { diaDelMes: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })}
            />
            <span className="mt-1 flex items-center gap-1">
              <input
                type="checkbox"
                checked={!!c.diaVariable}
                onChange={(e) => cambiar(c.id, { diaVariable: e.target.checked || undefined })}
              />
              Fecha variable
            </span>
          </label>
          <label className="text-xs text-slate-400">
            Cuenta
            <select className={campo} value={c.cuentaId ?? ""} onChange={(e) => cambiar(c.id, { cuentaId: e.target.value || null })}>
              <option value="">— Sin definir —</option>
              {activas.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="col-span-2 text-xs text-slate-400">
            Categoría
            <select className={campo} value={c.categoria} onChange={(e) => cambiar(c.id, { categoria: e.target.value })}>
              {config.categorias.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>

          <label className="col-span-2 text-xs text-slate-400">
            Frecuencia
            <select
              className={campo}
              value={c.frecuencia}
              onChange={(e) => {
                const frecuencia = e.target.value as Compromiso["frecuencia"];
                cambiar(c.id, {
                  frecuencia,
                  meses: frecuencia === "meses" ? (c.meses ?? [3, 6, 9, 12]) : c.meses,
                  mesUnico: frecuencia === "unico" ? (c.mesUnico ?? mesHoy) : c.mesUnico,
                });
              }}
            >
              <option value="mensual">Todos los meses</option>
              <option value="meses">Solo ciertos meses (trimestral, anual…)</option>
              <option value="unico">Una sola vez</option>
            </select>
          </label>

          {c.frecuencia === "meses" && (
            <div className="col-span-2 grid grid-cols-6 gap-1">
              {MESES_CORTOS.map((nombre, i) => {
                const activo = (c.meses ?? []).includes(i + 1);
                return (
                  <button
                    key={nombre}
                    onClick={() =>
                      cambiar(c.id, {
                        meses: activo ? (c.meses ?? []).filter((m) => m !== i + 1) : [...(c.meses ?? []), i + 1].sort((a, b) => a - b),
                      })
                    }
                    className={`rounded-lg py-2 text-xs ${activo ? "bg-emerald-700" : "bg-slate-900 text-slate-400"}`}
                  >
                    {nombre}
                  </button>
                );
              })}
            </div>
          )}

          {c.frecuencia === "unico" && (
            <label className="col-span-2 text-xs text-slate-400">
              Mes en que ocurre
              <input type="month" className={campo} value={c.mesUnico ?? ""} onChange={(e) => cambiar(c.id, { mesUnico: e.target.value })} />
            </label>
          )}

          {c.frecuencia !== "unico" && (
            <>
              <label className="text-xs text-slate-400">
                Desde (opcional)
                <input type="month" className={campo} value={c.inicio ?? ""} onChange={(e) => cambiar(c.id, { inicio: e.target.value || undefined })} />
              </label>
              <label className="text-xs text-slate-400">
                Hasta (opcional)
                <input type="month" className={campo} value={c.fin ?? ""} onChange={(e) => cambiar(c.id, { fin: e.target.value || undefined })} />
              </label>
            </>
          )}

          <label className="col-span-2 flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={!!c.cuentaMesSiguiente}
              onChange={(e) => cambiar(c.id, { cuentaMesSiguiente: e.target.checked || undefined })}
            />
            <span>
              Lo cuento para el mes siguiente
              <span className="block text-xs text-slate-400">
                Ej.: el arriendo llega el 15 y lo uso para los pagos de inicio del próximo mes.
              </span>
            </span>
          </label>

          {/* Cuotas */}
          <label className="col-span-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!c.cuotas}
              onChange={(e) =>
                cambiar(c.id, { cuotas: e.target.checked ? { total: 12, mesRef: mesHoy, numeroRef: 1 } : undefined })
              }
            />
            Es un crédito en cuotas
          </label>
          {c.cuotas && (
            <>
              <label className="text-xs text-slate-400">
                En el mes
                <input
                  type="month"
                  className={campo}
                  value={c.cuotas.mesRef}
                  onChange={(e) => cambiar(c.id, { cuotas: { ...c.cuotas!, mesRef: e.target.value || mesHoy } })}
                />
              </label>
              <label className="text-xs text-slate-400">
                se paga la cuota
                <div className="flex items-center gap-1">
                  <input
                    className={campo}
                    type="number"
                    min={1}
                    value={c.cuotas.numeroRef}
                    onChange={(e) => cambiar(c.id, { cuotas: { ...c.cuotas!, numeroRef: Math.max(1, Number(e.target.value) || 1) } })}
                  />
                  <span>de</span>
                  <input
                    className={campo}
                    type="number"
                    min={1}
                    value={c.cuotas.total}
                    onChange={(e) => cambiar(c.id, { cuotas: { ...c.cuotas!, total: Math.max(1, Number(e.target.value) || 1) } })}
                  />
                </div>
              </label>
              <p className="col-span-2 text-xs text-slate-400">
                Última cuota: {nombreMes(mesUltimaCuota(c)!)}. Avanza sola cada mes.
              </p>
            </>
          )}

          <label className="col-span-2 text-xs text-slate-400">
            Notas
            <input className={campo} value={c.notas ?? ""} onChange={(e) => cambiar(c.id, { notas: e.target.value || undefined })} />
          </label>

          {terminado || ultimoMes ? (
            c.fin && (
              <button
                onClick={() => cambiar(c.id, { fin: undefined })}
                className="col-span-2 rounded-lg bg-emerald-800 py-2 text-sm"
              >
                Reactivar (vuelve a contar todos los meses)
              </button>
            )
          ) : terminando === c.id ? (
            <div className="col-span-2 space-y-2 rounded-lg bg-slate-900 p-3">
              <p className="text-sm">¿Cuándo terminó &quot;{c.nombre}&quot;?</p>
              <button
                onClick={() => {
                  cambiar(c.id, { fin: mesHoy });
                  setTerminando(null);
                }}
                className="w-full rounded-lg bg-slate-700 py-2 text-sm"
              >
                {c.tipo === "ingreso" ? "Lo recibí por última vez" : "Lo pagué por última vez"} en {nombreMes(mesHoy, false)}
              </button>
              <button
                onClick={() => {
                  cambiar(c.id, { fin: sumarMeses(mesHoy, -1) });
                  setTerminando(null);
                }}
                className="w-full rounded-lg bg-slate-700 py-2 text-sm"
              >
                Ya no {c.tipo === "ingreso" ? "llega" : "se paga"} desde {nombreMes(mesHoy, false)}
              </button>
              <button onClick={() => setTerminando(null)} className="w-full py-1 text-xs text-slate-400">
                Cancelar
              </button>
            </div>
          ) : (
            <button
              onClick={() => setTerminando(c.id)}
              className="col-span-2 rounded-lg bg-slate-700 py-2 text-sm text-amber-300"
            >
              Dar por terminado
            </button>
          )}
          <p className="col-span-2 text-[11px] text-slate-500">
            Terminar lo saca de la proyección y conserva sus pagos. Pausar lo detiene por un tiempo.
          </p>

          <div className="col-span-2 flex gap-2">
            <button onClick={() => cambiar(c.id, { pausado: !c.pausado })} className="flex-1 rounded-lg bg-slate-700 py-2 text-sm">
              {c.pausado ? "Reanudar" : "Pausar"}
            </button>
            <button
              className="flex-1 rounded-lg bg-slate-700 py-2 text-sm text-rose-300"
              onClick={() =>
                confirm(`¿Eliminar "${c.nombre}"? Los pagos ya registrados se conservan como movimientos.`) &&
                onConfig({ ...config, compromisos: config.compromisos.filter((x) => x.id !== c.id) })
              }
            >
              Eliminar
            </button>
          </div>
        </div>
      </details>
    );
  };

  return (
    <div className="space-y-4">
      {grupos.map(([titulo, lista]) => (
        <div key={titulo} className="space-y-2">
          <p className="text-sm text-slate-300">{titulo}</p>
          {lista.filter((c) => !estaTerminado(c, mesHoy)).map(renderTarjeta)}
          {lista.some((c) => estaTerminado(c, mesHoy)) && (
            <details className="rounded-2xl bg-slate-900/60 p-2">
              <summary className="cursor-pointer px-1 text-xs text-slate-400">
                Terminados ({lista.filter((c) => estaTerminado(c, mesHoy)).length}): se conservan con su historial
              </summary>
              <div className="mt-2 space-y-2">{lista.filter((c) => estaTerminado(c, mesHoy)).map(renderTarjeta)}</div>
            </details>
          )}
        </div>
      ))}
      <div className="flex gap-2">
        <button className="flex-1 rounded-xl bg-slate-700 py-3 text-sm" onClick={() => agregar("gasto")}>
          + Pago fijo
        </button>
        <button className="flex-1 rounded-xl bg-slate-700 py-3 text-sm" onClick={() => agregar("ingreso")}>
          + Ingreso fijo
        </button>
      </div>
    </div>
  );
}
