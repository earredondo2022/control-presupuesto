import { cuotaEnMes, mesDe } from "./compromisos";
import { extraerFecha, sinTildes } from "./fechas";
import { PREFIJO_HIJOS, esCategoriaHijos, type Configuracion, type Interpretacion } from "./tipos";

// Intérprete por reglas: no usa IA ni internet. Todo sale de la configuración
// que defines en Ajustes (palabras de ingreso/gasto, apodos de cuentas,
// palabras por categoría y cómo nombras cada compromiso).
//
// Patrón recomendado:  [cuándo] + [gasté / cobré…] + [monto] + [en qué] + [de qué cuenta]
//   "ayer gasté 20 mil en la feria con la scotia"
//   "el lunes ingresaron 10.000 al banco de chile"
//   "hoy se cobró el hipotecario 1505"

export function extraerMonto(texto: string): number | null {
  const t = sinTildes(texto);
  // "1,5 millones" / "2 palos"
  let m = t.match(/(\d+(?:[.,]\d+)?)\s*(millon|millones|palo|palos)\b/);
  if (m) return Math.round(parseFloat(m[1].replace(",", ".")) * 1_000_000);
  // "25 mil" / "25 lucas"
  m = t.match(/(\d+(?:[.,]\d+)?)\s*(mil|lucas?)\b/);
  if (m) return Math.round(parseFloat(m[1].replace(",", ".")) * 1_000);
  // "$25.000" / "25,000" / "25000"
  m = t.match(/\$?\s*(\d{1,3}(?:[.,]\d{3})+|\d+)/);
  if (m) return parseInt(m[1].replace(/[.,]/g, ""), 10);
  return null;
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface Hallazgo {
  largo: number;
  inicio: number;
}

/** La palabra/frase más larga de la lista que aparece en el texto (largo 0 si ninguna). */
function buscar(texto: string, palabras: string[]): Hallazgo {
  let mejor: Hallazgo = { largo: 0, inicio: -1 };
  for (const p of palabras) {
    const w = sinTildes(p.trim());
    if (!w || w.length <= mejor.largo) continue;
    const r = new RegExp(`(^|[^a-z0-9])(${escapar(w)})(?=[^a-z0-9]|$)`).exec(texto);
    if (r) mejor = { largo: w.length, inicio: r.index + r[1].length };
  }
  return mejor;
}

const coincidencia = (texto: string, palabras: string[]) => buscar(texto, palabras).largo;

/** Elige el elemento cuya palabra clave coincide de forma más larga (más específica). */
function mejorCoincidencia<T>(texto: string, items: T[], palabrasDe: (x: T) => string[]): { item: T; en: Hallazgo } | null {
  let elegido: { item: T; en: Hallazgo } | null = null;
  for (const it of items) {
    const h = buscar(texto, palabrasDe(it));
    if (h.largo > (elegido?.en.largo ?? 0)) elegido = { item: it, en: h };
  }
  return elegido;
}

export function interpretarConReglas(texto: string, config: Configuracion, hoy: string): Interpretacion {
  // 1. Fecha (y se saca del texto para que no se confunda con el monto)
  const fechaDetectada = extraerFecha(texto, hoy);
  const { fecha, dicho } = fechaDetectada;
  let resto = fechaDetectada.resto;
  let t = sinTildes(resto);

  // 2. ¿Es un compromiso? ("hipotecario 1505", "sueldo", "netflix"…). Se saca del texto
  //    para que números del nombre (1505) no se confundan con el monto.
  const hallado = mejorCoincidencia(t, config.compromisos, (c) => [c.nombre, ...c.alias]);
  const compromiso = hallado?.item ?? null;
  if (hallado) {
    const { inicio, largo } = hallado.en;
    resto = `${resto.slice(0, inicio)} ${resto.slice(inicio + largo)}`.replace(/\s+/g, " ").trim();
    t = sinTildes(resto);
  }

  // 3. ¿Entró o salió plata? Un compromiso define su tipo; si no, mandan las palabras (gana gasto).
  const esGasto = coincidencia(t, config.palabrasGasto) > 0;
  const esIngreso = !esGasto && coincidencia(t, config.palabrasIngreso) > 0;
  const tipo = compromiso?.tipo ?? (esIngreso ? "ingreso" : "gasto");

  // 4. Cuenta y categoría
  const cuentaObj =
    mejorCoincidencia(t, config.cuentas, (c) => [c.nombre, ...c.alias])?.item ??
    (compromiso?.cuentaId ? config.cuentas.find((c) => c.id === compromiso.cuentaId) : null) ??
    null;

  // Si la frase menciona a los hijos (o sus nombres), se busca solo entre las categorías "Hijos · …"
  const paraHijos = tipo === "gasto" && coincidencia(t, config.palabrasHijos ?? []) > 0;
  const candidatas = Object.entries(config.palabrasCategoria).filter(
    ([nombre]) => config.categorias.includes(nombre) && (!paraHijos || esCategoriaHijos(nombre)),
  );

  let categoria: string;
  if (compromiso) categoria = compromiso.categoria;
  else {
    const encontrada = mejorCoincidencia(t, candidatas, ([nombre, palabras]) => [nombre.replace(PREFIJO_HIJOS, ""), ...palabras]);
    const otrosHijos = config.categorias.find((c) => esCategoriaHijos(c) && /otros/i.test(c));
    categoria =
      encontrada?.item[0] ?? (paraHijos && otrosHijos ? otrosHijos : tipo === "ingreso" ? "Otros ingresos" : "Otros");
  }

  // El sueldo, si no dices la cuenta, va a la cuenta del sueldo
  const cuenta =
    cuentaObj?.nombre ??
    (tipo === "ingreso" && categoria === "Sueldo" ? config.cuentas.find((c) => c.esCuentaSueldo)?.nombre ?? null : null);

  // 5. Monto (si no se dijo y es un compromiso, se usa su monto esperado)
  let monto = extraerMonto(resto);
  if (monto === null && compromiso && compromiso.monto > 0) monto = compromiso.monto;

  const faltantes: string[] = [];
  if (monto === null) faltantes.push("el monto");
  if (!cuenta) faltantes.push("la cuenta");

  let descripcion = compromiso?.nombre ?? (resto.charAt(0).toUpperCase() + resto.slice(1)).slice(0, 80);
  const cuota = compromiso ? cuotaEnMes(compromiso, mesDe(fecha)) : null;
  if (compromiso?.cuotas && cuota) descripcion += ` (cuota ${cuota}/${compromiso.cuotas.total})`;

  return {
    tipo,
    monto,
    fecha,
    fechaDicha: dicho,
    cuenta,
    categoria,
    descripcion,
    compromiso: compromiso?.nombre ?? null,
    pregunta: faltantes.length ? `Falta ${faltantes.join(" y ")}: complétalo abajo.` : null,
    origen: "reglas",
  };
}
