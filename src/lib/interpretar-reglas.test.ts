import { describe, expect, it } from "vitest";
import { extraerMonto, interpretarConReglas } from "./interpretar-reglas";
import { CATEGORIA_TERCEROS, CATEGORIA_TRASPASO, CONFIG_INICIAL, type Compromiso, type Configuracion } from "./tipos";

// Jueves 3 de diciembre de 2026
const HOY = "2026-12-03";
const interpretar = (texto: string, config: Configuracion = CONFIG_INICIAL) => interpretarConReglas(texto, config, HOY);

describe("extraerMonto", () => {
  it("mil, lucas, millones y palos", () => {
    expect(extraerMonto("20 mil")).toBe(20_000);
    expect(extraerMonto("2,5 mil")).toBe(2_500);
    expect(extraerMonto("25 lucas")).toBe(25_000);
    expect(extraerMonto("1 luca")).toBe(1_000);
    expect(extraerMonto("1,5 millones")).toBe(1_500_000);
    expect(extraerMonto("2 palos")).toBe(2_000_000);
  });

  it("números con o sin puntos de miles", () => {
    expect(extraerMonto("$25.000")).toBe(25_000);
    expect(extraerMonto("1.890.264")).toBe(1_890_264);
    expect(extraerMonto("5990")).toBe(5_990);
  });

  it("sin número no hay monto", () => {
    expect(extraerMonto("pagué la luz")).toBeNull();
  });
});

describe("interpretarConReglas", () => {
  it("gasto con fecha, monto, categoría y banco", () => {
    expect(interpretar("ayer gasté 20 mil en la feria con la scotia")).toMatchObject({
      tipo: "gasto",
      monto: 20_000,
      fecha: "2026-12-02",
      fechaDicha: "ayer",
      cuenta: "Scotiabank",
      categoria: "Feria y mercado",
      pregunta: null,
      fijo: false,
    });
  });

  it("'el 31' a comienzos de un mes que sigue a uno de 30 días no se toma como monto ni como hoy", () => {
    expect(interpretar("el 31 pagué la luz 45 mil")).toMatchObject({
      fecha: "2026-10-31",
      fechaDicha: "el 31",
      monto: 45_000,
    });
  });

  it("el sueldo es ingreso y va a la cuenta del sueldo; si falta el monto, lo pregunta", () => {
    expect(interpretar("hoy cobré mi sueldo")).toMatchObject({
      tipo: "ingreso",
      fecha: HOY,
      categoria: "Sueldo",
      cuenta: "Banco de Chile",
      monto: null,
      pregunta: "Falta el monto: complétalo abajo.",
    });
  });

  it("traspaso entre mis cuentas", () => {
    expect(interpretar("pasé 300 mil de la scotia al bci")).toMatchObject({
      tipo: "traspaso",
      monto: 300_000,
      cuenta: "Scotiabank",
      cuentaDestino: "BCI",
      categoria: CATEGORIA_TRASPASO,
      pregunta: null,
    });
  });

  it("traspaso con solo el banco de destino: pregunta el de origen", () => {
    expect(interpretar("transferí 400 mil al bci")).toMatchObject({
      tipo: "traspaso",
      cuenta: null,
      cuentaDestino: "BCI",
      pregunta: "Falta desde qué banco: complétalo abajo.",
    });
  });

  it("transferir desde un banco a otra persona es un gasto a terceros", () => {
    expect(interpretar("transferí 20 mil de banco de chile a Daniela")).toMatchObject({
      tipo: "gasto",
      monto: 20_000,
      cuenta: "Banco de Chile",
      categoria: CATEGORIA_TERCEROS,
    });
  });

  it('"me pagó" y "me hicieron una transferencia" son ingresos, no traspasos', () => {
    expect(interpretar("farmaciadramily me pagó 208.250 al banco de chile")).toMatchObject({
      tipo: "ingreso",
      monto: 208_250,
      cuenta: "Banco de Chile",
    });
    expect(interpretar("me hicieron una transferencia de 50 mil al bci")).toMatchObject({
      tipo: "ingreso",
      monto: 50_000,
      cuenta: "BCI",
    });
  });

  it("si menciona a los hijos, usa sus categorías", () => {
    expect(interpretar("le di 5 lucas a mi hijo para la bip")).toMatchObject({
      tipo: "gasto",
      monto: 5_000,
      categoria: "Hijos · Transporte",
      cuenta: null,
      pregunta: "Falta la cuenta: complétalo abajo.",
    });
  });

  it("compra en cuotas: divide el total y sugiere un nombre", () => {
    const r = interpretar("compré un sillón de 300.000 en 6 cuotas con la scotia");
    expect(r).toMatchObject({ tipo: "gasto", monto: 50_000, cuenta: "Scotiabank", fijo: true, cuotas: { numero: 1, total: 6 } });
    expect(r.nombreSugerido).toBe("Sillón");
    expect(r.aviso).toContain("6 cuotas");
  });

  it('"12 cuotas de 45 mil": el monto ya es la cuota', () => {
    const r = interpretar("pagué 12 cuotas de 45 mil por el celular con la scotia");
    expect(r).toMatchObject({ monto: 45_000, fijo: true, cuotas: { numero: 1, total: 12 } });
    expect(r.aviso).toBeUndefined();
  });

  it('"todos los meses" o una suscripción lo marcan como fijo', () => {
    expect(interpretar("gasté 30 mil en el gimnasio todos los meses").fijo).toBe(true);
    expect(interpretar("me suscribí a spotify por 5.990 con la scotia")).toMatchObject({
      fijo: true,
      categoria: "Suscripciones",
      monto: 5_990,
    });
  });

  describe("compromisos", () => {
    const hipotecario: Compromiso = {
      id: "hipo",
      nombre: "Hipotecario 1505",
      alias: ["hipotecario 1505", "dividendo"],
      tipo: "gasto",
      monto: 527_130,
      diaDelMes: 5,
      cuentaId: "bchile",
      categoria: "Créditos y deudas",
      frecuencia: "mensual",
    };
    const consumo: Compromiso = {
      id: "consumo",
      nombre: "Crédito consumo",
      alias: [],
      tipo: "gasto",
      monto: 120_000,
      diaDelMes: 10,
      cuentaId: "scotiabank",
      categoria: "Créditos y deudas",
      frecuencia: "mensual",
      cuotas: { total: 24, mesRef: "2026-12", numeroRef: 3 },
    };
    const config: Configuracion = { ...CONFIG_INICIAL, compromisos: [hipotecario, consumo] };

    it("reconoce el compromiso y usa su monto y su cuenta; el número del nombre no es el monto", () => {
      expect(interpretar("hoy se cobró el hipotecario 1505", config)).toMatchObject({
        tipo: "gasto",
        compromiso: "Hipotecario 1505",
        monto: 527_130,
        cuenta: "Banco de Chile",
        categoria: "Créditos y deudas",
        descripcion: "Hipotecario 1505",
        fijo: false,
      });
    });

    it("en un crédito en cuotas, la descripción dice qué cuota es", () => {
      expect(interpretar("pagué el crédito consumo", config).descripcion).toBe("Crédito consumo (cuota 3/24)");
    });
  });
});
