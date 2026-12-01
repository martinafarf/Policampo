"use client";

// Dibujo SVG 2D (con tramas botánicas/cartográficas para dar robustez visual) y vista 3D interactiva
// de una propuesta de rediseño (Esp. 05 §7). Paleta formal alineada con DESIGN.md (ámbar botánico).
import { useId, useState } from "react";
import { armarLeyenda, type SectorDibujable } from "@/app/fincas/[id]/VistaPreviaDibujo";
import { COLOR_FLORES_NUEVAS, colorDeSector } from "@/componentes/sectores/colores";
import {
  crearContornoCroquis,
  type MetodoCaracterizacion,
  type PoligonoGeoJson,
  type Posicion2D,
} from "@/dominio/establecimientos";
import type { FranjaPropuesta, GeometriaFranja } from "@/dominio/propuesta";
import { Vista3DPropuesta } from "./Vista3DPropuesta";

interface Props {
  metodo: MetodoCaracterizacion;
  superficieTotalHa: number;
  contorno: PoligonoGeoJson | null;
  sectores: readonly SectorDibujable[];
  franjas: readonly FranjaPropuesta[];
  compacta?: boolean;
}

function anillosDeGeometria(geo: GeometriaFranja): Posicion2D[][] {
  if (geo.type === "Polygon") {
    return geo.coordinates as Posicion2D[][];
  }
  const anillos: Posicion2D[][] = [];
  for (const poli of geo.coordinates) {
    for (const anillo of poli) {
      anillos.push(anillo as Posicion2D[]);
    }
  }
  return anillos;
}

export function VistaDibujoPropuesta({
  metodo,
  superficieTotalHa,
  contorno,
  sectores,
  franjas,
  compacta = false,
}: Props) {
  const [modoVista, setModoVista] = useState<"2d" | "3d">("2d");
  const uid = useId().replace(/:/g, "");
  const idTramaFloresNuevas = `trama-flores-nuevas-${uid}`;
  const idTramaFloresExist = `trama-flores-exist-${uid}`;
  const idTramaSurcos = `trama-surcos-${uid}`;

  if (metodo === "cuestionario") return null;

  const poligonoContorno =
    contorno ?? (metodo === "croquis" && superficieTotalHa > 0 ? crearContornoCroquis(superficieTotalHa) : null);

  if (!poligonoContorno) return null;

  const sectoresConGeo = sectores.filter(
    (s): s is SectorDibujable & { geometria: PoligonoGeoJson } => Boolean(s.geometria),
  );

  const puntos: Posicion2D[] = [...(poligonoContorno.coordinates[0] ?? [])];
  for (const s of sectoresConGeo) {
    puntos.push(...(s.geometria.coordinates[0] ?? []));
  }
  if (puntos.length === 0) return null;

  const xs = puntos.map((p) => p[0]);
  const ys = puntos.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const ancho = Math.max(maxX - minX, 0.0001);
  const alto = Math.max(maxY - minY, 0.0001);
  const anchoSvg = compacta ? 240 : 420;
  const altoSvg = compacta ? 150 : 270;
  const margen = compacta ? 10 : 16;
  const escala = Math.min((anchoSvg - margen * 2) / ancho, (altoSvg - margen * 2) / alto);
  const offsetX = (anchoSvg - ancho * escala) / 2;
  const offsetY = (altoSvg - alto * escala) / 2;
  const invertirY = metodo === "mapa";

  function proyectarPunto([x, y]: Posicion2D): [number, number] {
    const px = offsetX + (x - minX) * escala;
    const py = invertirY ? offsetY + (maxY - y) * escala : offsetY + (y - minY) * escala;
    return [px, py];
  }

  function pathDeGeometria(geo: GeometriaFranja): string {
    return anillosDeGeometria(geo)
      .filter((a) => a.length >= 3)
      .map((anillo) => {
        const cmds = anillo.map((p, idx) => {
          const [px, py] = proyectarPunto(p);
          return `${idx === 0 ? "M" : "L"}${px.toFixed(1)} ${py.toFixed(1)}`;
        });
        return `${cmds.join(" ")} Z`;
      })
      .join(" ");
  }

  return (
    // Sin borde propio: va dentro de una Tarjeta (sin tarjeta en tarjeta).
    <figure className={compacta ? "w-full" : "flex flex-col gap-3"}>
      {!compacta ? (
        // Plano o 3D: dos botones pegados (el elegido, relleno)
        <div className="flex justify-end">
          <div role="group" aria-label="Cómo ver el dibujo" className="inline-flex rounded-full bg-menta p-1">
            <button
              type="button"
              onClick={() => setModoVista("2d")}
              aria-pressed={modoVista === "2d"}
              className={`min-h-9 rounded-full px-4 text-sm font-bold transition ${
                modoVista === "2d" ? "bg-white text-bosque shadow-chica" : "text-tinta-suave hover:text-bosque"
              }`}
            >
              Plano
            </button>
            <button
              type="button"
              onClick={() => setModoVista("3d")}
              aria-pressed={modoVista === "3d"}
              className={`min-h-9 rounded-full px-4 text-sm font-bold transition ${
                modoVista === "3d" ? "bg-white text-bosque shadow-chica" : "text-tinta-suave hover:text-bosque"
              }`}
            >
              En 3D
            </button>
          </div>
        </div>
      ) : null}

      {!compacta && modoVista === "3d" ? (
        <Vista3DPropuesta
          metodo={metodo}
          superficieTotalHa={superficieTotalHa}
          contorno={poligonoContorno}
          sectores={sectoresConGeo}
          franjas={franjas}
        />
      ) : (
        <svg
          viewBox={`0 0 ${anchoSvg} ${altoSvg}`}
          role="img"
          aria-label="Esquema espacial de la propuesta de franjas florales sobre la finca"
          className={`w-full rounded-2xl bg-papel ${compacta ? "h-32" : "h-72 sm:h-80"}`}
        >
          <defs>
            {/* Trama cartográfica + punteado botánico para flores nuevas: genera volumen y formalidad */}
            <pattern
              id={idTramaFloresNuevas}
              width={compacta ? 8 : 10}
              height={compacta ? 8 : 10}
              patternUnits="userSpaceOnUse"
            >
              <rect width="10" height="10" fill={COLOR_FLORES_NUEVAS.relleno} />
              <path
                d="M-2,10 l12,-12 M-2,2 l4,-4 M8,12 l4,-4"
                stroke={COLOR_FLORES_NUEVAS.trama}
                strokeWidth={compacta ? 0.7 : 0.9}
                strokeOpacity="0.34"
              />
              <circle cx="3" cy="3" r={compacta ? 0.9 : 1.15} fill={COLOR_FLORES_NUEVAS.borde} fillOpacity="0.58" />
              <circle cx="7.5" cy="7.5" r={compacta ? 0.75 : 0.95} fill={COLOR_FLORES_NUEVAS.acento} fillOpacity="0.72" />
            </pattern>

            {/* Trama punteada fina para flores existentes */}
            <pattern
              id={idTramaFloresExist}
              width="9"
              height="9"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="2.5" cy="2.5" r="1.1" fill="#5b21b6" fillOpacity="0.38" />
              <circle cx="7" cy="6.5" r="0.9" fill="#7c3aed" fillOpacity="0.32" />
            </pattern>

            {/* Surcos tenues sobre cultivos para distinguir textura productiva */}
            <pattern
              id={idTramaSurcos}
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
            >
              <path d="M0 3 H6" stroke="#003300" strokeWidth="0.6" strokeOpacity="0.11" />
            </pattern>
          </defs>

          <path
            d={pathDeGeometria(poligonoContorno)}
            fill="#ffffff"
            stroke="#45573a"
            strokeWidth={compacta ? 1.5 : 2}
            strokeDasharray={metodo === "croquis" ? "5 3" : undefined}
          />

          {sectoresConGeo.map((s, idx) => {
            const esFlores = s.tipo === "sector_flores";
            const color = colorDeSector(s.tipo, s.cultivoClave);
            const d = pathDeGeometria(s.geometria);
            return (
              <g key={s.id ?? `sec-${idx}`}>
                <path
                  d={d}
                  fill={color.relleno}
                  stroke={color.borde}
                  strokeWidth={compacta ? 1 : 1.4}
                >
                  <title>{s.nombre ?? (esFlores ? "Flores existentes" : "Cultivo")}</title>
                </path>
                <path
                  d={d}
                  fill={`url(#${esFlores ? idTramaFloresExist : idTramaSurcos})`}
                  pointerEvents="none"
                />
              </g>
            );
          })}

          {franjas.map((franja, idx) => {
            const d = pathDeGeometria(franja.geometria);
            return (
              <g key={franja.id || `franja-${idx}`}>
                {/* Halo sutil para dar robustez y separación clara sobre el plano */}
                <path
                  d={d}
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.7"
                  strokeWidth={compacta ? 2.4 : 3.4}
                  fillRule="evenodd"
                  pointerEvents="none"
                />
                <path
                  d={d}
                  fill={`url(#${idTramaFloresNuevas})`}
                  fillRule="evenodd"
                  stroke={COLOR_FLORES_NUEVAS.borde}
                  strokeWidth={compacta ? 1.4 : 2}
                >
                  <title>{franja.etiqueta}</title>
                </path>
              </g>
            );
          })}
        </svg>
      )}

      {!compacta ? (
        <figcaption className="flex flex-wrap items-center gap-2 text-sm font-semibold text-tinta-suave">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-borde bg-white px-3 py-1">
            <span
              className="h-3.5 w-3.5 rounded-full border"
              style={{
                borderColor: COLOR_FLORES_NUEVAS.borde,
                backgroundImage: `repeating-linear-gradient(135deg, ${COLOR_FLORES_NUEVAS.relleno} 0px, ${COLOR_FLORES_NUEVAS.relleno} 3px, rgba(154,78,0,0.42) 3px, rgba(154,78,0,0.42) 4.5px)`,
              }}
            />
            Flores nuevas
          </span>
          {armarLeyenda(sectoresConGeo).map((e) => (
            <span
              key={e.clave}
              className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-borde bg-white px-3 py-1"
            >
              <span
                className="h-3 w-3 rounded-full border"
                style={{ borderColor: e.borde, backgroundColor: e.relleno }}
              />
              {e.clave === "flores" ? "Flores que ya tenés" : e.etiqueta}
            </span>
          ))}
        </figcaption>
      ) : null}
    </figure>
  );
}
