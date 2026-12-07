"use client";

import { useEffect, useState } from "react";
import Ajustes from "@/components/Ajustes";
import PantallaBloqueo from "@/components/Bloqueo";
import Calendario from "@/components/Calendario";
import Proyeccion from "@/components/Proyeccion";
import Registrar from "@/components/Registrar";
import { bloqueoActivo, MINUTOS_GRACIA } from "@/lib/bloqueo";
import { cargarConfig, cargarMovimientos, guardarConfig, guardarMovimientos } from "@/lib/almacen";
import { CONFIG_INICIAL, type Configuracion, type Movimiento } from "@/lib/tipos";

type Pestana = "registrar" | "calendario" | "proyeccion" | "ajustes";

const PESTANAS = [
  ["registrar", "🎤", "Registrar"],
  ["calendario", "📅", "Calendario"],
  ["proyeccion", "📈", "Proyección"],
  ["ajustes", "⚙️", "Ajustes"],
] as const;

export default function Inicio() {
  const [listo, setListo] = useState(false);
  const [config, setConfig] = useState<Configuracion>(CONFIG_INICIAL);
  const [movs, setMovs] = useState<Movimiento[]>([]);
  const [pestana, setPestana] = useState<Pestana>("registrar");
  const [bloqueado, setBloqueado] = useState(false);

  useEffect(() => {
    setBloqueado(bloqueoActivo());
    setConfig(cargarConfig());
    setMovs(cargarMovimientos());
    setListo(true);
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    if ("serviceWorker" in navigator) navigator.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` }).catch(() => {});
  }, []);

  // Al volver a la app después de MINUTOS_GRACIA en segundo plano, se bloquea de nuevo
  useEffect(() => {
    let ocultaDesde = 0;
    const alCambiar = () => {
      if (document.visibilityState === "hidden") ocultaDesde = Date.now();
      else if (ocultaDesde && Date.now() - ocultaDesde >= MINUTOS_GRACIA * 60_000 && bloqueoActivo()) setBloqueado(true);
    };
    document.addEventListener("visibilitychange", alCambiar);
    return () => document.removeEventListener("visibilitychange", alCambiar);
  }, []);

  const actualizarConfig = (c: Configuracion) => {
    setConfig(c);
    guardarConfig(c);
  };
  const actualizarMovs = (m: Movimiento[]) => {
    setMovs(m);
    guardarMovimientos(m);
  };

  if (!listo) return null;

  // Bloqueada, la app queda montada pero oculta, para no perder lo que se estaba escribiendo
  return (
    <>
      {bloqueado && <PantallaBloqueo onDesbloquear={() => setBloqueado(false)} />}
      <main className={`mx-auto ${bloqueado ? "hidden" : "flex"} min-h-dvh w-full max-w-md flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] md:max-w-2xl md:px-6 lg:max-w-6xl`}>
        <header className="mb-4">
          <h1 className="text-xl font-semibold">Mi Presupuesto</h1>
        </header>

        <div className="flex-1 pb-24">
          {pestana === "registrar" && <Registrar config={config} movs={movs} onGuardar={actualizarMovs} onConfig={actualizarConfig} />}
          {pestana === "calendario" && <Calendario config={config} movs={movs} onCambiar={actualizarMovs} />}
          {pestana === "proyeccion" && (
            <Proyeccion config={config} movs={movs} onMovs={actualizarMovs} onConfig={actualizarConfig} />
          )}
          {pestana === "ajustes" && (
            <Ajustes
              config={config}
              movs={movs}
              onConfig={actualizarConfig}
              onMovs={actualizarMovs}
              onImportado={() => {
                setConfig(cargarConfig());
                setMovs(cargarMovimientos());
              }}
              onBloquear={() => setBloqueado(true)}
            />
          )}
        </div>

        <nav className="fixed inset-x-0 bottom-0 border-t border-slate-800 bg-slate-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          <div className="mx-auto grid max-w-md grid-cols-4 md:max-w-2xl lg:max-w-6xl">
            {PESTANAS.map(([id, icono, nombre]) => (
              <button
                key={id}
                onClick={() => setPestana(id)}
                className={`flex flex-col items-center py-2 text-xs ${pestana === id ? "text-emerald-400" : "text-slate-400"}`}
              >
                <span className="text-lg">{icono}</span>
                {nombre}
              </button>
            ))}
          </div>
        </nav>
      </main>
    </>
  );
}
