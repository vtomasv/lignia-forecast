# Taller CMPC · LignIA Forecast

El taller parte del tablero de LignIA y abre una vista de evidencia industrial con perfiles personales. En la aplicación, elegir **Taller CMPC**. El enlace pasa el modo de participación como sugerencia de presentación. Las operaciones personales del taller suceden en el navegador del participante y el tablero simulado conserva su circuito de sincronización.

## Abrir una demostración

- Con Node 22 o superior, instalar las dependencias bloqueadas con `npm ci` y ejecutar `npm run dev`. Abrir la dirección que imprime Vite y seleccionar **Taller CMPC**, o entrar en `/workshop/`.
- Para el servidor de LignIA, usar `npm run build` y `npm start`. El nuevo contenido vive en `dist/workshop/`.
- Para proyectar sin servidor, ejecutar `npm run workshop:offline` y abrir `dist/LignIA_Taller_CMPC.html` en un navegador moderno. Incluye datos, controles, Vega 5.25.0, Vega-Lite 5.8.0 y las licencias BSD. Los enlaces a documentos externos requieren conexión cuando se abren. Copiar el archivo conserva la demo inicial. Los datos que escriba el participante pertenecen al almacenamiento de su navegador y origen.
- Para ensayar las firmas, usar un navegador con WebCrypto en un contexto seguro, por ejemplo localhost en el equipo que presenta o HTTPS. Un teléfono conectado a una dirección HTTP de la red local puede consultar las fuentes y carecer de la función de firma. La pestaña muestra el estado de esa capacidad.

Para ensayar el recorrido automáticamente en Chrome, ejecutar `npm run workshop:browser`. El ensayo abre el enlace desde el dashboard y comprueba los seis gráficos, el aislamiento de perfiles, el laboratorio y la carga autónoma de JavaScript y CSS.

## Recorrido para tres horas

| Hora propuesta en Santiago | Trabajo del grupo | Evidencia de salida |
| --- | --- | --- |
| 14:30–15:50 | Recorrer la operación original, comparar bot y agente, cambiar el indicador por petición y probar dos preferencias dentro del mismo rol. | Dos vistas personales, un skill de lectura y fichero Vega-Lite con los datos. |
| 15:50–16:00 | Pausa | Mantener la vista del equipo para la proyección. |
| 16:00–17:30 | Comparar recuperación textual y de grafo, registrar una discrepancia, probar identidad delegada, evaluar una regla candidata y elegir un piloto. | Una ficha de incidente verificable, resultado de regresión y decisión humana de promoción o reversión. |

La presentación y el cuaderno del taller desarrollan el guion. El lunes 14 y el martes 15 de diciembre de 2026 son alternativas para la misma sesión.

1. **Explorar.** Cambiar de Marcela a Diego, ambos en Operación de turno. Guardar una preferencia duradera para una persona y otra solo en sesión. Activar la vista de equipo y volver. En las preferencias, crear un skill con nombre, indicador, marca y serie. Repetir el nombre actualiza su versión. Abrir «Especificación Vega-Lite» y descargar el JSON. Se puede abrir en un editor compatible.
2. **Investigar.** Preguntar «Investiga por qué cambió el consumo de vapor». El bot devuelve una ficha. El agente local compara los extremos y escoge qué línea y antecedente revisar. El catastro y la prueba antes/después pertenecen a momentos diferentes. Probar pausar, reanudar y volver a la vista anterior. Preguntar «¿Qué ahorro real logró la planta?» activa una exigencia de evidencia posterior.
3. **Conocimiento.** Preguntar por el secador AK2, el recambio y el catastro, y repetir por texto y por grafo. Verificar cada resultado en la tabla citada. Cambiar el proceso y observar qué fuentes siguen disponibles. Los metadatos de alcance y tipo de evidencia impiden atribuir al turno una cifra perteneciente a un escenario.
4. **Laboratorio.** Registrar esperado, observado, unidad, origen y juicio del experto en su contexto de planta, proceso y activo. El ejercicio guiado incorpora cuatro ejemplos sintéticos etiquetados. Destilarlos a una regla candidata, evaluarla contra siete casos reservados, revisarla con una segunda identidad docente, activarla y revertirla. El guardado es local al navegador. La pestaña de identidad prueba permiso, destinatario, caducidad y reuso de un mensaje firmado.

## Qué presenta cada conjunto de datos

| Indicador del catálogo | Lectura válida y fuente |
| --- | --- |
| Vapor por m³ de chapa | Seis agregados mensuales de enero a junio de 2026. L1, L2 y total. La tabla 3.27 de la tesis de Plywood sustenta la serie y la 3.28 el promedio ponderado. |
| Trampas de vapor | Conteo y denominador por sector en el catastro histórico. La tabla 3.14 sustenta 11 deficientes entre 128 registradas. |
| Estabilidad | Cambio de desviación estándar después de un recambio. Tablas M.1 y M.2 de Plywood. El ahorro energético exige otra medición. |
| Potencial térmico | Estimación del modelo para aislación y mantos de válvulas. El subtotal publicado en la tabla 3.29 equivale a 3.649,22 t/año bajo los supuestos del estudio. |
| Interfaz de pronóstico kappa | Ocho participantes. La tabla 4 de Zhang y colaboradores describe cómo valoraron el panel de sensores. No hay una serie de kappa de planta en este conjunto. |
| Coordinación forestal | Comparación de escenario de una empresa austríaca. La figura 12 y su explicación comparan cambios de medio en la cadena de información. |

Fuentes primarias: [Universidad de Concepción](https://repositorio.udec.cl/items/1781d1c5-e15f-4426-8ef8-a2d0ccdd3da6), [Zhang et al.](https://doi.org/10.1007/s10796-026-10697-4), [Atzl et al.](https://www.mdpi.com/2220-9964/8/1/41). Cada ficha conserva el período, la unidad, el localizador en el PDF y sus límites.

## Diseño del taller y el paso a producción

| Componente | Qué se puede probar aquí | Qué cambia para varias plantas |
| --- | --- | --- |
| Skills personales y compartidos | Un manifiesto personal limita la vista a datos de lectura del catálogo. El laboratorio gestiona el ciclo de una regla compartida por contexto. | Registro con propietario de proceso, contrato de entradas, versiones inmutables y ámbitos personal, equipo y planta. Resolver preferencias por ámbito. Materializar permisos e indicadores críticos en el servidor. Retirar y revertir por versión. |
| Harness y gráficos | Un intérprete local acotado asigna una petición a herramientas de lectura y escoge pasos a partir de resultados tabulares. Vega-Lite compila la especificación generada y Vega dibuja el resultado. | La interfaz puede recibir especificaciones declarativas validadas y capacidades autorizadas. Fijar presupuestos de tiempo/pasos y probar cada nueva herramienta contra un flujo fijo. |
| Conocimiento | Respuestas extractivas, diccionario, filtros, procedencia y expansión de relaciones del grafo. Los caminos se pueden inspeccionar. | Acordar con expertos un glosario y relaciones, sincronizar versiones documentales, filtrar por identidad y fecha, y evaluar la recuperación. El enfoque local es una reducción docente de RAG/GraphRAG. |
| Identidad entre agentes | WebCrypto firma y verifica mensajes entre actores de demostración. Comprueba alcance, destinatario, vigencia y repetición. | Un proveedor de identidad, credenciales de corta duración y claves fuera del cliente vinculan el flujo a personas y servicios. El backend decide la autorización y audita cada llamada. |
| RSI y destilación | Una regla simbólica se escoge entre plantillas usando correcciones estructuradas. Se comprueban regresiones, revisión independiente y reversión. | Validar con incidentes de varios regímenes y periodos reservados, revisar cobertura y exposición gradual. Una destilación maestro–estudiante requeriría pares de entrenamiento, política de datos y evaluación contra el maestro y la referencia humana. |

Las fichas y preferencias personales no conceden acceso ni modifican equipos. Las identidades, la política de ensayo y los resultados 2/7 y 7/7 son didácticos. Un piloto de planta requiere observación en terreno y cotejo con responsables. Para medir el beneficio, comparar el tablero habitual, el mejor flujo fijo y el agente en casos equivalentes, incluyendo el tiempo de verificación.

Lecturas para el equipo: [Google PAIR](https://pair.withgoogle.com/guidebook/), [Vega-Lite](https://vega.github.io/vega-lite/docs/), [Agent Skills](https://agentskills.io/specification), [GraphRAG](https://microsoft.github.io/graphrag/query/local_search/), [A2A](https://a2a-protocol.org/latest/topics/enterprise-ready/) y [restricción de audiencia en OAuth](https://www.rfc-editor.org/rfc/rfc8707.html). “Skills 2.0” es el nombre del bloque del taller. El manifiesto de vistas personales es un formato de esta demo.
