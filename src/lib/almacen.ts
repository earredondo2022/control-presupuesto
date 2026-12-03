"use client";

import { CONFIG_INICIAL, normalizarConfig, normalizarMovimiento, type Configuracion, type Movimiento } from "./tipos";

// Etapa 1: los datos viven en el teléfono (localStorage).
// Etapa 2: reemplazar estas funciones por llamadas a Supabase (ver supabase/schema.sql).

const K_CONFIG = "presupuesto.config.v1";
const K_MOVS = "presupuesto.movimientos.v1";

function leer<T>(clave: string, porDefecto: T): T {
  try {
    const crudo = localStorage.getItem(clave);
    return crudo ? (JSON.parse(crudo) as T) : porDefecto;
  } catch {
    return porDefecto;
  }
}

function escribir(clave: string, valor: unknown) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // almacenamiento lleno o bloqueado (modo privado): se ignora
  }
}

export const cargarConfig = () => normalizarConfig(leer<Partial<Configuracion>>(K_CONFIG, CONFIG_INICIAL));
export const guardarConfig = (c: Configuracion) => escribir(K_CONFIG, c);

export const cargarMovimientos = () => leer<Movimiento[]>(K_MOVS, []).map(normalizarMovimiento);
export const guardarMovimientos = (m: Movimiento[]) => escribir(K_MOVS, m);

export function exportarRespaldo(): string {
  return JSON.stringify(
    { version: 1, exportado: new Date().toISOString(), config: cargarConfig(), movimientos: cargarMovimientos() },
    null,
    2,
  );
}

export function importarRespaldo(json: string) {
  const datos = JSON.parse(json) as { config?: Configuracion; movimientos?: Movimiento[] };
  if (!datos.config || !Array.isArray(datos.movimientos)) throw new Error("Archivo de respaldo no válido");
  guardarConfig(datos.config);
  guardarMovimientos(datos.movimientos);
}

export const nuevoId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
