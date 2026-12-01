// Respuestas guardadas de una encuesta, en texto (especificación 08, §5.5). Se usa en la pantalla de la
// encuesta (cuando ya no se puede corregir) y en el historial del calendario.
import { ETIQUETAS, type Polinizador } from "@/dominio/encuestas/preguntas";
import type { DetalleEncuesta } from "@/dominio/encuestas/servicio";

function etiqueta(grupo: keyof typeof ETIQUETAS, valor: string | null): string {
  if (!valor) return "—";
  return (ETIQUETAS[grupo] as Record<string, string>)[valor] ?? valor;
}

/** Las respuestas guardadas, en texto (para cuando ya no se pueden corregir). */
export function RespuestasGuardadas({ encuesta }: { encuesta: DetalleEncuesta }) {
  const filas: [string, string][] = [
    ["¿Sembraste las plantas de servicio?", etiqueta("siembra", encuesta.siembra)],
    ["¿Más polinizadores que la temporada anterior?", etiqueta("polinizadores", encuesta.polinizadores)],
    [
      "Polinizadores que viste",
      encuesta.polinizadoresVistos.length
        ? encuesta.polinizadoresVistos.map((v: Polinizador) => ETIQUETAS.polinizadoresVistos[v]).join(", ")
        : "—",
    ],
    ...encuesta.cultivos.map(
      (c): [string, string] => [
        `Cosecha de ${c.cultivoNombre}`,
        `cantidad: ${etiqueta("cantidad", c.cantidad)} · calidad: ${etiqueta("calidad", c.calidad)}`,
      ],
    ),
    ["¿Te sirvió PoliCampo?", encuesta.valoracion ? `${encuesta.valoracion} de 5` : "—"],
    ["Comentario", encuesta.comentario ?? "—"],
  ];
  return (
    <dl className="flex flex-col divide-y-[1.5px] divide-borde">
      {filas.map(([pregunta, respuesta]) => (
        <div key={pregunta} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:gap-4">
          <dt className="font-semibold text-tinta sm:w-72 sm:shrink-0">{pregunta}</dt>
          <dd className="break-words text-tinta-suave">{respuesta}</dd>
        </div>
      ))}
    </dl>
  );
}

