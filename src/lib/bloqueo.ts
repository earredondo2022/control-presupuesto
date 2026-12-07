"use client";

// Bloqueo con Face ID (o huella / código del teléfono) usando WebAuthn, sin servidor.
// Al activarlo se crea una llave de acceso (passkey) de este sitio, que queda en la app Contraseñas del iPhone.
// Para desbloquear, el teléfono pide Face ID (o su código) y firma con esa llave.
// Es una barrera para quien tome el teléfono ya desbloqueado: los datos siguen en localStorage, sin cifrar.
// Se guarda aparte de la configuración para que no viaje en el respaldo (la llave es de este teléfono).

const K_BLOQUEO = "presupuesto.bloqueo.v1";

/** Si la app estuvo en segundo plano al menos este tiempo, al volver pide Face ID de nuevo. */
export const MINUTOS_GRACIA = 1;

// Mismo identificador de usuario siempre: si se vuelve a activar, el iPhone reemplaza la llave en vez de acumular otra.
const USUARIO_ID = new TextEncoder().encode("mi-presupuesto-bloqueo");
const NOMBRE_LLAVE = "Bloqueo de Mi Presupuesto";

interface DatosBloqueo {
  credencialId: string;
  creado: string;
}

function datosBloqueo(): DatosBloqueo | null {
  try {
    const crudo = localStorage.getItem(K_BLOQUEO);
    const datos = crudo ? (JSON.parse(crudo) as DatosBloqueo) : null;
    return datos?.credencialId ? datos : null;
  } catch {
    return null;
  }
}

export const bloqueoActivo = () => datosBloqueo() !== null;
export const desactivarBloqueo = () => localStorage.removeItem(K_BLOQUEO);

/** El teléfono tiene Face ID, huella o código configurado y el navegador permite usarlo. */
export async function puedeUsarBiometria(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

const esIPhone = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export const nombreBiometria = () => (esIPhone() ? "Face ID" : "huella o bloqueo de pantalla");

const aleatorio = (n: number) => crypto.getRandomValues(new Uint8Array(n));

const aBase64 = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const deBase64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/**
 * Crea la llave de acceso (el teléfono pide Face ID o su código) y deja activo el bloqueo.
 * Llamar directo desde un toque: Safari no abre Face ID si no viene de una acción del usuario.
 */
export async function activarBloqueo(): Promise<void> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: aleatorio(32),
      rp: { name: "Mi Presupuesto" },
      user: { id: USUARIO_ID, name: NOMBRE_LLAVE, displayName: NOMBRE_LLAVE },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 }, // ES256
        { type: "public-key", alg: -257 }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "preferred",
      },
      attestation: "none",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("No se creó la llave de acceso");
  const resp = cred.response as AuthenticatorAttestationResponse;
  if (typeof resp.getAuthenticatorData === "function" && !verifico(resp.getAuthenticatorData()))
    throw new Error("El teléfono no verificó tu identidad");
  localStorage.setItem(
    K_BLOQUEO,
    JSON.stringify({ credencialId: aBase64(cred.rawId), creado: new Date().toISOString() }),
  );
}

/**
 * Pide Face ID (o el código del teléfono) con la llave guardada y comprueba que el teléfono verificó a la persona.
 * Llamar directo desde un toque, igual que activarBloqueo.
 */
export async function verificarIdentidad(): Promise<void> {
  const datos = datosBloqueo();
  if (!datos) return;
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: aleatorio(32),
      allowCredentials: [{ type: "public-key", id: deBase64(datos.credencialId), transports: ["internal"] }],
      userVerification: "required",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred || aBase64(cred.rawId) !== datos.credencialId) throw new Error("No se reconoció la llave de acceso");
  if (!verifico((cred.response as AuthenticatorAssertionResponse).authenticatorData))
    throw new Error("El teléfono no verificó tu identidad");
}

/** Byte 32 de authenticatorData: indicadores. 0x04 = el teléfono verificó a la persona (Face ID o código). */
const verifico = (authenticatorData: ArrayBuffer) => (new Uint8Array(authenticatorData)[32] & 0x04) !== 0;

export function mensajeError(e: unknown): string {
  const nombre = e instanceof DOMException ? e.name : "";
  if (nombre === "NotAllowedError") return "Se canceló o no se pudo verificar. Intenta de nuevo.";
  if (nombre === "SecurityError") return "Esta dirección no permite usar llaves de acceso.";
  if (nombre === "NotSupportedError") return "Este navegador no permite usar llaves de acceso.";
  return e instanceof Error ? e.message : "No se pudo verificar";
}
