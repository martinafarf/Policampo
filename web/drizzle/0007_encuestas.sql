CREATE TYPE "public"."estado_encuesta" AS ENUM('pendiente', 'respondida', 'omitida', 'vencida');--> statement-breakpoint
CREATE TYPE "public"."respuesta_cosecha" AS ENUM('mas', 'igual', 'menos', 'sin_cosecha');--> statement-breakpoint
CREATE TYPE "public"."respuesta_polinizadores" AS ENUM('mas', 'igual', 'menos', 'no_se');--> statement-breakpoint
CREATE TYPE "public"."respuesta_siembra" AS ENUM('todas', 'algunas', 'no');--> statement-breakpoint
CREATE TABLE "encuesta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"establecimiento_id" uuid NOT NULL,
	"calendario_id" uuid NOT NULL,
	"estado" "estado_encuesta" DEFAULT 'pendiente' NOT NULL,
	"version_preguntas" integer NOT NULL,
	"habilitada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"respondida_en" timestamp with time zone,
	"actualizada_en" timestamp with time zone,
	"tareas_hechas" integer DEFAULT 0 NOT NULL,
	"tareas_totales" integer DEFAULT 0 NOT NULL,
	"siembra" "respuesta_siembra",
	"polinizadores" "respuesta_polinizadores",
	"polinizadores_vistos" text[] DEFAULT '{}'::text[] NOT NULL,
	"valoracion" integer,
	"comentario" text,
	CONSTRAINT "encuesta_valoracion_rango" CHECK ("encuesta"."valoracion" IS NULL OR "encuesta"."valoracion" BETWEEN 1 AND 5),
	CONSTRAINT "encuesta_comentario_largo" CHECK ("encuesta"."comentario" IS NULL OR length("encuesta"."comentario") <= 300),
	CONSTRAINT "encuesta_respondida_completa" CHECK ("encuesta"."estado" <> 'respondida' OR ("encuesta"."respondida_en" IS NOT NULL AND "encuesta"."siembra" IS NOT NULL AND "encuesta"."polinizadores" IS NOT NULL AND "encuesta"."valoracion" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "encuesta_cultivo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"encuesta_id" uuid NOT NULL,
	"cultivo_nombre" text NOT NULL,
	"cantidad" "respuesta_cosecha" NOT NULL,
	"calidad" "respuesta_cosecha" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "encuesta" ADD CONSTRAINT "encuesta_establecimiento_id_establecimiento_id_fk" FOREIGN KEY ("establecimiento_id") REFERENCES "public"."establecimiento"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "encuesta" ADD CONSTRAINT "encuesta_calendario_id_calendario_id_fk" FOREIGN KEY ("calendario_id") REFERENCES "public"."calendario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "encuesta_cultivo" ADD CONSTRAINT "encuesta_cultivo_encuesta_id_encuesta_id_fk" FOREIGN KEY ("encuesta_id") REFERENCES "public"."encuesta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "encuesta_calendario_unico_idx" ON "encuesta" USING btree ("calendario_id");--> statement-breakpoint
CREATE INDEX "encuesta_establecimiento_idx" ON "encuesta" USING btree ("establecimiento_id");--> statement-breakpoint
CREATE UNIQUE INDEX "encuesta_cultivo_unico_idx" ON "encuesta_cultivo" USING btree ("encuesta_id","cultivo_nombre");