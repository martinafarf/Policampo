// Preguntas de la encuesta de seguimiento y validación de las respuestas (especificación 08, §4, RS-06).
// Funciones puras: no tocan la base. Las preguntas son fijas y versionadas: si cambian, se sube
// VERSION_PREGUNTAS para no mezclar resultados de preguntas distintas.

export const VERSION_PREGUNTAS = 1;

export const COMENTARIO_MAX = 300;

/** 4.1 ¿Sembraste las plantas de servicio de la propuesta? */
export const RESPUESTAS_SIEMBRA = ["todas", "algunas", "no"] as const;
export type RespuestaSiembra = (typeof RESPUESTAS_SIEMBRA)[number];

/** 4.2 ¿Viste más insectos polinizadores que la temporada anterior? */
export const RESPUESTAS_POLINIZADORES = ["mas", "igual", "menos", "no_se"] as const;
export type RespuestaPolinizadores = (typeof RESPUESTAS_POLINIZADORES)[number];

/** 4.2 ¿Cuáles viste? (opcional, varias opciones) */
export const POLINIZADORES = ["abejas", "abejorros", "mariposas", "sirfidos", "vaquitas", "otros"] as const;
export type Polinizador = (typeof POLINIZADORES)[number];

/** 4.3 Cantidad y calidad de la cosecha de cada cultivo, comparadas con la anterior. */
export const RESPUESTAS_COSECHA = ["mas", "igual", "menos", "sin_cosecha"] as const;
export type RespuestaCosecha = (typeof RESPUESTAS_COSECHA)[number];

export const ESTADOS_ENCUESTA = ["pendiente", "respondida", "omitida", "vencida"] as const;
export type EstadoEncuesta = (typeof ESTADOS_ENCUESTA)[number];

/** Textos de las opciones, para las pantallas y los resultados. Cada opción se entiende sin el ícono. */
export const ETIQUETAS = {
  siembra: { todas: "Sí, todas", algunas: "Algunas", no: "No" },
  polinizadores: { mas: "Más", igual: "Igual", menos: "Menos", no_se: "No sé" },
  polinizadoresVistos: {
    abejas: "Abejas",
    abejorros: "Abejorros",
    mariposas: "Mariposas",
    sirfidos: "Moscas de las flores (sírfidos)",
    vaquitas: "Vaquitas (mariquitas)",
    otros: "Otros",
  },
  cantidad: { mas: "Más", igual: "Igual", menos: "Menos", sin_cosecha: "Todavía no cosecho" },
  calidad: { mas: "Mejor", igual: "Igual", menos: "Peor", sin_cosecha: "Todavía no cosecho" },
} as const;

export interface RespuestaCultivo {
  cultivoNombre: string;
  cantidad: RespuestaCosecha;
  calidad: RespuestaCosecha;
}

export interface RespuestasEncuesta {
  siembra: RespuestaSiembra;
  polinizadores: RespuestaPolinizadores;
  polinizadoresVistos: Polinizador[];
  cultivos: RespuestaCultivo[];
  valoracion: number;
  comentario: string | null;
}

/** Lo que llega del formulario, sin validar (todo puede faltar o venir mal). */
export interface EntradaEncuesta {
  siembra?: unknown;
  polinizadores?: unknown;
  polinizadoresVistos?: unknown;
  cultivos?: unknown;
  valoracion?: unknown;
  comentario?: unknown;
}

export type ResultadoValidacion =
  | { ok: true; respuestas: RespuestasEncuesta }
  | { ok: false; errores: Record<string, string> };

const OBLIGATORIA = "Elegí una opción.";

function esUnaDe<T extends string>(opciones: readonly T[], valor: unknown): valor is T {
  return typeof valor === "string" && (opciones as readonly string[]).includes(valor);
}

/**
 * Valida las respuestas contra la versión actual de las preguntas.
 * `cultivosDeLaFinca` son los nombres de los cultivos de la finca: hay que responder todos, y solo esos.
 * Los errores van por campo (`siembra`, `cultivo:Tomate:cantidad`…) para mostrarlos junto a cada pregunta.
 */
export function validarRespuestas(
  entrada: EntradaEncuesta,
  cultivosDeLaFinca: readonly string[],
): ResultadoValidacion {
  const errores: Record<string, string> = {};

  if (!esUnaDe(RESPUESTAS_SIEMBRA, entrada.siembra)) errores.siembra = OBLIGATORIA;
  if (!esUnaDe(RESPUESTAS_POLINIZADORES, entrada.polinizadores)) errores.polinizadores = OBLIGATORIA;

  // Opcional. Sin repetir, y solo opciones conocidas.
  let vistos: Polinizador[] = [];
  if (entrada.polinizadoresVistos !== undefined && entrada.polinizadoresVistos !== null) {
    if (
      !Array.isArray(entrada.polinizadoresVistos) ||
      !entrada.polinizadoresVistos.every((v) => esUnaDe(POLINIZADORES, v))
    ) {
      errores.polinizadoresVistos = "Hay una opción que no existe.";
    } else {
      vistos = [...new Set(entrada.polinizadoresVistos as Polinizador[])];
    }
  }

  // Una respuesta por cada cultivo de la finca, y ninguno de más.
  const cultivos: RespuestaCultivo[] = [];
  const recibidos = Array.isArray(entrada.cultivos) ? entrada.cultivos : [];
  const porNombre = new Map<string, { cantidad?: unknown; calidad?: unknown }>();
  for (const item of recibidos) {
    const nombre = (item as { cultivoNombre?: unknown })?.cultivoNombre;
    if (typeof nombre !== "string" || !cultivosDeLaFinca.includes(nombre) || porNombre.has(nombre)) {
      errores.cultivos = "Hay un cultivo que no es de esta finca.";
      continue;
    }
    porNombre.set(nombre, item as { cantidad?: unknown; calidad?: unknown });
  }
  for (const nombre of cultivosDeLaFinca) {
    const item = porNombre.get(nombre);
    const cantidad = item?.cantidad;
    const calidad = item?.calidad;
    if (!esUnaDe(RESPUESTAS_COSECHA, cantidad)) errores[`cultivo:${nombre}:cantidad`] = OBLIGATORIA;
    if (!esUnaDe(RESPUESTAS_COSECHA, calidad)) errores[`cultivo:${nombre}:calidad`] = OBLIGATORIA;
    if (esUnaDe(RESPUESTAS_COSECHA, cantidad) && esUnaDe(RESPUESTAS_COSECHA, calidad)) {
      cultivos.push({ cultivoNombre: nombre, cantidad, calidad });
    }
  }

  const valoracion = typeof entrada.valoracion === "string" ? Number(entrada.valoracion) : entrada.valoracion;
  if (typeof valoracion !== "number" || !Number.isInteger(valoracion) || valoracion < 1 || valoracion > 5) {
    errores.valoracion = "Elegí un valor del 1 al 5.";
  }

  let comentario: string | null = null;
  if (entrada.comentario !== undefined && entrada.comentario !== null) {
    if (typeof entrada.comentario !== "string") {
      errores.comentario = "El comentario no es válido.";
    } else {
      const limpio = entrada.comentario.trim();
      if (limpio.length > COMENTARIO_MAX) {
        errores.comentario = `El comentario puede tener hasta ${COMENTARIO_MAX} caracteres.`;
      } else {
        comentario = limpio || null;
      }
    }
  }

  if (Object.keys(errores).length > 0) return { ok: false, errores };
  return {
    ok: true,
    respuestas: {
      siembra: entrada.siembra as RespuestaSiembra,
      polinizadores: entrada.polinizadores as RespuestaPolinizadores,
      polinizadoresVistos: vistos,
      cultivos,
      valoracion: valoracion as number,
      comentario,
    },
  };
}
