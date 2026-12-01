// Tests de integración en PostgreSQL de las encuestas de seguimiento (especificación 08, T2).
// Cubre CA-08-01 a 09, 11, 12 y 13 contra la base real. El calendario se inserta directo
// (sin pasar por diagnóstico y propuesta): lo que se prueba acá es la encuesta.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { calendario, cultivo, encuesta, encuestaCultivo, establecimiento, sector, tarea, user } from "@/db/schema";
import { agregarResultados, generarCsvResultados } from "@/dominio/encuestas";
import {
  listarEncuestasParaResultados,
  listarEncuestasPendientes,
  obtenerEncuestaDeFinca,
  omitirEncuesta,
  responderEncuesta,
} from "@/dominio/encuestas/servicio";
import { ejecutarEnvioResumenSemanal } from "@/dominio/calendario/servicio";
import type { Email } from "@/lib/email";

const DUENA = "usr-enc-duena-test";
const OTRO = "usr-enc-otro-test";
const RESPUESTA = {
  siembra: "algunas",
  polinizadores: "mas",
  polinizadoresVistos: ["abejas"],
  cultivos: [
    { cultivoNombre: "Pimiento", cantidad: "igual", calidad: "mas" },
    { cultivoNombre: "Tomate", cantidad: "mas", calidad: "igual" },
  ],
  valoracion: 4,
  comentario: "Vinieron muchas abejas",
};

/** Finca de la dueña con Tomate (catálogo) y Pimiento ("Otro"), y un calendario con 6 de 9 tareas hechas. */
async function crearFincaConCalendario(opciones: { nombre: string; hechas?: number; usuarioId?: string }) {
  const [tomate] = await db.select().from(cultivo).where(eq(cultivo.clave, "tomate"));
  const [finca] = await db
    .insert(establecimiento)
    .values({
      usuarioId: opciones.usuarioId ?? DUENA,
      nombre: opciones.nombre,
      direccion: "Ruta 9",
      departamento: "Dr. Manuel Belgrano",
      localidad: "San Salvador de Jujuy",
      ecorregion: "valles_templados",
      superficieTotalHa: "4.0000",
      metodoCaracterizacion: "cuestionario",
    })
    .returning();
  await db.insert(sector).values([
    { establecimientoId: finca.id, tipo: "cultivo", cultivoId: tomate.id, nombre: "Lote 1", superficieHa: "2.0000", ubicacionRelativa: "arriba_izquierda" },
    { establecimientoId: finca.id, tipo: "cultivo", cultivoOtro: "Pimiento", nombre: "Lote 2", superficieHa: "1.0000", ubicacionRelativa: "arriba_centro" },
    { establecimientoId: finca.id, tipo: "sector_flores", nombre: "Franja", superficieHa: "1.0000", ubicacionRelativa: "arriba_derecha" },
  ]);
  const [cal] = await db
    .insert(calendario)
    .values({
      establecimientoId: finca.id,
      temporadaInicio: "2026-07-01",
      temporadaFin: "2027-06-30",
      versionReglas: "test",
      avisos: [],
    })
    .returning();
  const hechas = opciones.hechas ?? 6;
  await db.insert(tarea).values([
    ...Array.from({ length: 9 }, (_, i) => ({
      calendarioId: cal.id,
      tipo: "siembra" as const,
      titulo: `Tarea ${i + 1}`,
      descripcion: "—",
      fechaInicio: "2026-08-01",
      fechaFin: "2026-08-07",
      hechaEn: i < hechas ? "2026-08-02" : null,
    })),
    // Las informativas no cuentan en "X de Y".
    { calendarioId: cal.id, tipo: "info_floracion_cultivo" as const, titulo: "Floración", descripcion: "—", fechaInicio: "2026-10-01", fechaFin: "2026-12-31" },
  ]);
  return { fincaId: finca.id, calendarioId: cal.id };
}

beforeEach(async () => {
  await db.delete(user).where(eq(user.id, DUENA));
  await db.delete(user).where(eq(user.id, OTRO));
  await db.insert(user).values([
    { id: DUENA, name: "duena_enc", email: "duena-enc@ejemplo.com", emailVerified: true, role: "usuario" },
    { id: OTRO, name: "otro_enc", email: "otro-enc@ejemplo.com", emailVerified: true, role: "usuario" },
  ]);
});

describe("habilitación (CA-08-01 a 03)", () => {
  it("se habilita en el último mes de la temporada, con 6 de 9 tareas", async () => {
    const { fincaId } = await crearFincaConCalendario({ nombre: "Finca A" });
    expect(await listarEncuestasPendientes(DUENA, "2027-05-29")).toEqual([]);

    const pendientes = await listarEncuestasPendientes(DUENA, "2027-06-01");
    expect(pendientes).toHaveLength(1);
    expect(pendientes[0].establecimientoNombre).toBe("Finca A");

    const datos = await obtenerEncuestaDeFinca(DUENA, fincaId, "2027-06-01");
    expect(datos?.cultivos).toEqual(["Pimiento", "Tomate"]);
    expect(datos?.encuesta).toMatchObject({ estado: "pendiente", tareasHechas: 6, tareasTotales: 9, puedeResponder: true });
  });

  it("sin tareas hechas no hay encuesta", async () => {
    await crearFincaConCalendario({ nombre: "Finca B", hechas: 0 });
    expect(await listarEncuestasPendientes(DUENA, "2027-06-15")).toEqual([]);
  });

  it("llamarla varias veces a la vez no crea dos encuestas para el mismo calendario", async () => {
    const { calendarioId } = await crearFincaConCalendario({ nombre: "Finca C" });
    await Promise.all([
      listarEncuestasPendientes(DUENA, "2027-06-10"),
      listarEncuestasPendientes(DUENA, "2027-06-10"),
      listarEncuestasPendientes(DUENA, "2027-06-10"),
    ]);
    const filas = await db.select().from(encuesta).where(eq(encuesta.calendarioId, calendarioId));
    expect(filas).toHaveLength(1);
  });
});

describe("responder, corregir y omitir (CA-08-04 a 09)", () => {
  async function encuestaPendiente(nombre: string) {
    const { fincaId } = await crearFincaConCalendario({ nombre });
    const datos = await obtenerEncuestaDeFinca(DUENA, fincaId, "2027-06-10");
    return { fincaId, encuestaId: datos!.encuesta!.id };
  }

  it("responder guarda todo y una fila por cultivo", async () => {
    const { fincaId, encuestaId } = await encuestaPendiente("Finca D");
    const r = await responderEncuesta(DUENA, encuestaId, RESPUESTA, "2027-06-10");
    expect(r).toEqual({ ok: true, corregida: false });

    const datos = await obtenerEncuestaDeFinca(DUENA, fincaId, "2027-06-10");
    expect(datos?.encuesta).toMatchObject({
      estado: "respondida",
      siembra: "algunas",
      polinizadores: "mas",
      polinizadoresVistos: ["abejas"],
      valoracion: 4,
      comentario: "Vinieron muchas abejas",
    });
    expect(datos?.encuesta?.cultivos.map((c) => c.cultivoNombre)).toEqual(["Pimiento", "Tomate"]);
  });

  it("si falta una obligatoria o hay un cultivo ajeno, se rechaza y no se guarda nada", async () => {
    const { encuestaId } = await encuestaPendiente("Finca E");
    const sinSiembra = await responderEncuesta(DUENA, encuestaId, { ...RESPUESTA, siembra: undefined }, "2027-06-10");
    expect(sinSiembra).toMatchObject({ ok: false, motivo: "invalida", errores: { siembra: expect.any(String) } });

    const cultivoAjeno = await responderEncuesta(
      DUENA,
      encuestaId,
      { ...RESPUESTA, cultivos: [...RESPUESTA.cultivos, { cultivoNombre: "Palta", cantidad: "mas", calidad: "mas" }] },
      "2027-06-10",
    );
    expect(cultivoAjeno).toMatchObject({ ok: false, motivo: "invalida" });
    const [fila] = await db.select().from(encuesta).where(eq(encuesta.id, encuestaId));
    expect(fila.estado).toBe("pendiente");
  });

  it("vencida a los 61 días: no se puede responder y queda guardada como vencida", async () => {
    const { encuestaId } = await encuestaPendiente("Finca F");
    const r = await responderEncuesta(DUENA, encuestaId, RESPUESTA, "2027-08-30");
    expect(r).toEqual({ ok: false, motivo: "vencida" });
    const [fila] = await db.select().from(encuesta).where(eq(encuesta.id, encuestaId));
    expect(fila.estado).toBe("vencida");
  });

  it("se corrige a los 7 días; a los 8, no", async () => {
    const { encuestaId } = await encuestaPendiente("Finca G");
    // Respondida el 10/6/2027 a las 12:00 de Jujuy.
    await responderEncuesta(DUENA, encuestaId, RESPUESTA, "2027-06-10", new Date("2027-06-10T15:00:00Z"));
    const corregida = await responderEncuesta(DUENA, encuestaId, { ...RESPUESTA, valoracion: 5 }, "2027-06-17");
    expect(corregida).toEqual({ ok: true, corregida: true });
    const tarde = await responderEncuesta(DUENA, encuestaId, RESPUESTA, "2027-06-18");
    expect(tarde).toEqual({ ok: false, motivo: "no_editable" });
    const [fila] = await db.select().from(encuesta).where(eq(encuesta.id, encuestaId));
    expect(fila.valoracion).toBe(5);
  });

  it("omitir la saca del aviso y ya no se puede responder", async () => {
    const { encuestaId } = await encuestaPendiente("Finca H");
    expect(await omitirEncuesta(DUENA, encuestaId, "2027-06-10")).toEqual({ ok: true });
    expect(await listarEncuestasPendientes(DUENA, "2027-06-11")).toEqual([]);
    expect(await responderEncuesta(DUENA, encuestaId, RESPUESTA, "2027-06-11")).toEqual({ ok: false, motivo: "no_editable" });
  });

  it("lo ajeno no existe: ni la finca, ni responder ni omitir por id (CA-08-09)", async () => {
    const { fincaId, encuestaId } = await encuestaPendiente("Finca I");
    expect(await obtenerEncuestaDeFinca(OTRO, fincaId, "2027-06-10")).toBeNull();
    expect(await responderEncuesta(OTRO, encuestaId, RESPUESTA, "2027-06-10")).toEqual({ ok: false, motivo: "no_encontrada" });
    expect(await omitirEncuesta(OTRO, encuestaId, "2027-06-10")).toEqual({ ok: false, motivo: "no_encontrada" });
    expect(await responderEncuesta(OTRO, "no-es-un-uuid", RESPUESTA, "2027-06-10")).toEqual({ ok: false, motivo: "no_encontrada" });
  });
});

describe("resultados y borrado (CA-08-11 a 13)", () => {
  it("los resultados salen de la base sin datos personales", async () => {
    for (let i = 0; i < 5; i++) {
      const { fincaId } = await crearFincaConCalendario({ nombre: `Finca R${i}` });
      const datos = await obtenerEncuestaDeFinca(DUENA, fincaId, "2027-06-10");
      await responderEncuesta(DUENA, datos!.encuesta!.id, RESPUESTA, "2027-06-10");
    }
    const encuestas = (await listarEncuestasParaResultados("2027-06-10")).filter((e) => e.anio === 2027);
    const r = agregarResultados(encuestas, { anio: 2027, departamento: "Dr. Manuel Belgrano" });
    expect(r.suficientes).toBe(true);
    expect(r.polinizadores?.mas).toBeGreaterThanOrEqual(5);

    const csv = generarCsvResultados(encuestas);
    expect(csv).not.toContain("duena-enc@ejemplo.com");
    expect(csv).not.toContain("duena_enc");
    expect(csv).not.toContain("Finca R");
    expect(csv).not.toContain("Ruta 9");
  }, 60_000); // crea 5 fincas: contra Neon desde una computadora tarda más que los 20 s de siempre

  it("borrar la cuenta borra sus encuestas y sus respuestas por cultivo", async () => {
    const { fincaId } = await crearFincaConCalendario({ nombre: "Finca Z" });
    const datos = await obtenerEncuestaDeFinca(DUENA, fincaId, "2027-06-10");
    const encuestaId = datos!.encuesta!.id;
    await responderEncuesta(DUENA, encuestaId, RESPUESTA, "2027-06-10");

    await db.delete(user).where(eq(user.id, DUENA));
    expect(await db.select().from(encuesta).where(eq(encuesta.id, encuestaId))).toEqual([]);
    expect(await db.select().from(encuestaCultivo).where(eq(encuestaCultivo.encuestaId, encuestaId))).toEqual([]);
  });
});

describe("resumen semanal (§5.2)", () => {
  async function enviarResumen(hoyIso: string): Promise<Email[]> {
    const enviados: Email[] = [];
    await ejecutarEnvioResumenSemanal({
      hoyIso,
      baseUrl: "https://policampo.test/",
      secretoBaja: "secreto-de-prueba",
      enviarFn: async (email) => {
        if (email.para === "duena-enc@ejemplo.com") enviados.push(email);
      },
    });
    return enviados;
  }

  it("si el resumen igual se manda, suma el enlace a la encuesta pendiente", async () => {
    await db.update(user).set({ resumenSemanal: true }).where(eq(user.id, DUENA));
    const { fincaId } = await crearFincaConCalendario({ nombre: "Finca <Sur>" });

    const [email] = await enviarResumen("2027-06-10");
    expect(email.texto).toContain(`https://policampo.test/fincas/${fincaId}/encuesta`);
    expect(email.html).toContain(`href="https://policampo.test/fincas/${fincaId}/encuesta"`);
    expect(email.html).toContain("Finca &lt;Sur&gt;");
  }, 60_000);

  it("sin tareas para avisar no se manda nada, aunque haya una encuesta pendiente", async () => {
    await db.update(user).set({ resumenSemanal: true }).where(eq(user.id, DUENA));
    await crearFincaConCalendario({ nombre: "Finca Lista", hechas: 9 });

    expect(await listarEncuestasPendientes(DUENA, "2027-06-10")).toHaveLength(1);
    expect(await enviarResumen("2027-06-10")).toEqual([]);
  }, 60_000);
});
