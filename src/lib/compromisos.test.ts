import { describe, expect, it } from "vitest";
import {
  aplicaEnMes,
  cuotaEnMes,
  difMeses,
  estaTerminado,
  mesDe,
  mesUltimaCuota,
  montoDelMes,
  proyectar,
  resumenMes,
  sumarMeses,
} from "./compromisos";
import { CONFIG_INICIAL, type Compromiso, type Configuracion, type Movimiento } from "./tipos";

const compromiso = (datos: Partial<Compromiso> & Pick<Compromiso, "id" | "nombre" | "tipo" | "monto" | "diaDelMes">): Compromiso => ({
  alias: [],
  cuentaId: "bchile",
  categoria: "Otros",
  frecuencia: "mensual",
  ...datos,
});

const mov = (id: string, fecha: string, tipo: Movimiento["tipo"], monto: number, compromisoId: string | null = null): Movimiento => ({
  id,
  fecha,
  tipo,
  monto,
  cuentaId: "bchile",
  categoria: "Otros",
  descripcion: id,
  compromisoId,
  textoOriginal: "",
  creadoEn: `${fecha}T12:00:00.000Z`,
});

describe("meses", () => {
  it("sumarMeses cruza años hacia adelante y hacia atrás", () => {
    expect(sumarMeses("2026-11", 2)).toBe("2027-01");
    expect(sumarMeses("2026-01", -1)).toBe("2025-12");
    expect(sumarMeses("2026-12", 0)).toBe("2026-12");
  });

  it("difMeses y mesDe", () => {
    expect(difMeses("2026-11", "2027-02")).toBe(3);
    expect(difMeses("2027-02", "2026-11")).toBe(-3);
    expect(mesDe("2026-12-03")).toBe("2026-12");
  });
});

describe("cuotas", () => {
  const credito = compromiso({
    id: "c",
    nombre: "Crédito",
    tipo: "gasto",
    monto: 100_000,
    diaDelMes: 10,
    cuotas: { total: 24, mesRef: "2026-12", numeroRef: 3 },
  });

  it("la cuota avanza sola cada mes", () => {
    expect(cuotaEnMes(credito, "2026-12")).toBe(3);
    expect(cuotaEnMes(credito, "2027-01")).toBe(4);
    expect(cuotaEnMes(credito, "2026-10")).toBe(1);
    expect(cuotaEnMes({ ...credito, cuotas: undefined }, "2026-12")).toBeNull();
  });

  it("mes de la última cuota", () => {
    expect(mesUltimaCuota(credito)).toBe("2028-09");
  });

  it("solo aplica entre la primera y la última cuota", () => {
    expect(aplicaEnMes(credito, "2026-09")).toBe(false);
    expect(aplicaEnMes(credito, "2026-10")).toBe(true);
    expect(aplicaEnMes(credito, "2028-09")).toBe(true);
    expect(aplicaEnMes(credito, "2028-10")).toBe(false);
  });

  it("queda terminado después de la última cuota", () => {
    expect(estaTerminado(credito, "2028-09")).toBe(false);
    expect(estaTerminado(credito, "2028-10")).toBe(true);
  });
});

describe("aplicaEnMes y estaTerminado", () => {
  const base = compromiso({ id: "x", nombre: "Luz", tipo: "gasto", monto: 30_000, diaDelMes: 20 });

  it("mensual aplica siempre, salvo pausado o fuera de inicio/fin", () => {
    expect(aplicaEnMes(base, "2026-12")).toBe(true);
    expect(aplicaEnMes({ ...base, pausado: true }, "2026-12")).toBe(false);
    expect(aplicaEnMes({ ...base, inicio: "2027-01" }, "2026-12")).toBe(false);
    expect(aplicaEnMes({ ...base, fin: "2026-11" }, "2026-12")).toBe(false);
    expect(aplicaEnMes({ ...base, fin: "2026-12" }, "2026-12")).toBe(true);
  });

  it("solo en ciertos meses o una sola vez", () => {
    const trimestral = { ...base, frecuencia: "meses" as const, meses: [3, 6, 9, 12] };
    expect(aplicaEnMes(trimestral, "2026-12")).toBe(true);
    expect(aplicaEnMes(trimestral, "2026-11")).toBe(false);
    const unico = { ...base, frecuencia: "unico" as const, mesUnico: "2027-03" };
    expect(aplicaEnMes(unico, "2027-03")).toBe(true);
    expect(aplicaEnMes(unico, "2027-04")).toBe(false);
  });

  it("terminado: pasó su fin o su único mes", () => {
    expect(estaTerminado({ ...base, fin: "2026-11" }, "2026-12")).toBe(true);
    expect(estaTerminado({ ...base, fin: "2026-12" }, "2026-12")).toBe(false);
    expect(estaTerminado({ ...base, frecuencia: "unico", mesUnico: "2026-11" }, "2026-12")).toBe(true);
    expect(estaTerminado(base, "2026-12")).toBe(false);
  });

  it("el monto de un mes puede ser distinto del habitual (UF)", () => {
    const enUF = { ...base, montosPorMes: { "2026-12": 31_500 } };
    expect(montoDelMes(enUF, "2026-12")).toBe(31_500);
    expect(montoDelMes(enUF, "2027-01")).toBe(30_000);
  });
});

describe("resumenMes y proyectar", () => {
  const sueldo = compromiso({ id: "sueldo", nombre: "Sueldo", tipo: "ingreso", monto: 1_000_000, diaDelMes: 1 });
  const dividendo = compromiso({ id: "div", nombre: "Dividendo", tipo: "gasto", monto: 500_000, diaDelMes: 5 });
  // El arriendo llega a mitad de mes y se usa para el mes siguiente
  const arriendo = compromiso({ id: "arr", nombre: "Arriendo", tipo: "ingreso", monto: 400_000, diaDelMes: 15, cuentaMesSiguiente: true });
  const luz = compromiso({ id: "luz", nombre: "Luz", tipo: "gasto", monto: 30_000, diaDelMes: 20 });
  const config: Configuracion = { ...CONFIG_INICIAL, compromisos: [luz, dividendo, arriendo, sueldo] };

  const movs = [
    mov("pago-dividendo", "2026-12-05", "gasto", 510_000, "div"),
    mov("pago-sueldo", "2026-12-01", "ingreso", 1_000_000, "sueldo"),
    mov("arriendo-nov", "2026-11-15", "ingreso", 400_000, "arr"),
    mov("feria", "2026-12-06", "gasto", 20_000),
    mov("pan", "2026-12-08", "gasto", 5_000),
    mov("venta", "2026-12-09", "ingreso", 15_000),
  ];
  const HOY = "2026-12-10";

  it("marca cada compromiso como pagado o pendiente y los ordena por día", () => {
    const r = resumenMes(config, movs, "2026-12", HOY);
    expect(r.items.map((i) => [i.compromiso.id, i.estado, i.monto])).toEqual([
      ["sueldo", "pagado", 1_000_000],
      ["div", "pagado", 510_000], // lo que se pagó de verdad
      ["arr", "pagado", 400_000], // llegó en noviembre, cuenta para diciembre
      ["luz", "pendiente", 30_000],
    ]);
  });

  it("separa los gastos e ingresos variables, del más reciente al más antiguo", () => {
    const r = resumenMes(config, movs, "2026-12", HOY);
    expect(r.gastosVariables.map((m) => m.id)).toEqual(["pan", "feria"]);
    expect(r.ingresosVariables.map((m) => m.id)).toEqual(["venta"]);
    expect([r.otrosGastos, r.otrosIngresos]).toEqual([25_000, 15_000]);
  });

  it("totales, sobrante y lo que falta pagar o recibir", () => {
    const r = resumenMes(config, movs, "2026-12", HOY);
    expect(r.totalIngresos).toBe(1_415_000);
    expect(r.totalGastos).toBe(565_000);
    expect(r.neto).toBe(850_000);
    expect(r.porPagar).toBe(30_000);
    expect(r.porRecibir).toBe(0);
  });

  it("atrasado si pasó el día de pago o el mes; proyectado si es un mes futuro", () => {
    expect(resumenMes(config, movs, "2026-12", "2026-12-25").items.find((i) => i.compromiso.id === "luz")?.estado).toBe("atrasado");
    expect(resumenMes(config, movs, "2026-11", HOY).items.find((i) => i.compromiso.id === "luz")?.estado).toBe("atrasado");
    const enero = resumenMes(config, movs, "2027-01", HOY);
    expect(enero.items.find((i) => i.compromiso.id === "luz")?.estado).toBe("proyectado");
    // El arriendo de enero llega en diciembre: está pendiente este mes
    expect(enero.items.find((i) => i.compromiso.id === "arr")?.estado).toBe("pendiente");
  });

  it("proyecta el saldo desde lo que hay hoy en los bancos", () => {
    const meses = proyectar(config, movs, "2026-12", 2, HOY, () => 2_000_000);
    // Diciembre: lo de hoy menos la luz pendiente. Enero: + sueldo y arriendo − dividendo y luz
    expect(meses.map((m) => [m.mes, m.saldoCierre])).toEqual([
      ["2026-12", 1_970_000],
      ["2027-01", 2_840_000],
    ]);
  });
});
