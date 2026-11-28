Actúa como un ingeniero senior de QA/automatización en JavaScript, experto en Jest, pruebas unitarias deterministas y pruebas de integración seguras contra APIs REST.

## Contexto del proyecto

Tengo un framework de pruebas de la API de Trello en JavaScript (Node, Jest, pnpm, Axios). Estructura relevante:

- src/api/trelloClient (get/post/put/delete) → es el request manager HTTP/API
- src/hooks (createTestBoard, createTestList, createTestCard, cleanupBoards, etc.)
- src/utils/logger y src/utils/testDataFactory (p. ej. buildCardPayload)
- tests/ (unitarios, offline) y tests/integration/ (reales contra Trello, se ejecutan con `pnpm test:integration`)
- Variables en .env: TRELLO_BASE_URL, TRELLO_API_KEY, TRELLO_TOKEN, TRELLO_WORKSPACE_ID
- Reglas del repo: `make check` debe pasar, máximo 250 líneas por archivo de test y 200 por archivo fuente, textos y nombres en inglés, tests nombrados "Should ... when ...", las aserciones se quedan en los tests (no en hooks ni en el cliente).

## Tareas

### 1. Revisar y refactorizar los tests unitarios existentes

Te pegaré abajo el código actual de los tests y de los módulos. Para cada archivo:

- Identifica tests frágiles, duplicados, dependientes de red, de orden o de tiempo real.
- Propón refactors (helpers, `beforeEach`/`afterEach`, `jest.resetAllMocks`, factories) sin cambiar el comportamiento público.

### 2. Agregar tests unitarios enfocados (offline y deterministas)

Para el request manager (trelloClient) y las utilidades, cubre:

- Éxito: respuestas 200/201, parseo del body, construcción de URL, query params y autenticación (key/token) sin exponer valores reales.
- Error: 400, 401, 403, 404, 429, 500, errores de red, timeout y respuestas malformadas; verifica que los errores se propaguen/normalicen de forma consistente.
- Límites: parámetros vacíos/undefined/null, strings muy largos, caracteres especiales/Unicode, IDs inválidos, payloads vacíos, reintentos (si existen) en su límite exacto.
- Utilidades: testDataFactory, logger (verificar que NO imprima secretos), generación de nombres/IDs únicos por corrida.
  Reglas: mockear Axios/trelloClient (nunca llamadas reales), sin `Date.now()` ni `Math.random()` sin control (usa fake timers o inyección), sin dependencia de .env real, sin secretos ni datos reales de workspace.

### 3. Aislamiento por propiedad en tests de integración

Diseña/ajusta el ciclo de vida para que:

- Cada ejecución genere un `runId` único y todo recurso creado (boards, listas, tarjetas) lleve ese identificador (nombre con prefijo/sufijo del runId) y sus IDs se registren en un registro (contexto) de la corrida.
- Los tests solo puedan crear, leer, actualizar y borrar recursos presentes en ese registro. NUNCA listar y borrar boards por patrón de nombre ni borrar boards preexistentes.
- Antes de borrar, el cleanup verifique propiedad (ID en el registro Y marca del runId) y omita todo lo demás.
- La limpieza se ejecute en `afterEach`/`afterAll` y también si el test falla por aserción o por error de API (try/finally), y que continúe con los demás recursos si uno falla.
- Si un borrado falla, se reporte explícitamente (error claro con los IDs que no se pudieron borrar) y la suite NO termine con resultado "exitoso". Prohibido tragarse errores o usar `catch` silencioso.
- Al final se verifique el estado del workspace de forma segura: comprobar que ninguno de los IDs registrados siga existiendo (consultando por ID) y, en un workspace que empezó vacío, que el conteo de boards sea 0; en uno con boards preexistentes, que esos boards sigan intactos (compara un snapshot de IDs tomado antes de la corrida solo para verificar, nunca para borrar).

### 4. Tests unitarios del cleanup/ownership

Escribe tests offline (con mocks) que demuestren:

- Solo se borran recursos del registro de la corrida.
- Un board preexistente jamás recibe DELETE.
- Si falla un DELETE, se intentan los restantes y el resultado final reporta el fallo.
- Si el test falla antes de crear todo, el cleanup solo borra lo creado.
- El contexto se resetea entre casos.

### 5. Documentación para el informe

Genera un documento docs/GENAI_ACTIVITY4.md con estas secciones:

1. Herramienta y modelo usados (nombre y versión) y fecha.
2. Prompt(s) exactos usados (copiados textualmente, sin secretos).
3. Procedimiento reproducible paso a paso.
4. Revisión humana: qué se revisó, qué se rechazó o corrigió y por qué.
5. Validación: comandos ejecutados (`make check`, `pnpm test`, `pnpm test:integration`), resultados y cobertura.
6. Ediciones manuales hechas sobre la salida de la IA.
7. Limitaciones y riesgos conocidos.
   No incluyas tokens, API keys, IDs reales de workspace ni datos reales.

## Criterios de aceptación (verifícalos al final)

- Los unitarios cubren éxito, error y límites, y son 100% offline y deterministas.
- Prompts y procedimiento documentados, con revisión y validación humana.
- Workspace sin boards → tras la corrida queda vacío, cero residuos.
- Workspace con boards previos → quedan intactos; solo se limpia lo de esta corrida.
- Fallos de limpieza se reportan explícitamente y nunca producen un resultado de éxito.
- Todos los tests pasan con cero errores con los comandos soportados.

## Formato de respuesta

1. Primero, un resumen breve de los problemas que encuentres en el código actual.
2. Luego, los archivos completos (nuevos o modificados) en bloques de código separados, con su ruta.
3. Al final, una checklist que mapee cada criterio de aceptación al test o archivo que lo cubre.
   Si te falta información (por ejemplo, el código de un archivo), pídela antes de inventar.

## Código actual

[PEGA AQUÍ: trelloClient, hooks, utils, tests unitarios existentes y tests de integración]
