"use client";

// Formulario de la encuesta de seguimiento (especificación 08, §4 y §6).
// Celular primero: cada opción es un botón grande (48 px) con texto, no una lista desplegable.
// Cada pregunta es un <fieldset> con su <legend>, y el error aparece justo debajo de la pregunta.
import { useActionState, useEffect, useRef } from "react";
import { Boton } from "@/componentes/ui/boton";
import { Aviso, BotonEnviar } from "@/componentes/ui/formulario";
import {
  COMENTARIO_MAX,
  ETIQUETAS,
  POLINIZADORES,
  RESPUESTAS_COSECHA,
  RESPUESTAS_POLINIZADORES,
  RESPUESTAS_SIEMBRA,
} from "@/dominio/encuestas/preguntas";
import { omitirEncuestaAccion, responderEncuestaAccion, type EstadoFormularioEncuesta } from "./acciones";

export interface ValoresEncuesta {
  siembra: string | null;
  polinizadores: string | null;
  polinizadoresVistos: string[];
  valoracion: number | null;
  comentario: string | null;
  cultivos: { cultivoNombre: string; cantidad: string; calidad: string }[];
}

type Props = {
  establecimientoId: string;
  encuestaId: string;
  cultivos: string[];
  tareasHechas: number;
  tareasTotales: number;
  /** Respuestas anteriores, cuando se está corrigiendo. */
  valores?: ValoresEncuesta;
  /** Se muestra "No quiero responder" (solo en las pendientes). */
  sePuedeOmitir: boolean;
};

const ICONOS_SIEMBRA: Record<string, string> = { todas: "🌱", algunas: "🌿", no: "✖️" };
const ICONOS_COMPARACION: Record<string, string> = { mas: "⬆️", igual: "➡️", menos: "⬇️", no_se: "❔", sin_cosecha: "❔" };
const ICONOS_INSECTOS: Record<string, string> = {
  abejas: "🐝",
  abejorros: "🐝",
  mariposas: "🦋",
  sirfidos: "🪰",
  vaquitas: "🐞",
  otros: "🔎",
};
const CARITAS = ["😞", "🙁", "😐", "🙂", "😄"];

// La opción elegida se pinta con :has(:checked); el foco del teclado se ve con :has(:focus-visible).
const OPCION =
  "flex min-h-12 cursor-pointer items-center gap-2 rounded-full border-2 border-borde bg-white px-4 font-semibold text-tinta " +
  "transition hover:border-hoja has-[:checked]:border-hoja has-[:checked]:bg-hoja has-[:checked]:text-white " +
  "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-naranja";

function Opcion(props: { tipo: "radio" | "checkbox"; nombre: string; valor: string; texto: string; icono?: string; marcada?: boolean }) {
  return (
    <label className={OPCION}>
      <input
        type={props.tipo}
        name={props.nombre}
        value={props.valor}
        defaultChecked={props.marcada}
        className="sr-only"
      />
      {props.icono && <span aria-hidden="true">{props.icono}</span>}
      <span>{props.texto}</span>
    </label>
  );
}

function Pregunta({
  titulo,
  ayuda,
  error,
  idError,
  children,
}: {
  titulo: string;
  ayuda?: string;
  error?: string;
  idError: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={error ? idError : undefined}>
      <legend className="mb-1 font-titulos text-lg font-bold text-bosque">{titulo}</legend>
      {ayuda && <p className="-mt-2 text-sm text-tinta-suave">{ayuda}</p>}
      <div className="flex flex-wrap gap-2">{children}</div>
      {error && (
        <p id={idError} className="text-sm font-semibold text-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function Bloque({ numero, titulo, children }: { numero: number; titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-6 rounded-[28px] border-2 border-borde bg-white p-5 sm:p-6">
      <h2 className="flex items-center gap-3 font-titulos text-xl font-bold text-bosque">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-naranja text-base text-bosque">{numero}</span>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

export function FormularioEncuesta({
  establecimientoId,
  encuestaId,
  cultivos,
  tareasHechas,
  tareasTotales,
  valores,
  sePuedeOmitir,
}: Props) {
  const [estado, accion] = useActionState<EstadoFormularioEncuesta, FormData>(
    responderEncuestaAccion.bind(null, establecimientoId, encuestaId),
    {},
  );
  const e = estado.errores ?? {};
  const formulario = useRef<HTMLFormElement>(null);

  // Si volvió con errores, se lleva a la persona a la primera pregunta marcada: el aviso de arriba no se
  // ve cuando se apretó "Enviar" al final del formulario (en el celular, sobre todo).
  useEffect(() => {
    if (!estado.errores) return;
    const primera = formulario.current?.querySelector<HTMLElement>("fieldset[aria-describedby], [aria-invalid='true']");
    if (!primera) return;
    primera.scrollIntoView({ behavior: "smooth", block: "center" });
    primera.querySelector<HTMLElement>("input")?.focus({ preventScroll: true });
  }, [estado]);
  const anterior = (nombre: string) => valores?.cultivos.find((c) => c.cultivoNombre === nombre);

  return (
    <div className="flex flex-col gap-5">
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}

      <form ref={formulario} action={accion} className="flex flex-col gap-5" noValidate>
        <Bloque numero={1} titulo="Lo que hiciste">
          <p className="text-tinta-suave">
            Marcaste <strong className="text-bosque">{tareasHechas} de {tareasTotales}</strong> tareas del calendario como
            hechas.
          </p>
          <Pregunta titulo="¿Sembraste las plantas de servicio de la propuesta?" error={e.siembra} idError="error-siembra">
            {RESPUESTAS_SIEMBRA.map((v) => (
              <Opcion
                key={v}
                tipo="radio"
                nombre="siembra"
                valor={v}
                texto={ETIQUETAS.siembra[v]}
                icono={ICONOS_SIEMBRA[v]}
                marcada={valores?.siembra === v}
              />
            ))}
          </Pregunta>
        </Bloque>

        <Bloque numero={2} titulo="Lo que viste">
          <Pregunta
            titulo="Comparado con la temporada anterior, ¿viste más insectos polinizadores en la finca?"
            error={e.polinizadores}
            idError="error-polinizadores"
          >
            {RESPUESTAS_POLINIZADORES.map((v) => (
              <Opcion
                key={v}
                tipo="radio"
                nombre="polinizadores"
                valor={v}
                texto={ETIQUETAS.polinizadores[v]}
                icono={ICONOS_COMPARACION[v]}
                marcada={valores?.polinizadores === v}
              />
            ))}
          </Pregunta>
          <Pregunta
            titulo="¿Cuáles viste?"
            ayuda="Opcional. Podés elegir varios."
            error={e.polinizadoresVistos}
            idError="error-vistos"
          >
            {POLINIZADORES.map((v) => (
              <Opcion
                key={v}
                tipo="checkbox"
                nombre="polinizadoresVistos"
                valor={v}
                texto={ETIQUETAS.polinizadoresVistos[v]}
                icono={ICONOS_INSECTOS[v]}
                marcada={valores?.polinizadoresVistos.includes(v)}
              />
            ))}
          </Pregunta>
        </Bloque>

        {cultivos.length > 0 && (
          <Bloque numero={3} titulo="Cómo te fue">
            {e.cultivos && <p className="text-sm font-semibold text-error">{e.cultivos}</p>}
            {cultivos.map((nombre, i) => (
              <div key={nombre} className="flex flex-col gap-4 border-t-2 border-borde pt-4 first-of-type:border-t-0 first-of-type:pt-0">
                <input type="hidden" name={`cultivo-${i}-nombre`} value={nombre} />
                <p className="font-titulos text-lg font-bold text-bosque">
                  {nombre}: ¿cómo fue la cosecha comparada con la anterior?
                </p>
                <Pregunta titulo="Cantidad" error={e[`cultivo:${nombre}:cantidad`]} idError={`error-cantidad-${i}`}>
                  {RESPUESTAS_COSECHA.map((v) => (
                    <Opcion
                      key={v}
                      tipo="radio"
                      nombre={`cultivo-${i}-cantidad`}
                      valor={v}
                      texto={ETIQUETAS.cantidad[v]}
                      icono={ICONOS_COMPARACION[v]}
                      marcada={anterior(nombre)?.cantidad === v}
                    />
                  ))}
                </Pregunta>
                <Pregunta titulo="Calidad" error={e[`cultivo:${nombre}:calidad`]} idError={`error-calidad-${i}`}>
                  {RESPUESTAS_COSECHA.map((v) => (
                    <Opcion
                      key={v}
                      tipo="radio"
                      nombre={`cultivo-${i}-calidad`}
                      valor={v}
                      texto={ETIQUETAS.calidad[v]}
                      icono={ICONOS_COMPARACION[v]}
                      marcada={anterior(nombre)?.calidad === v}
                    />
                  ))}
                </Pregunta>
              </div>
            ))}
          </Bloque>
        )}

        <Bloque numero={cultivos.length > 0 ? 4 : 3} titulo="Tu opinión">
          <Pregunta titulo="¿Te sirvió PoliCampo para esta temporada?" error={e.valoracion} idError="error-valoracion">
            {CARITAS.map((carita, i) => (
              <Opcion
                key={i}
                tipo="radio"
                nombre="valoracion"
                valor={String(i + 1)}
                texto={String(i + 1)}
                icono={carita}
                marcada={valores?.valoracion === i + 1}
              />
            ))}
          </Pregunta>
          <p className="-mt-3 text-sm text-tinta-suave">1 es «no me sirvió» y 5 es «me sirvió mucho».</p>
          <div className="flex flex-col gap-2">
            <label htmlFor="comentario" className="font-titulos text-lg font-bold text-bosque">
              ¿Algo que quieras contarnos?
            </label>
            <p className="-mt-1 text-sm text-tinta-suave">Opcional. Hasta {COMENTARIO_MAX} caracteres.</p>
            <textarea
              id="comentario"
              name="comentario"
              rows={3}
              maxLength={COMENTARIO_MAX}
              defaultValue={valores?.comentario ?? ""}
              aria-invalid={e.comentario ? true : undefined}
              aria-describedby={e.comentario ? "error-comentario" : undefined}
              className="w-full rounded-2xl border-[1.5px] border-borde bg-white px-4 py-3 text-base text-tinta focus:border-hoja focus:outline-none"
            />
            {e.comentario && (
              <p id="error-comentario" className="text-sm font-semibold text-error">
                {e.comentario}
              </p>
            )}
          </div>
        </Bloque>

        <div className="sm:max-w-sm">
          <BotonEnviar>{valores ? "Guardar los cambios" : "Enviar mis respuestas"}</BotonEnviar>
        </div>
      </form>

      {sePuedeOmitir && (
        <form
          action={omitirEncuestaAccion.bind(null, establecimientoId, encuestaId)}
          onSubmit={(evento) => {
            if (!window.confirm("¿Seguro? No vas a poder responder la encuesta de esta temporada más adelante.")) {
              evento.preventDefault();
            }
          }}
        >
          <Boton type="submit" variante="texto">
            No quiero responder
          </Boton>
        </form>
      )}
    </div>
  );
}
