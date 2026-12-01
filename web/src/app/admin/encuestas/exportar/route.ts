// GET /admin/encuestas/exportar: CSV de las encuestas respondidas, anonimizado (especificación 08, §5.6).
// Solo administradores (al resto, 404 como en CA-08-10). Sin usuarios, emails, fincas, direcciones ni
// coordenadas, con ids aleatorios y protección contra fórmulas (CA-08-12, RS-05, RS-07).
import { NextResponse } from "next/server";
import { generarCsvResultados, type FiltrosResultados } from "@/dominio/encuestas";
import { listarEncuestasParaResultados } from "@/dominio/encuestas/servicio";
import { obtenerUsuario } from "@/lib/sesion";

export async function GET(request: Request) {
  const usuario = await obtenerUsuario();
  if (!usuario || usuario.rol !== "administrador") {
    return new NextResponse("No encontrado", { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const anio = searchParams.get("anio") ?? "";
  const filtros: FiltrosResultados = {
    anio: /^\d{4}$/.test(anio) ? Number(anio) : undefined,
    departamento: searchParams.get("departamento") || undefined,
    cultivo: searchParams.get("cultivo") || undefined,
  };

  const csv = generarCsvResultados(await listarEncuestasParaResultados(), filtros);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="encuestas.csv"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
