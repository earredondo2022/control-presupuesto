"use client";

import { useState } from "react";
import { exportarRespaldo, importarRespaldo, nuevoId } from "@/lib/almacen";
import { hoyISO, type Configuracion, type Cuenta, type Movimiento } from "@/lib/tipos";
import { AjusteBloqueo } from "./Bloqueo";
import { saldoAl } from "@/lib/saldos";
import { CampoLista, campo, soloDigitos } from "./comunes";
import EditorCompromisos from "./EditorCompromisos";

export default function Ajustes({
  config,
  movs,
  onConfig,
  onImportado,
  onMovs,
  onBloquear,
}: {
  config: Configuracion;
  movs: Movimiento[];
  onConfig: (c: Configuracion) => void;
  onImportado: () => void;
  onMovs: (m: Movimiento[]) => void;
  onBloquear: () => void;
}) {
  const [nuevaCategoria, setNuevaCategoria] = useState("");

  const activas = config.cuentas.filter((c) => !c.archivada);
  const archivadas = config.cuentas.filter((c) => c.archivada);

  const cambiarCuenta = (id: string, cambios: Partial<Cuenta>) =>
    onConfig({ ...config, cuentas: config.cuentas.map((c) => (c.id === id ? { ...c, ...cambios } : c)) });

  const agregarCuenta = () =>
    onConfig({
      ...config,
      cuentas: [
        ...config.cuentas,
        { id: nuevoId(), nombre: "Nuevo banco", alias: [], esCuentaSueldo: activas.length === 0, saldoInicial: 0 },
      ],
    });

  /**
   * Cuadre: si el saldo real no es el que la app esperaba, la diferencia normalmente son gastos
   * (o ingresos) que no se registraron. Se ofrece registrarla como "sin detalle" para que quede visible
   * en Gastos variables; si no, solo se corrige el saldo inicial.
   */
  const cuadrarSaldo = (c: Cuenta, nuevo: number) => {
    const hoy = hoyISO();
    const esperado = saldoAl(c, movs, hoy);
    const diferencia = nuevo - esperado;
    if (!diferencia) return;
    const esGasto = diferencia < 0;
    const monto = Math.abs(diferencia);
    const fmt = (n: number) => n.toLocaleString("es-CL");
    const registrar = confirm(
      `${c.nombre}: la app esperaba $${fmt(esperado)} y tienes $${fmt(nuevo)}.\n` +
        `${esGasto ? "Faltan" : "Sobran"} $${fmt(monto)}.\n\n` +
        `Aceptar: registrar $${fmt(monto)} como ${esGasto ? "gasto" : "ingreso"} variable sin detalle (queda visible en Proyección).\n` +
        `Cancelar: solo corregir el saldo, sin registrar nada.`,
    );
    if (registrar) {
      onMovs([
        {
          id: nuevoId(),
          fecha: hoy,
          tipo: esGasto ? "gasto" : "ingreso",
          monto,
          cuentaId: c.id,
          categoria: esGasto ? "Otros" : "Otros ingresos",
          descripcion: esGasto ? "Gastos sin detalle (cuadre de saldo)" : "Ingresos sin detalle (cuadre de saldo)",
          compromisoId: null,
          textoOriginal: "(cuadre de saldo)",
          creadoEn: new Date().toISOString(),
        },
        ...movs,
      ]);
    } else {
      cambiarCuenta(c.id, { saldoInicial: c.saldoInicial + diferencia });
    }
  };

  const quitarCuenta = (c: Cuenta) => {
    const usados = movs.filter((m) => m.cuentaId === c.id || m.cuentaDestinoId === c.id).length;
    if (usados === 0) {
      if (confirm(`¿Quitar ${c.nombre}?`)) onConfig({ ...config, cuentas: config.cuentas.filter((x) => x.id !== c.id) });
    } else if (
      confirm(
        `${c.nombre} tiene ${usados} movimiento(s). Se ocultará de la app pero su historial se conserva y la puedes restaurar abajo. ¿Continuar?`,
      )
    ) {
      cambiarCuenta(c.id, { archivada: true, esCuentaSueldo: false });
    }
  };

  const agregarCategoria = () => {
    const nombre = nuevaCategoria.trim();
    if (!nombre || config.categorias.includes(nombre)) return;
    onConfig({
      ...config,
      categorias: [...config.categorias.filter((c) => c !== "Otros"), nombre, "Otros"],
      palabrasCategoria: { ...config.palabrasCategoria, [nombre]: [] },
    });
    setNuevaCategoria("");
  };

  const quitarCategoria = (nombre: string) => {
    if (!confirm(`¿Quitar la categoría "${nombre}"? Los movimientos ya registrados la conservan.`)) return;
    const palabras = { ...config.palabrasCategoria };
    delete palabras[nombre];
    onConfig({ ...config, categorias: config.categorias.filter((c) => c !== nombre), palabrasCategoria: palabras });
  };

  const descargar = () => {
    const url = URL.createObjectURL(new Blob([exportarRespaldo()], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `presupuesto-${hoyISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const subir = async (archivo: File) => {
    try {
      importarRespaldo(await archivo.text());
      onImportado();
      alert("Respaldo restaurado");
    } catch (e) {
      alert(e instanceof Error ? e.message : "No se pudo importar");
    }
  };

  return (
    <section className="space-y-8">
      {/* ---------------- Bancos ---------------- */}
      <Bloque titulo="Bancos y cuentas" ayuda="Agrega o quita bancos cuando quieras. Los apodos son otras formas de nombrarlos al hablar.">
        {activas.map((c) => (
          <div key={c.id} className="space-y-2 rounded-2xl bg-slate-800 p-3">
            <div className="flex items-end gap-2">
              <label className="flex-1 text-xs text-slate-400">
                Nombre
                <input className={campo} value={c.nombre} onChange={(e) => cambiarCuenta(c.id, { nombre: e.target.value })} />
              </label>
              <button onClick={() => quitarCuenta(c)} className="rounded-lg bg-slate-700 px-3 py-2 text-sm text-rose-300">
                Quitar
              </button>
            </div>
            <label className="block text-xs text-slate-400">
              Apodos (separados por coma)
              <CampoLista valor={c.alias} onCambio={(alias) => cambiarCuenta(c.id, { alias })} placeholder="ej: la cuenta corriente, la vista" filas={1} />
            </label>
            <SaldoHoy
              saldo={saldoAl(c, movs, hoyISO())}
              onCambio={(nuevo) => cuadrarSaldo(c, nuevo)}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="sueldo"
                checked={c.esCuentaSueldo}
                onChange={() => onConfig({ ...config, cuentas: config.cuentas.map((x) => ({ ...x, esCuentaSueldo: x.id === c.id })) })}
              />
              Aquí me depositan el sueldo
            </label>
          </div>
        ))}
        <button onClick={agregarCuenta} className="w-full rounded-xl bg-slate-700 py-3">
          + Agregar banco
        </button>
        {archivadas.length > 0 && (
          <div className="rounded-2xl bg-slate-800/50 p-3">
            <p className="mb-2 text-xs text-slate-400">Bancos quitados (con historial)</p>
            {archivadas.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-1 text-sm">
                <span>{c.nombre}</span>
                <button onClick={() => cambiarCuenta(c.id, { archivada: false })} className="text-emerald-400">
                  Restaurar
                </button>
              </div>
            ))}
          </div>
        )}
      </Bloque>

      {/* ---------------- Palabras clave ---------------- */}
      <Bloque
        titulo="Palabras clave"
        ayuda="Así la app sabe si sumar o restar. Si en una frase aparecen palabras de gasto e ingreso, gana gasto."
      >
        <label className="block text-xs text-slate-400">
          Palabras de <b className="text-emerald-400">ingreso</b> (suma)
          <CampoLista valor={config.palabrasIngreso} onCambio={(v) => onConfig({ ...config, palabrasIngreso: v })} filas={3} />
        </label>
        <label className="block text-xs text-slate-400">
          Palabras de <b className="text-rose-300">gasto</b> (resta)
          <CampoLista valor={config.palabrasGasto} onCambio={(v) => onConfig({ ...config, palabrasGasto: v })} filas={3} />
        </label>
        <p className="text-xs text-slate-500">Si no aparece ninguna, se toma como gasto.</p>
      </Bloque>

      {/* ---------------- Hijos ---------------- */}
      <Bloque
        titulo="Hijos"
        ayuda='Si la frase menciona a tus hijos, el gasto va a una categoría "Hijos · …". Agrega sus nombres para decir, por ejemplo, "le di 5 lucas a Tomás para la bip".'
      >
        <CampoLista
          valor={config.palabrasHijos}
          onCambio={(v) => onConfig({ ...config, palabrasHijos: v })}
          placeholder="hijo, hija, los niños, nombres…"
          filas={2}
        />
      </Bloque>

      {/* ---------------- Categorías ---------------- */}
      <Bloque titulo="Categorías" ayuda="Palabras que llevan a cada categoría.">
        {config.categorias.map((cat) => (
          <div key={cat} className="rounded-2xl bg-slate-800 p-3">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm">{cat}</span>
              {cat !== "Otros" && (
                <button onClick={() => quitarCategoria(cat)} className="text-xs text-rose-300">
                  Quitar
                </button>
              )}
            </div>
            {cat !== "Otros" && (
              <CampoLista
                valor={config.palabrasCategoria[cat] ?? []}
                onCambio={(v) => onConfig({ ...config, palabrasCategoria: { ...config.palabrasCategoria, [cat]: v } })}
                placeholder="palabras separadas por coma"
                filas={1}
              />
            )}
          </div>
        ))}
        <div className="flex gap-2">
          <input
            className={campo}
            value={nuevaCategoria}
            onChange={(e) => setNuevaCategoria(e.target.value)}
            placeholder="Nueva categoría"
          />
          <button onClick={agregarCategoria} className="rounded-lg bg-slate-700 px-4">
            +
          </button>
        </div>
      </Bloque>

      {/* ---------------- Compromisos ---------------- */}
      <Bloque
        titulo="Compromisos"
        ayuda="Pagos e ingresos fijos: créditos en cuotas, dividendos, servicios, sueldo, arriendos… Toca uno para editarlo."
      >
        <EditorCompromisos config={config} onConfig={onConfig} />
      </Bloque>

      {/* ---------------- Respaldo ---------------- */}
      <Bloque titulo="Respaldo" ayuda="Los datos se guardan solo en este teléfono. Descarga un respaldo de vez en cuando.">
        <div className="flex gap-2">
          <button onClick={descargar} className="flex-1 rounded-xl bg-slate-700 py-3">
            Descargar
          </button>
          <label className="flex-1 cursor-pointer rounded-xl bg-slate-700 py-3 text-center">
            Restaurar
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && subir(e.target.files[0])}
            />
          </label>
        </div>
      </Bloque>

      {/* ---------------- Bloqueo ---------------- */}
      <Bloque titulo="Bloqueo con Face ID" ayuda="Pide Face ID (o el código del teléfono) para abrir la app.">
        <AjusteBloqueo onBloquear={onBloquear} />
      </Bloque>
    </section>
  );
}

function Bloque({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h2 className="font-semibold">{titulo}</h2>
      {ayuda && <p className="text-xs text-slate-400">{ayuda}</p>}
      {children}
    </div>
  );
}

/** Saldo que ves hoy en el banco. Se guarda al salir del campo. Acepta negativos (línea de crédito). */
function SaldoHoy({ saldo, onCambio }: { saldo: number; onCambio: (n: number) => void }) {
  const [texto, setTexto] = useState<string | null>(null);
  const mostrar = texto ?? saldo.toLocaleString("es-CL");
  return (
    <label className="block text-xs text-slate-400">
      Saldo que tienes hoy en este banco
      <input
        className={campo}
        inputMode="text"
        value={mostrar}
        onFocus={() => setTexto(saldo ? saldo.toLocaleString("es-CL") : "")}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => {
          if (texto !== null) {
            const negativo = texto.trim().startsWith("-");
            const n = soloDigitos(texto) * (negativo ? -1 : 1);
            if (n !== saldo) onCambio(n);
          }
          setTexto(null);
        }}
      />
    </label>
  );
}
