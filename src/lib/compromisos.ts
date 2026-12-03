import type { Compromiso, Configuracion, Mes, Movimiento } from "./tipos";

export const mesDe = (fechaISO: string): Mes => fechaISO.slice(0, 7);

const aNumero = (mes: Mes) => {
  const [a, m] = mes.split("-").map(Number);
  return a * 12 + (m - 1);
};

export const sumarMeses = (mes: Mes, n: number): Mes => {
  const t = aNumero(mes) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};

/** Meses desde `a` hasta `b` (b − a) */
export const difMeses = (a: Mes, b: Mes) => aNumero(b) - aNumero(a);

export const nombreMes = (mes: Mes, conAnio = true) => {
  const [a, m] = mes.split("-").map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString("es-CL", conAnio ? { month: "long", year: "numeric" } : { month: "long" });
};

/** Número de cuota que corresponde a ese mes, o null si no es un crédito en cuotas. */
export function cuotaEnMes(c: Compromiso, mes: Mes): number | null {
  if (!c.cuotas) return null;
  return c.cuotas.numeroRef + difMeses(c.cuotas.mesRef, mes);
}

/** Mes en que se paga la última cuota */
export const mesUltimaCuota = (c: Compromiso): Mes | null =>
  c.cuotas ? sumarMeses(c.cuotas.mesRef, c.cuotas.total - c.cuotas.numeroRef) : null;

/** Terminado: pasó su fecha de término, su único mes o su última cuota */
export const estaTerminado = (c: Compromiso, mesHoy: Mes) =>
  (!!c.fin && c.fin < mesHoy) ||
  (c.frecuencia === "unico" && !!c.mesUnico && c.mesUnico < mesHoy) ||
  (!!c.cuotas && (cuotaEnMes(c, mesHoy) ?? 0) > c.cuotas.total);

/** ¿Corresponde pagar/recibir este compromiso en ese mes? */
export function aplicaEnMes(c: Compromiso, mes: Mes): boolean {
  if (c.pausado) return false;
  if (c.inicio && mes < c.inicio) return false;
  if (c.fin && mes > c.fin) return false;
  if (c.frecuencia === "unico") return c.mesUnico === mes;
  if (c.frecuencia === "meses" && !(c.meses ?? []).includes(Number(mes.slice(5, 7)))) return false;
  const n = cuotaEnMes(c, mes);
  if (n !== null && (n < 1 || n > c.cuotas!.total)) return false;
  return true;
}

export type Estado = "pagado" | "pendiente" | "atrasado" | "proyectado";

export interface ItemMes {
  compromiso: Compromiso;
  monto: number;
  estado: Estado;
  cuota: number | null;
  pagos: Movimiento[];
}

export interface ResumenMes {
  mes: Mes;
  items: ItemMes[];
  /** Movimientos del mes que no son de un compromiso (feria, bencina…) */
  otrosIngresos: number;
  otrosGastos: number;
  /** Gastos e ingresos variables del mes (los que no son de un compromiso), del más reciente al más antiguo */
  gastosVariables: Movimiento[];
  ingresosVariables: Movimiento[];
  totalIngresos: number;
  totalGastos: number;
  /** Ingresos − gastos del mes */
  neto: number;
  /** Lo que aún falta que entre / salga en el mes (compromisos no registrados) */
  porRecibir: number;
  porPagar: number;
}

/** Monto esperado de un compromiso en un mes: el ajustado para ese mes (UF) o el habitual */
export const montoDelMes = (c: Compromiso, mes: Mes) => c.montosPorMes?.[mes] ?? c.monto;

/** Mes en que realmente llega o se paga lo que cuenta para el presupuesto de `mes`. */
export const mesRealDe = (c: Compromiso, mes: Mes): Mes => (c.cuentaMesSiguiente ? sumarMeses(mes, -1) : mes);

export function resumenMes(config: Configuracion, movs: Movimiento[], mes: Mes, hoy: string): ResumenMes {
  const mesHoy = mesDe(hoy);
  const diaHoy = Number(hoy.slice(8, 10));
  const delMes = movs.filter((m) => mesDe(m.fecha) === mes);

  const items: ItemMes[] = [];
  for (const c of config.compromisos) {
    // Mes en que de verdad llega o se paga (el anterior, si se cuenta para el mes siguiente)
    const mesReal = mesRealDe(c, mes);
    const pagos = movs.filter((m) => m.compromisoId === c.id && mesDe(m.fecha) === mesReal);
    const cuota = cuotaEnMes(c, mes);
    if (pagos.length) {
      items.push({ compromiso: c, monto: pagos.reduce((s, m) => s + m.monto, 0), estado: "pagado", cuota, pagos });
    } else if (aplicaEnMes(c, mes)) {
      const estado: Estado =
        mesReal < mesHoy
          ? "atrasado"
          : mesReal > mesHoy
            ? "proyectado"
            : !c.diaVariable && c.diaDelMes < diaHoy
              ? "atrasado"
              : "pendiente";
      items.push({ compromiso: c, monto: montoDelMes(c, mes), estado, cuota, pagos });
    }
  }
  // Por día de pago; los de fecha variable al final
  const orden = (c: Compromiso) => (c.diaVariable ? 99 : c.diaDelMes);
  items.sort((a, b) => orden(a.compromiso) - orden(b.compromiso));

  const sueltos = delMes.filter((m) => !m.compromisoId || !config.compromisos.some((c) => c.id === m.compromisoId));
  const porFecha = (a: Movimiento, b: Movimiento) => b.fecha.localeCompare(a.fecha) || b.creadoEn.localeCompare(a.creadoEn);
  const gastosVariables = sueltos.filter((m) => m.tipo === "gasto").sort(porFecha);
  const ingresosVariables = sueltos.filter((m) => m.tipo === "ingreso").sort(porFecha);
  const otrosIngresos = ingresosVariables.reduce((s, m) => s + m.monto, 0);
  const otrosGastos = gastosVariables.reduce((s, m) => s + m.monto, 0);

  const suma = (tipo: "gasto" | "ingreso", filtro: (i: ItemMes) => boolean = () => true) =>
    items.filter((i) => i.compromiso.tipo === tipo && filtro(i)).reduce((s, i) => s + i.monto, 0);

  const totalIngresos = suma("ingreso") + otrosIngresos;
  const totalGastos = suma("gasto") + otrosGastos;

  return {
    mes,
    items,
    otrosIngresos,
    otrosGastos,
    gastosVariables,
    ingresosVariables,
    totalIngresos,
    totalGastos,
    neto: totalIngresos - totalGastos,
    porRecibir: suma("ingreso", (i) => i.estado !== "pagado"),
    porPagar: suma("gasto", (i) => i.estado !== "pagado"),
  };
}

export interface MesProyectado extends ResumenMes {
  /** Saldo total en bancos al cerrar el mes (real para meses pasados, proyectado desde hoy en adelante) */
  saldoCierre: number;
}

/**
 * Proyección de `cantidad` meses desde `desde`.
 * El saldo parte de lo que hay hoy en los bancos; en el mes actual se suma/resta lo pendiente
 * y en los meses siguientes el neto de los compromisos.
 */
export function proyectar(
  config: Configuracion,
  movs: Movimiento[],
  desde: Mes,
  cantidad: number,
  hoy: string,
  saldoAl: (hastaISO: string) => number,
): MesProyectado[] {
  const mesHoy = mesDe(hoy);
  const saldoHoy = saldoAl(hoy);
  let saldo = saldoHoy;
  const salida: MesProyectado[] = [];

  // Si la proyección parte después del mes actual, primero se avanza el saldo hasta ahí
  for (let m = mesHoy; m < desde; m = sumarMeses(m, 1)) {
    const r = resumenMes(config, movs, m, hoy);
    saldo += m === mesHoy ? r.porRecibir - r.porPagar : r.neto;
  }

  for (let i = 0; i < cantidad; i++) {
    const mes = sumarMeses(desde, i);
    const r = resumenMes(config, movs, mes, hoy);
    let saldoCierre: number;
    if (mes < mesHoy) {
      const [a, mm] = mes.split("-").map(Number);
      const fin = `${mes}-${String(new Date(a, mm, 0).getDate()).padStart(2, "0")}`;
      saldoCierre = saldoAl(fin);
    } else if (mes === mesHoy) {
      saldo = saldoHoy + r.porRecibir - r.porPagar;
      saldoCierre = saldo;
    } else {
      saldo += r.neto;
      saldoCierre = saldo;
    }
    salida.push({ ...r, saldoCierre });
  }
  return salida;
}

export const describirDia = (c: Compromiso) =>
  (c.diaVariable ? "Fecha variable" : `Día ${c.diaDelMes}`) + (c.cuentaMesSiguiente ? " del mes anterior" : "");

export const describirFrecuencia = (c: Compromiso) => {
  if (c.frecuencia === "unico") return c.mesUnico ? `solo en ${nombreMes(c.mesUnico)}` : "una vez";
  if (c.frecuencia === "meses") {
    const nombres = (c.meses ?? []).map((m) => nombreMes(`2000-${String(m).padStart(2, "0")}`, false).slice(0, 3));
    return `en ${nombres.join(", ")}`;
  }
  return "mensual";
};
