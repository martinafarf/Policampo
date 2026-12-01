// Cuándo se habilita, vence o se puede corregir una encuesta (especificación 08, §2 y §5).
// Funciones puras: reciben las fechas en formato YYYY-MM-DD y "hoy" (zona horaria de Jujuy).
import { diferenciaDiasIso, sumarDiasIso, sumarMesesIso } from "@/dominio/calendario/fechas";

/** Días que la encuesta sigue disponible después del fin de la temporada. */
export const DIAS_DISPONIBLE = 60;
/** Días para corregir una encuesta después de responderla. */
export const DIAS_CORRECCION = 7;

export interface TemporadaParaEncuesta {
  /** Fin de la temporada del calendario. */
  temporadaFin: string;
  /** Día en que se cerró el calendario (pasó al historial), o null si sigue activo. */
  cerradoEl: string | null;
  /** Tareas marcadas como hechas en ese calendario. */
  tareasHechas: number;
}

/** Fin real de la temporada: si el calendario se cerró antes (otra propuesta elegida), ese día. */
export function finEfectivo(t: Pick<TemporadaParaEncuesta, "temporadaFin" | "cerradoEl">): string {
  if (t.cerradoEl && t.cerradoEl < t.temporadaFin) return t.cerradoEl;
  return t.temporadaFin;
}

/** Último día en que se puede responder (inclusive). */
export function ultimoDiaParaResponder(t: Pick<TemporadaParaEncuesta, "temporadaFin" | "cerradoEl">): string {
  return sumarDiasIso(finEfectivo(t), DIAS_DISPONIBLE);
}

/** Pasaron más de 60 días desde el fin de la temporada. */
export function estaVencida(t: Pick<TemporadaParaEncuesta, "temporadaFin" | "cerradoEl">, hoy: string): boolean {
  return hoy > ultimoDiaParaResponder(t);
}

/**
 * Hay que habilitar una encuesta para este calendario (§5.1): tiene al menos una tarea hecha, a la
 * temporada le queda menos de un mes (o ya se cerró) y todavía no venció.
 */
export function debeHabilitarse(t: TemporadaParaEncuesta, hoy: string): boolean {
  if (t.tareasHechas < 1) return false;
  if (estaVencida(t, hoy)) return false;
  const entroEnElUltimoMes = hoy >= sumarMesesIso(t.temporadaFin, -1);
  return entroEnElUltimoMes || t.cerradoEl !== null;
}

/** Se puede corregir hasta 7 días después del día en que se respondió (inclusive). */
export function puedeCorregir(respondidaEl: string, hoy: string): boolean {
  return diferenciaDiasIso(hoy, respondidaEl) <= DIAS_CORRECCION;
}
