// Ruta /fincas/[id]/encuesta: responder, corregir o ver la encuesta de la temporada (especificación 08, §5.3 a 5.5).
// Lo ajeno responde 404 (RS-02, CA-08-09).
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { IconoCalendario } from "@/componentes/marca/Iconos";
import { BotonEnlace } from "@/componentes/ui/boton";
import { EncabezadoPagina } from "@/componentes/ui/encabezado-pagina";
import { EstadoVacio } from "@/componentes/ui/estado-vacio";
import { Aviso } from "@/componentes/ui/formulario";
import { Tarjeta } from "@/componentes/ui/tarjeta";
import { formatearFechaCortaEsAr } from "@/dominio/calendario/fechas";
import { obtenerEncuestaDeFinca } from "@/dominio/encuestas/servicio";
import { RespuestasGuardadas } from "@/componentes/encuestas/respuestas-guardadas";
import { requerirUsuario } from "@/lib/sesion";
import { FormularioEncuesta } from "./FormularioEncuesta";

export const metadata = { title: "Encuesta de la temporada · PoliCampo" };

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aviso?: string }>;
}

async function ContenidoEncuesta({ params, searchParams }: Props) {
  const { id } = await params;
  const usuario = await requerirUsuario(`/fincas/${id}/encuesta`);
  const [{ aviso }, datos] = await Promise.all([searchParams, obtenerEncuestaDeFinca(usuario.id, id)]);
  if (!datos) notFound();

  const rutaFinca = `/fincas/${datos.establecimientoId}`;
  const encuesta = datos.encuesta;

  const encabezado = (
    <EncabezadoPagina
      titulo="Contanos cómo te fue"
      migas={[
        { texto: "Mis fincas", href: "/fincas" },
        { texto: datos.establecimientoNombre, href: rutaFinca },
      ]}
      bajada="Son 4 preguntas sobre la temporada. Tus respuestas ayudan a mejorar las recomendaciones para la región."
    />
  );

  if (!encuesta) {
    return (
      <div className="flex flex-col gap-6">
        {encabezado}
        <EstadoVacio
          Icono={IconoCalendario}
          titulo="Todavía no hay una encuesta para esta finca"
          texto="Aparece en el último mes de la temporada del calendario, si marcaste al menos una tarea como hecha."
          accion={<BotonEnlace href={`${rutaFinca}/calendario`}>Ir al calendario</BotonEnlace>}
        />
      </div>
    );
  }

  const fin = formatearFechaCortaEsAr(encuesta.temporadaFin);
  const valores = {
    siembra: encuesta.siembra,
    polinizadores: encuesta.polinizadores,
    polinizadoresVistos: encuesta.polinizadoresVistos,
    valoracion: encuesta.valoracion,
    comentario: encuesta.comentario,
    cultivos: encuesta.cultivos,
  };

  return (
    <div className="flex flex-col gap-6">
      {encabezado}

      {aviso === "gracias" && (
        <Aviso tipo="exito">¡Gracias! Tus respuestas ayudan a mejorar las recomendaciones para la región.</Aviso>
      )}
      {aviso === "corregida" && <Aviso tipo="exito">Se guardaron los cambios.</Aviso>}

      {encuesta.puedeResponder && (
        <>
          <p className="text-tinta-suave">
            Temporada que termina el {fin}. Podés responderla hasta el{" "}
            {formatearFechaCortaEsAr(encuesta.ultimoDiaParaResponder)}.
          </p>
          <FormularioEncuesta
            establecimientoId={datos.establecimientoId}
            encuestaId={encuesta.id}
            cultivos={datos.cultivos}
            tareasHechas={encuesta.tareasHechas}
            tareasTotales={encuesta.tareasTotales}
            sePuedeOmitir
          />
        </>
      )}

      {encuesta.puedeCorregir && (
        <>
          <Aviso>
            Ya respondiste la encuesta de la temporada que termina el {fin}. Si te equivocaste en algo, podés corregirlo
            durante 7 días.
          </Aviso>
          <FormularioEncuesta
            establecimientoId={datos.establecimientoId}
            encuestaId={encuesta.id}
            cultivos={datos.cultivos}
            tareasHechas={encuesta.tareasHechas}
            tareasTotales={encuesta.tareasTotales}
            valores={valores}
            sePuedeOmitir={false}
          />
        </>
      )}

      {encuesta.estado === "respondida" && !encuesta.puedeCorregir && (
        <Tarjeta titulo={`Tus respuestas de la temporada que terminó el ${fin}`}>
          <RespuestasGuardadas encuesta={encuesta} />
        </Tarjeta>
      )}

      {encuesta.estado === "omitida" && (
        <Aviso>Elegiste no responder la encuesta de la temporada que termina el {fin}.</Aviso>
      )}
      {encuesta.estado === "vencida" && (
        <Aviso>La encuesta de la temporada que terminó el {fin} venció: se podía responder hasta 60 días después.</Aviso>
      )}

      {!encuesta.puedeResponder && (
        <div>
          <BotonEnlace href={rutaFinca} variante="contorno">
            Volver a la finca
          </BotonEnlace>
        </div>
      )}
    </div>
  );
}

export default function PaginaEncuesta(props: Props) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-tinta-suave">Cargando la encuesta…</p>}>
        <ContenidoEncuesta params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
