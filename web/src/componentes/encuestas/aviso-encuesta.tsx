"use client";

// Aviso de encuesta pendiente (especificación 08, §5.2): "Contanos cómo te fue en <finca>".
// "Ahora no" lo oculta hasta la próxima sesión del navegador (sessionStorage). Si el navegador no deja
// guardar (modo privado, almacenamiento bloqueado), el aviso igual se oculta mientras dure la página.
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { IconoFlor } from "@/componentes/marca/Iconos";
import { clasesBoton } from "@/componentes/ui/boton";

function clave(encuestaId: string) {
  return `policampo:encuesta-ahora-no:${encuestaId}`;
}

function leerAhoraNo(encuestaId: string): boolean {
  try {
    return window.sessionStorage.getItem(clave(encuestaId)) === "1";
  } catch {
    return false; // Sin almacenamiento: se muestra igual.
  }
}

// sessionStorage no avisa cambios dentro de la misma pestaña; alcanza con leerlo al montar.
function suscribirse(): () => void {
  return () => {};
}

export function AvisoEncuesta({
  encuestaId,
  establecimientoId,
  establecimientoNombre,
}: {
  encuestaId: string;
  establecimientoId: string;
  establecimientoNombre: string;
}) {
  // En el servidor no se sabe qué eligió la persona en esta sesión: ahí arranca oculto, para no "parpadear".
  const ocultoAntes = useSyncExternalStore(
    suscribirse,
    () => leerAhoraNo(encuestaId),
    () => true,
  );
  const [descartado, setDescartado] = useState(false);
  const visible = !ocultoAntes && !descartado;

  if (!visible) return null;

  function ahoraNo() {
    try {
      window.sessionStorage.setItem(clave(encuestaId), "1");
    } catch {
      // Sin almacenamiento: se oculta solo en esta página.
    }
    setDescartado(true);
  }

  return (
    <section
      aria-label={`Encuesta de la temporada de ${establecimientoNombre}`}
      className="flex flex-col gap-4 rounded-[28px] border-2 border-naranja bg-white p-5 shadow-suave sm:flex-row sm:items-center sm:p-6"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-naranja text-bosque">
        <IconoFlor className="h-6 w-6" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-titulos text-xl font-bold text-bosque">Contanos cómo te fue en {establecimientoNombre}</p>
        <p className="text-tinta-suave">Son 4 preguntas sobre la temporada. Tardás menos de 2 minutos.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={`/fincas/${establecimientoId}/encuesta`} className={clasesBoton("principal")}>
          Responder
        </Link>
        <button type="button" onClick={ahoraNo} className={clasesBoton("texto")}>
          Ahora no
        </button>
      </div>
    </section>
  );
}
