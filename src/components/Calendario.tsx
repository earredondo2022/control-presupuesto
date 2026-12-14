"use client";

import { Fragment, useMemo, useState } from "react";
import { fechaLarga } from "@/lib/fechas";
import { cartola, saldoAl } from "@/lib/saldos";
import { configActiva, esCategoriaHijos, formatoCLP, formatoNumero, hoyISO, type Configuracion, type Cuenta, type Movimiento } from "@/lib/tipos";
import { ListaMovimientos } from "./comunes";

const DIAS = ["L", "M", "M", "J", "V", "S", "D"];
const z = (n: number) => String(n).padStart(2, "0");

export default function Calendario({
  config,
  movs,
  onCambiar,
}: {
  config: Configuracion;
  movs: Movimiento[];
  onCambiar: (m: Movimiento[]) => void;
}) {
  const hoy = hoyISO();
  const [mes, setMes] = useState(hoy.slice(0, 7)); // YYYY-MM
  const [diaSel, setDiaSel] = useState<string | null>(hoy);
  // Categoría desplegada en "Gastos del mes por categoría"
  const [categoriaAbierta, setCategoriaAbierta] = useState<string | null>(null);
  // Banco desplegado en "Saldo por banco" (muestra sus movimientos del mes)
  const [bancoAbierto, setBancoAbierto] = useState<string | null>(null);
  const [recientesPrimero, setRecientesPrimero] = useState(true);

  const [anio, mesNum] = mes.split("-").map(Number);
  const diasEnMes = new Date(anio, mesNum, 0).getDate();
  const primerDia = (new Date(anio, mesNum - 1, 1).getDay() + 6) % 7; // 0 = lunes
  const finDeMes = `${mes}-${z(diasEnMes)}`;
  const esMesActual = mes === hoy.slice(0, 7);
  const corte = esMesActual ? hoy : finDeMes < hoy ? finDeMes : hoy;

  const cambiarMes = (delta: number) => {
    const d = new Date(anio, mesNum - 1 + delta, 1);
    const nuevo = `${d.getFullYear()}-${z(d.getMonth() + 1)}`;
    setMes(nuevo);
    setDiaSel(nuevo === hoy.slice(0, 7) ? hoy : null);
  };

  // Totales por día del mes
  const porDia = useMemo(() => {
    const mapa: Record<string, { ingresos: number; gastos: number }> = {};
    for (const m of movs) {
      if (!m.fecha.startsWith(mes)) continue;
      const t = (mapa[m.fecha] ??= { ingresos: 0, gastos: 0 });
      if (m.tipo === "ingreso") t.ingresos += m.monto;
      else if (m.tipo === "gasto") t.gastos += m.monto;
    }
    return mapa;
  }, [movs, mes]);

  const totalIngresos = Object.values(porDia).reduce((s, d) => s + d.ingresos, 0);
  const totalGastos = Object.values(porDia).reduce((s, d) => s + d.gastos, 0);

  const movsDia = diaSel ? movs.filter((m) => m.fecha === diaSel) : [];

  const cuentas = configActiva(config).cuentas;
  const saldos = cuentas.map((c) => ({ ...c, saldo: saldoAl(c, movs, corte) }));
  const total = saldos.reduce((s, c) => s + c.saldo, 0);

  const gastosPorCategoria = Object.entries(
    movs
      .filter((m) => m.fecha.startsWith(mes) && m.tipo === "gasto")
      .reduce<Record<string, number>>((acc, m) => ({ ...acc, [m.categoria]: (acc[m.categoria] ?? 0) + m.monto }), {}),
  ).sort((a, b) => b[1] - a[1]);

  const totalHijos = gastosPorCategoria.filter(([c]) => esCategoriaHijos(c)).reduce((s, [, v]) => s + v, 0);

  const nombreMes =new Date(anio, mesNum - 1, 1).toLocaleDateString("es-CL", { month: "long", year: "numeric" });

  return (
    <section className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
      <div className="space-y-4">
      {/* Selector de mes */}
      <div className="flex items-center justify-between rounded-2xl bg-slate-800 p-2">
        <button onClick={() => cambiarMes(-1)} className="rounded-lg px-4 py-2 text-xl" aria-label="Mes anterior">
          ‹
        </button>
        <span className="inline-block font-medium first-letter:uppercase">{nombreMes}</span>
        <button onClick={() => cambiarMes(1)} className="rounded-lg px-4 py-2 text-xl" aria-label="Mes siguiente">
          ›
        </button>
      </div>

      {/* Totales del mes */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <Dato titulo="Ingresos" valor={totalIngresos} color="text-emerald-400" />
        <Dato titulo="Gastos" valor={totalGastos} color="text-rose-300" />
        <Dato
          titulo="Balance"
          valor={totalIngresos - totalGastos}
          color={totalIngresos - totalGastos >= 0 ? "text-emerald-400" : "text-rose-300"}
        />
      </div>

      {/* Calendario */}
      <div className="rounded-2xl bg-slate-800/60 p-2">
        <div className="grid grid-cols-7 text-center text-xs text-slate-400">
          {DIAS.map((d, i) => (
            <div key={i} className="py-1">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: primerDia }).map((_, i) => (
            <div key={`v${i}`} />
          ))}
          {Array.from({ length: diasEnMes }).map((_, i) => {
            const fecha = `${mes}-${z(i + 1)}`;
            const t = porDia[fecha];
            const seleccionado = fecha === diaSel;
            const esHoy = fecha === hoy;
            return (
              <button
                key={fecha}
                onClick={() => setDiaSel(fecha)}
                className={`flex min-h-14 flex-col items-center rounded-lg p-0.5 text-xs leading-tight ${
                  seleccionado ? "bg-emerald-800" : t ? "bg-slate-800" : ""
                } ${esHoy ? "ring-1 ring-emerald-400" : ""}`}
              >
                <span className={`mb-0.5 ${fecha > hoy ? "text-slate-600" : ""}`}>{i + 1}</span>
                {t?.ingresos ? (
                  <span className="max-w-full text-[9px] leading-tight tracking-tighter text-emerald-400 tabular-nums">
                    <MontoDia signo="+" n={t.ingresos} />
                  </span>
                ) : null}
                {t?.gastos ? (
                  <span className="max-w-full text-[9px] leading-tight tracking-tighter text-rose-300 tabular-nums">
                    <MontoDia signo="−" n={t.gastos} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      </div>
      <div className="space-y-4">
      {/* Detalle del día */}
      {diaSel && (
        <div>
          <h2 className="mb-2 text-sm text-slate-400 first-letter:uppercase">{fechaLarga(diaSel)}</h2>
          {movsDia.length ? (
            <ListaMovimientos
              config={config}
              movs={movsDia}
              onBorrar={(id) => onCambiar(movs.filter((m) => m.id !== id))}
              onCambiar={(m) => onCambiar(movs.map((x) => (x.id === m.id ? m : x)))}
            />
          ) : (
            <p className="rounded-2xl bg-slate-800/60 p-3 text-sm text-slate-400">Sin movimientos este día.</p>
          )}
        </div>
      )}

      {/* Saldo por banco */}
      <div className="rounded-2xl bg-slate-800/60 p-4">
        <h2 className="text-sm text-slate-400">
          Saldo por banco {esMesActual ? "hoy" : `al ${fechaLarga(corte)}`}
        </h2>
        {saldos.length > 0 && <p className="mb-3 text-xs text-slate-500">Toca un banco para ver sus movimientos del mes.</p>}
        {saldos.map((c) => {
          const abierto = bancoAbierto === c.id;
          return (
            <div key={c.id} className={abierto ? "-mx-2 mb-2 rounded-xl bg-slate-900/50 px-2 py-1" : ""}>
              <button
                onClick={() => setBancoAbierto(abierto ? null : c.id)}
                aria-expanded={abierto}
                className="flex w-full items-center justify-between gap-2 py-1 text-left"
              >
                <span>
                  {c.nombre}
                  {c.esCuentaSueldo && <span className="ml-1 text-xs text-slate-500">(sueldo)</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className={c.saldo < 0 ? "text-rose-300" : ""}>{formatoCLP(c.saldo)}</span>
                  <span className="text-xs text-slate-400">{abierto ? "▲" : "▼"}</span>
                </span>
              </button>
              {abierto && (
                <MovimientosDelBanco
                  config={config}
                  cuenta={c}
                  movs={movs}
                  desde={`${mes}-01`}
                  hasta={finDeMes}
                  nombreMes={nombreMes}
                  recientesPrimero={recientesPrimero}
                  onOrden={() => setRecientesPrimero(!recientesPrimero)}
                  onCambiar={onCambiar}
                />
              )}
            </div>
          );
        })}
        <div className="mt-2 flex justify-between border-t border-slate-700 pt-2 font-semibold">
          <span>Total</span>
          <span className={total < 0 ? "text-rose-300" : "text-emerald-400"}>{formatoCLP(total)}</span>
        </div>
        {!saldos.length && <p className="text-sm text-slate-400">Agrega tus bancos en Ajustes.</p>}
      </div>

      {/* Gastos por categoría */}
      {gastosPorCategoria.length > 0 && (
        <div className="rounded-2xl bg-slate-800/60 p-4">
          <h2 className="mb-3 text-sm text-slate-400">Gastos del mes por categoría</h2>
          {totalHijos > 0 && (
            <div className="mb-3 flex justify-between rounded-lg bg-slate-900 p-2 text-sm">
              <span>👧👦 Total hijos</span>
              <span className="font-semibold">
                {formatoCLP(totalHijos)}{" "}
                <span className="text-xs text-slate-400">({Math.round((totalHijos / totalGastos) * 100)}%)</span>
              </span>
            </div>
          )}
          {gastosPorCategoria.map(([cat, monto]) => {
            const abierta = categoriaAbierta === cat;
            const registros = movs
              .filter((m) => m.fecha.startsWith(mes) && m.tipo === "gasto" && m.categoria === cat)
              .sort((a, b) => b.fecha.localeCompare(a.fecha));
            return (
              <div key={cat} className={`mb-2 ${abierta ? "-mx-2 rounded-xl bg-slate-900/50 px-2 py-2" : ""}`}>
                <button
                  onClick={() => setCategoriaAbierta(abierta ? null : cat)}
                  aria-expanded={abierta}
                  className="block w-full text-left"
                >
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0">
                      {cat}
                      <span className="ml-1 text-xs text-slate-500">
                        ({registros.length} registro{registros.length === 1 ? "" : "s"})
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {formatoCLP(monto)}
                      <span className="text-xs text-slate-400">{abierta ? "▲" : "▼"}</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded bg-slate-700">
                    <div className="h-2 rounded bg-rose-400" style={{ width: `${(monto / totalGastos) * 100}%` }} />
                  </div>
                </button>
                {abierta && (
                  <div className="mt-2">
                    <ListaMovimientos
                      config={config}
                      movs={registros}
                      onBorrar={(id) => onCambiar(movs.filter((m) => m.id !== id))}
                      onCambiar={(m) => onCambiar(movs.map((x) => (x.id === m.id ? m : x)))}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      </div>
    </section>
  );
}

/** Movimientos de un banco en el mes (ingresos, gastos y traspasos), por fecha y con el saldo después de cada uno */
function MovimientosDelBanco({
  config,
  cuenta,
  movs,
  desde,
  hasta,
  nombreMes,
  recientesPrimero,
  onOrden,
  onCambiar,
}: {
  config: Configuracion;
  cuenta: Cuenta;
  movs: Movimiento[];
  desde: string;
  hasta: string;
  nombreMes: string;
  recientesPrimero: boolean;
  onOrden: () => void;
  onCambiar: (m: Movimiento[]) => void;
}) {
  const c = cartola(cuenta, movs, desde, hasta);
  const lista = c.lineas.map((l) => l.mov);
  if (recientesPrimero) lista.reverse();
  const saldos = Object.fromEntries(c.lineas.map((l) => [l.mov.id, l.saldo]));

  return (
    <div className="space-y-2 pb-2 pt-1 text-sm">
      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
        <span>Saldo al iniciar el mes: {formatoCLP(c.saldoInicial)}</span>
        {lista.length > 1 && (
          <button onClick={onOrden} className="shrink-0 rounded-lg bg-slate-800 px-2 py-1 text-slate-300">
            {recientesPrimero ? "Más recientes primero" : "Más antiguos primero"} ⇅
          </button>
        )}
      </div>
      {lista.length ? (
        <ListaMovimientos
          config={config}
          movs={lista}
          cuentaId={cuenta.id}
          saldos={saldos}
          onBorrar={(id) => onCambiar(movs.filter((m) => m.id !== id))}
          onCambiar={(m) => onCambiar(movs.map((x) => (x.id === m.id ? m : x)))}
        />
      ) : (
        <p className="rounded-xl bg-slate-800/60 p-3 text-slate-400 first-letter:uppercase">
          Sin movimientos en {nombreMes}.
        </p>
      )}
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div>
          <p className="text-slate-400">Entró</p>
          <p className="text-emerald-400">+{formatoCLP(c.entradas)}</p>
        </div>
        <div>
          <p className="text-slate-400">Salió</p>
          <p className="text-rose-300">−{formatoCLP(c.salidas)}</p>
        </div>
        <div>
          <p className="text-slate-400">Saldo final</p>
          <p className={c.saldoFinal < 0 ? "text-rose-300" : ""}>{formatoCLP(c.saldoFinal)}</p>
        </div>
      </div>
    </div>
  );
}

/** Monto completo de un día: si la celda es angosta, baja de línea después de un punto (1.890. / 264) */
function MontoDia({ signo, n }: { signo: string; n: number }) {
  const partes = formatoNumero(n).split(".");
  return (
    <>
      {signo}
      {partes.map((p, i) => (
        <Fragment key={i}>
          {p}
          {i < partes.length - 1 && (
            <>
              .<wbr />
            </>
          )}
        </Fragment>
      ))}
    </>
  );
}

function Dato({ titulo, valor, color }: { titulo: string; valor: number; color: string }) {
  return (
    <div className="rounded-2xl bg-slate-800 p-3">
      <p className="text-xs text-slate-400">{titulo}</p>
      <p className={`text-sm font-semibold ${color}`}>{formatoCLP(valor)}</p>
    </div>
  );
}
