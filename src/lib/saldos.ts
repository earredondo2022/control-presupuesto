import type { Cuenta, Movimiento } from "./tipos";

/** Cuánto cambia el saldo de una cuenta por un movimiento (un traspaso resta en el origen y suma en el destino) */
export function efectoEnCuenta(m: Movimiento, cuentaId: string): number {
  if (m.tipo === "traspaso") return m.cuentaId === cuentaId ? -m.monto : m.cuentaDestinoId === cuentaId ? m.monto : 0;
  if (m.cuentaId !== cuentaId) return 0;
  return m.tipo === "ingreso" ? m.monto : -m.monto;
}

/** Saldo de una cuenta considerando los movimientos hasta una fecha (inclusive). */
export const saldoAl = (cuenta: Cuenta, movs: Movimiento[], hastaISO: string) =>
  cuenta.saldoInicial + movs.filter((m) => m.fecha <= hastaISO).reduce((s, m) => s + efectoEnCuenta(m, cuenta.id), 0);

/** ¿El movimiento pasa por esta cuenta? (en un traspaso, como origen o como destino) */
const pasaPor = (m: Movimiento, cuentaId: string) =>
  m.cuentaId === cuentaId || (m.tipo === "traspaso" && m.cuentaDestinoId === cuentaId);

/** Del más antiguo al más reciente; el mismo día, en el orden en que se anotaron. */
export const porFechaAscendente = (a: Movimiento, b: Movimiento) =>
  a.fecha.localeCompare(b.fecha) || a.creadoEn.localeCompare(b.creadoEn) || a.id.localeCompare(b.id);

export interface LineaCartola {
  mov: Movimiento;
  /** Lo que sumó (+) o restó (−) al saldo de la cuenta */
  efecto: number;
  /** Saldo de la cuenta después de este movimiento */
  saldo: number;
}

export interface Cartola {
  /** Saldo antes del primer día del período */
  saldoInicial: number;
  /** Del más antiguo al más reciente */
  lineas: LineaCartola[];
  /** Lo que entró a la cuenta en el período (ingresos y traspasos recibidos) */
  entradas: number;
  /** Lo que salió de la cuenta en el período (gastos y traspasos enviados), en positivo */
  salidas: number;
  /** Saldo al terminar el período */
  saldoFinal: number;
}

/**
 * Cartola de una cuenta entre dos fechas (inclusive): sus ingresos, gastos y traspasos ordenados por fecha,
 * con el saldo que quedó después de cada uno.
 */
export function cartola(cuenta: Cuenta, movs: Movimiento[], desde: string, hasta: string): Cartola {
  const propios = movs.filter((m) => pasaPor(m, cuenta.id));
  const saldoInicial = saldoAl(cuenta, propios, diaAnterior(desde));
  let saldo = saldoInicial;
  let entradas = 0;
  let salidas = 0;
  const lineas = propios
    .filter((m) => m.fecha >= desde && m.fecha <= hasta)
    .sort(porFechaAscendente)
    .map((mov) => {
      const efecto = efectoEnCuenta(mov, cuenta.id);
      saldo += efecto;
      if (efecto > 0) entradas += efecto;
      else salidas -= efecto;
      return { mov, efecto, saldo };
    });
  return { saldoInicial, lineas, entradas, salidas, saldoFinal: saldo };
}

/** "2026-12-01" → "2026-11-30" */
export function diaAnterior(fechaISO: string): string {
  const [a, m, d] = fechaISO.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d - 1));
  return f.toISOString().slice(0, 10);
}
