import { cuotaEnMes, mesDe } from "./compromisos";
import { extraerFecha, sinTildes } from "./fechas";
import { CATEGORIA_TERCEROS, CATEGORIA_TRASPASO, PREFIJO_HIJOS, esCategoriaHijos, type Configuracion, type Cuenta, type Interpretacion } from "./tipos";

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

/** Palabras que indican mover plata (a otra cuenta propia o a otra persona) */
const PALABRAS_MOVER = [
  "transferí", "transferir", "transfiero", "transferencia", "traspasé", "traspaso", "traspasar",
  "pasé", "pasar", "paso", "moví", "mover",
];

/**
 * Plata que te llega de otra persona o empresa: es un ingreso aunque diga "transferencia" o "pagó"
 * ("me hicieron una transferencia al bci", "farmaciadramily me pagó 208.250 al banco de chile").
 * Va en singular y en plural: "me pagó" (uno) y "me pagaron" (varios o sin decir quién).
 */
const PALABRAS_RECIBIR = [
  "me pagó", "me pagaron", "me transfirió", "me transfirieron", "me depositó", "me depositaron",
  "me abonó", "me abonaron", "me devolvió", "me devolvieron", "me reembolsó", "me reembolsaron",
  "me mandó", "me mandaron", "me envió", "me enviaron", "me giró", "me giraron",
  "me prestó", "me prestaron", "me pasó", "me pasaron", "me llegó", "me llegaron", "me entró", "me entraron",
  "me hizo una transferencia", "me hizo un depósito", "me hicieron", "recibí",
];

/** ¿La frase dice que te llegó plata? "se me pasó pagar…" no cuenta (es un olvido, no plata que llega). */
const recibePlata = (t: string) => coincidencia(t.replace(/(^|[^a-z0-9])se me(?=[^a-z0-9]|$)/g, "$1se"), PALABRAS_RECIBIR) > 0;

// Lo que va antes del nombre de un banco: "… al bci" (destino) o "… de la scotia" (origen)
const ANTES_DESTINO = /(?:^|\s)(?:a|al|hacia|para)\s+(?:la\s+|el\s+|mi\s+)?(?:cuenta\s+(?:del?\s+|de\s+la\s+)?)?$/;
const ANTES_ORIGEN = /(?:^|\s)(?:de|del|desde)\s+(?:la\s+|el\s+|mi\s+)?(?:cuenta\s+(?:del?\s+|de\s+la\s+)?)?$/;

/**
 * ¿Es un traspaso entre tus propias cuentas? ("pasé 300 mil de la scotia al bci", "transferí 400 mil al bci")
 * Si se nombra un solo banco como origen ("transferí 20 mil de banco de chile a Daniela"), es un gasto a otra persona.
 */
function detectarTraspaso(t: string, config: Configuracion): { origen: Cuenta | null; destino: Cuenta | null } | null {
  if (!coincidencia(t, PALABRAS_MOVER) || recibePlata(t)) return null;
  const nombradas = config.cuentas
    .map((c) => ({ c, en: buscar(t, [c.nombre, ...c.alias]) }))
    .filter((x) => x.en.largo > 0)
    .sort((a, b) => a.en.inicio - b.en.inicio);
  const antes = (x: (typeof nombradas)[number]) => t.slice(Math.max(0, x.en.inicio - 30), x.en.inicio);
  const esDestino = (x: (typeof nombradas)[number]) => ANTES_DESTINO.test(antes(x));
  const esOrigen = (x: (typeof nombradas)[number]) => ANTES_ORIGEN.test(antes(x));

  if (nombradas.length >= 2) {
    let destino = nombradas.find(esDestino);
    let origen = nombradas.find((x) => x !== destino && esOrigen(x));
    if (!destino && !origen) [origen, destino] = [nombradas[0], nombradas[1]];
    else if (!destino) destino = nombradas.find((x) => x !== origen);
    else if (!origen) origen = nombradas.find((x) => x !== destino);
    return { origen: origen?.c ?? null, destino: destino?.c ?? null };
  }
  if (nombradas.length === 1 && esDestino(nombradas[0])) return { origen: null, destino: nombradas[0].c };
  return null;
}

/**
 * Nombre corto para un compromiso nuevo, a partir de la frase:
 * "compré un sillón de 300.000 con la scotia todos los meses" → "Sillón".
 */
function nombreCorto(resto: string, config: Configuracion): string {
  let n = ` ${resto} `;
  // monto (con su preposición): "de 300.000", "por 45 mil", "5.990"
  n = n.replace(/\s(?:de|por|en)?\s*\$?\s*\d+(?:[.,]\d+)*\s*(?:mil|lucas?|millones|millón|millon|palos?|pesos)?(?=\s)/gi, " ");
  // banco: "con la scotia", "del bci", "desde el banco de chile"
  for (const c of config.cuentas) {
    for (const a of [c.nombre, ...c.alias].filter(Boolean).sort((x, y) => y.length - x.length)) {
      const re = new RegExp(`\\s(?:con|de|del|desde|en|a|al)?\\s*(?:la|el|mi)?\\s*(?:cuenta\\s+(?:del?\\s+)?)?${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s)`, "gi");
      n = n.replace(re, " ");
    }
  }
  // verbo inicial y frases de repetición
  n = n
    .replace(/\s(?:todos los meses|cada mes|mensualmente|mensual)(?=\s)/gi, " ")
    .replace(/^\s*(?:hoy\s+|ayer\s+)?(?:compré|compre|pagué|pague|gasté|gaste|contraté|contrate|me suscribí a|me suscribi a|me suscribí|me suscribi|tomé|tome)\s+(?:a\s+)?(?:un|una|el|la|los|las)?\s*/i, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:de la|de los|de las|del|de)\s+/i, "");
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : "";
}

export function interpretarConReglas(texto: string, config: Configuracion, hoy: string): Interpretacion {
  // 1. Fecha (y se saca del texto para que no se confunda con el monto)
  const fechaDetectada = extraerFecha(texto, hoy);
  const { fecha, dicho } = fechaDetectada;
  let resto = fechaDetectada.resto;
  let t = sinTildes(resto);

  // 1b. ¿Es un traspaso entre tus cuentas? No es gasto ni ingreso: solo mueve plata de un banco a otro.
  const traspaso = detectarTraspaso(t, config);
  if (traspaso) {
    const monto = extraerMonto(resto);
    const faltantes: string[] = [];
    if (monto === null) faltantes.push("el monto");
    if (!traspaso.origen) faltantes.push("desde qué banco");
    if (!traspaso.destino) faltantes.push("hacia qué banco");
    return {
      tipo: "traspaso",
      monto,
      fecha,
      fechaDicha: dicho,
      cuenta: traspaso.origen?.nombre ?? null,
      cuentaDestino: traspaso.destino?.nombre ?? null,
      categoria: CATEGORIA_TRASPASO,
      descripcion: `Traspaso ${traspaso.origen?.nombre ?? "?"} → ${traspaso.destino?.nombre ?? "?"}`,
      compromiso: null,
      pregunta: faltantes.length ? `Falta ${faltantes.join(" y ")}: complétalo abajo.` : null,
      origen: "reglas",
    };
  }

  // 1c. ¿Se repite? "todos los meses", "mensual", "en 12 cuotas", "cuota 1 de 12".
  //     Las cuotas se sacan del texto para que sus números no se confundan con el monto.
  let cuotas: { numero: number; total: number } | null = null;
  // "12 cuotas de 45 mil" / "cuota 3 de 24 … 25 mil": el monto es lo que se paga por cuota.
  // "un sillón de 300.000 en 6 cuotas": el monto es el total y hay que dividirlo.
  const montoEsPorCuota = /\bcuotas\s+de\s+\$?\d/.test(t) || /\bcuota\s+\d+\s+de\s+\d+/.test(t);
  const reCuotas = [
    /\bcuota\s+(\d+)\s+de\s+(\d+)\b/,
    /\ben\s+(\d+)\s+cuotas\b/,
    /\b(\d+)\s+cuotas\b/,
  ];
  for (const re of reCuotas) {
    const m = re.exec(t);
    if (!m) continue;
    cuotas = m[2] ? { numero: +m[1], total: +m[2] } : { numero: 1, total: +m[1] };
    resto = `${resto.slice(0, m.index)} ${resto.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").trim();
    t = sinTildes(resto);
    break;
  }
  if (cuotas && (cuotas.total < 2 || cuotas.numero < 1 || cuotas.numero > cuotas.total)) cuotas = null;
  const fijo = !!cuotas || /\b(todos los meses|cada mes|mensual|mensualmente|me suscribi|suscripcion)\b/.test(t);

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
  // "me pagó / me transfirieron / me hicieron una transferencia…" siempre es plata que llega
  const recibido = recibePlata(t);
  const esGasto = !recibido && coincidencia(t, config.palabrasGasto) > 0;
  const esIngreso = recibido || (!esGasto && coincidencia(t, config.palabrasIngreso) > 0);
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
    // Plata enviada a una persona sin otra pista: "Transferencias a terceros" (puede ser pago, regalo o préstamo)
    const aTercero = tipo === "gasto" && coincidencia(t, PALABRAS_MOVER) > 0 && config.categorias.includes(CATEGORIA_TERCEROS);
    categoria =
      encontrada?.item[0] ??
      (paraHijos && otrosHijos
        ? otrosHijos
        : tipo === "ingreso"
          ? "Otros ingresos"
          : aTercero
            ? CATEGORIA_TERCEROS
            : "Otros");
  }

  // El sueldo, si no dices la cuenta, va a la cuenta del sueldo
  const cuenta =
    cuentaObj?.nombre ??
    (tipo === "ingreso" && categoria === "Sueldo" ? config.cuentas.find((c) => c.esCuentaSueldo)?.nombre ?? null : null);

  // 5. Monto (si no se dijo y es un compromiso, se usa su monto esperado)
  let monto = extraerMonto(resto);
  if (monto === null && compromiso && compromiso.monto > 0) monto = compromiso.monto;
  let aviso: string | undefined;
  if (!compromiso && cuotas && monto !== null && !montoEsPorCuota) {
    const total = monto;
    monto = Math.round(total / cuotas.total);
    aviso = `Dividí ${total.toLocaleString("es-CL")} en ${cuotas.total} cuotas de ${monto.toLocaleString("es-CL")}. Si la cuota es otra, corrígela.`;
  }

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
    fijo: !compromiso && fijo,
    cuotas: compromiso ? null : cuotas,
    aviso,
    nombreSugerido: compromiso ? undefined : nombreCorto(resto, config) || undefined,
    origen: "reglas",
  };
}
