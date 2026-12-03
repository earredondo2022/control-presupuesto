"use client";

import { useMemo, useState } from "react";
import { nuevoId } from "@/lib/almacen";
import { describirDia, mesDe, mesRealDe, nombreMes, proyectar, sumarMeses, type Estado, type ItemMes, type MesProyectado } from "@/lib/compromisos";
import { formatoCLP, formatoCorto, hoyISO, type Configuracion, type Movimiento } from "@/lib/tipos";
import { saldoAl } from "./comunes";

const MESES_ATRAS = 2;
const MESES_ADELANTE = 13;

const ESTILO: Record<Estado, { texto: string; clase: string }> = {
  pagado: { texto: "✓", clase: "bg-emerald-900 text-emerald-300" },
  pendiente: { texto: "Pendiente", clase: "bg-slate-700 text-slate-200" },
  atrasado: { texto: "Sin registrar", clase: "bg-rose-900 text-rose-200" },
  proyectado: { texto: "Proyectado", clase: "border border-slate-600 text-slate-400" },
};

export default function Proyeccion({
  config,
  movs,
  onMovs,
}: {
  config: Configuracion;
  movs: Movimiento[];
  onMovs: (m: Movimiento[]) => void;
}) {
  const hoy = hoyISO();
  const mesHoy = mesDe(hoy);
  const desde = sumarMeses(mesHoy, -MESES_ATRAS);
  const [sel, setSel] = useState(mesHoy);
  const [verTabla, setVerTabla] = useState(false);

  const saldoTotal = (hasta: string) => config.cuentas.reduce((s, c) => s + saldoAl(c, movs, hasta), 0);
  const meses = useMemo(
    () => proyectar(config, movs, desde, MESES_ATRAS + MESES_ADELANTE, hoy, saldoTotal),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config, movs, desde, hoy],
  );
  const actual = meses.find((m) => m.mes === sel) ?? meses[MESES_ATRAS];

  /** Registra el pago/cobro de un compromiso con su monto esperado */
  const marcarPagado = (item: ItemMes, mesPresupuesto: string) => {
    const c = item.compromiso;
    const mes = mesRealDe(c, mesPresupuesto);
    const [a, m] = mes.split("-").map(Number);
    const ultimo = new Date(a, m, 0).getDate();
    // Fecha variable: hoy si es el mes actual; si es un mes pasado, su último día
    const dia = c.diaVariable ? ultimo : Math.min(c.diaDelMes, ultimo);
    let fecha = `${mes}-${String(dia).padStart(2, "0")}`;
    if (fecha > hoy) fecha = hoy;
    const descripcion = c.cuotas && item.cuota ? `${c.nombre} (cuota ${item.cuota}/${c.cuotas.total})` : c.nombre;
    if (!confirm(`¿Registrar ${c.tipo === "ingreso" ? "ingreso" : "pago"} de ${descripcion} por ${formatoCLP(c.monto)} el ${fecha}?`)) return;
    onMovs([
      {
        id: nuevoId(),
        fecha,
        tipo: c.tipo,
        monto: c.monto,
        cuentaId: c.cuentaId,
        categoria: c.categoria,
        descripcion,
        compromisoId: c.id,
        textoOriginal: "(marcado en Proyección)",
        creadoEn: new Date().toISOString(),
      },
      ...movs,
    ]);
  };

  return (
    <section className="space-y-4">
      <TotalBancos config={config} movs={movs} hoy={hoy} total={saldoTotal(hoy)} />

      {/* Selector de mes */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {meses.map((m) => (
          <button
            key={m.mes}
            onClick={() => setSel(m.mes)}
            className={`shrink-0 rounded-xl px-3 py-2 text-center text-xs ${
              m.mes === actual.mes ? "bg-emerald-700" : "bg-slate-800"
            } ${m.mes === mesHoy ? "ring-1 ring-emerald-400" : ""}`}
          >
            <span className="block first-letter:uppercase">{nombreMes(m.mes, false).slice(0, 3)}</span>
            <span className="block text-[10px] text-slate-300">{m.mes.slice(0, 4)}</span>
            <span className={`block text-[10px] ${m.neto >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
              {m.neto >= 0 ? "+" : "−"}
              {formatoCorto(Math.abs(m.neto))}
            </span>
          </button>
        ))}
      </div>

      <TarjetaMes
        mes={actual}
        esPasado={actual.mes < mesHoy}
        esActual={actual.mes === mesHoy}
        config={config}
        onMarcar={marcarPagado}
        onBorrar={(id) => onMovs(movs.filter((m) => m.id !== id))}
      />

      {/* Resumen de todos los meses */}
      <div className="rounded-2xl bg-slate-800/60 p-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm text-slate-400">Resumen por mes</h2>
          <button onClick={() => setVerTabla(!verTabla)} className="text-xs text-emerald-400">
            {verTabla ? "Ocultar tabla completa" : "Ver tabla completa"}
          </button>
        </div>
        <table className="w-full text-right text-xs">
          <thead className="text-slate-400">
            <tr>
              <th className="text-left font-normal">Mes</th>
              <th className="font-normal">Ingresos</th>
              <th className="font-normal">Gastos</th>
              <th className="font-normal">Neto</th>
              <th className="font-normal">Saldo cierre</th>
            </tr>
          </thead>
          <tbody>
            {meses.map((m) => (
              <tr
                key={m.mes}
                onClick={() => setSel(m.mes)}
                className={`cursor-pointer border-t border-slate-800 ${m.mes === actual.mes ? "bg-slate-800" : ""} ${m.mes < mesHoy ? "text-slate-400" : ""}`}
              >
                <td className="py-1.5 text-left first-letter:uppercase">
                  {nombreMes(m.mes, false).slice(0, 3)} {m.mes.slice(2, 4)}
                </td>
                <td className="text-emerald-400">{formatoCorto(m.totalIngresos)}</td>
                <td className="text-rose-300">{formatoCorto(m.totalGastos)}</td>
                <td className={m.neto >= 0 ? "text-emerald-400" : "text-rose-300"}>
                  {m.neto < 0 && "−"}
                  {formatoCorto(Math.abs(m.neto))}
                </td>
                <td className={m.saldoCierre >= 0 ? "" : "text-rose-300"}>
                  {m.saldoCierre < 0 && "−"}
                  {formatoCorto(Math.abs(m.saldoCierre))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-slate-500">
          Los meses futuros solo incluyen tus compromisos. El saldo de cierre parte de lo que tienes hoy en los bancos.
        </p>
      </div>

      {verTabla && <TablaCompleta meses={meses} config={config} mesHoy={mesHoy} />}
    </section>
  );
}

/** Total en bancos; al tocarlo se despliega el saldo de cada banco */
function TotalBancos({ config, movs, hoy, total }: { config: Configuracion; movs: Movimiento[]; hoy: string; total: number }) {
  const [abierto, setAbierto] = useState(false);
  const bancos = config.cuentas
    .map((c) => ({ ...c, saldo: saldoAl(c, movs, hoy) }))
    .filter((c) => !c.archivada || c.saldo !== 0)
    .sort((a, b) => b.saldo - a.saldo);

  return (
    <button
      onClick={() => setAbierto(!abierto)}
      aria-expanded={abierto}
      className="block w-full rounded-2xl bg-slate-800 p-4 text-center"
    >
      <p className="text-xs text-slate-400">Hoy tienes en tus bancos</p>
      <p className="text-2xl font-semibold">{formatoCLP(total)}</p>
      <p className="mt-1 text-[11px] text-slate-500">{abierto ? "▲ ocultar detalle" : "▼ toca para ver cada banco"}</p>
      {abierto && (
        <ul className="mt-3 divide-y divide-slate-700 border-t border-slate-700 text-left text-sm">
          {bancos.map((c) => (
            <li key={c.id} className="flex justify-between py-2">
              <span>
                {c.nombre}
                {c.esCuentaSueldo && <span className="ml-1 text-xs text-slate-500">(sueldo)</span>}
              </span>
              <span className={c.saldo < 0 ? "text-rose-300" : ""}>{formatoCLP(c.saldo)}</span>
            </li>
          ))}
        </ul>
      )}
    </button>
  );
}

function TarjetaMes({
  mes,
  esPasado,
  esActual,
  config,
  onMarcar,
  onBorrar,
}: {
  mes: MesProyectado;
  esPasado: boolean;
  esActual: boolean;
  config: Configuracion;
  onMarcar: (i: ItemMes, mes: string) => void;
  onBorrar: (id: string) => void;
}) {
  const ingresos = mes.items.filter((i) => i.compromiso.tipo === "ingreso");
  const pagos = mes.items.filter((i) => i.compromiso.tipo === "gasto");

  const Fila = ({ i }: { i: ItemMes }) => {
    const c = i.compromiso;
    const cuenta = config.cuentas.find((x) => x.id === c.cuentaId)?.nombre;
    return (
      <li className="flex items-center gap-2 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{c.nombre}</p>
          <p className="text-[11px] text-slate-400">
            {describirDia(c)}
            {cuenta && ` · ${cuenta}`}
            {c.cuotas && i.cuota !== null && ` · cuota ${i.cuota}/${c.cuotas.total}`}
          </p>
        </div>
        <span className={`text-sm ${c.tipo === "ingreso" ? "text-emerald-400" : "text-rose-300"}`}>{formatoCLP(i.monto)}</span>
        {i.estado !== "pagado" && (esActual || esPasado) ? (
          <button onClick={() => onMarcar(i, mes.mes)} className={`rounded-full px-2 py-1 text-[10px] ${ESTILO[i.estado].clase}`}>
            {ESTILO[i.estado].texto} ✎
          </button>
        ) : (
          <span className={`rounded-full px-2 py-1 text-[10px] ${ESTILO[i.estado].clase}`}>{ESTILO[i.estado].texto}</span>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-3 rounded-2xl bg-slate-800 p-4">
      <h2 className="font-semibold first-letter:uppercase">{nombreMes(mes.mes)}</h2>
      <div className="grid grid-cols-2 gap-2 text-center text-xs">
        <div className="rounded-lg bg-slate-900 p-2">
          <p className="text-slate-400">Ingresos</p>
          <p className="text-sm font-semibold text-emerald-400">{formatoCLP(mes.totalIngresos)}</p>
        </div>
        <div className="rounded-lg bg-slate-900 p-2">
          <p className="text-slate-400">Gastos</p>
          <p className="text-sm font-semibold text-rose-300">{formatoCLP(mes.totalGastos)}</p>
        </div>
        <div className="rounded-lg bg-slate-900 p-2">
          <p className="text-slate-400">Sobrante del mes</p>
          <p className={`text-sm font-semibold ${mes.neto >= 0 ? "text-emerald-400" : "text-rose-300"}`}>{formatoCLP(mes.neto)}</p>
        </div>
        <div className="rounded-lg bg-slate-900 p-2">
          <p className="text-slate-400">{esPasado ? "Saldo al cierre" : "Saldo al cierre (estimado)"}</p>
          <p className={`text-sm font-semibold ${mes.saldoCierre >= 0 ? "" : "text-rose-300"}`}>{formatoCLP(mes.saldoCierre)}</p>
        </div>
      </div>
      {esActual && (mes.porPagar > 0 || mes.porRecibir > 0) && (
        <p className="text-xs text-slate-400">
          Falta pagar {formatoCLP(mes.porPagar)} y recibir {formatoCLP(mes.porRecibir)} este mes.
        </p>
      )}

      {ingresos.length > 0 && (
        <div>
          <p className="text-xs text-slate-400">Ingresos</p>
          <ul className="divide-y divide-slate-700">
            {ingresos.map((i) => (
              <Fila key={i.compromiso.id} i={i} />
            ))}
          </ul>
        </div>
      )}
      {pagos.length > 0 && (
        <div>
          <p className="text-xs text-slate-400">Pagos</p>
          <ul className="divide-y divide-slate-700">
            {pagos.map((i) => (
              <Fila key={i.compromiso.id} i={i} />
            ))}
          </ul>
        </div>
      )}
      {mes.ingresosVariables.length > 0 && (
        <GrupoVariables titulo="Ingresos variables" movs={mes.ingresosVariables} config={config} onBorrar={onBorrar} />
      )}
      {mes.gastosVariables.length > 0 && (
        <GrupoVariables titulo="Gastos variables" movs={mes.gastosVariables} config={config} onBorrar={onBorrar} />
      )}
      {!mes.items.length && <p className="text-sm text-slate-400">Sin compromisos este mes. Agrégalos en Ajustes.</p>}
    </div>
  );
}

/** Fila agrupada de gastos (o ingresos) variables: al tocarla se despliega cada registro */
function GrupoVariables({
  titulo,
  movs,
  config,
  onBorrar,
}: {
  titulo: string;
  movs: Movimiento[];
  config: Configuracion;
  onBorrar: (id: string) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const esIngreso = movs[0]?.tipo === "ingreso";
  const total = movs.reduce((s, m) => s + m.monto, 0);
  const porCategoria = Object.entries(
    movs.reduce<Record<string, number>>((acc, m) => ({ ...acc, [m.categoria]: (acc[m.categoria] ?? 0) + m.monto }), {}),
  ).sort((a, b) => b[1] - a[1]);
  const color = esIngreso ? "text-emerald-400" : "text-rose-300";

  return (
    <div className="border-t border-slate-700 pt-2">
      <button onClick={() => setAbierto(!abierto)} className="flex w-full items-center gap-2 py-1 text-left" aria-expanded={abierto}>
        <span className={`text-xs text-slate-400 transition-transform ${abierto ? "rotate-90" : ""}`}>▶</span>
        <span className="flex-1">
          <span className="block text-sm">{titulo}</span>
          <span className="block text-[11px] text-slate-400">
            {movs.length} registro{movs.length === 1 ? "" : "s"} · toca para {abierto ? "ocultar" : "ver"} el detalle
          </span>
        </span>
        <span className={`text-sm font-semibold ${color}`}>{formatoCLP(total)}</span>
      </button>

      {abierto && (
        <div className="mt-2 space-y-2">
          {porCategoria.length > 1 && (
            <div className="flex flex-wrap gap-1">
              {porCategoria.map(([cat, monto]) => (
                <span key={cat} className="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300">
                  {cat} {formatoCorto(monto)}
                </span>
              ))}
            </div>
          )}
          <ul className="divide-y divide-slate-700/60 rounded-xl bg-slate-900/60">
            {movs.map((m) => (
              <li key={m.id} className="flex items-center gap-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{m.descripcion}</p>
                  <p className="text-[11px] text-slate-400">
                    {m.fecha.slice(8, 10)}/{m.fecha.slice(5, 7)} · {m.categoria} ·{" "}
                    {config.cuentas.find((c) => c.id === m.cuentaId)?.nombre ?? "Sin cuenta"}
                  </p>
                </div>
                <span className={`text-sm ${color}`}>{formatoCLP(m.monto)}</span>
                <button
                  onClick={() => confirm(`¿Borrar "${m.descripcion}" por ${formatoCLP(m.monto)}?`) && onBorrar(m.id)}
                  className="px-1 text-slate-500"
                  aria-label="Borrar registro"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Tabla compromisos × meses, como la planilla */
function TablaCompleta({ meses, config, mesHoy }: { meses: MesProyectado[]; config: Configuracion; mesHoy: string }) {
  const filas = [...config.compromisos].sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === "gasto" ? -1 : 1));
  const celda = (mes: MesProyectado, id: string) => mes.items.find((i) => i.compromiso.id === id);
  const color: Record<Estado, string> = {
    pagado: "bg-emerald-900/70 text-emerald-200",
    pendiente: "text-slate-200",
    atrasado: "bg-rose-900/60 text-rose-200",
    proyectado: "text-rose-300/80",
  };
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});

  /** Fila agrupada de variables + (si está abierta) una sub-fila por categoría */
  const FilasVariables = ({ tipo, titulo }: { tipo: "gasto" | "ingreso"; titulo: string }) => {
    const lista = (m: MesProyectado) => (tipo === "gasto" ? m.gastosVariables : m.ingresosVariables);
    const total = (m: MesProyectado) => lista(m).reduce((s, x) => s + x.monto, 0);
    if (!meses.some((m) => total(m) > 0)) return null;
    const categorias = [...new Set(meses.flatMap((m) => lista(m).map((x) => x.categoria)))].sort();
    const abierto = !!abiertos[tipo];
    const tono = tipo === "gasto" ? "text-rose-300" : "text-emerald-400";
    return (
      <>
        <tr className="cursor-pointer border-t border-slate-800 bg-slate-800/40" onClick={() => setAbiertos({ ...abiertos, [tipo]: !abierto })}>
          <td className="sticky left-0 max-w-36 truncate bg-slate-900 pr-2 text-left">
            <span className={`mr-1 inline-block text-[9px] text-slate-400 transition-transform ${abierto ? "rotate-90" : ""}`}>▶</span>
            {titulo}
          </td>
          {meses.map((m) => (
            <td key={m.mes} className={`px-1.5 py-1 ${tono}`}>
              {total(m) ? formatoCorto(total(m)) : ""}
            </td>
          ))}
        </tr>
        {abierto &&
          categorias.map((cat) => (
            <tr key={cat} className="text-slate-400">
              <td className="sticky left-0 max-w-36 truncate bg-slate-900 pl-4 pr-2 text-left">{cat}</td>
              {meses.map((m) => {
                const v = lista(m).filter((x) => x.categoria === cat).reduce((s, x) => s + x.monto, 0);
                return (
                  <td key={m.mes} className="px-1.5 py-0.5">
                    {v ? formatoCorto(v) : ""}
                  </td>
                );
              })}
            </tr>
          ))}
      </>
    );
  };

  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="text-right text-[11px]">
        <thead>
          <tr className="text-slate-400">
            <th className="sticky left-0 bg-slate-900 pr-2 text-left font-normal">Compromiso</th>
            {meses.map((m) => (
              <th key={m.mes} className={`px-1.5 font-normal first-letter:uppercase ${m.mes === mesHoy ? "text-emerald-400" : ""}`}>
                {nombreMes(m.mes, false).slice(0, 3)} {m.mes.slice(2, 4)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((c) => (
            <tr key={c.id} className="border-t border-slate-800">
              <td className="sticky left-0 max-w-36 truncate bg-slate-900 pr-2 text-left">{c.nombre}</td>
              {meses.map((m) => {
                const i = celda(m, c.id);
                return (
                  <td key={m.mes} className={`px-1.5 py-1 ${i ? color[i.estado] : ""}`}>
                    {i ? formatoCorto(i.monto) : ""}
                  </td>
                );
              })}
            </tr>
          ))}
          <FilasVariables tipo="gasto" titulo="Gastos variables" />
          <FilasVariables tipo="ingreso" titulo="Ingresos variables" />
          <tr className="border-t border-slate-600 font-semibold">
            <td className="sticky left-0 bg-slate-900 pr-2 text-left text-rose-300">Gastos</td>
            {meses.map((m) => (
              <td key={m.mes} className="px-1.5 py-1 text-rose-300">
                {formatoCorto(m.totalGastos)}
              </td>
            ))}
          </tr>
          <tr className="font-semibold">
            <td className="sticky left-0 bg-slate-900 pr-2 text-left text-emerald-400">Ingresos</td>
            {meses.map((m) => (
              <td key={m.mes} className="px-1.5 py-1 text-emerald-400">
                {formatoCorto(m.totalIngresos)}
              </td>
            ))}
          </tr>
          <tr className="font-semibold">
            <td className="sticky left-0 bg-slate-900 pr-2 text-left">Sobrante</td>
            {meses.map((m) => (
              <td key={m.mes} className={`px-1.5 py-1 ${m.neto >= 0 ? "" : "text-rose-300"}`}>
                {m.neto < 0 && "−"}
                {formatoCorto(Math.abs(m.neto))}
              </td>
            ))}
          </tr>
          <tr className="font-semibold">
            <td className="sticky left-0 bg-slate-900 pr-2 text-left text-cyan-300">Saldo cierre</td>
            {meses.map((m) => (
              <td key={m.mes} className={`px-1.5 py-1 ${m.saldoCierre >= 0 ? "text-cyan-300" : "text-rose-300"}`}>
                {m.saldoCierre < 0 && "−"}
                {formatoCorto(Math.abs(m.saldoCierre))}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-slate-500">Verde: pagado · rojo claro: proyectado · rojo: sin registrar.</p>
    </div>
  );
}
