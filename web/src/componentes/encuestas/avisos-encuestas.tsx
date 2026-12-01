// Avisos de encuestas pendientes (especificación 08, §5.1 y §5.2). Componente del servidor: al leerlas,
// habilita las que correspondan. Con `establecimientoId`, muestra solo la de esa finca (ficha de la finca).
import { listarEncuestasPendientes } from "@/dominio/encuestas/servicio";
import { AvisoEncuesta } from "./aviso-encuesta";

export async function AvisosEncuestas({ usuarioId, establecimientoId }: { usuarioId: string; establecimientoId?: string }) {
  const pendientes = (await listarEncuestasPendientes(usuarioId)).filter(
    (p) => !establecimientoId || p.establecimientoId === establecimientoId,
  );
  if (pendientes.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {pendientes.map((p) => (
        <AvisoEncuesta key={p.encuestaId} {...p} />
      ))}
    </div>
  );
}
