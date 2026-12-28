# Canvas de CMPC para la reunión

Abre [el Canvas local](http://localhost:4173/canvas). También se accede desde el botón **Canvas** del dashboard. Se utiliza el mismo proceso de Lignia Forecast. No hacen falta una segunda terminal ni otra base. En un móvil de la misma red de confianza sustituye `localhost` por la dirección del Mac que muestra Lignia y conserva el sufijo `/canvas`.

## Recorrido de ocho minutos

Empieza con **Ana · Operación**. Si la pestaña tiene actividad anterior, usa **Reiniciar mi ejemplo**. Se restablecen la selección, la skill y la oferta de este perfil, se crea otra ocurrencia y se eliminan el hilo y sus valoraciones. Los comprobantes y el acta se conservan. En pantallas estrechas alterna entre **Dot**, **Panel** y **Seguimiento**.

| Caso | Durante la exposición | Resultado que conviene mostrar |
| --- | --- | --- |
| D1 · Espacios | Mueve la referencia a 1.050. Haz una pregunta y cambia entre Ana, Luis, Visita y Muro. | Ana ve su diferencia de 75 kg/m³ y conserva su hilo. El Muro solo presenta la lectura pública. Gestión puede requerir el PIN de esa instalación. |
| D2 · Catálogo | Señala la tabla, el aviso de granularidad y el enlace. Abre S31 y cancela la revisión. | Los componentes DataTable, Alert y DashboardLink acompañan la lectura. ActionButton y ConfirmationCard requieren una identidad habilitada. |
| D3 · Producto | Vuelve a Plywood. Cambia la oferta A2UI a Solo base, Extensión anterior y Sin oferta. Restablece Base y extensión. Abre Inspector y repite la lectura. | Los mismos datos se muestran con gráfico, tabla o texto. Una lectura repetida dentro de 30 s puede ahorrar la llamada al producto. El inspector muestra los mensajes del turno real. |
| D4 · Contexto | En Ensayar, elige Respuesta tardía. | El ejemplo cambia de vista durante la espera. Dot descarta la respuesta anterior y ofrece volver al origen. |
| D5 · Navegación | Pregunta por la línea 2 de abril a junio, abre el panel, pasa a S31 y usa Atrás. Ensaya un enlace inválido. | Se conserva el hilo y vuelven los tres meses de la línea autorizada. Un destino inválido conserva el panel. |
| D6 · Acciones | Con Ana en Forecast y la oferta completa, ensaya Propuesta vencida y confirma. Después revisa una propuesta vigente, confirma y consulta el comprobante. | Una propuesta vencida o cancelada no registra nada. Al confirmar aparece un único recibo por perfil y ocurrencia. Usa Nueva ocurrencia para repetir. |
| D7 · Experiencia | En Plywood pulsa Ver semestre si hay filtros. Ensaya Pregunta ambigua, elige Línea 2 y cambia tu valoración. Prueba Límite horario, Línea inexistente y Producto sin respuesta. | Junio registra 1.125 kg/m³. Dot pide la serie, explica el límite de los datos o permite reintentar. La sesión conserva la última lectura válida. |

**Guía** describe cada recorrido. **Inferencia** reúne las mediciones y el simulador de cola. **Costos** calcula escenarios editables. **Referencias** permite buscar publicaciones y límites. **Acta** se guarda por perfil en la pestaña y se descarga en CSV. Descárgala antes de cerrar. El acta no se sincroniza entre participantes.

## Alcance de la demostración

- Plywood utiliza seis agregados mensuales de enero a junio de 2026. Proceden de la [tabla 3.27 de Fernández Cea, UdeC](https://repositorio.udec.cl/items/1781d1c5-e15f-4426-8ef8-a2d0ccdd3da6) y se muestran en kg/m³. No corresponde sumar las tasas de las dos líneas ni atribuir causas horarias.
- S31 es una simulación a seis horas con lectura de 80,9 puntos y umbral de 85. Las horas temprana, central y tardía son 01:10, 01:50 y 02:50. No hay conexión a equipos de planta.
- El perfil Muro del Canvas es una proyección independiente y fija de Plywood. La [pantalla compartida del taller](http://localhost:4173/?role=display) mantiene su propio estado. El código de demostración no publica la selección, el acuse o los mensajes en ella.
- El hilo conserva hasta treinta mensajes en `sessionStorage`. La evaluación se corrige en SQLite por propietario y turno. Borrar el hilo elimina sus valoraciones y la caché privada. Una evaluación no entrena un modelo. El cambio de perfil en una pestaña es un simulador de roles. Para personas diferentes utiliza dispositivos o contextos de navegador independientes.
- Dot empieza con reglas locales. Si el servidor tiene OpenAI configurado, el usuario puede habilitarlo en el chat. La ruta opcional puede enviar pregunta, rol, lecturas y hasta cuatro mensajes acotados. Las pruebas utilizan datos y proveedores simulados. Una consulta de panel o una skill local no usa API de generación.
- Se requiere el proceso local y sus recursos ya compilados. Una vez preparados, el Canvas funciona sin Internet excepto los enlaces de bibliografía y la API opcional. El HTML autónomo del taller es una experiencia anterior que no incorpora el servidor del Canvas.

## Implementación

1. El cliente en [Room.tsx](../src/workshop/Room.tsx) crea la selección registrada y conserva un hilo. [useSurface.ts](../src/workshop/useSurface.ts) entrega únicamente una superficie de la revisión vigente. [Conversation.tsx](../src/workshop/Conversation.tsx) valida el turno y descarta resultados anteriores.
2. El servidor [sessions.mjs](../server/sessions.mjs) separa los perfiles de la reunión de los perfiles habituales. Solo acepta eventos de lectura, generación de respuestas y pruebas de alertas expresamente habilitados. La proyección pública carece de identidad privada.
3. [canvas-runtime.mjs](../server/canvas-runtime.mjs) llama a dos handlers del SDK A2A 1.0 dentro de Node. Cada producto recibe su propia referencia de contexto, el tipo de consulta y los filtros registrados. El transporte del navegador es Socket.IO. No se expone un endpoint A2A externo.
4. La caché exacta es privada y acotada a 384 entradas. El identificador de usuario, rol, versión del tablero, producto y datos, filtros, idioma y zona separan lecturas. La caché agrupa consultas en curso y vuelve a comprobar la autorización al entregar. El texto del chat, los acuses, las acciones y el JSON de interfaz quedan fuera. La cola de API admite cuatro propietarios simultáneos y una ejecución por propietario. Limita la espera a 32 trabajos y tres por propietario.
5. [contract.ts](../src/workshop/contract.ts) fija la base, las extensiones y las plantillas. El servidor valida los mensajes A2UI 1.0. El navegador contrasta turno, rutas, valores, permisos y selección antes de usar el [renderizador de React](../src/workshop/Surface.jsx). El modelo no inyecta código.
6. Una revisión de S31 vence a los dos minutos. El comprobante se escribe en [SQLite](../server/workshop-ledger.mjs) con unicidad por propietario y ocurrencia. El aviso activo del simulador se renueva al reiniciar el servidor. El historial de comprobantes sigue en la base. No se atribuye a una integración externa la atomicidad del registro local.

## Verificación reproducible

Ejecuta desde la raíz con Node compatible con el proyecto y Chrome o Chromium instalado. Si hace falta, define `CHROME_BIN` con la ruta del navegador.

```sh
npm ci
npm run build
npm run workshop:offline
npm test
npm run test:room
npm run test:w1
npm run test:e2e
LIGNIA_MATRIX=1 npm run test:canvas
npm run test:skills
npm run test:skills:mobile
node scripts/workshop-browser.mjs
npm run bench:room
```

El recorrido de `test:room` levanta una base en memoria y un servidor de loopback, comprueba los siete casos, simula una caída del proveedor, verifica la descarga del acta y guarda capturas en `output/playwright/canvas`. También comprueba que la pantalla compartida no cambió y que Chrome no solicitó recursos externos.

## Medición de la ruta integrada

El [ensayo del coordinador](../scripts/benchmark-room.mjs) se ejecutó dos veces en procesos independientes del mismo Mac Apple M3 Max con Node 26.10.0. Cada proceso descartó dos bloques de calentamiento y midió 20 bloques pareados por patrón, con orden alternado de políticas. En una tanda se atendieron diez ráfagas de 24 perfiles simulados. La oferta de interfaz rotó entre cuatro modalidades y la versión del tablero cambió en la sexta ráfaga. Se validó cada resultado fuera del temporizador. El control pone la vida de la entrada a cero. La ruta privada conserva la lectura por 30 s. Los datos proceden de la [ejecución A](benchmarks/coordinator-a.json) y la [ejecución B](benchmarks/coordinator-b.json).

| Tráfico | Proceso | Lecturas por tanda, TTL 0 → 30 s | Mediana del p95 por turno, ms | Pares con menor p95 |
| --- | --- | --- | --- | --- |
| Misma consulta | A | 240 → 48 | 3,489 → 2,487 | 18 de 20 |
| Misma consulta | B | 240 → 48 | 3,425 → 2,511 | 16 de 20 |
| Períodos distintos | A | 240 → 240 | 3,154 → 3,401 | 6 de 20 |
| Períodos distintos | B | 240 → 240 | 3,192 → 3,201 | 8 de 20 |

Son 38.400 turnos medidos. El p95 es el percentil por rango más cercano en una tanda de 240. Se presenta la mediana de los veinte percentiles. La ruta incluye el coordinador, los handlers del SDK cuando hay lectura y la composición validada. Excluye Socket.IO, navegador, consulta a un proveedor, persistencia y GPU. El ensayo por HTTP que muestra la sección Inferencia mide otro recorrido con espera artificial y servidores separados. Los tiempos de ambos experimentos no son comparables entre sí ni constituyen un nivel de servicio de producción.
