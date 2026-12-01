# Actividad 4: uso y revisión de IA generativa

Este informe conserva lo que puede verificarse en el repositorio y en la
revisión de `laboratory5`. No atribuye cambios ni pruebas a personas o
ejecuciones cuando no hay evidencia disponible.

## 1. Herramienta, modelo y fecha

- Herramienta: asistente de IA integrado en VS Code mediante Copilot SDK.
- Modelo y versión exacta: no expuestos en los metadatos disponibles para esta
  revisión; no se infieren ni se inventan.
- Fecha de revisión: 2026-12-01.

## 2. Prompts exactos

El archivo de actividad recibido contenía un marcador de pegado en lugar del
código fuente y no incluía un historial de prompts. Por integridad, no es
posible transcribir prompts exactos usados anteriormente ni afirmar que un
texto reconstruido sea literal. En futuras ejecuciones, se debe conservar el
prompt exacto, revisarlo para retirar secretos y registrarlo aquí antes de
aplicar cambios.

## 3. Procedimiento reproducible

1. Verificar que la rama objetivo y el estado del worktree son los esperados.
2. Leer las convenciones de código, pruebas, commits y ejecución de reportes.
3. Ejecutar `make check` para formato, ESLint, estructura, límites de líneas y
   cobertura unitaria.
4. Ejecutar `pnpm test:allure` y comprobar el número de suites, pruebas y
   suites etiquetadas.
5. Ejecutar `pnpm report:build` y revisar la ingesta, las etiquetas y el
   resultado generado en `public/`.
6. Comparar fallos históricos de integración con el código actual; no
   reinterpretar un fallo de limpieza como éxito.
7. Ejecutar `pnpm test:integration` solo en un entorno autorizado y con un
   workspace de pruebas configurado. No se debe ejecutar desde el pipeline
   normal ni contra workspaces personales o de producción.
8. Retirar los directorios generados antes de preparar el commit.

## 4. Revisión y decisiones

En esta revisión se comprobaron las convenciones, los comandos de calidad, las
etiquetas de suites, el mapeo de Allure, los resultados de integración
archivados, la configuración de Pages y la colección Postman.

Se corrigió el mapeo de Allure para leer las etiquetas desde `titlePath` y
`fullName` cuando la versión de `allure-jest` entrega un `parentSuite` sin el
prefijo. Se corrigieron la expectativa de nombre de BRD-02, la suite sin
etiquetas de logger y las suites de datos de integración, además de una URL
Postman que usaba un ID fijo en lugar de su variable `invalidCardId`. También
se conservaron los mensajes de error de limpieza de etiquetas, se retiró una
regla de Pages que publicaba desde una rama de feature y se documentaron los
comandos locales de Allure en el README.

No se aceptó marcar como exitosos los resultados históricos que muestran
fallos. La segunda captura también contiene el fallo de BRD-02 y errores de
limpieza. El error de BRD-02 tiene una causa reproducible en la expectativa de
nombre y queda corregido en el código; los detalles originales de los errores
de limpieza no bastan para determinar si fueron transitorios o persistentes.
Por ello, se requiere una nueva captura live autorizada para confirmar la
limpieza en Trello.

## 5. Validación

Resultados de la revisión local:

- `make check`: aprobado; incluye formato, lint, límites de líneas y
  `test:coverage`. La cobertura final fue 95.60% de statements, 86.10% de
  branches, 96.01% de funciones y 95.56% de líneas.
- `pnpm test`: 40 suites y 290 pruebas aprobadas.
- `pnpm test:allure`: 40 suites y 290 pruebas aprobadas.
- `pnpm report:build`: generó el reporte con 318 resultados de integración
  ingeridos. Se etiquetaron 410 de 608 resultados; 198 resultados de dataset
  de las capturas históricas siguen sin etiquetas. El mapeador y las suites
  fuente quedaron corregidos, pero esos resultados históricos requieren una
  nueva captura para reflejar las etiquetas.
- `pnpm test:integration`: no ejecutado en esta revisión; requiere un entorno
  autorizado y una nueva captura para validar los fallos históricos de
  limpieza.

## 6. Ediciones y trazabilidad

El repositorio no conserva una comparación entre una salida de IA y las
ediciones manuales realizadas por sus autores; por ello, no se atribuyen
ediciones manuales históricas. Los cambios de esta revisión se describen en la
sección 4 y quedan trazados por Git. Cualquier revisión humana adicional debe
registrarse por separado y con su evidencia.

## 7. Limitaciones y riesgos conocidos

- No se dispone de la versión exacta del modelo ni del historial literal de
  prompts.
- Las pruebas unitarias no demuestran que un workspace live quede vacío ni que
  sus recursos preexistentes permanezcan intactos; esa garantía necesita la
  ejecución de integración autorizada.
- Los resultados live archivados contienen fallos de limpieza y son evidencia
  histórica, no una certificación de que la limpieza actual sea exitosa.
- El chequeo estructural de suites no valida la taxonomía de etiquetas; se
  deben revisar los nombres y los resultados de Allure en cada cambio.
- No se deben incluir credenciales, identificadores reales de workspace ni
  respuestas live sensibles en este documento o en reportes publicados.
