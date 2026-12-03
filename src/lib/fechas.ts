// Detecta la fecha dicha en la frase y la devuelve en formato YYYY-MM-DD.
// También devuelve el texto sin la parte de la fecha, para que los números
// de la fecha ("el 28", "28/11") no se confundan con el monto.
//
// Reconoce:
//   hoy, hoy mismo, hoy día            ayer, anoche
//   anteayer, antes de ayer, antier    hace 3 días, hace una semana
//   el lunes, el lunes pasado          la semana pasada
//   el 28, el día 28                   el 28 de noviembre (de 2026)
//   28/11, 28-11-2026
// Nunca devuelve una fecha futura: "el 28" dicho el 3 de diciembre es el 28 de noviembre.

export const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const DIAS_SEMANA = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const NUMEROS: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6,
  siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15, veinte: 20, treinta: 30,
};

const aISO = (d: Date) => {
  const z = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};

// Mediodía local para evitar saltos por cambio de horario
const crear = (anio: number, mes0: number, dia: number) => new Date(anio, mes0, dia, 12);

const valida = (d: Date, dia: number, mes0: number) => d.getDate() === dia && d.getMonth() === mes0;

export interface FechaDetectada {
  fecha: string;
  /** Lo que se entendió, para mostrarlo: "ayer", "hace 3 días", "28 de noviembre"… */
  dicho: string | null;
  /** El texto sin la expresión de fecha */
  resto: string;
}

export function extraerFecha(texto: string, hoyISO: string): FechaDetectada {
  const t = sinTildes(texto);
  const [a, m, d] = hoyISO.split("-").map(Number);
  const hoy = crear(a, m - 1, d);
  const menosDias = (n: number) => crear(a, m - 1, d - n);

  const resultado = (fecha: Date, inicio: number, largo: number, dicho: string): FechaDetectada => ({
    fecha: aISO(fecha),
    dicho,
    resto: (texto.slice(0, inicio) + " " + texto.slice(inicio + largo)).replace(/\s+/g, " ").trim(),
  });

  let r: RegExpExecArray | null;

  // 28/11, 28-11, 28/11/2026
  if ((r = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/.exec(t))) {
    const dia = +r[1], mes0 = +r[2] - 1;
    let anio = r[3] ? +r[3] : a;
    if (anio < 100) anio += 2000;
    let f = crear(anio, mes0, dia);
    if (!r[3] && f > hoy) f = crear(anio - 1, mes0, dia);
    if (valida(f, dia, mes0)) return resultado(f, r.index, r[0].length, `${dia} de ${MESES[mes0]}`);
  }

  // el 28 de noviembre (de 2026)
  const reMes = new RegExp(`\\b(?:el\\s+)?(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${MESES.join("|")}|setiembre)(?:\\s+(?:de|del)\\s+(\\d{4}))?\\b`);
  if ((r = reMes.exec(t))) {
    const dia = +r[1];
    const mes0 = r[2] === "setiembre" ? 8 : MESES.indexOf(r[2]);
    let f = crear(r[3] ? +r[3] : a, mes0, dia);
    if (!r[3] && f > hoy) f = crear(a - 1, mes0, dia);
    if (valida(f, dia, mes0)) return resultado(f, r.index, r[0].length, `${dia} de ${MESES[mes0]}`);
  }

  // hace 3 días / hace una semana / hace dos semanas
  const reHace = new RegExp(`\\bhace\\s+(\\d+|${Object.keys(NUMEROS).join("|")})\\s+(dias?|semanas?)\\b`);
  if ((r = reHace.exec(t))) {
    const n = /\d/.test(r[1]) ? +r[1] : NUMEROS[r[1]];
    const dias = r[2].startsWith("semana") ? n * 7 : n;
    return resultado(menosDias(dias), r.index, r[0].length, texto.substr(r.index, r[0].length).toLowerCase());
  }

  // anteayer / antes de ayer / antier (antes que "ayer")
  if ((r = /\b(anteayer|antes de ayer|antier)\b/.exec(t))) return resultado(menosDias(2), r.index, r[0].length, "anteayer");

  // ayer / anoche
  if ((r = /\b(ayer|anoche)\b/.exec(t))) return resultado(menosDias(1), r.index, r[0].length, "ayer");

  // la semana pasada
  if ((r = /\bla semana pasada\b/.exec(t))) return resultado(menosDias(7), r.index, r[0].length, "la semana pasada");

  // el lunes / el lunes pasado / el pasado lunes → el último lunes antes de hoy
  const reDia = new RegExp(`\\b(?:el\\s+)?(?:pasado\\s+)?(${DIAS_SEMANA.join("|")})(?:\\s+pasado)?\\b`);
  if ((r = reDia.exec(t))) {
    const objetivo = DIAS_SEMANA.indexOf(r[1]);
    const atras = (hoy.getDay() - objetivo + 7) % 7 || 7;
    return resultado(menosDias(atras), r.index, r[0].length, `el ${r[1]}`);
  }

  // el 28 / el día 28 (sin "mil", "lucas" ni puntos de miles después)
  if ((r = /\bel\s+(?:dia\s+)?(\d{1,2})\b(?![.,]\d|\s*(?:mil|lucas?|luca|millon|millones|pesos|palos?)\b)/.exec(t))) {
    const dia = +r[1];
    if (dia >= 1 && dia <= 31) {
      let f = crear(a, m - 1, dia);
      if (f > hoy || !valida(f, dia, m - 1)) f = crear(a, m - 2, dia);
      if (valida(f, dia, f.getMonth())) return resultado(f, r.index, r[0].length, `el ${dia}`);
    }
  }

  // hoy / hoy mismo / hoy día: se quita del texto
  if ((r = /\bhoy(?:\s+(?:mismo|dia))?\b/.exec(t))) return resultado(hoy, r.index, r[0].length, "hoy");

  return { fecha: hoyISO, dicho: null, resto: texto };
}

/** "miércoles 2 de diciembre" */
export const fechaLarga = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return crear(a, m - 1, d).toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
};
