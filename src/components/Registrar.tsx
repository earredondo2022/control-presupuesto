"use client";

import { useEffect, useRef, useState } from "react";
import { nuevoId } from "@/lib/almacen";
import { fechaLarga } from "@/lib/fechas";
import { interpretarConReglas } from "@/lib/interpretar-reglas";
import { CATEGORIA_TRASPASO, configActiva, hoyISO, type Compromiso, type Configuracion, type Interpretacion, type Movimiento } from "@/lib/tipos";
import ResumenHoy from "./ResumenHoy";
import { ListaMovimientos, campo, soloDigitos } from "./comunes";

// Borrador editable que se muestra en la tarjeta de confirmación
type Borrador = Omit<Movimiento, "id" | "creadoEn"> & {
  pregunta: string | null;
  aviso?: string;
  origen: string;
  fechaDicha?: string | null;
  /** Nuevo gasto/ingreso fijo: se crea un compromiso que se repite cada mes */
  fijo: boolean;
  nombreFijo: string;
  cuotaNumero: number;
  /** 0 = no es en cuotas */
  cuotasTotal: number;
};

export default function Registrar({
  config,
  movs,
  onGuardar,
  onConfig,
}: {
  config: Configuracion;
  movs: Movimiento[];
  onGuardar: (m: Movimiento[]) => void;
  onConfig: (c: Configuracion) => void;
}) {
  const [texto, setTexto] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [escuchando, setEscuchando] = useState(false);
  const [ayudaTeclado, setAyudaTeclado] = useState(false);
  const reconocimiento = useRef<SpeechRecognitionLike | null>(null);
  const limite = useRef<ReturnType<typeof setTimeout> | null>(null);
  const campoTexto = useRef<HTMLTextAreaElement | null>(null);
  const activa = configActiva(config);

  // En iPhone/iPad el reconocimiento de voz del navegador falla en la app instalada (queda pegado),
  // así que ahí se usa el dictado del teclado de Apple, que funciona siempre.
  const esIOS =
    typeof navigator !== "undefined" &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  const hayMicPropio =
    !esIOS && typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  const terminarEscucha = () => {
    if (limite.current) clearTimeout(limite.current);
    limite.current = null;
    try {
      reconocimiento.current?.abort();
    } catch {}
    reconocimiento.current = null;
    setEscuchando(false);
  };

  // Si se sale de la pantalla mientras escucha, se corta el micrófono
  useEffect(() => terminarEscucha, []);

  const dictar = () => {
    if (!hayMicPropio) {
      // Abre el teclado: el dictado se hace con el micrófono del teclado
      campoTexto.current?.focus();
      setAyudaTeclado(true);
      return;
    }
    if (escuchando) {
      terminarEscucha();
      return;
    }
    const Clase = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Clase) return;
    const r = new Clase();
    r.lang = "es-CL";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      setTexto(Array.from(e.results).map((res) => res[0].transcript).join(" "));
      const ultimo = e.results[e.results.length - 1] as unknown as { isFinal?: boolean };
      if (ultimo?.isFinal) terminarEscucha();
    };
    r.onerror = () => {
      setError("No pude usar el micrófono. Prueba con el micrófono del teclado.");
      terminarEscucha();
    };
    r.onend = () => terminarEscucha();
    reconocimiento.current = r;
    setError(null);
    setEscuchando(true);
    // Nunca queda pegado: a los 12 segundos se corta solo
    limite.current = setTimeout(terminarEscucha, 12000);
    try {
      r.start();
    } catch {
      setError("No pude usar el micrófono. Prueba con el micrófono del teclado.");
      terminarEscucha();
    }
  };

  const interpretar = async () => {
    if (!texto.trim()) return;
    setCargando(true);
    setError(null);
    try {
      // Sin IA todo ocurre en el teléfono: no necesita internet.
      // Todo ocurre en el teléfono: no necesita internet.
      const i: Interpretacion & { aviso?: string } = interpretarConReglas(texto, activa, hoyISO());
      setBorrador({
        fecha: i.fecha || hoyISO(),
        fechaDicha: i.fechaDicha,
        tipo: i.tipo,
        monto: i.monto ?? 0,
        cuentaId: activa.cuentas.find((c) => c.nombre === i.cuenta)?.id ?? null,
        cuentaDestinoId: activa.cuentas.find((c) => c.nombre === i.cuentaDestino)?.id ?? null,
        categoria: i.tipo === "traspaso" || config.categorias.includes(i.categoria) ? i.categoria : "Otros",
        descripcion: i.descripcion,
        compromisoId: config.compromisos.find((g) => g.nombre === i.compromiso)?.id ?? null,
        textoOriginal: texto,
        pregunta: i.pregunta,
        aviso: i.aviso,
        origen: i.origen,
        fijo: !!i.fijo,
        nombreFijo: i.nombreSugerido || i.descripcion,
        cuotaNumero: i.cuotas?.numero ?? 1,
        cuotasTotal: i.cuotas?.total ?? 0,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al interpretar");
    } finally {
      setCargando(false);
    }
  };

  const confirmar = () => {
    if (!borrador || !borradorValido(borrador)) return;
    const esTraspaso = borrador.tipo === "traspaso";
    const crearFijo = borrador.fijo && !esTraspaso && !borrador.compromisoId;
    const mesMov = borrador.fecha.slice(0, 7);
    const nuevoCompromiso: Compromiso | null =
      crearFijo && borrador.tipo !== "traspaso"
        ? {
            id: nuevoId(),
            nombre: borrador.nombreFijo.trim() || borrador.descripcion,
            alias: [],
            tipo: borrador.tipo,
            monto: borrador.monto,
            diaDelMes: Number(borrador.fecha.slice(8, 10)),
            cuentaId: borrador.cuentaId,
            categoria: borrador.categoria,
            frecuencia: "mensual",
            inicio: mesMov,
            ...(borrador.cuotasTotal >= 2
              ? { cuotas: { total: borrador.cuotasTotal, mesRef: mesMov, numeroRef: Math.min(borrador.cuotaNumero || 1, borrador.cuotasTotal) } }
              : {}),
          }
        : null;
    const mov: Movimiento = {
      id: nuevoId(),
      creadoEn: new Date().toISOString(),
      fecha: borrador.fecha,
      tipo: borrador.tipo,
      monto: borrador.monto,
      cuentaId: borrador.cuentaId,
      categoria: borrador.categoria,
      // En un traspaso la descripción se arma con los bancos elegidos (por si se completaron a mano)
      descripcion:
        esTraspaso && borrador.descripcion.startsWith("Traspaso ")
          ? `Traspaso ${config.cuentas.find((c) => c.id === borrador.cuentaId)?.nombre} → ${config.cuentas.find((c) => c.id === borrador.cuentaDestinoId)?.nombre}`
          : borrador.descripcion,
      compromisoId: esTraspaso ? null : (nuevoCompromiso?.id ?? borrador.compromisoId),
      cuentaDestinoId: esTraspaso ? borrador.cuentaDestinoId : null,
      ...(esTraspaso ? { categoria: CATEGORIA_TRASPASO } : {}),
      textoOriginal: borrador.textoOriginal,
    };
    onGuardar([mov, ...movs]);
    if (nuevoCompromiso) {
      // Nuevo gasto/ingreso fijo: queda en Compromisos y en la Proyección de los próximos meses
      onConfig({ ...config, compromisos: [...config.compromisos, nuevoCompromiso] });
    } else if (mov.compromisoId) {
      // El monto pagado pasa a ser el monto esperado del compromiso (montos que cambian, como el dividendo)
      onConfig({
        ...config,
        compromisos: config.compromisos.map((c) => (c.id === mov.compromisoId ? { ...c, monto: mov.monto } : c)),
      });
    }
    setBorrador(null);
    setTexto("");
  };

  return (
    <section className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
      <div className="space-y-4">
      <ResumenHoy config={config} movs={movs} onMovs={onGuardar} onConfig={onConfig} />

      <div className="rounded-2xl bg-slate-800 p-4">
        <label htmlFor="frase" className="mb-2 block text-sm text-slate-300">
          Dime qué pasó con tu plata
        </label>
        <textarea
          id="frase"
          ref={campoTexto}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={3}
          placeholder='Ej: "ayer gasté 20 mil en la feria con la scotia"'
          className="w-full resize-none rounded-xl bg-slate-900 p-3 text-base outline-none ring-emerald-500 focus:ring-2"
        />
        <div className="mt-3 flex gap-2">
          <button
            onClick={dictar}
            className={`rounded-xl px-4 py-3 text-lg ${escuchando ? "animate-pulse bg-red-600" : "bg-slate-700"}`}
            aria-label={escuchando ? "Detener dictado" : "Dictar"}
          >
            🎤
          </button>
          <button
            onClick={interpretar}
            disabled={cargando || !texto.trim()}
            className="flex-1 rounded-xl bg-emerald-600 py-3 font-medium disabled:opacity-50"
          >
            {cargando ? "Interpretando…" : "Interpretar"}
          </button>
        </div>
        {!hayMicPropio && ayudaTeclado && (
          <p className="mt-2 rounded-lg bg-slate-900 p-2 text-xs text-slate-300">
            Toca el <b>🎙 micrófono del teclado</b> (abajo, junto a la barra espaciadora), habla y luego toca <b>Interpretar</b>.
          </p>
        )}
        {escuchando && <p className="mt-2 text-xs text-slate-400">Escuchando… toca 🎤 de nuevo para detener.</p>}
        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        <details className="mt-3 text-xs text-slate-400">
          <summary className="cursor-pointer">¿Cómo decirlo?</summary>
          <p className="mt-2">
            <b>cuándo</b> + <b>gasté / cobré…</b> + <b>monto</b> + <b>en qué</b> + <b>qué cuenta</b>
          </p>
          <ul className="mt-1 list-disc pl-4">
            <li>hoy gasté 25 mil en la feria con la scotia</li>
            <li>ayer ingresaron 10.000 al banco de chile</li>
            <li>hace 3 días pagué 32.500 de luz con el bci</li>
            <li>el lunes / el 28 / el 28 de noviembre / 28/11…</li>
          </ul>
          <p className="mt-1">Las palabras que reconoce se cambian en Ajustes.</p>
        </details>
      </div>

      {borrador && (
        <TarjetaConfirmacion
          config={activa}
          borrador={borrador}
          onCambio={setBorrador}
          onConfirmar={confirmar}
          onCancelar={() => setBorrador(null)}
        />
      )}

      </div>
      {movs.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm text-slate-400">Últimos movimientos</h2>
          <ListaMovimientos config={config} movs={movs.slice(0, 5)} onCambiar={(m) => onGuardar(movs.map((x) => (x.id === m.id ? m : x)))} />
        </div>
      )}
    </section>
  );
}

function TarjetaConfirmacion({
  config,
  borrador,
  onCambio,
  onConfirmar,
  onCancelar,
}: {
  config: Configuracion;
  borrador: Borrador;
  onCambio: (b: Borrador) => void;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const set = <K extends keyof Borrador>(k: K, v: Borrador[K]) => onCambio({ ...borrador, [k]: v });

  return (
    <div className="space-y-3 rounded-2xl border border-emerald-700 bg-slate-800 p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">¿Lo registro así?</h2>
        <span className="text-xs text-slate-400">{borrador.origen === "ia" ? "Interpretado con IA" : "Interpretado por reglas"}</span>
      </div>
      {borrador.aviso && <p className="text-xs text-amber-400">{borrador.aviso}</p>}
      {borrador.pregunta && <p className="rounded-lg bg-amber-900/40 p-2 text-sm text-amber-200">{borrador.pregunta}</p>}

      <p
        className={`text-center text-2xl font-semibold ${
          borrador.tipo === "ingreso" ? "text-emerald-400" : borrador.tipo === "traspaso" ? "text-sky-300" : "text-rose-300"
        }`}
      >
        {borrador.tipo === "ingreso" ? "+ Suma" : borrador.tipo === "traspaso" ? "↔ Mueve" : "− Resta"}{" "}
        {borrador.monto ? borrador.monto.toLocaleString("es-CL") : "?"}
      </p>
      {borrador.tipo === "traspaso" && (
        <p className="text-center text-xs text-slate-400">Pasa de un banco a otro: no cambia tu total.</p>
      )}
      <p className="text-center text-sm text-slate-300">
        {fechaLarga(borrador.fecha)}
        {borrador.fechaDicha && <span className="text-slate-400"> (entendí “{borrador.fechaDicha}”)</span>}
      </p>

      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-slate-400">
          Tipo
          <select className={campo} value={borrador.tipo} onChange={(e) => set("tipo", e.target.value as Borrador["tipo"])}>
            <option value="gasto">Gasto (resta)</option>
            <option value="ingreso">Ingreso (suma)</option>
            <option value="traspaso">Traspaso entre mis cuentas</option>
          </select>
        </label>
        <label className="text-xs text-slate-400">
          Monto
          <input
            className={campo}
            inputMode="numeric"
            value={borrador.monto ? borrador.monto.toLocaleString("es-CL") : ""}
            onChange={(e) => set("monto", soloDigitos(e.target.value))}
          />
        </label>
        <label className="text-xs text-slate-400">
          {borrador.tipo === "traspaso" ? "Desde" : "Cuenta"}
          <select className={campo} value={borrador.cuentaId ?? ""} onChange={(e) => set("cuentaId", e.target.value || null)}>
            <option value="">— Elegir —</option>
            {config.cuentas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
        {borrador.tipo === "traspaso" && (
          <label className="text-xs text-slate-400">
            Hacia
            <select
              className={campo}
              value={borrador.cuentaDestinoId ?? ""}
              onChange={(e) => set("cuentaDestinoId", e.target.value || null)}
            >
            <option value="">— Elegir —</option>
              {config.cuentas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-xs text-slate-400">
          Fecha
          <input type="date" className={campo} value={borrador.fecha} onChange={(e) => set("fecha", e.target.value)} />
        </label>
        {borrador.tipo !== "traspaso" && (
        <label className="col-span-2 text-xs text-slate-400">
          Categoría
          <select className={campo} value={borrador.categoria} onChange={(e) => set("categoria", e.target.value)}>
            {config.categorias.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        )}
        <label className="col-span-2 text-xs text-slate-400">
          Descripción
          <input className={campo} value={borrador.descripcion} onChange={(e) => set("descripcion", e.target.value)} />
        </label>
        {borrador.tipo !== "traspaso" && (
        <label className="col-span-2 text-xs text-slate-400">
          Compromiso (pago o ingreso fijo)
          <select className={campo} value={borrador.compromisoId ?? ""} onChange={(e) => set("compromisoId", e.target.value || null)}>
            <option value="">Ninguno (gasto o ingreso suelto)</option>
            {config.compromisos
              .filter((g) => g.tipo === borrador.tipo)
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nombre}
                </option>
              ))}
          </select>
        </label>
        )}
      </div>
      {borrador.tipo !== "traspaso" && !borrador.compromisoId && (
        <div className="space-y-2 rounded-xl border border-slate-600 p-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={borrador.fijo} onChange={(e) => set("fijo", e.target.checked)} />
            Se repite todos los meses ({borrador.tipo === "ingreso" ? "ingreso fijo" : "gasto fijo"})
          </label>
          {!borrador.fijo && <p className="text-[11px] text-slate-500">Sin marcar: es un {borrador.tipo} variable, solo de esta vez.</p>}
          {borrador.fijo && (
            <>
              <label className="block text-xs text-slate-400">
                Nombre del compromiso
                <input className={campo} value={borrador.nombreFijo} onChange={(e) => set("nombreFijo", e.target.value)} />
              </label>
              <div className="flex items-end gap-2 text-xs text-slate-400">
                <label className="flex-1">
                  Cuota
                  <input
                    className={campo}
                    type="number"
                    min={1}
                    value={borrador.cuotasTotal ? borrador.cuotaNumero : ""}
                    placeholder="—"
                    disabled={!borrador.cuotasTotal}
                    onChange={(e) => set("cuotaNumero", Math.max(1, Number(e.target.value) || 1))}
                  />
                </label>
                <span className="pb-2">de</span>
                <label className="flex-1">
                  Total cuotas
                  <input
                    className={campo}
                    type="number"
                    min={0}
                    value={borrador.cuotasTotal || ""}
                    placeholder="no es en cuotas"
                    onChange={(e) => set("cuotasTotal", Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
              </div>
              <p className="text-[11px] text-slate-400">
                Se agregará a tus compromisos: día {Number(borrador.fecha.slice(8, 10))} de cada mes, {borrador.monto ? borrador.monto.toLocaleString("es-CL") : "?"}
                {borrador.cuotasTotal >= 2 ? `, hasta la cuota ${borrador.cuotasTotal}` : ""}. Lo puedes ajustar o terminar en Ajustes.
              </p>
            </>
          )}
        </div>
      )}
      {borrador.tipo === "traspaso" && borrador.cuentaId && borrador.cuentaId === borrador.cuentaDestinoId && (
        <p className="text-xs text-amber-300">Elige dos bancos distintos.</p>
      )}

      <div className="flex gap-2">
        <button onClick={onCancelar} className="flex-1 rounded-xl bg-slate-700 py-3">
          Cancelar
        </button>
        <button
          onClick={onConfirmar}
          disabled={!borradorValido(borrador)}
          className="flex-1 rounded-xl bg-emerald-600 py-3 font-medium disabled:opacity-50"
        >
          ✓ Guardar
        </button>
      </div>
    </div>
  );
}

/** Se puede guardar: monto y cuenta; en un traspaso, además, un destino distinto del origen */
function borradorValido(b: Borrador) {
  if (b.monto <= 0 || !b.cuentaId) return false;
  if (b.tipo === "traspaso") return !!b.cuentaDestinoId && b.cuentaDestinoId !== b.cuentaId;
  return true;
}

/* Tipos mínimos de la Web Speech API (no vienen en lib.dom de TypeScript) */
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}
