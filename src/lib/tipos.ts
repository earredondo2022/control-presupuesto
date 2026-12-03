export type TipoMovimiento = "gasto" | "ingreso";

/** Lo que se registra: un gasto, un ingreso o un traspaso entre tus propias cuentas (no cambia el total). */
export type TipoRegistro = TipoMovimiento | "traspaso";

export const CATEGORIA_TRASPASO = "Traspaso entre mis cuentas";

/** Plata enviada a otra persona (pago, regalo, préstamo…): sale de tu cuenta, pero no se sabe de qué gasto se trata */
export const CATEGORIA_TERCEROS = "Transferencias a terceros";

/** "YYYY-MM" */
export type Mes = string;

export interface Cuenta {
  id: string;
  nombre: string; // "Banco de Chile", "Scotiabank", ...
  alias: string[]; // otras formas de nombrarla: "la scotia", "cuenta rut"…
  esCuentaSueldo: boolean;
  saldoInicial: number;
  /** Cuenta quitada que tenía movimientos: se oculta, pero su historial se conserva. */
  archivada?: boolean;
}

/**
 * Compromiso: algo que se paga o se recibe con regularidad (o una vez, planificado).
 * Hipotecario, crédito de consumo en cuotas, contador, Netflix, sueldo, arriendo…
 */
export interface Compromiso {
  id: string;
  nombre: string; // "Hipotecario 1505"
  alias: string[]; // cómo lo nombras al hablar: "hipotecario 1505", "dividendo"…
  tipo: TipoMovimiento; // gasto (resta) o ingreso (suma)
  /** Monto esperado (el habitual de cada mes). */
  monto: number;
  /** Monto distinto solo para ciertos meses (p. ej., el dividendo en UF de este mes): { "2026-12": 527130 } */
  montosPorMes?: Record<Mes, number>;
  diaDelMes: number; // 1-31
  /** La fecha cambia cada mes: no se marca "sin registrar" hasta que termine el mes. */
  diaVariable?: boolean;
  /**
   * Llega (o se paga) a mitad de mes, pero se cuenta para el presupuesto del mes siguiente.
   * Ej.: el arriendo llega el 15 de noviembre y se usa para los pagos de inicio de diciembre.
   */
  cuentaMesSiguiente?: boolean;
  cuentaId: string | null;
  categoria: string;
  /** mensual · solo en ciertos meses (trimestral, anual…) · una sola vez */
  frecuencia: "mensual" | "meses" | "unico";
  /** Para frecuencia "meses": meses del año en que aplica (1-12). Trimestral = [3, 6, 9, 12]. */
  meses?: number[];
  /** Para frecuencia "unico": el mes en que ocurre. */
  mesUnico?: Mes;
  /** Desde qué mes aplica (opcional) */
  inicio?: Mes;
  /** Hasta qué mes aplica (opcional). Ej.: pensión terminada, tarjeta pagada. */
  fin?: Mes;
  /** Pausado: no se proyecta, pero se conserva. */
  pausado?: boolean;
  /** Créditos en cuotas: total de cuotas y una referencia "en tal mes se paga la cuota N". */
  cuotas?: { total: number; mesRef: Mes; numeroRef: number };
  notas?: string;
}

export interface Movimiento {
  id: string;
  fecha: string; // YYYY-MM-DD
  tipo: TipoRegistro;
  monto: number; // pesos chilenos, entero positivo
  /** Cuenta del gasto o ingreso; en un traspaso, la cuenta desde la que sale la plata */
  cuentaId: string | null;
  /** Solo en traspasos: la cuenta a la que llega la plata */
  cuentaDestinoId?: string | null;
  categoria: string;
  descripcion: string;
  /** Si este movimiento es el pago (o cobro) de un compromiso */
  compromisoId: string | null;
  textoOriginal: string;
  creadoEn: string; // ISO
}

export interface Configuracion {
  cuentas: Cuenta[];
  categorias: string[];
  compromisos: Compromiso[];
  /** Palabras que indican que entró plata (se suma) */
  palabrasIngreso: string[];
  /** Palabras que indican que salió plata (se resta). Ganan si aparecen ambas. */
  palabrasGasto: string[];
  /** Palabras que llevan a cada categoría */
  palabrasCategoria: Record<string, string[]>;
  /** Palabras que indican que el gasto es para los hijos: "mi hijo", "los niños", sus nombres… */
  palabrasHijos: string[];
  /** Versión de la configuración, para agregar novedades a una configuración ya guardada. */
  version?: number;
}

/** Prefijo de las categorías de gastos de los hijos */
export const PREFIJO_HIJOS = "Hijos · ";
export const esCategoriaHijos = (c: string) => c.startsWith(PREFIJO_HIJOS);

const CATEGORIAS_HIJOS: Record<string, string[]> = {
  "Hijos · Ropa y zapatos": ["ropa", "zapatos", "zapatillas", "polera", "pantalón", "buzo", "chaqueta", "parka", "uniforme", "calcetines"],
  "Hijos · Salud": ["médico", "doctor", "pediatra", "consulta", "farmacia", "remedios", "dentista", "vacuna", "exámenes", "lentes"],
  "Hijos · Colegio y útiles": ["útiles", "útiles escolares", "cuadernos", "lápices", "mochila", "colegio", "matrícula", "mensualidad", "libros", "materiales", "uniforme escolar"],
  "Hijos · Regalos": ["regalo", "regalos", "cumpleaños"],
  "Hijos · Transporte": ["bip", "la b", "tarjeta bip", "recargar", "recarga", "micro", "metro", "pasaje", "tne", "furgón", "transporte"],
  "Hijos · Mesada y otros": ["mesada", "colación", "para gastar", "plata"],
};

/** Categorías agregadas en la versión 3 (para compromisos como los de la planilla) */
const CATEGORIAS_V3: Record<string, string[]> = {
  "Suscripciones": ["netflix", "spotify", "apple", "icloud", "disney", "youtube", "suscripción"],
  "Seguros": ["seguro", "seguros"],
  "Impuestos y contador": ["contador", "f29", "sii", "impuesto", "impuestos", "contribuciones"],
  "Comisiones bancarias": ["comisión", "mantención", "comision"],
  "Hijos · Pensión de alimentos": ["pensión", "pensión de alimentos", "alimentos"],
  "Arriendos recibidos": ["arriendo recibido", "me pagaron el arriendo", "llegó el arriendo"],
};

const PALABRAS_HIJOS = ["hijo", "hija", "hijos", "hijas", "mi hijo", "mi hija", "mis hijos", "niños", "niño", "niña", "los chicos", "chiquillos", "cabros"];

/** Transferencias a terceros (cuentan como gasto). Agregadas en la versión 4. */
const PALABRAS_TRANSFERIR = ["transferir", "transferencia", "transfiero", "le transferí", "deposité"];

/** Formas de decir que le diste plata a alguien (cuentan como gasto) */
const PALABRAS_DAR = ["le di", "les di", "le pasé", "les pasé", "le transferí", "le deposité", "le compré", "les compré", "le recargué", "recargué"];

/** Lo que devuelve la interpretación (IA o reglas locales) antes de confirmar. */
export interface Interpretacion {
  tipo: TipoRegistro;
  monto: number | null;
  fecha: string;
  cuenta: string | null; // nombre de la cuenta (en un traspaso, la de origen)
  cuentaDestino?: string | null; // solo en traspasos
  categoria: string;
  descripcion: string;
  compromiso: string | null; // nombre del compromiso
  pregunta: string | null; // qué falta aclarar, si algo
  fechaDicha?: string | null; // "ayer", "hace 3 días"… (solo reglas)
  /** La frase dice que se repite ("todos los meses", "mensual", "en 12 cuotas") */
  fijo?: boolean;
  cuotas?: { numero: number; total: number } | null;
  /** Nombre corto sugerido si se guarda como fijo ("Sillón", "Spotify") */
  nombreSugerido?: string;
  /** Nota para el usuario sobre algo que se dedujo (p. ej., el monto dividido en cuotas) */
  aviso?: string;
  origen: "ia" | "reglas";
}

export const VERSION_CONFIG = 5;

export const CONFIG_INICIAL: Configuracion = {
  cuentas: [
    { id: "bchile", nombre: "Banco de Chile", alias: ["chile", "banchile", "bco de chile"], esCuentaSueldo: true, saldoInicial: 0 },
    { id: "scotiabank", nombre: "Scotiabank", alias: ["scotia"], esCuentaSueldo: false, saldoInicial: 0 },
    { id: "bancoestado", nombre: "BancoEstado", alias: ["banco estado", "cuenta rut", "la rut", "estado"], esCuentaSueldo: false, saldoInicial: 0 },
    { id: "bci", nombre: "BCI", alias: [], esCuentaSueldo: false, saldoInicial: 0 },
  ],
  palabrasIngreso: [
    "cobré", "me pagaron", "me depositaron", "me transfirieron", "recibí", "ingresó", "ingresaron",
    "entró", "entraron", "sueldo", "bono", "aguinaldo", "me devolvieron", "reembolso",
  ],
  palabrasGasto: [
    "gasté", "pagué", "compré", "me cobraron", "se cobra", "se cobró", "me sacaron", "me descontaron",
    "saqué", "transferí", "giré", "salió", ...PALABRAS_TRANSFERIR, ...PALABRAS_DAR,
  ],
  palabrasHijos: PALABRAS_HIJOS,
  version: VERSION_CONFIG,
  palabrasCategoria: {
    "Supermercado": ["super", "supermercado", "lider", "líder", "jumbo", "unimarc", "tottus", "santa isabel"],
    "Feria y mercado": ["feria", "mercado", "verdulería", "verduras", "fruta"],
    "Alimentación fuera de casa": ["almuerzo", "restaurant", "restorán", "café", "completo", "sushi", "pizza", "delivery"],
    "Transporte": ["uber", "taxi", "micro", "metro", "bip", "colectivo", "peaje", "tag", "estacionamiento"],
    "Bencina": ["bencina", "combustible", "copec", "shell", "petrobras", "aramco"],
    "Vivienda": ["arriendo", "gastos comunes", "gasto común", "condominio", "aseo"],
    "Servicios básicos": ["luz", "agua", "gas", "internet", "celular", "teléfono", "enel", "metrogas"],
    "Salud": ["farmacia", "doctor", "médico", "consulta", "isapre", "fonasa", "remedios", "dentista"],
    "Educación": ["colegio", "universidad", "jardín", "matrícula", "mensualidad"],
    "Entretención": ["cine", "concierto", "salida"],
    "Ropa": ["ropa", "zapatos", "zapatillas"],
    "Créditos y deudas": ["dividendo", "hipotecario", "crédito", "cuota", "tarjeta"],
    ...CATEGORIAS_V3,
    ...CATEGORIAS_HIJOS,
    "Sueldo": ["sueldo", "remuneración", "liquidación"],
  },
  categorias: [
    "Supermercado",
    "Feria y mercado",
    "Alimentación fuera de casa",
    "Transporte",
    "Bencina",
    "Vivienda",
    "Servicios básicos",
    "Salud",
    "Educación",
    "Entretención",
    "Ropa",
    "Créditos y deudas",
    "Suscripciones",
    "Seguros",
    "Impuestos y contador",
    "Comisiones bancarias",
    "Transferencias a terceros",
    ...Object.keys(CATEGORIAS_HIJOS),
    "Hijos · Pensión de alimentos",
    "Sueldo",
    "Arriendos recibidos",
    "Otros ingresos",
    "Otros",
  ],
  compromisos: [
    {
      id: "hipotecario",
      nombre: "Crédito hipotecario",
      alias: ["hipotecario", "dividendo"],
      tipo: "gasto",
      monto: 0,
      diaDelMes: 5,
      cuentaId: "bchile",
      categoria: "Créditos y deudas",
      frecuencia: "mensual",
    },
  ],
};

interface GastoFijoV2 {
  id: string;
  nombre: string;
  alias?: string[];
  montoAproximado: number;
  diaDelMes: number;
  cuentaId: string;
  categoria: string;
}

/** Completa con valores por defecto una configuración guardada por una versión anterior. */
export function normalizarConfig(entrada: Partial<Configuracion> & { gastosFijos?: GastoFijoV2[] }): Configuracion {
  let c = { ...entrada };

  // Versión 2: categorías y palabras de los hijos. Se agregan sin borrar lo que ya personalizaste.
  if ((c.version ?? 1) < 2 && c.categorias) {
    c = {
      ...c,
      categorias: insertarAntesDe(c.categorias, "Sueldo", Object.keys(CATEGORIAS_HIJOS)),
      palabrasCategoria: { ...CATEGORIAS_HIJOS, ...c.palabrasCategoria },
      palabrasGasto: [...new Set([...(c.palabrasGasto ?? []), ...PALABRAS_DAR])],
      palabrasHijos: c.palabrasHijos ?? PALABRAS_HIJOS,
      version: 2,
    };
  }

  // Versión 3: los "gastos fijos" pasan a ser "compromisos" (cuotas, frecuencias, ingresos fijos).
  if ((c.version ?? 1) < 3) {
    const { gastosFijos, ...resto } = c;
    c = {
      ...resto,
      compromisos:
        c.compromisos ??
        (gastosFijos ?? CONFIG_INICIAL.compromisos.map((x) => ({ ...x, montoAproximado: x.monto, cuentaId: x.cuentaId ?? "" }))).map(
          (g): Compromiso => ({
            id: g.id,
            nombre: g.nombre,
            alias: g.alias ?? [],
            tipo: "gasto",
            monto: g.montoAproximado ?? 0,
            diaDelMes: g.diaDelMes,
            cuentaId: g.cuentaId || null,
            categoria: g.categoria,
            frecuencia: "mensual",
          }),
        ),
      categorias: c.categorias
        ? insertarAntesDe(c.categorias, "Otros ingresos", Object.keys(CATEGORIAS_V3).filter((k) => !c.categorias!.includes(k)))
        : undefined,
      palabrasCategoria: c.palabrasCategoria ? { ...CATEGORIAS_V3, ...c.palabrasCategoria } : undefined,
      version: 3,
    };
  }

  // Versión 4: "transferir", "transferencia"… cuentan como gasto
  if ((c.version ?? 1) < 4) {
    c = {
      ...c,
      palabrasGasto: c.palabrasGasto ? [...new Set([...c.palabrasGasto, ...PALABRAS_TRANSFERIR])] : undefined,
      version: 4,
    };
  }

  // Versión 5: categoría "Transferencias a terceros"
  if ((c.version ?? 1) < 5) {
    c = {
      ...c,
      categorias: c.categorias ? insertarAntesDe(c.categorias, "Otros ingresos", [CATEGORIA_TERCEROS]) : undefined,
      version: 5,
    };
  }

  return {
    ...CONFIG_INICIAL,
    ...Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined)),
    cuentas: (c.cuentas ?? CONFIG_INICIAL.cuentas).map((x) => ({
      ...x,
      alias: x.alias ?? CONFIG_INICIAL.cuentas.find((d) => d.id === x.id)?.alias ?? [],
    })),
    compromisos: (c.compromisos ?? CONFIG_INICIAL.compromisos).map((x) => ({ ...x, alias: x.alias ?? [] })),
  } as Configuracion;
}

function insertarAntesDe(lista: string[], ancla: string, nuevas: string[]) {
  const faltan = nuevas.filter((n) => !lista.includes(n));
  const i = lista.indexOf(ancla);
  const copia = [...lista];
  copia.splice(i >= 0 ? i : copia.length, 0, ...faltan);
  return copia;
}

/** Movimientos guardados antes de la versión 3 usaban gastoFijoId. */
export function normalizarMovimiento(m: Movimiento & { gastoFijoId?: string | null }): Movimiento {
  const { gastoFijoId, ...resto } = m;
  return { ...resto, compromisoId: m.compromisoId ?? gastoFijoId ?? null };
}

/** La misma configuración, pero solo con las cuentas vigentes (para interpretar y para los selectores). */
export const configActiva = (c: Configuracion): Configuracion => ({ ...c, cuentas: c.cuentas.filter((x) => !x.archivada) });

/** Monto completo sin el signo "$", para espacios chicos (calendario, tablas): 1.890.264 */
export const formatoNumero = (n: number) => n.toLocaleString("es-CL");

export const formatoCLP = (n: number) =>
  new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 }).format(n);

export const hoyISO = () => {
  const d = new Date();
  const z = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};
