import { describe, expect, it } from "vitest";
import { extraerFecha, sinTildes } from "./fechas";

// Jueves 3 de diciembre de 2026
const HOY = "2026-12-03";
const fecha = (texto: string, hoy = HOY) => extraerFecha(texto, hoy).fecha;

describe("sinTildes", () => {
  it("quita tildes y pasa a minúsculas", () => {
    expect(sinTildes("Miércoles CAFÉ Pagué")).toBe("miercoles cafe pague");
  });
});

describe("extraerFecha", () => {
  it("sin fecha en la frase, es hoy y el texto queda igual", () => {
    expect(extraerFecha("gasté 20 mil en la feria", HOY)).toEqual({ fecha: HOY, dicho: null, resto: "gasté 20 mil en la feria" });
  });

  it("hoy, ayer, anoche y anteayer", () => {
    expect(extraerFecha("hoy gasté 5 mil", HOY)).toEqual({ fecha: HOY, dicho: "hoy", resto: "gasté 5 mil" });
    expect(extraerFecha("ayer gasté 20 mil en la feria", HOY)).toEqual({
      fecha: "2026-12-02",
      dicho: "ayer",
      resto: "gasté 20 mil en la feria",
    });
    expect(fecha("anoche cené afuera")).toBe("2026-12-02");
    expect(fecha("anteayer")).toBe("2026-12-01");
    expect(fecha("antes de ayer")).toBe("2026-12-01");
  });

  it("hace N días o semanas, también cruzando de mes", () => {
    expect(fecha("hace 3 días")).toBe("2026-11-30");
    expect(fecha("hace una semana")).toBe("2026-11-26");
    expect(fecha("hace dos semanas")).toBe("2026-11-19");
    expect(fecha("la semana pasada")).toBe("2026-11-26");
    expect(fecha("hace 3 días", "2026-12-01")).toBe("2026-11-28");
  });

  it("un día de la semana es el último antes de hoy", () => {
    expect(fecha("el lunes")).toBe("2026-11-30");
    expect(fecha("el miércoles")).toBe("2026-12-02");
    expect(fecha("el jueves")).toBe("2026-11-26"); // hoy es jueves: el de la semana pasada
    expect(fecha("el lunes pasado")).toBe("2026-11-30");
  });

  it("el día del mes nunca es futuro: si aún no llega, es del mes anterior", () => {
    expect(extraerFecha("el 28 pagué la luz", HOY)).toMatchObject({ fecha: "2026-11-28", dicho: "el 28", resto: "pagué la luz" });
    expect(fecha("el 2")).toBe("2026-12-02");
    expect(fecha("el día 1")).toBe("2026-12-01");
    expect(fecha("el 28", "2027-01-02")).toBe("2026-12-28");
  });

  it("no confunde un monto con el día", () => {
    expect(extraerFecha("gasté el 15 mil en bencina", HOY).dicho).toBeNull();
    expect(extraerFecha("pagué el 20 lucas", HOY).dicho).toBeNull();
  });

  it("día y mes con nombre", () => {
    expect(fecha("el 28 de noviembre")).toBe("2026-11-28");
    expect(fecha("el 5 de diciembre")).toBe("2025-12-05"); // aún no llega este año
    expect(fecha("3 de marzo de 2025")).toBe("2025-03-03");
  });

  it("fechas con barra o guion", () => {
    expect(fecha("28/11")).toBe("2026-11-28");
    expect(fecha("15/12")).toBe("2025-12-15");
    expect(fecha("28-11-2026")).toBe("2026-11-28");
    expect(fecha("28/12", "2027-01-02")).toBe("2026-12-28");
  });
});
