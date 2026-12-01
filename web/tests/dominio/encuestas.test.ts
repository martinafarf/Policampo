// Tests del dominio de las encuestas de seguimiento (especificación 08): funciones puras, sin base.
// Ejemplo de referencia (§10): calendario del 1/7/2026 al 30/6/2027, 6 de 9 tareas hechas,
// cultivos Tomate y Pimiento.
import { describe, expect, it } from "vitest";
import {
  agregarResultados,
  debeHabilitarse,
  estaVencida,
  generarCsvResultados,
  puedeCorregir,
  validarRespuestas,
  type EncuestaParaResultados,
} from "@/dominio/encuestas";

const TEMPORADA = { temporadaFin: "2027-06-30", cerradoEl: null, tareasHechas: 6 };
const CULTIVOS = ["Tomate", "Pimiento"];

const RESPUESTA_COMPLETA = {
  siembra: "algunas",
  polinizadores: "mas",
  polinizadoresVistos: ["abejas", "mariposas"],
  cultivos: [
    { cultivoNombre: "Tomate", cantidad: "mas", calidad: "igual" },
    { cultivoNombre: "Pimiento", cantidad: "sin_cosecha", calidad: "sin_cosecha" },
  ],
  valoracion: "4",
  comentario: "  Vinieron muchas abejas.  ",
};

describe("cuándo se habilita y cuándo vence (CA-08-01, 02, 04)", () => {
  it("más de un mes antes del fin no hay encuesta; en el último mes, sí", () => {
    expect(debeHabilitarse(TEMPORADA, "2027-05-29")).toBe(false);
    expect(debeHabilitarse(TEMPORADA, "2027-06-01")).toBe(true);
  });

  it("sin tareas hechas no se habilita", () => {
    expect(debeHabilitarse({ ...TEMPORADA, tareasHechas: 0 }, "2027-06-15")).toBe(false);
  });

  it("un calendario cerrado antes de tiempo se habilita aunque falten meses", () => {
    expect(debeHabilitarse({ ...TEMPORADA, cerradoEl: "2027-01-10" }, "2027-01-11")).toBe(true);
  });

  it("vence a los 61 días del fin de la temporada", () => {
    expect(estaVencida(TEMPORADA, "2027-08-29")).toBe(false);
    expect(estaVencida(TEMPORADA, "2027-08-30")).toBe(true);
    expect(debeHabilitarse(TEMPORADA, "2027-08-30")).toBe(false);
  });

  it("si el calendario se cerró antes, vence contando desde el cierre", () => {
    const cerrado = { ...TEMPORADA, cerradoEl: "2027-01-10" };
    expect(estaVencida(cerrado, "2027-03-11")).toBe(false);
    expect(estaVencida(cerrado, "2027-03-12")).toBe(true);
  });
});

describe("corrección (CA-08-07)", () => {
  it("se puede corregir a los 7 días de responder; a los 8, no", () => {
    expect(puedeCorregir("2027-06-10", "2027-06-17")).toBe(true);
    expect(puedeCorregir("2027-06-10", "2027-06-18")).toBe(false);
  });
});

describe("validación de las respuestas (CA-08-05, 06)", () => {
  it("acepta una respuesta completa y limpia el comentario", () => {
    const r = validarRespuestas(RESPUESTA_COMPLETA, CULTIVOS);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.respuestas.valoracion).toBe(4);
    expect(r.respuestas.comentario).toBe("Vinieron muchas abejas.");
    expect(r.respuestas.cultivos).toHaveLength(2);
  });

  it("marca cada obligatoria que falta, junto a su pregunta", () => {
    const r = validarRespuestas({ polinizadoresVistos: [], cultivos: [] }, CULTIVOS);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errores).sort()).toEqual(
      [
        "cultivo:Pimiento:calidad",
        "cultivo:Pimiento:cantidad",
        "cultivo:Tomate:calidad",
        "cultivo:Tomate:cantidad",
        "polinizadores",
        "siembra",
        "valoracion",
      ].sort(),
    );
  });

  it("rechaza opciones que no existen", () => {
    const r = validarRespuestas({ ...RESPUESTA_COMPLETA, siembra: "muchas", polinizadoresVistos: ["drones"] }, CULTIVOS);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errores.siembra).toBeDefined();
    expect(r.errores.polinizadoresVistos).toBeDefined();
  });

  it("rechaza cultivos que no son de la finca", () => {
    const r = validarRespuestas(
      {
        ...RESPUESTA_COMPLETA,
        cultivos: [...RESPUESTA_COMPLETA.cultivos, { cultivoNombre: "Palta", cantidad: "mas", calidad: "mas" }],
      },
      CULTIVOS,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errores.cultivos).toBeDefined();
  });

  it("rechaza comentarios de más de 300 caracteres y valoraciones fuera de 1 a 5", () => {
    const r = validarRespuestas({ ...RESPUESTA_COMPLETA, comentario: "a".repeat(301), valoracion: 6 }, CULTIVOS);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errores.comentario).toBeDefined();
    expect(r.errores.valoracion).toBeDefined();
  });
});

function encuesta(extra: Partial<EncuestaParaResultados> = {}): EncuestaParaResultados {
  return {
    estado: "respondida",
    anio: 2027,
    departamento: "Dr. Manuel Belgrano",
    ecorregion: "valles_templados",
    versionPreguntas: 1,
    siembra: "todas",
    polinizadores: "mas",
    polinizadoresVistos: ["abejas"],
    valoracion: 4,
    comentario: null,
    cultivos: [{ cultivoNombre: "Tomate", cantidad: "mas", calidad: "igual" }],
    ...extra,
  };
}

describe("resultados agregados (CA-08-11)", () => {
  const seis = [
    ...Array.from({ length: 4 }, () => encuesta()),
    encuesta({ cultivos: [{ cultivoNombre: "Pimiento", cantidad: "igual", calidad: "igual" }], valoracion: 5 }),
    encuesta({ cultivos: [{ cultivoNombre: "Pimiento", cantidad: "menos", calidad: "menos" }], valoracion: 2, comentario: "Poca lluvia" }),
    encuesta({ estado: "omitida", siembra: null, polinizadores: null, valoracion: null, cultivos: [] }),
  ];

  it("con 6 respuestas en un departamento muestra los números", () => {
    const r = agregarResultados(seis, { departamento: "Dr. Manuel Belgrano" });
    expect(r.suficientes).toBe(true);
    expect(r.respondidas).toBe(6);
    expect(r.conteos).toEqual({ pendiente: 0, respondida: 6, omitida: 1, vencida: 0 });
    expect(r.polinizadores?.mas).toBe(6);
    expect(r.valoracionPromedio).toBe(3.8);
    expect(r.comentarios).toEqual(["Poca lluvia"]);
  });

  it("si un filtro deja menos de 5 respuestas, no muestra números", () => {
    const r = agregarResultados(seis, { cultivo: "Tomate" });
    expect(r.respondidas).toBe(4);
    expect(r.suficientes).toBe(false);
    expect(r.siembra).toBeUndefined();
    expect(r.comentarios).toBeUndefined();
  });
});

describe("CSV anonimizado (CA-08-12)", () => {
  it("no tiene datos personales ni ids de la base, y neutraliza las fórmulas", () => {
    const csv = generarCsvResultados(
      [encuesta({ comentario: '=HYPERLINK("http://malo")' }), encuesta({ estado: "pendiente" })],
      {},
      () => "id-aleatorio",
    );
    const lineas = csv.trim().split(/\r?\n/);
    expect(lineas[0]).toBe(
      "id,anio,departamento,ecorregion,version_preguntas,siembra,polinizadores,polinizadores_vistos,cultivo,cantidad,calidad,valoracion,comentario",
    );
    expect(lineas).toHaveLength(2); // la pendiente no sale
    expect(lineas[1]).toContain("id-aleatorio");
    expect(lineas[1]).toContain(`"'=HYPERLINK(""http://malo"")"`);
  });
});
