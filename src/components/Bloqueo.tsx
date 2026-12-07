"use client";

import { useEffect, useState } from "react";
import {
  activarBloqueo,
  bloqueoActivo,
  desactivarBloqueo,
  MINUTOS_GRACIA,
  mensajeError,
  nombreBiometria,
  puedeUsarBiometria,
  verificarIdentidad,
} from "@/lib/bloqueo";

/** Pantalla que tapa la app hasta que la persona se identifica con Face ID (o el código del teléfono). */
export default function PantallaBloqueo({ onDesbloquear }: { onDesbloquear: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [sinBiometria, setSinBiometria] = useState(false);
  const metodo = nombreBiometria();

  useEffect(() => {
    puedeUsarBiometria().then((ok) => setSinBiometria(!ok));
  }, []);

  // La acción se llama en el mismo toque (sin esperar nada antes): Safari lo exige para abrir Face ID
  const intentar = (accion: () => Promise<void>) => {
    setError(null);
    setOcupado(true);
    accion()
      .then(onDesbloquear)
      .catch((e) => setError(mensajeError(e)))
      .finally(() => setOcupado(false));
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col items-center justify-center gap-6 px-6 text-center">
      <span className="text-5xl">🔒</span>
      <div>
        <h1 className="text-xl font-semibold">Mi Presupuesto</h1>
        <p className="text-sm text-slate-400">Bloqueada</p>
      </div>

      {sinBiometria ? (
        <>
          <p className="text-sm text-slate-300">
            Este teléfono ya no tiene {metodo} ni código configurado, así que no se puede verificar tu identidad.
          </p>
          <button
            onClick={() => {
              desactivarBloqueo();
              onDesbloquear();
            }}
            className="w-full rounded-xl bg-slate-700 py-3"
          >
            Entrar y quitar el bloqueo
          </button>
        </>
      ) : (
        <button
          onClick={() => intentar(verificarIdentidad)}
          disabled={ocupado}
          className="w-full rounded-xl bg-emerald-600 py-3 font-semibold disabled:opacity-60"
        >
          Desbloquear con {metodo}
        </button>
      )}

      {error && (
        <div className="space-y-3">
          <p className="text-sm text-rose-300">{error}</p>
          <button
            onClick={() => intentar(activarBloqueo)}
            disabled={ocupado}
            className="text-sm text-slate-400 underline"
          >
            ¿Borraste la llave de acceso en Contraseñas? Crear una nueva
          </button>
        </div>
      )}
    </main>
  );
}

/** Bloque de Ajustes para activar o desactivar el bloqueo con Face ID. */
export function AjusteBloqueo({ onBloquear }: { onBloquear: () => void }) {
  const [activo, setActivo] = useState(bloqueoActivo);
  const [disponible, setDisponible] = useState<boolean | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const metodo = nombreBiometria();

  useEffect(() => {
    puedeUsarBiometria().then(setDisponible);
  }, []);

  const activar = () => {
    setMensaje(null);
    activarBloqueo()
      .then(() => {
        setActivo(true);
        setMensaje(`Listo. Desde ahora la app pide ${metodo} al abrirla.`);
      })
      .catch((e) => setMensaje(mensajeError(e)));
  };

  // Para quitarlo también hay que identificarse; si no, cualquiera con el teléfono lo podría desactivar
  const desactivar = () => {
    setMensaje(null);
    verificarIdentidad()
      .then(() => {
        desactivarBloqueo();
        setActivo(false);
        setMensaje("Bloqueo desactivado.");
      })
      .catch((e) => setMensaje(mensajeError(e)));
  };

  if (disponible === null) return null;

  return (
    <div className="space-y-2 rounded-2xl bg-slate-800 p-3 text-sm">
      {activo ? (
        <>
          <p>
            <span className="text-emerald-400">Activo.</span> La app pide {metodo} al abrirla y al volver a ella después
            de {MINUTOS_GRACIA} minuto{MINUTOS_GRACIA === 1 ? "" : "s"}. Si {metodo} falla, el teléfono ofrece su
            código.
          </p>
          <div className="flex gap-2">
            <button onClick={onBloquear} className="flex-1 rounded-xl bg-slate-700 py-3">
              Bloquear ahora
            </button>
            <button onClick={desactivar} className="flex-1 rounded-xl bg-slate-700 py-3 text-rose-300">
              Desactivar
            </button>
          </div>
        </>
      ) : disponible ? (
        <>
          <p className="text-slate-300">
            Se guarda una llave de acceso de este sitio en el teléfono (en iPhone, en la app Contraseñas, como
            &quot;Bloqueo de Mi Presupuesto&quot;). No la borres; si pasa, la pantalla de bloqueo te deja crear otra.
          </p>
          <button onClick={activar} className="w-full rounded-xl bg-emerald-600 py-3 font-semibold">
            Activar bloqueo con {metodo}
          </button>
        </>
      ) : (
        <p className="text-slate-400">
          Este navegador o teléfono no permite usar {metodo} en la app. En iPhone, revisa que Face ID y el código estén
          configurados.
        </p>
      )}
      {mensaje && <p className="text-slate-300">{mensaje}</p>}
    </div>
  );
}
