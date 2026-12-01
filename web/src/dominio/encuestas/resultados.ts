// Resultados de las encuestas para los administradores (especificación 08, §5.6, RS-05, RS-07).
// Funciones puras: reciben las encuestas ya leídas de la base y devuelven agregados o el CSV.
// Nunca devuelven usuarios, emails, nombres de fincas, direcciones, coordenadas ni ids de la base.
import { serializarCsv } from "@/dominio/catalogo/csv";
import {
  POLINIZADORES,
  RESPUESTAS_COSECHA,
  RESPUESTAS_POLINIZADORES,
  RESPUESTAS_SIEMBRA,
  type EstadoEncuesta,
  type Polinizador,
  type RespuestaCosecha,
  type RespuestaPolinizadores,
  type RespuestaSiembra,
} from "./preguntas";

/** Con menos respuestas que esto, no se muestran números: se podría identificar a un productor. */
export const MINIMO_RESPUESTAS = 5;

/** Una encuesta, sin datos personales: solo lo necesario para filtrar y agregar. */
export interface EncuestaParaResultados {
  estado: EstadoEncuesta;
  /** Año del fin de la temporada. */
  anio: number;
  departamento: string;
  ecorregion: string;
  versionPreguntas: number;
  siembra: RespuestaSiembra | null;
  polinizadores: RespuestaPolinizadores | null;
  polinizadoresVistos: Polinizador[];
  valoracion: number | null;
  comentario: string | null;
  cultivos: { cultivoNombre: string; cantidad: RespuestaCosecha; calidad: RespuestaCosecha }[];
}

export interface FiltrosResultados {
  anio?: number;
  departamento?: string;
  cultivo?: string;
}

type Conteo<T extends string> = Record<T, number>;

export interface ResultadosAgregados {
  conteos: Record<EstadoEncuesta, number>;
  /** false si hay menos de MINIMO_RESPUESTAS respondidas con estos filtros: no se muestran números. */
  suficientes: boolean;
  respondidas: number;
  siembra?: Conteo<RespuestaSiembra>;
  polinizadores?: Conteo<RespuestaPolinizadores>;
  polinizadoresVistos?: Conteo<Polinizador>;
  cosecha?: { cultivoNombre: string; cantidad: Conteo<RespuestaCosecha>; calidad: Conteo<RespuestaCosecha> }[];
  valoracionPromedio?: number;
  /** Comentarios sin nombre ni finca, en orden aleatorio. */
  comentarios?: string[];
}

function ceros<T extends string>(opciones: readonly T[]): Conteo<T> {
  return Object.fromEntries(opciones.map((o) => [o, 0])) as Conteo<T>;
}

/** Mezcla al azar (Fisher-Yates). `azar` se puede reemplazar en los tests. */
export function mezclar<T>(lista: readonly T[], azar: () => number = Math.random): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

export function filtrarEncuestas(
  encuestas: readonly EncuestaParaResultados[],
  filtros: FiltrosResultados,
): EncuestaParaResultados[] {
  return encuestas.filter(
    (e) =>
      (filtros.anio === undefined || e.anio === filtros.anio) &&
      (!filtros.departamento || e.departamento === filtros.departamento) &&
      (!filtros.cultivo || e.cultivos.some((c) => c.cultivoNombre === filtros.cultivo)),
  );
}

export function agregarResultados(
  encuestas: readonly EncuestaParaResultados[],
  filtros: FiltrosResultados = {},
  azar: () => number = Math.random,
): ResultadosAgregados {
  const filtradas = filtrarEncuestas(encuestas, filtros);
  const conteos: Record<EstadoEncuesta, number> = { pendiente: 0, respondida: 0, omitida: 0, vencida: 0 };
  for (const e of filtradas) conteos[e.estado]++;

  const respondidas = filtradas.filter((e) => e.estado === "respondida");
  if (respondidas.length < MINIMO_RESPUESTAS) {
    return { conteos, suficientes: false, respondidas: respondidas.length };
  }

  const siembra = ceros(RESPUESTAS_SIEMBRA);
  const polinizadores = ceros(RESPUESTAS_POLINIZADORES);
  const vistos = ceros(POLINIZADORES);
  const porCultivo = new Map<string, { cantidad: Conteo<RespuestaCosecha>; calidad: Conteo<RespuestaCosecha> }>();
  let sumaValoracion = 0;
  const comentarios: string[] = [];

  for (const e of respondidas) {
    if (e.siembra) siembra[e.siembra]++;
    if (e.polinizadores) polinizadores[e.polinizadores]++;
    for (const v of e.polinizadoresVistos) vistos[v]++;
    sumaValoracion += e.valoracion ?? 0;
    if (e.comentario) comentarios.push(e.comentario);
    for (const c of e.cultivos) {
      // Con filtro de cultivo, solo se muestra ese cultivo.
      if (filtros.cultivo && c.cultivoNombre !== filtros.cultivo) continue;
      let fila = porCultivo.get(c.cultivoNombre);
      if (!fila) {
        fila = { cantidad: ceros(RESPUESTAS_COSECHA), calidad: ceros(RESPUESTAS_COSECHA) };
        porCultivo.set(c.cultivoNombre, fila);
      }
      fila.cantidad[c.cantidad]++;
      fila.calidad[c.calidad]++;
    }
  }

  return {
    conteos,
    suficientes: true,
    respondidas: respondidas.length,
    siembra,
    polinizadores,
    polinizadoresVistos: vistos,
    cosecha: [...porCultivo.entries()]
      .sort(([a], [b]) => a.localeCompare(b, "es"))
      .map(([cultivoNombre, fila]) => ({ cultivoNombre, ...fila })),
    valoracionPromedio: Math.round((sumaValoracion / respondidas.length) * 10) / 10,
    comentarios: mezclar(comentarios, azar),
  };
}

export const ENCABEZADOS_CSV = [
  "id",
  "anio",
  "departamento",
  "ecorregion",
  "version_preguntas",
  "siembra",
  "polinizadores",
  "polinizadores_vistos",
  "cultivo",
  "cantidad",
  "calidad",
  "valoracion",
  "comentario",
] as const;

/**
 * CSV de las encuestas respondidas: una fila por cultivo (o una sola si la finca no tiene cultivos).
 * El "id" es aleatorio y agrupa las filas de una misma encuesta; no es el id de la base.
 * Las filas salen en orden aleatorio, para que no se puedan cruzar con el orden de carga.
 */
export function generarCsvResultados(
  encuestas: readonly EncuestaParaResultados[],
  filtros: FiltrosResultados = {},
  generarId: () => string = () => crypto.randomUUID(),
  azar: () => number = Math.random,
): string {
  const respondidas = mezclar(
    filtrarEncuestas(encuestas, filtros).filter((e) => e.estado === "respondida"),
    azar,
  );
  const filas: unknown[][] = [];
  for (const e of respondidas) {
    const id = generarId();
    const comunes = [
      id,
      e.anio,
      e.departamento,
      e.ecorregion,
      e.versionPreguntas,
      e.siembra,
      e.polinizadores,
      e.polinizadoresVistos.join("|"),
    ];
    const cultivos = e.cultivos.length ? e.cultivos : [null];
    for (const c of cultivos) {
      filas.push([...comunes, c?.cultivoNombre ?? "", c?.cantidad ?? "", c?.calidad ?? "", e.valoracion, e.comentario ?? ""]);
    }
  }
  return serializarCsv(ENCABEZADOS_CSV, filas);
}
