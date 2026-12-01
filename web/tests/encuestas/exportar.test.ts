// Descarga del CSV de encuestas (especificación 08, CA-08-10 y CA-08-12): solo administradores.
// Se simulan la sesión y la lectura de la base: lo que se prueba es el permiso y el archivo.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sesion = vi.hoisted(() => ({ usuario: null as null | { rol: string } }));
vi.mock("@/lib/sesion", () => ({ obtenerUsuario: async () => sesion.usuario }));
vi.mock("@/dominio/encuestas/servicio", () => ({
  listarEncuestasParaResultados: async () => [
    {
      estado: "respondida",
      anio: 2027,
      departamento: "Dr. Manuel Belgrano",
      ecorregion: "valles_templados",
      versionPreguntas: 1,
      siembra: "todas",
      polinizadores: "mas",
      polinizadoresVistos: ["abejas"],
      valoracion: 5,
      comentario: "Muy bien",
      cultivos: [{ cultivoNombre: "Tomate", cantidad: "mas", calidad: "igual" }],
    },
  ],
}));

const { GET } = await import("@/app/admin/encuestas/exportar/route");

describe("GET /admin/encuestas/exportar", () => {
  beforeEach(() => {
    sesion.usuario = null;
  });

  it("sin sesión o sin ser administrador responde 404", async () => {
    expect((await GET(new Request("http://localhost/admin/encuestas/exportar"))).status).toBe(404);
    sesion.usuario = { rol: "usuario" };
    expect((await GET(new Request("http://localhost/admin/encuestas/exportar"))).status).toBe(404);
  });

  it("a un administrador le descarga el CSV, sin guardarlo en caché", async () => {
    sesion.usuario = { rol: "administrador" };
    const respuesta = await GET(new Request("http://localhost/admin/encuestas/exportar?anio=2027"));
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("content-type")).toContain("text/csv");
    expect(respuesta.headers.get("content-disposition")).toContain("encuestas.csv");
    expect(respuesta.headers.get("cache-control")).toBe("no-store");
    const texto = await respuesta.text();
    expect(texto.split(/\r?\n/)[0]).toMatch(/^id,anio,departamento/);
    expect(texto).toContain("Tomate");
  });
});
