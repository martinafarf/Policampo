"use server";

// Acciones del servidor de la encuesta de seguimiento (especificación 08, §5.3 y §5.4, RS-02, RS-06).
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import type { EntradaEncuesta } from "@/dominio/encuestas/preguntas";
import { omitirEncuesta, responderEncuesta } from "@/dominio/encuestas/servicio";
import { requerirUsuario } from "@/lib/sesion";

export type EstadoFormularioEncuesta = { errores?: Record<string, string>; error?: string };

/** Arma las respuestas a partir del formulario. La validación de verdad la hace el servidor (validarRespuestas). */
function leerFormulario(datos: FormData): EntradaEncuesta {
  const cultivos: { cultivoNombre: string; cantidad: unknown; calidad: unknown }[] = [];
  for (const [clave, valor] of datos.entries()) {
    const coincide = /^cultivo-(\d+)-nombre$/.exec(clave);
    if (!coincide) continue;
    const i = coincide[1];
    cultivos.push({
      cultivoNombre: String(valor),
      cantidad: datos.get(`cultivo-${i}-cantidad`) ?? undefined,
      calidad: datos.get(`cultivo-${i}-calidad`) ?? undefined,
    });
  }
  return {
    siembra: datos.get("siembra") ?? undefined,
    polinizadores: datos.get("polinizadores") ?? undefined,
    polinizadoresVistos: datos.getAll("polinizadoresVistos").map(String),
    cultivos,
    valoracion: datos.get("valoracion") ?? undefined,
    comentario: datos.get("comentario") ?? undefined,
  };
}

function revalidar(establecimientoId: string) {
  revalidatePath("/inicio");
  revalidatePath(`/fincas/${establecimientoId}`);
  revalidatePath(`/fincas/${establecimientoId}/encuesta`);
  revalidatePath(`/fincas/${establecimientoId}/calendario/historial`);
}

export async function responderEncuestaAccion(
  establecimientoId: string,
  encuestaId: string,
  _estado: EstadoFormularioEncuesta,
  datos: FormData,
): Promise<EstadoFormularioEncuesta> {
  const usuario = await requerirUsuario(`/fincas/${establecimientoId}/encuesta`);
  const res = await responderEncuesta(usuario.id, encuestaId, leerFormulario(datos));
  if (!res.ok) {
    if (res.motivo === "no_encontrada") notFound();
    if (res.motivo === "invalida") return { errores: res.errores, error: "Revisá las preguntas marcadas." };
    if (res.motivo === "vencida") return { error: "La encuesta venció: ya pasaron 60 días desde el fin de la temporada." };
    return { error: "Esta encuesta ya no se puede modificar." };
  }
  revalidar(establecimientoId);
  redirect(`/fincas/${establecimientoId}/encuesta?aviso=${res.corregida ? "corregida" : "gracias"}`);
}

export async function omitirEncuestaAccion(establecimientoId: string, encuestaId: string): Promise<void> {
  const usuario = await requerirUsuario(`/fincas/${establecimientoId}/encuesta`);
  const res = await omitirEncuesta(usuario.id, encuestaId);
  if (!res.ok && res.motivo === "no_encontrada") notFound();
  revalidar(establecimientoId);
  redirect(`/fincas/${establecimientoId}/encuesta`);
}
