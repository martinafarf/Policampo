// Tablas de las encuestas de seguimiento (especificación 08, §8).
// Reglas: RS-02 (cada uno ve lo suyo), RS-05 (datos mínimos), CA-08-03 (una por calendario),
// CA-08-13 (se borran con la finca o la cuenta).
import { relations, sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  ESTADOS_ENCUESTA,
  RESPUESTAS_COSECHA,
  RESPUESTAS_POLINIZADORES,
  RESPUESTAS_SIEMBRA,
} from "@/dominio/encuestas/preguntas";
import { calendario } from "./calendario";
import { establecimiento } from "./establecimientos";

export const estadoEncuestaEnum = pgEnum("estado_encuesta", ESTADOS_ENCUESTA);
export const respuestaSiembraEnum = pgEnum("respuesta_siembra", RESPUESTAS_SIEMBRA);
export const respuestaPolinizadoresEnum = pgEnum("respuesta_polinizadores", RESPUESTAS_POLINIZADORES);
export const respuestaCosechaEnum = pgEnum("respuesta_cosecha", RESPUESTAS_COSECHA);

export const encuesta = pgTable(
  "encuesta",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    establecimientoId: uuid("establecimiento_id")
      .notNull()
      .references(() => establecimiento.id, { onDelete: "cascade" }),
    calendarioId: uuid("calendario_id")
      .notNull()
      .references(() => calendario.id, { onDelete: "cascade" }),
    estado: estadoEncuestaEnum("estado").notNull().default("pendiente"),
    versionPreguntas: integer("version_preguntas").notNull(),
    habilitadaEn: timestamp("habilitada_en", { withTimezone: true }).notNull().defaultNow(),
    // Primera respuesta: desde acá corren los 7 días para corregir.
    respondidaEn: timestamp("respondida_en", { withTimezone: true }),
    actualizadaEn: timestamp("actualizada_en", { withTimezone: true }),
    // Copiadas al responder: el resumen se lee igual aunque el calendario cambie.
    tareasHechas: integer("tareas_hechas").notNull().default(0),
    tareasTotales: integer("tareas_totales").notNull().default(0),
    siembra: respuestaSiembraEnum("siembra"),
    polinizadores: respuestaPolinizadoresEnum("polinizadores"),
    polinizadoresVistos: text("polinizadores_vistos").array().notNull().default(sql`'{}'::text[]`),
    valoracion: integer("valoracion"),
    comentario: text("comentario"),
  },
  (tabla) => [
    uniqueIndex("encuesta_calendario_unico_idx").on(tabla.calendarioId),
    index("encuesta_establecimiento_idx").on(tabla.establecimientoId),
    check("encuesta_valoracion_rango", sql`${tabla.valoracion} IS NULL OR ${tabla.valoracion} BETWEEN 1 AND 5`),
    check("encuesta_comentario_largo", sql`${tabla.comentario} IS NULL OR length(${tabla.comentario}) <= 300`),
    check(
      "encuesta_respondida_completa",
      sql`${tabla.estado} <> 'respondida' OR (${tabla.respondidaEn} IS NOT NULL AND ${tabla.siembra} IS NOT NULL AND ${tabla.polinizadores} IS NOT NULL AND ${tabla.valoracion} IS NOT NULL)`,
    ),
  ],
);

export const encuestaCultivo = pgTable(
  "encuesta_cultivo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    encuestaId: uuid("encuesta_id")
      .notNull()
      .references(() => encuesta.id, { onDelete: "cascade" }),
    cultivoNombre: text("cultivo_nombre").notNull(),
    cantidad: respuestaCosechaEnum("cantidad").notNull(),
    calidad: respuestaCosechaEnum("calidad").notNull(),
  },
  (tabla) => [uniqueIndex("encuesta_cultivo_unico_idx").on(tabla.encuestaId, tabla.cultivoNombre)],
);

export const encuestaRelations = relations(encuesta, ({ one, many }) => ({
  establecimiento: one(establecimiento, {
    fields: [encuesta.establecimientoId],
    references: [establecimiento.id],
  }),
  calendario: one(calendario, { fields: [encuesta.calendarioId], references: [calendario.id] }),
  cultivos: many(encuestaCultivo),
}));

export const encuestaCultivoRelations = relations(encuestaCultivo, ({ one }) => ({
  encuesta: one(encuesta, { fields: [encuestaCultivo.encuestaId], references: [encuesta.id] }),
}));
