import { nombreMes, type MesProyectado } from "./compromisos";
import type { Configuracion } from "./tipos";

/** Texto de una celda CSV: entre comillas si trae separador, comillas o saltos de línea */
const celdaCSV = (v: string | number) => {
  const s = String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * Tabla completa de la Proyección (compromisos × meses) como CSV para Excel:
 * separado por punto y coma (Excel en español) y montos sin puntos de miles para que queden como números.
 */
export function tablaProyeccionCSV(meses: MesProyectado[], config: Configuracion): string {
  const celda = (m: MesProyectado, id: string) => m.items.find((i) => i.compromiso.id === id);
  const filas: (string | number)[][] = [];

  filas.push(["Compromiso", "Tipo", ...meses.map((m) => nombreMes(m.mes))]);

  // Compromisos con algo en alguno de los meses: primero los gastos, después los ingresos
  const compromisos = [...config.compromisos]
    .sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === "gasto" ? -1 : 1))
    .filter((c) => meses.some((m) => celda(m, c.id)));
  for (const c of compromisos) {
    filas.push([c.nombre, c.tipo === "gasto" ? "Gasto" : "Ingreso", ...meses.map((m) => celda(m, c.id)?.monto ?? "")]);
  }

  // Variables: total y una fila por categoría
  for (const tipo of ["gasto", "ingreso"] as const) {
    const lista = (m: MesProyectado) => (tipo === "gasto" ? m.gastosVariables : m.ingresosVariables);
    const suma = (m: MesProyectado, cat?: string) =>
      lista(m)
        .filter((x) => cat === undefined || x.categoria === cat)
        .reduce((s, x) => s + x.monto, 0);
    if (!meses.some((m) => suma(m) > 0)) continue;
    const tipoTxt = tipo === "gasto" ? "Gasto" : "Ingreso";
    filas.push([tipo === "gasto" ? "Gastos variables" : "Ingresos variables", tipoTxt, ...meses.map((m) => suma(m) || "")]);
    const categorias = [...new Set(meses.flatMap((m) => lista(m).map((x) => x.categoria)))].sort();
    for (const cat of categorias) filas.push([`  ${cat}`, tipoTxt, ...meses.map((m) => suma(m, cat) || "")]);
  }

  filas.push([]);
  filas.push(["Gastos", "", ...meses.map((m) => m.totalGastos)]);
  filas.push(["Ingresos", "", ...meses.map((m) => m.totalIngresos)]);
  filas.push(["Sobrante", "", ...meses.map((m) => m.neto)]);
  filas.push(["Saldo cierre", "", ...meses.map((m) => m.saldoCierre)]);

  // BOM para que Excel lea bien los acentos
  return "﻿" + filas.map((f) => f.map(celdaCSV).join(";")).join("\r\n");
}

/** Descarga un texto como archivo */
export function descargarArchivo(contenido: string, nombre: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}
