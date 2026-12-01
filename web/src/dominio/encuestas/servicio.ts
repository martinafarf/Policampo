// Servicios del servidor para las encuestas de seguimiento (especificación 08, §5 y §7).
// Reglas: RS-02 (solo lo propio; lo ajeno se trata como inexistente), RS-05, RS-06.
import "server-only";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { calendario, cultivo, encuesta, encuestaCultivo, establecimiento, sector, tarea } from "@/db/schema";
import { obtenerHoyJujuyIso } from "@/dominio/calendario/fechas";
import { TIPOS_TAREA_INFORMATIVAS } from "@/dominio/calendario/tipos";
import { esUuidValido } from "@/dominio/diagnostico/entrada";
import { debeHabilitarse, estaVencida, puedeCorregir, ultimoDiaParaResponder } from "./estado";
import {
  VERSION_PREGUNTAS,
  validarRespuestas,
  type EntradaEncuesta,
  type EstadoEncuesta,
  type Polinizador,
  type RespuestaCosecha,
} from "./preguntas";
import type { EncuestaParaResultados } from "./resultados";

/** Día (zona horaria de Jujuy) de un momento guardado en la base. */
function diaJujuy(momento: Date): string {
  return obtenerHoyJujuyIso(momento);
}

// Tareas que cuentan para "Marcaste X de Y": las informativas no se pueden marcar.
const condicionAccionable = sql`${tarea.tipo} NOT IN (${sql.join(
  TIPOS_TAREA_INFORMATIVAS.map((t) => sql`${t}`),
  sql`, `,
)})`;

/**
 * Crea las encuestas pendientes que correspondan a las fincas del usuario (§5.1). Idempotente: el
 * índice único por calendario impide duplicarlas aunque se llame dos veces a la vez (CA-08-03).
 */
export async function habilitarEncuestasDelUsuario(
  usuarioId: string,
  hoy: string = obtenerHoyJujuyIso(),
): Promise<void> {
  const candidatos = await db
    .select({
      calendarioId: calendario.id,
      establecimientoId: calendario.establecimientoId,
      temporadaFin: calendario.temporadaFin,
      cerradoEn: calendario.cerradoEn,
      hechas: sql<number>`count(${tarea.id}) filter (where ${tarea.hechaEn} is not null and ${condicionAccionable})`.mapWith(Number),
      totales: sql<number>`count(${tarea.id}) filter (where ${condicionAccionable})`.mapWith(Number),
    })
    .from(calendario)
    .innerJoin(establecimiento, eq(establecimiento.id, calendario.establecimientoId))
    .leftJoin(encuesta, eq(encuesta.calendarioId, calendario.id))
    .leftJoin(tarea, eq(tarea.calendarioId, calendario.id))
    .where(and(eq(establecimiento.usuarioId, usuarioId), isNull(encuesta.id)))
    .groupBy(calendario.id);

  const nuevas = candidatos.filter((c) =>
    debeHabilitarse(
      {
        temporadaFin: c.temporadaFin,
        cerradoEl: c.cerradoEn ? diaJujuy(c.cerradoEn) : null,
        tareasHechas: c.hechas,
      },
      hoy,
    ),
  );
  if (nuevas.length === 0) return;
  await db
    .insert(encuesta)
    .values(
      nuevas.map((c) => ({
        establecimientoId: c.establecimientoId,
        calendarioId: c.calendarioId,
        versionPreguntas: VERSION_PREGUNTAS,
        tareasHechas: c.hechas,
        tareasTotales: c.totales,
      })),
    )
    .onConflictDoNothing();
}

export interface AvisoEncuesta {
  encuestaId: string;
  establecimientoId: string;
  establecimientoNombre: string;
}

/** Encuestas pendientes y no vencidas del usuario, para el aviso de Herramientas y de la finca (§5.2). */
export async function listarEncuestasPendientes(
  usuarioId: string,
  hoy: string = obtenerHoyJujuyIso(),
): Promise<AvisoEncuesta[]> {
  await habilitarEncuestasDelUsuario(usuarioId, hoy);
  const filas = await db
    .select({
      encuestaId: encuesta.id,
      establecimientoId: establecimiento.id,
      establecimientoNombre: establecimiento.nombre,
      temporadaFin: calendario.temporadaFin,
      cerradoEn: calendario.cerradoEn,
    })
    .from(encuesta)
    .innerJoin(establecimiento, eq(establecimiento.id, encuesta.establecimientoId))
    .innerJoin(calendario, eq(calendario.id, encuesta.calendarioId))
    .where(and(eq(establecimiento.usuarioId, usuarioId), eq(encuesta.estado, "pendiente")))
    .orderBy(asc(establecimiento.nombre));
  return filas
    .filter((f) => !estaVencida({ temporadaFin: f.temporadaFin, cerradoEl: f.cerradoEn ? diaJujuy(f.cerradoEn) : null }, hoy))
    .map(({ encuestaId, establecimientoId, establecimientoNombre }) => ({
      encuestaId,
      establecimientoId,
      establecimientoNombre,
    }));
}

/** Nombres de los cultivos de la finca (catálogo u "Otro"), sin repetir y en orden alfabético. */
export async function cultivosDeLaFinca(establecimientoId: string): Promise<string[]> {
  const filas = await db
    .select({ nombre: sql<string>`coalesce(${cultivo.nombre}, ${sector.cultivoOtro})` })
    .from(sector)
    .leftJoin(cultivo, eq(cultivo.id, sector.cultivoId))
    .where(and(eq(sector.establecimientoId, establecimientoId), eq(sector.tipo, "cultivo")));
  return [...new Set(filas.map((f) => f.nombre.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
}

export interface DetalleEncuesta {
  id: string;
  /** "vencida" también cuando quedó pendiente y pasó el plazo, aunque no esté guardado así. */
  estado: EstadoEncuesta;
  temporadaFin: string;
  ultimoDiaParaResponder: string;
  respondidaEl: string | null;
  puedeResponder: boolean;
  puedeCorregir: boolean;
  tareasHechas: number;
  tareasTotales: number;
  siembra: string | null;
  polinizadores: string | null;
  polinizadoresVistos: Polinizador[];
  valoracion: number | null;
  comentario: string | null;
  cultivos: { cultivoNombre: string; cantidad: RespuestaCosecha; calidad: RespuestaCosecha }[];
}

type FilaEncuesta = typeof encuesta.$inferSelect & { temporadaFin: string; cerradoEn: Date | null };

async function detallar(fila: FilaEncuesta, hoy: string): Promise<DetalleEncuesta> {
  const temporada = { temporadaFin: fila.temporadaFin, cerradoEl: fila.cerradoEn ? diaJujuy(fila.cerradoEn) : null };
  const vencida = fila.estado === "pendiente" && estaVencida(temporada, hoy);
  const respondidaEl = fila.respondidaEn ? diaJujuy(fila.respondidaEn) : null;
  const cultivos = await db
    .select({
      cultivoNombre: encuestaCultivo.cultivoNombre,
      cantidad: encuestaCultivo.cantidad,
      calidad: encuestaCultivo.calidad,
    })
    .from(encuestaCultivo)
    .where(eq(encuestaCultivo.encuestaId, fila.id))
    .orderBy(asc(encuestaCultivo.cultivoNombre));
  return {
    id: fila.id,
    estado: vencida ? "vencida" : fila.estado,
    temporadaFin: fila.temporadaFin,
    ultimoDiaParaResponder: ultimoDiaParaResponder(temporada),
    respondidaEl,
    puedeResponder: fila.estado === "pendiente" && !vencida,
    puedeCorregir: fila.estado === "respondida" && respondidaEl !== null && puedeCorregir(respondidaEl, hoy),
    tareasHechas: fila.tareasHechas,
    tareasTotales: fila.tareasTotales,
    siembra: fila.siembra,
    polinizadores: fila.polinizadores,
    polinizadoresVistos: fila.polinizadoresVistos as Polinizador[],
    valoracion: fila.valoracion,
    comentario: fila.comentario,
    cultivos,
  };
}

/** Busca una encuesta del usuario. Si no existe o es ajena, devuelve null (la pantalla responde 404). */
async function encuestaDelUsuario(usuarioId: string, encuestaId: string): Promise<FilaEncuesta | null> {
  if (!esUuidValido(encuestaId)) return null;
  const [fila] = await db
    .select({ e: encuesta, temporadaFin: calendario.temporadaFin, cerradoEn: calendario.cerradoEn })
    .from(encuesta)
    .innerJoin(establecimiento, eq(establecimiento.id, encuesta.establecimientoId))
    .innerJoin(calendario, eq(calendario.id, encuesta.calendarioId))
    .where(and(eq(encuesta.id, encuestaId), eq(establecimiento.usuarioId, usuarioId)))
    .limit(1);
  return fila ? { ...fila.e, temporadaFin: fila.temporadaFin, cerradoEn: fila.cerradoEn } : null;
}

export interface EncuestaDeFinca {
  establecimientoId: string;
  establecimientoNombre: string;
  cultivos: string[];
  /** La encuesta más reciente de la finca, o null si todavía no hay ninguna. */
  encuesta: DetalleEncuesta | null;
}

/** Para `/fincas/[id]/encuesta`. null si la finca no existe o es ajena (404, RS-02). */
export async function obtenerEncuestaDeFinca(
  usuarioId: string,
  establecimientoId: string,
  hoy: string = obtenerHoyJujuyIso(),
): Promise<EncuestaDeFinca | null> {
  if (!esUuidValido(establecimientoId)) return null;
  const [finca] = await db
    .select({ id: establecimiento.id, nombre: establecimiento.nombre })
    .from(establecimiento)
    .where(and(eq(establecimiento.id, establecimientoId), eq(establecimiento.usuarioId, usuarioId)))
    .limit(1);
  if (!finca) return null;

  await habilitarEncuestasDelUsuario(usuarioId, hoy);
  const [fila] = await db
    .select({ e: encuesta, temporadaFin: calendario.temporadaFin, cerradoEn: calendario.cerradoEn })
    .from(encuesta)
    .innerJoin(calendario, eq(calendario.id, encuesta.calendarioId))
    .where(eq(encuesta.establecimientoId, finca.id))
    .orderBy(desc(encuesta.habilitadaEn))
    .limit(1);

  return {
    establecimientoId: finca.id,
    establecimientoNombre: finca.nombre,
    cultivos: await cultivosDeLaFinca(finca.id),
    encuesta: fila
      ? await detallar({ ...fila.e, temporadaFin: fila.temporadaFin, cerradoEn: fila.cerradoEn }, hoy)
      : null,
  };
}

/** Encuestas de una finca, para el historial del calendario (§5.5), por calendario. */
export async function listarEncuestasDeFinca(
  usuarioId: string,
  establecimientoId: string,
  hoy: string = obtenerHoyJujuyIso(),
): Promise<Map<string, DetalleEncuesta>> {
  const resultado = new Map<string, DetalleEncuesta>();
  if (!esUuidValido(establecimientoId)) return resultado;
  const filas = await db
    .select({ e: encuesta, temporadaFin: calendario.temporadaFin, cerradoEn: calendario.cerradoEn })
    .from(encuesta)
    .innerJoin(establecimiento, eq(establecimiento.id, encuesta.establecimientoId))
    .innerJoin(calendario, eq(calendario.id, encuesta.calendarioId))
    .where(and(eq(encuesta.establecimientoId, establecimientoId), eq(establecimiento.usuarioId, usuarioId)));
  for (const f of filas) {
    resultado.set(f.e.calendarioId, await detallar({ ...f.e, temporadaFin: f.temporadaFin, cerradoEn: f.cerradoEn }, hoy));
  }
  return resultado;
}

export type ResultadoResponder =
  | { ok: true; corregida: boolean }
  | { ok: false; motivo: "no_encontrada" | "vencida" | "no_editable" }
  | { ok: false; motivo: "invalida"; errores: Record<string, string> };

/** Responder una pendiente, o corregir una respondida dentro de los 7 días (§5.3). */
export async function responderEncuesta(
  usuarioId: string,
  encuestaId: string,
  entrada: EntradaEncuesta,
  hoy: string = obtenerHoyJujuyIso(),
  ahora: Date = new Date(),
): Promise<ResultadoResponder> {
  const fila = await encuestaDelUsuario(usuarioId, encuestaId);
  if (!fila) return { ok: false, motivo: "no_encontrada" };
  const detalle = await detallar(fila, hoy);

  if (fila.estado === "pendiente" && detalle.estado === "vencida") {
    await db.update(encuesta).set({ estado: "vencida" }).where(eq(encuesta.id, fila.id));
    return { ok: false, motivo: "vencida" };
  }
  if (!detalle.puedeResponder && !detalle.puedeCorregir) return { ok: false, motivo: "no_editable" };

  const validacion = validarRespuestas(entrada, await cultivosDeLaFinca(fila.establecimientoId));
  if (!validacion.ok) return { ok: false, motivo: "invalida", errores: validacion.errores };
  const r = validacion.respuestas;
  const corregida = fila.estado === "respondida";

  await db.transaction(async (tx) => {
    await tx
      .update(encuesta)
      .set({
        estado: "respondida",
        respondidaEn: fila.respondidaEn ?? ahora,
        actualizadaEn: ahora,
        siembra: r.siembra,
        polinizadores: r.polinizadores,
        polinizadoresVistos: r.polinizadoresVistos,
        valoracion: r.valoracion,
        comentario: r.comentario,
      })
      .where(eq(encuesta.id, fila.id));
    await tx.delete(encuestaCultivo).where(eq(encuestaCultivo.encuestaId, fila.id));
    if (r.cultivos.length > 0) {
      await tx.insert(encuestaCultivo).values(r.cultivos.map((c) => ({ encuestaId: fila.id, ...c })));
    }
  });
  return { ok: true, corregida };
}

/** "No quiero responder" (§5.4): solo una pendiente y no vencida. */
export async function omitirEncuesta(
  usuarioId: string,
  encuestaId: string,
  hoy: string = obtenerHoyJujuyIso(),
): Promise<{ ok: true } | { ok: false; motivo: "no_encontrada" | "no_editable" }> {
  const fila = await encuestaDelUsuario(usuarioId, encuestaId);
  if (!fila) return { ok: false, motivo: "no_encontrada" };
  const detalle = await detallar(fila, hoy);
  if (!detalle.puedeResponder) return { ok: false, motivo: "no_editable" };
  await db.update(encuesta).set({ estado: "omitida", actualizadaEn: new Date() }).where(eq(encuesta.id, fila.id));
  return { ok: true };
}

/**
 * Todas las encuestas, sin datos personales, para los resultados de los administradores (§5.6).
 * Quien llama tiene que haber comprobado que es administrador (`requerirAdministrador`).
 */
export async function listarEncuestasParaResultados(
  hoy: string = obtenerHoyJujuyIso(),
): Promise<EncuestaParaResultados[]> {
  const filas = await db
    .select({
      id: encuesta.id,
      estado: encuesta.estado,
      versionPreguntas: encuesta.versionPreguntas,
      siembra: encuesta.siembra,
      polinizadores: encuesta.polinizadores,
      polinizadoresVistos: encuesta.polinizadoresVistos,
      valoracion: encuesta.valoracion,
      comentario: encuesta.comentario,
      departamento: establecimiento.departamento,
      ecorregion: establecimiento.ecorregion,
      temporadaFin: calendario.temporadaFin,
      cerradoEn: calendario.cerradoEn,
    })
    .from(encuesta)
    .innerJoin(establecimiento, eq(establecimiento.id, encuesta.establecimientoId))
    .innerJoin(calendario, eq(calendario.id, encuesta.calendarioId));

  const ids = filas.map((f) => f.id);
  const cultivos = ids.length
    ? await db.select().from(encuestaCultivo).where(inArray(encuestaCultivo.encuestaId, ids))
    : [];
  const porEncuesta = new Map<string, EncuestaParaResultados["cultivos"]>();
  for (const c of cultivos) {
    const lista = porEncuesta.get(c.encuestaId) ?? [];
    lista.push({ cultivoNombre: c.cultivoNombre, cantidad: c.cantidad, calidad: c.calidad });
    porEncuesta.set(c.encuestaId, lista);
  }

  return filas.map((f) => {
    const temporada = { temporadaFin: f.temporadaFin, cerradoEl: f.cerradoEn ? diaJujuy(f.cerradoEn) : null };
    const estado: EstadoEncuesta = f.estado === "pendiente" && estaVencida(temporada, hoy) ? "vencida" : f.estado;
    return {
      estado,
      anio: Number(f.temporadaFin.slice(0, 4)),
      departamento: f.departamento,
      ecorregion: f.ecorregion,
      versionPreguntas: f.versionPreguntas,
      siembra: f.siembra,
      polinizadores: f.polinizadores,
      polinizadoresVistos: f.polinizadoresVistos as Polinizador[],
      valoracion: f.valoracion,
      comentario: f.comentario,
      cultivos: porEncuesta.get(f.id) ?? [],
    };
  });
}
