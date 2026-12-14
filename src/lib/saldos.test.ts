import { describe, expect, it } from "vitest";
import { cartola, diaAnterior, efectoEnCuenta, saldoAl } from "./saldos";
import type { Cuenta, Movimiento } from "./tipos";

const chile: Cuenta = { id: "chile", nombre: "Banco de Chile", alias: [], esCuentaSueldo: true, saldoInicial: 100_000 };

let n = 0;
const mov = (datos: Partial<Movimiento> & Pick<Movimiento, "fecha" | "tipo" | "monto">): Movimiento => ({
  id: `m${++n}`,
  cuentaId: "chile",
  categoria: "Otros",
  descripcion: "",
  compromisoId: null,
  textoOriginal: "",
  creadoEn: `${datos.fecha}T12:00:00.000Z`,
  ...datos,
});

describe("efectoEnCuenta", () => {
  it("un ingreso suma y un gasto resta en su cuenta", () => {
    expect(efectoEnCuenta(mov({ fecha: "2026-12-01", tipo: "ingreso", monto: 500 }), "chile")).toBe(500);
    expect(efectoEnCuenta(mov({ fecha: "2026-12-01", tipo: "gasto", monto: 300 }), "chile")).toBe(-300);
  });

  it("no afecta a otra cuenta", () => {
    expect(efectoEnCuenta(mov({ fecha: "2026-12-01", tipo: "gasto", monto: 300 }), "bci")).toBe(0);
  });

  it("un traspaso resta en el origen y suma en el destino", () => {
    const t = mov({ fecha: "2026-12-01", tipo: "traspaso", monto: 1_000, cuentaDestinoId: "bci" });
    expect(efectoEnCuenta(t, "chile")).toBe(-1_000);
    expect(efectoEnCuenta(t, "bci")).toBe(1_000);
    expect(efectoEnCuenta(t, "scotia")).toBe(0);
  });
});

describe("saldoAl", () => {
  const movs = [
    mov({ fecha: "2026-12-01", tipo: "ingreso", monto: 50_000 }),
    mov({ fecha: "2026-12-05", tipo: "gasto", monto: 20_000 }),
    mov({ fecha: "2026-12-10", tipo: "gasto", monto: 5_000 }),
  ];

  it("parte del saldo inicial y cuenta los movimientos hasta la fecha, inclusive", () => {
    expect(saldoAl(chile, movs, "2026-11-30")).toBe(100_000);
    expect(saldoAl(chile, movs, "2026-12-05")).toBe(130_000);
    expect(saldoAl(chile, movs, "2026-12-31")).toBe(125_000);
  });
});

describe("diaAnterior", () => {
  it("retrocede un día, también entre meses y años", () => {
    expect(diaAnterior("2026-12-15")).toBe("2026-12-14");
    expect(diaAnterior("2026-12-01")).toBe("2026-11-30");
    expect(diaAnterior("2026-03-01")).toBe("2026-02-28");
    expect(diaAnterior("2027-01-01")).toBe("2026-12-31");
  });
});

describe("cartola", () => {
  const sueldo = mov({ fecha: "2026-12-01", tipo: "ingreso", monto: 1_000_000, descripcion: "Sueldo" });
  const feriaTarde = mov({ fecha: "2026-12-05", tipo: "gasto", monto: 20_000, creadoEn: "2026-12-05T18:00:00.000Z" });
  const feriaManana = mov({ fecha: "2026-12-05", tipo: "gasto", monto: 15_000, creadoEn: "2026-12-05T09:00:00.000Z" });
  const alBci = mov({ fecha: "2026-12-03", tipo: "traspaso", monto: 300_000, cuentaDestinoId: "bci" });
  const desdeScotia = mov({ fecha: "2026-12-07", tipo: "traspaso", monto: 50_000, cuentaId: "scotia", cuentaDestinoId: "chile" });
  const deOtroBanco = mov({ fecha: "2026-12-04", tipo: "gasto", monto: 9_999, cuentaId: "bci" });
  const noviembre = mov({ fecha: "2026-11-20", tipo: "gasto", monto: 40_000 });
  const enero = mov({ fecha: "2027-01-02", tipo: "gasto", monto: 1_000 });
  const movs = [enero, feriaTarde, deOtroBanco, sueldo, desdeScotia, noviembre, feriaManana, alBci];

  const c = cartola(chile, movs, "2026-12-01", "2026-12-31");

  it("el saldo inicial incluye lo anterior al período", () => {
    expect(c.saldoInicial).toBe(60_000); // 100.000 − 40.000 de noviembre
  });

  it("trae solo los movimientos de la cuenta en el período, ordenados por fecha y luego por hora de registro", () => {
    expect(c.lineas.map((l) => l.mov.id)).toEqual([sueldo.id, alBci.id, feriaManana.id, feriaTarde.id, desdeScotia.id]);
  });

  it("muestra el saldo después de cada movimiento", () => {
    expect(c.lineas.map((l) => [l.efecto, l.saldo])).toEqual([
      [1_000_000, 1_060_000],
      [-300_000, 760_000],
      [-15_000, 745_000],
      [-20_000, 725_000],
      [50_000, 775_000],
    ]);
  });

  it("suma lo que entró y lo que salió, y cuadra con el saldo final", () => {
    expect(c.entradas).toBe(1_050_000);
    expect(c.salidas).toBe(335_000);
    expect(c.saldoFinal).toBe(775_000);
    expect(c.saldoInicial + c.entradas - c.salidas).toBe(c.saldoFinal);
    expect(c.saldoFinal).toBe(saldoAl(chile, movs, "2026-12-31"));
  });

  it("en la cuenta de destino el traspaso aparece como entrada", () => {
    const bci: Cuenta = { id: "bci", nombre: "BCI", alias: [], esCuentaSueldo: false, saldoInicial: 0 };
    const cb = cartola(bci, movs, "2026-12-01", "2026-12-31");
    expect(cb.lineas.map((l) => [l.mov.id, l.efecto])).toEqual([
      [alBci.id, 300_000],
      [deOtroBanco.id, -9_999],
    ]);
    expect(cb.saldoFinal).toBe(290_001);
  });

  it("sin movimientos en el período, queda vacía con el saldo que había", () => {
    const vacia = cartola(chile, movs, "2026-10-01", "2026-10-31");
    expect(vacia).toEqual({ saldoInicial: 100_000, lineas: [], entradas: 0, salidas: 0, saldoFinal: 100_000 });
  });
});
