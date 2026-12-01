// Resultados de las encuestas de seguimiento (especificación 08, §5.6). Solo administradores: a cualquier
// otra persona le responde 404 (CA-08-10). Solo agregados: nunca nombres, emails ni fincas (RS-05).
import type { Metadata } from "next";
import { Suspense } from "react";
import { BotonEnlace } from "@/componentes/ui/boton";
import { EncabezadoPagina } from "@/componentes/ui/encabezado-pagina";
import { Aviso } from "@/componentes/ui/formulario";
import { Tarjeta } from "@/componentes/ui/tarjeta";
import {
  ETIQUETAS,
  MINIMO_RESPUESTAS,
  agregarResultados,
  type FiltrosResultados,
} from "@/dominio/encuestas";
import { listarEncuestasParaResultados } from "@/dominio/encuestas/servicio";
import { requerirAdministrador } from "@/lib/sesion";

export const metadata: Metadata = { title: "Encuestas · PoliCampo" };

type Busqueda = { anio?: string; departamento?: string; cultivo?: string };

/**
 * Barras horizontales con el número escrito: se leen sin depender del largo ni del color.
 * `total` es sobre cuántas personas se calcula el porcentaje. En las preguntas de varias opciones
 * ("¿Cuáles viste?") hay que pasarlo: si no, el porcentaje saldría sobre la suma de las menciones.
 */
function Barras({
  conteos,
  etiquetas,
  total: totalFijo,
}: {
  conteos: Record<string, number>;
  etiquetas: Record<string, string>;
  total?: number;
}) {
  const total = totalFijo ?? Object.values(conteos).reduce((a, b) => a + b, 0);
  return (
    <ul className="flex flex-col gap-2">
      {Object.entries(conteos).map(([clave, n]) => {
        const porcentaje = total ? Math.round((n / total) * 100) : 0;
        return (
          <li key={clave} className="grid grid-cols-[minmax(7rem,11rem)_1fr_auto] items-center gap-3">
            <span className="text-sm font-semibold text-tinta">{etiquetas[clave] ?? clave}</span>
            <span className="h-3 overflow-hidden rounded-full bg-menta" aria-hidden="true">
              <span className="block h-full rounded-full bg-hoja" style={{ width: `${porcentaje}%` }} />
            </span>
            <span className="text-sm tabular-nums text-tinta-suave">
              {n} <span className="sr-only">respuestas</span>({porcentaje} %)
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function enlaceCsv(filtros: Busqueda): string {
  const p = new URLSearchParams();
  if (filtros.anio) p.set("anio", filtros.anio);
  if (filtros.departamento) p.set("departamento", filtros.departamento);
  if (filtros.cultivo) p.set("cultivo", filtros.cultivo);
  const texto = p.toString();
  return `/admin/encuestas/exportar${texto ? `?${texto}` : ""}`;
}

async function Contenido({ searchParams }: { searchParams: Promise<Busqueda> }) {
  await requerirAdministrador();
  const busqueda = await searchParams;
  const encuestas = await listarEncuestasParaResultados();

  const anios = [...new Set(encuestas.map((e) => e.anio))].sort((a, b) => b - a);
  const departamentos = [...new Set(encuestas.map((e) => e.departamento))].sort((a, b) => a.localeCompare(b, "es"));
  const cultivos = [...new Set(encuestas.flatMap((e) => e.cultivos.map((c) => c.cultivoNombre)))].sort((a, b) =>
    a.localeCompare(b, "es"),
  );

  const filtros: FiltrosResultados = {
    anio: busqueda.anio && /^\d{4}$/.test(busqueda.anio) ? Number(busqueda.anio) : undefined,
    departamento: busqueda.departamento && departamentos.includes(busqueda.departamento) ? busqueda.departamento : undefined,
    cultivo: busqueda.cultivo && cultivos.includes(busqueda.cultivo) ? busqueda.cultivo : undefined,
  };
  const r = agregarResultados(encuestas, filtros);

  const SELECT =
    "min-h-12 w-full rounded-2xl border-[1.5px] border-borde bg-white px-3 text-base text-tinta focus:border-hoja focus:outline-none";

  return (
    <div className="flex flex-col gap-6">
      <EncabezadoPagina
        titulo="Encuestas de seguimiento"
        bajada="Cómo les fue a los productores al cerrar la temporada. Solo se ven totales, nunca quién respondió."
        acciones={
          <BotonEnlace href={enlaceCsv(busqueda)} variante="contorno" prefetch={false}>
            Descargar CSV
          </BotonEnlace>
        }
      />

      <form method="get" className="grid gap-3 rounded-[24px] border-2 border-borde bg-white p-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-tinta">
          Temporada (año)
          <select name="anio" defaultValue={busqueda.anio ?? ""} className={SELECT}>
            <option value="">Todas</option>
            {anios.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-tinta">
          Departamento
          <select name="departamento" defaultValue={busqueda.departamento ?? ""} className={SELECT}>
            <option value="">Todos</option>
            {departamentos.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-tinta">
          Cultivo
          <select name="cultivo" defaultValue={busqueda.cultivo ?? ""} className={SELECT}>
            <option value="">Todos</option>
            {cultivos.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="min-h-12 rounded-full border-2 border-hoja px-6 font-bold text-hoja transition hover:bg-menta"
        >
          Filtrar
        </button>
      </form>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Cantidad de encuestas">
        {(
          [
            ["Respondidas", r.conteos.respondida],
            ["Pendientes", r.conteos.pendiente],
            ["Omitidas", r.conteos.omitida],
            ["Vencidas", r.conteos.vencida],
          ] as const
        ).map(([texto, n]) => (
          <li key={texto} className="rounded-[24px] border-2 border-borde bg-white p-4">
            <p className="font-titulos text-3xl font-bold text-bosque tabular-nums">{n}</p>
            <p className="text-sm text-tinta-suave">{texto}</p>
          </li>
        ))}
      </ul>

      {!r.suficientes ? (
        <Aviso>
          Muy pocas respuestas para mostrar ({r.respondidas}). Hacen falta al menos {MINIMO_RESPUESTAS} con estos filtros,
          para que no se pueda reconocer a ningún productor.
        </Aviso>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Tarjeta titulo="¿Sembraron las plantas de servicio?">
            <Barras conteos={r.siembra!} etiquetas={ETIQUETAS.siembra} />
          </Tarjeta>
          <Tarjeta titulo="¿Más polinizadores que la temporada anterior?">
            <Barras conteos={r.polinizadores!} etiquetas={ETIQUETAS.polinizadores} />
          </Tarjeta>
          <Tarjeta titulo="Polinizadores que vieron">
            <p className="mb-3 text-sm text-tinta-suave">
              Se podía elegir más de uno: cada porcentaje es sobre las {r.respondidas} personas que respondieron.
            </p>
            <Barras conteos={r.polinizadoresVistos!} etiquetas={ETIQUETAS.polinizadoresVistos} total={r.respondidas} />
          </Tarjeta>
          <Tarjeta titulo="¿Les sirvió PoliCampo?">
            <p className="font-titulos text-4xl font-bold text-bosque tabular-nums">
              {r.valoracionPromedio!.toLocaleString("es-AR")} <span className="text-xl text-tinta-suave">de 5</span>
            </p>
            <p className="text-sm text-tinta-suave">Promedio de {r.respondidas} respuestas.</p>
          </Tarjeta>
          {r.cosecha!.map((c) => (
            <Tarjeta key={c.cultivoNombre} titulo={`Cosecha de ${c.cultivoNombre}`}>
              <div className="flex flex-col gap-4">
                <div>
                  <p className="mb-2 text-sm font-bold text-tinta">Cantidad</p>
                  <Barras conteos={c.cantidad} etiquetas={ETIQUETAS.cantidad} />
                </div>
                <div>
                  <p className="mb-2 text-sm font-bold text-tinta">Calidad</p>
                  <Barras conteos={c.calidad} etiquetas={ETIQUETAS.calidad} />
                </div>
              </div>
            </Tarjeta>
          ))}
          <div className="lg:col-span-2">
            <Tarjeta titulo={`Comentarios (${r.comentarios!.length})`}>
              {r.comentarios!.length === 0 ? (
                <p className="text-tinta-suave">Nadie dejó comentarios con estos filtros.</p>
              ) : (
                <ul className="flex flex-col divide-y-[1.5px] divide-borde">
                  {r.comentarios!.map((texto, i) => (
                    <li key={i} className="py-2.5 break-words text-tinta">
                      «{texto}»
                    </li>
                  ))}
                </ul>
              )}
            </Tarjeta>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PaginaEncuestasAdmin({ searchParams }: PageProps<"/admin/encuestas">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-tinta-suave">Cargando resultados…</p>}>
        <Contenido searchParams={searchParams as Promise<Busqueda>} />
      </Suspense>
    </main>
  );
}
