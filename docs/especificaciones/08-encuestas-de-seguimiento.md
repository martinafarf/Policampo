# Especificación 08: Encuestas de seguimiento

| | |
| --- | --- |
| **Estado** | Borrador para revisión |
| **Fecha** | 2026-11-30 |
| **Responsable** | Integrante 3 (redacción); Integrantes 2 y 4, analistas de dominio (preguntas y uso de los resultados) |
| **Depende de** | [01](01-usuarios-y-autenticacion.md) (cuentas, privacidad, emails), [02](02-establecimientos-y-sectores.md) (fincas y cultivos), [05](05-propuesta-de-rediseno.md) (propuesta elegida), [06](06-calendario-agroecologico.md) (temporadas y tareas hechas) |
| **Reglas que aplica** | RN-07, RN-13, RS-01, RS-02, RS-05, RS-06, RS-07, RS-09, RS-17, RD-08 |

> **Este borrador no salió de una ronda de preguntas.** Las decisiones de la sección 2 son una **propuesta** armada a
> partir del documento del proyecto (semanas 2 y 3) y del glosario. El grupo tiene que revisarlas antes de aprobar
> la especificación. Las dudas abiertas están en la sección 12.

---

## 1. Objetivo y alcance

Cerrar el ciclo del rediseño: al terminar una temporada, el productor cuenta en **3 o 4 preguntas visuales** qué hizo,
qué vio y cómo le fue. Con esas respuestas, los especialistas evalúan el impacto de las franjas florales en el campo y
deciden si hay que ajustar el catálogo o las reglas.

Lo pide el documento del proyecto:
- objetivo específico: "relevar mediante cuestionarios de seguimiento la valoración de productores e ingenieros
  agrónomos sobre la aplicabilidad y evolución del rediseño implementado";
- caso de uso 8, **Generar encuesta** (actor principal: el tiempo), y su caso de prueba 03;
- propuesta de valor: "formulario/encuesta final de cosecha rápida (3 o 4 preguntas visuales)".

**Incluye:**
- la encuesta de **cierre de temporada**, una por finca y por calendario;
- el aviso en la app cuando hay una encuesta pendiente, y la mención en el resumen semanal (módulo 06);
- responder, omitir y ver las respuestas propias;
- la pantalla de **resultados para administradores**, agregados y sin datos personales;
- la descarga de los resultados en CSV, anonimizados.

**No incluye:**
- **recalibrar las reglas automáticamente**: el motor sigue siendo determinista (RN-07) y los cambios al catálogo los
  valida un especialista (RN-13);
- encuestas en mitad de la temporada (ver la sección 12);
- fotos, ubicación GPS o registro de avistamientos sueltos;
- notificaciones push;
- editar las preguntas desde el backoffice (las preguntas son fijas y versionadas en el código).

## 2. Decisiones

Propuesta para revisar en grupo.

| Tema | Propuesta | Motivo |
| --- | --- | --- |
| Cuándo | **Una encuesta al cerrar cada temporada** del calendario (módulo 06): cuando a la temporada le queda **menos de un mes**, o al cerrarla. Una por finca y por calendario | Es el "cierre de ciclo" del documento. La temporada ya existe y marca el momento de la cosecha. |
| Quién | El **dueño de la finca**, que tenga un calendario con al menos **una tarea marcada como hecha** | Si no hizo nada del rediseño, la encuesta no aporta datos del impacto. |
| Cantidad de preguntas | **4 bloques**, respondibles en menos de 2 minutos desde el celular | "Baja carga cognitiva" y "3 o 4 preguntas visuales" del documento. |
| Formato | **Opciones con ícono** (peor / igual / mejor, sí / en parte / no) y **un solo campo de texto opcional** de hasta 300 caracteres | Fácil en el campo. Los datos quedan comparables entre fincas. |
| Aviso | **En la app** (Herramientas y ficha de la finca) y una línea en el **resumen semanal** si el usuario lo tiene activo. **Sin emails nuevos** | No pide un consentimiento nuevo para emails. |
| Obligatoria | **No.** Se puede **omitir**; no vuelve a aparecer para esa temporada | Es una colaboración voluntaria. |
| Vencimiento | Queda disponible **60 días** después del fin de la temporada. Después pasa a "vencida" | Pasado ese tiempo, el recuerdo de la temporada ya no es confiable. |
| Editar | Se puede **corregir durante 7 días** después de responderla | Errores de tipeo sin abrir la puerta a reescribir la historia. |
| Resultados | Los ven **solo los administradores**, **agregados**, en `/admin/encuestas`, y los descargan en CSV **sin datos personales** | Ley 25.326 y RS-05: los especialistas necesitan tendencias, no personas. |
| Borrado | Las respuestas se **borran con la finca o la cuenta** (cascada) | Mismo criterio que el resto de los datos de la finca. Guardarlas anonimizadas para la "ciencia ciudadana" queda como pendiente (sección 12). |

## 3. Actores y permisos

| Actor | Puede |
| --- | --- |
| **Usuario** | Responder, omitir y ver las encuestas de **sus** fincas. Lo ajeno responde 404 (RS-02). |
| **Administrador** | Lo mismo con sus fincas. Además, ver los **resultados agregados** y descargar el CSV anonimizado. **No** ve las respuestas individuales con nombre, email ni finca. |
| **Tiempo** (caso de uso 8) | Habilitar la encuesta cuando la temporada entra en su último mes. No hace falta una tarea programada: se calcula al mostrar la pantalla (sección 6). |

## 4. Preguntas

Versión de preguntas **1**. Se guarda en cada respuesta (`version_preguntas`) para poder cambiarlas sin mezclar
resultados.

### 4.1 Lo que hiciste

Arriba se muestra un resumen calculado del calendario: "Marcaste 6 de 9 tareas como hechas". Debajo:

> **¿Sembraste las plantas de servicio de la propuesta?**
> 🌱 Sí, todas · 🌿 Algunas · ✖️ No

### 4.2 Lo que viste

> **Comparado con la temporada anterior, ¿viste más insectos polinizadores en la finca?**
> ⬆️ Más · ➡️ Igual · ⬇️ Menos · ❔ No sé

> **¿Cuáles viste?** (opcional, varias opciones)
> 🐝 Abejas · 🐝 Abejorros · 🦋 Mariposas · 🪰 Moscas de las flores (sírfidos) · 🐞 Vaquitas (mariquitas) · Otros

### 4.3 Cómo te fue

Una fila **por cada cultivo** de la finca (de los sectores de cultivo, módulo 02):

> **Tomate: ¿cómo fue la cosecha comparada con la anterior?**
> Cantidad: ⬆️ Más · ➡️ Igual · ⬇️ Menos · ❔ Todavía no cosecho
> Calidad: ⬆️ Mejor · ➡️ Igual · ⬇️ Peor · ❔ Todavía no cosecho

No se piden kilos ni precios: son datos sensibles para el productor y difíciles de comparar.

### 4.4 Tu opinión

> **¿Te sirvió PoliCampo para esta temporada?**
> 1 a 5 (😞 a 😄)

> **¿Algo que quieras contarnos?** (opcional, hasta 300 caracteres)

## 5. Flujos

### 5.1 Habilitar

Cuando una finca tiene un calendario con **menos de un mes** de temporada, o cerrado hace **menos de 60 días**, y al
menos una tarea hecha, y **no** tiene encuesta para ese calendario:
- se crea la encuesta en estado **pendiente** la primera vez que el usuario abre Herramientas o la ficha de la finca;
- es idempotente: nunca hay dos encuestas para el mismo calendario (índice único).

### 5.2 Avisar

- **Herramientas** (módulo 01): una tarjeta "Contanos cómo te fue en *Finca El Molle*" con los botones **Responder** y
  **Ahora no**. "Ahora no" la oculta hasta la próxima sesión.
- **Ficha de la finca:** el mismo aviso, arriba.
- **Resumen semanal** (módulo 06): si está activo, una línea al final con el enlace. No se manda ningún email solo
  por la encuesta.

### 5.3 Responder

1. El usuario abre `/fincas/[id]/encuesta`. Ve los 4 bloques en una sola pantalla, en orden.
2. Todas las preguntas con opciones son **obligatorias**, salvo "¿Cuáles viste?" y el comentario.
3. Al enviar: la encuesta pasa a **respondida**, se guarda la fecha y aparece "¡Gracias! Tus respuestas ayudan a
   mejorar las recomendaciones para la región."
4. Durante 7 días se puede **corregir**. Después queda de solo lectura.

### 5.4 Omitir

"No quiero responder" (con confirmación) la pasa a **omitida**. No vuelve a aparecer para ese calendario.

### 5.5 Ver mis respuestas

En el historial del calendario (`/fincas/[id]/calendario/historial`, módulo 06), cada temporada cerrada muestra su
encuesta: respondida (con las respuestas), omitida o vencida.

### 5.6 Resultados (administradores)

`/admin/encuestas` muestra, con filtro por **temporada (año)**, **departamento** y **cultivo**:
- cantidad de encuestas habilitadas, respondidas, omitidas y vencidas;
- reparto de cada respuesta en barras horizontales (por ejemplo, polinizadores: 12 Más, 5 Igual, 1 Menos);
- la cosecha por cultivo (cantidad y calidad);
- el promedio de la valoración 1 a 5;
- los **comentarios** sin nombre ni finca, en orden aleatorio.

**Grupos chicos:** si un filtro deja **menos de 5 respuestas**, se muestra "Muy pocas respuestas para mostrar" en
lugar de los números. Así no se puede identificar a un productor por su departamento y cultivo.

**Descargar CSV:** una fila por encuesta respondida, con un id aleatorio por fila (no el id de la base), el año, el
departamento, la ecorregión, los cultivos y las respuestas. **Sin** usuario, email, nombre de la finca, dirección ni
coordenadas.

## 6. Frontend

| Ruta | Pantalla |
| --- | --- |
| `/fincas/[id]/encuesta` | Responder, corregir o ver la encuesta de la temporada |
| `/admin/encuestas` | Resultados agregados y descarga del CSV |

- **Celular primero:**
  - las opciones son botones grandes (44 px como mínimo), no listas desplegables;
  - un bloque por pantalla de alto, sin scroll horizontal a 360 px.
- **Accesibilidad:** cada opción tiene texto además del ícono; las preguntas son `fieldset` con `legend`.
- **Estilos:** los de `DESIGN.md`.
- **Herramientas:** tarjeta del aviso (5.2). **Backoffice:** enlace "Encuestas" en el menú de administración.

## 7. Backend

| Qué | Dónde |
| --- | --- |
| Preguntas (versión, opciones y textos) y validación | `web/src/dominio/encuestas/preguntas.ts` (funciones puras) |
| Cuándo se habilita, vence o se puede corregir | `web/src/dominio/encuestas/estado.ts` (función pura que recibe el calendario y "hoy") |
| Agregados, umbral de 5 y CSV | `web/src/dominio/encuestas/resultados.ts` |
| Acciones: responder, corregir, omitir | `web/src/app/fincas/[id]/encuesta/acciones.ts` |
| Resultados y descarga | `web/src/app/admin/encuestas/` (con `requerirAdministrador`) |
| Esquema | `web/src/db/schema/encuestas.ts` |

**Reglas del servidor:**
- **Dueño:** se filtra por el usuario de la sesión. 404 para lo ajeno, también por id de encuesta.
- **Validación (RS-06):** cada respuesta tiene que ser una de las opciones de su versión de preguntas. Los cultivos
  respondidos tienen que ser los de la finca. Comentario de hasta 300 caracteres, mostrado como texto.
- **Estado:** solo se responde una encuesta pendiente; se corrige una respondida dentro de los 7 días; no se toca una
  omitida ni una vencida.
- **CSV:** escapa comas, comillas y saltos de línea, y antepone `'` a los valores que empiezan con `=`, `+`, `-` o `@`
  (inyección de fórmulas en planillas).

## 8. Base de datos

| Tabla | Campos principales | Restricciones |
| --- | --- | --- |
| `encuesta` | `id`, `establecimiento_id`, `calendario_id`, `estado` (`pendiente`, `respondida`, `omitida`, `vencida`), `version_preguntas`, `habilitada_en`, `respondida_en`, `tareas_hechas`, `tareas_totales`, `siembra` (`todas`, `algunas`, `no`), `polinizadores` (`mas`, `igual`, `menos`, `no_se`), `polinizadores_vistos` (text[]), `valoracion` (1 a 5), `comentario` | FK a la finca y al calendario **`ON DELETE CASCADE`**. **Índice único** por `calendario_id`. `CHECK (valoracion BETWEEN 1 AND 5)`. `CHECK` de que una encuesta respondida tenga `respondida_en`, `siembra`, `polinizadores` y `valoracion`. |
| `encuesta_cultivo` | `id`, `encuesta_id`, `cultivo_nombre`, `cantidad` (`mas`, `igual`, `menos`, `sin_cosecha`), `calidad` (ídem) | FK **`ON DELETE CASCADE`**. Único por (`encuesta_id`, `cultivo_nombre`). |

- Las tareas hechas se **copian** al responder (`tareas_hechas`, `tareas_totales`): el resumen se lee igual aunque el
  calendario cambie.
- Los cultivos se guardan por **nombre copiado**, como en el calendario.
- **Vencida** se calcula al leer; se guarda cuando se intenta responder una vencida.
- No hay variables de entorno nuevas.

## 9. Seguridad y privacidad

| Amenaza | Control | Regla |
| --- | --- | --- |
| Ver o responder encuestas ajenas | Filtrar por el dueño. 404 también por id de encuesta. | RS-02 |
| Respuestas inventadas o fuera de las opciones | Validación en el servidor contra la versión de preguntas. | RS-06 |
| Identificar a un productor en los resultados | Solo agregados, umbral de 5 respuestas, comentarios sin finca ni nombre, CSV sin datos personales ni coordenadas. | RS-05 |
| Inyección en los comentarios o en el CSV | Texto escapado al mostrar. Escape de CSV y prefijo contra fórmulas. | RS-07 |
| Que un usuario vea los resultados de todos | `/admin/encuestas` exige `requerirAdministrador` y responde 404 al resto. | RS-03 |
| Datos nuevos sin informar | **Actualizar la política de privacidad** (versión 3): qué se pregunta, para qué, quién lo ve, cuánto se guarda. Al cambiar la versión, todos vuelven a aceptarla (módulo 01). | Ley 25.326, RS-17 |
| Respuestas en documentos del repo | Los análisis que se suban al repo usan solo agregados o datos anonimizados. | RS-09, RDOC-03 |

## 10. Criterios de aceptación

Ejemplo de referencia: finca con calendario del 1/7/2026 al 30/6/2027, 9 tareas, 6 hechas, cultivos tomate y pimiento.

**Habilitación y estados**
- **CA-08-01** El 29/5/2027 (más de un mes antes del fin) no hay encuesta. El 1/6/2027 se habilita una, pendiente,
  con "6 de 9 tareas".
- **CA-08-02** Una finca sin tareas hechas no recibe encuesta.
- **CA-08-03** Abrir Herramientas dos veces no crea dos encuestas para el mismo calendario.
- **CA-08-04** El 30/8/2027 (61 días después del fin) la encuesta está vencida y no se puede responder, ni por la
  pantalla ni por una acción directa.

**Responder**
- **CA-08-05** Responder guarda todas las respuestas y una fila por cultivo (tomate y pimiento). Faltando una
  obligatoria, se rechaza con el mensaje junto a la pregunta.
- **CA-08-06** Se rechazan opciones que no existen, cultivos que no son de la finca y comentarios de más de 300
  caracteres.
- **CA-08-07** Se puede corregir a los 7 días de responder; a los 8, no.
- **CA-08-08** Omitir la pasa a omitida y el aviso ya no aparece.
- **CA-08-09** Las encuestas de fincas ajenas responden 404, también al responder por id.

**Resultados**
- **CA-08-10** `/admin/encuestas` responde 404 a un usuario común.
- **CA-08-11** Con 6 respuestas en un departamento se ven los números; filtrando un cultivo que deja 4, se ve "Muy
  pocas respuestas para mostrar".
- **CA-08-12** El CSV no contiene emails, usuarios, nombres de fincas, direcciones, coordenadas ni ids de la base, y
  un comentario `=HYPERLINK(...)` sale como texto.
- **CA-08-13** Borrar la cuenta o la finca borra sus encuestas.

**Pantallas**
- **CA-08-14** La encuesta se responde a 360 px sin scroll horizontal, con botones de 44 px como mínimo, y cada opción
  se entiende sin el ícono.

## 11. Plan de implementación

| Orden | Tarea | Archivos principales | Criterios |
| --- | --- | --- | --- |
| T1 | **Dominio:** preguntas versionadas, validación, estados y fechas, agregados con umbral y CSV | `web/src/dominio/encuestas/` | CA-08-01, 02, 04, 06, 07, 11, 12 |
| T2 | **Base y acciones:** esquema, migración, habilitar, responder, corregir, omitir (después de T1) | `web/src/db/schema/encuestas.ts`, `acciones.ts` | CA-08-03, 05, 08, 09, 13 |
| T3 | **Pantallas del usuario:** encuesta, aviso en Herramientas y en la finca, historial (después de T2) | `web/src/app/fincas/[id]/encuesta/` | CA-08-14 |
| T4 | **Resultados para administradores** y CSV (en paralelo con T3) | `web/src/app/admin/encuestas/` | CA-08-10 a 12 |
| T5 | **Privacidad y resumen semanal:** política versión 3 y la línea en el resumen | `web/src/lib/privacidad.ts`, `web/src/app/privacidad/` | — |
| T6 | **Revisión final:** permisos, celular, auditoría de seguridad | — | todos |

## 12. Pendientes

| Pendiente | Quién | Por qué importa |
| --- | --- | --- |
| **Aprobar o cambiar las decisiones de la sección 2**, en especial cuándo se pregunta y si es solo al cierre de temporada | Grupo | El borrador no salió de una ronda de preguntas. |
| **Revisar las preguntas con el especialista**: si sirven para evaluar el impacto, si faltan (por ejemplo, uso de agroquímicos) y si los nombres de los insectos son los que usa el productor | Analistas de dominio | Son las preguntas que definen qué se puede medir. |
| **Encuesta a mitad de temporada** (por ejemplo, un "¿ya floreció la franja?" corto) | Grupo | El caso de uso 8 habla de encuestas "periódicas". Se dejó afuera para mantenerlo simple. |
| **Guardar las respuestas anonimizadas** después de borrar la cuenta, para la "ciencia ciudadana" | Grupo y cátedra | Necesita un consentimiento aparte y explícito (Ley 25.326). |
| **Cómo se usan los resultados** para ajustar el catálogo: quién los mira, cada cuánto, qué cambios se proponen | Analistas de dominio | Sin ese circuito, las encuestas no recalibran nada. |
| **Texto de la política de privacidad versión 3** | Integrante 3 | Obliga a todos a volver a aceptar la política. |
| **Cuántas encuestas habrá en la entrega**: con temporadas de 12 meses, ninguna finca llega al cierre durante el cuatrimestre | Grupo | Para la demostración hará falta una finca de prueba con un calendario que termine pronto. |
