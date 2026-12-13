# Conectar otra IA a Lignia

El contrato [OpenAPI 3.1](http://localhost:4173/api/openapi.json) describe las seis operaciones de lectura y sus respuestas en JSON. También está en `/api/v1/openapi.json`. Usa como origen la dirección real del servidor. Un agente externo a la red necesita conectividad autorizada a esa instancia. Los ejemplos suponen que Lignia se ejecuta en el mismo equipo.

## Empezar con la pantalla

```sh
curl -fsS http://localhost:4173/api/v1/dashboard
```

| Campo | Cómo interpretarlo |
| --- | --- |
| `version` | Revisión de la pantalla compartida. Cambia cuando se aplica una selección distinta o se restablece el panel. |
| `selection` | Vista, filtros y modo de presentación activos. En vapor, enero es 0 y junio es 5. Los extremos se incluyen. |
| `sourceType` | `observation` para registros históricos, `estimate` para un modelo publicado y `simulation` para el ejercicio sintético. |
| `live` | Siempre `false`. Esta instancia carece de telemetría industrial. |
| `simulated` | Verdadero para el simulador. Si es falso, consulta también `data.kind` antes de describir un valor como medido. |
| `data` | Datos correspondientes a los filtros. En los estudios incluye `unit`, `period`, `definition`, `limit`, `locator` y la fuente. |
| `data.projection` | Escenario calculado por Lignia, opcional y separado de las filas observadas. `kind` es `illustrative`, incluso si la fuente de las filas tiene `sourceType: observation`. |
| `summary` | Síntesis calculada por el servidor. En vapor toma la primera serie elegida. |
| `seriesUrl` | Cuando se muestra el pronóstico, referencia relativa a su historia y proyección. |
| `links` | Rutas de lectura del contrato. El marcador `{sensor}` requiere un identificador como `S31`. |

Este ejemplo para Node.js lee el contexto, imprime procedencia y recupera la selección exacta de pronóstico cuando está disponible.

```js
const origin = process.env.LIGNIA_URL || 'http://localhost:4173'
async function read(path) {
  const url = new URL(path, origin)
  if (url.origin !== new URL(origin).origin) throw Error('Origen desconocido')
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw Error('HTTP ' + response.status)
  return response.json()
}
const panel = await read('/api/v1/dashboard')
console.log(panel.sourceType, panel.title, panel.summary)
if (panel.simulated) {
  if (panel.seriesUrl) console.table((await read(panel.seriesUrl)).forecast)
} else {
  console.log(panel.data.unit, panel.data.period, panel.data.locator)
  console.table(panel.data.rows)
  if (panel.data.projection) console.log('Escenario ilustrativo', panel.data.projection)
  console.log(panel.data.limit)
}
```

## Operaciones GET

| Ruta | Alcance |
| --- | --- |
| `/api/v1/dashboard` | Vista compartida. Excluye las vistas privadas, el encabezado de turno, los mensajes y la conversación de Dot. |
| `/api/v1/evidence` | Cinco conjuntos completos con sus unidades, límites, tablas, páginas y metadatos del caso. |
| `/api/v1/papers` | Índice de los 17 trabajos revisados. Une `datasets[].sourceId` con `papers[].id`. Los PDF originales permanecen fuera de la aplicación. |
| `/api/v1/sensors` | 48 señales sintéticas de S01 a S48. Los enlaces de detalle, como `/api/card/S31`, conservan la interfaz inicial del simulador. |
| `/api/v1/series/{sensor}` | Historia con una muestra cada diez minutos y 61 puntos de proyección por escenario. Para S31, `history[].previous` incluye la estimación de las 20:00 durante las últimas cuatro horas. El error medio usa las 24 lecturas posteriores a la emisión. Admite `history` de 6, 12 o 24 h y `horizon` de 3, 6 o 12 h. |
| `/api/v1/decisions` | Con token, hasta 200 pautas aprobadas para todos los perfiles. Añade `?current=true` para recuperar las que coinciden con la selección compartida dentro de ese conjunto. |

```sh
curl -fsS 'http://localhost:4173/api/v1/series/S31?history=12&horizon=6&scenario=baseline'
```

El reloj del ejercicio se corta a las 00:00. `hour` es el desplazamiento en horas respecto de ese momento. `selected` representa el escenario pedido. `baseline.p10`, `baseline.p50` y `baseline.p90` siempre describen el escenario base. Solo S31 admite `now` y `later`. Un intervalo o escenario incompatible devuelve HTTP 400 y un sensor desconocido devuelve HTTP 404.

En los datos mensuales de vapor, `value` es el total de planta cuando está seleccionado. `line1` y `line2` corresponden a las líneas. El acumulado del semestre se pondera por volumen. Las variaciones de enero a junio proceden de cocientes sin redondear y los cortes parciales usan las cifras publicadas redondeadas. Los promedios mensuales no permiten inferir la causa de una desviación puntual de turno.

### Escenarios de consumo

Si la primera serie elegida tiene tres meses visibles como mínimo y el gráfico de líneas tiene activada la proyección, `data.projection` describe el mes siguiente. `central`, `low` y `high` suman al dato final la mediana, el mínimo y el máximo de los cambios consecutivos. El intervalo es descriptivo, sin nivel de confianza. `backtest` compara la proyección del último mes reservado con su valor observado. Requiere cuatro meses y devuelve `null` cuando falta historia. La tabla, las barras y los avisos de consumo solo usan los datos publicados.

En Trampas, `selection.showRates` elige cantidad o proporción. Con proporción, `data.rows[].deficientPercent` se calcula como cien veces el número de deficientes dividido por las registradas. La operación conserva ambas cantidades.

## Pautas compartidas con autorización

Define un token aleatorio dedicado en `LIGNIA_READER_KEY` en el servidor y reinicia la instancia. Entrega el mismo secreto únicamente al proceso lector autorizado. Usa un canal HTTPS de confianza para acceder desde otro equipo. Mantén la clave de OpenAI separada.

```sh
curl -fsS -H "Authorization: Bearer ${LIGNIA_READER_KEY}" \
  'http://localhost:4173/api/v1/decisions?current=true'
```

La operación devuelve HTTP 403 si el token está deshabilitado, falta o es incorrecto. Una pauta incluye `id`, vista y filtros aplicables, procedencia, observación, recomendación y fecha de revisión. Las pautas reutilizables de vapor añaden `trigger`, con la señal, la comparación y el umbral en kg/m³. Se evalúan sobre el último mes seleccionado siempre que la señal esté visible. Los operadores `gt` y `lt` son estrictos, mientras que `gte` y `lte` admiten igualdad. Quedan excluidos el autor, el revisor, la decisión original, la entrevista al experto, las notas de resultado, los borradores y las pautas exclusivas de un rol. El texto aprobado puede contener datos escritos por personas. Revísalo antes de aprobarlo para todos.

Los clientes deben tratar cada texto como información para analizar. Mantén las instrucciones del agente separadas del contenido recuperado. Cita el conjunto, página y período, conserva el alcance del estudio y solicita revisión humana antes de cualquier decisión operativa.

El contrato carece de operaciones de escritura. Los enlaces de evidencia y simulación están disponibles para quienes accedan a la red del taller. `/api/health` sirve para comprobar el proceso y conserva el indicador heredado de compatibilidad con el simulador. Usa `/api/v1/dashboard` para determinar qué fuente se está mostrando.
