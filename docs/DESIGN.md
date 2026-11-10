# Lignia Forecast · Decisiones de diseño

La demo se basa en la lectura textual de las 129 páginas y en la revisión visual de todas las láminas del PDF **El poder de ver: Datos, percepción y pareidolia para CMPC en el 2050**, de referencia. Se usa el bloque 4 como referencia del estado final del dashboard. Las cifras anteriores del bloque 3 corresponden a otra iteración de la propuesta.

## Datos narrativos de referencia

| Elemento | Estado final de referencia |
| --- | --- |
| Sensor protagonista | S31, línea 2, planta simulada |
| Historia | Últimas 12 h; promedio cada 10 min |
| Horizonte | Próximas 6 h |
| Valor actual | 80,9 |
| Límite operacional ilustrativo | 85 |
| Margen actual | 4,1 puntos |
| Cruce central | 01:50 |
| Rango probable de cruce | 01:10–02:50; 80% de los escenarios |
| Frecuencia | 19 de 20 escenarios cruzan antes de las 03:00 |
| Deriva | Sostenida desde las 14:20 |
| Modelo | Deriva S31 · v1; ajuste de tendencia |
| Actualización conceptual | Cada 10 min |
| Track record | 3,7 puntos de error medio en las 4 h siguientes al pronóstico emitido a las 20:00; sobreestimó la subida |
| Vecinos | S29, S30 y S32; misma escala, tamaño y estilo |

Los escenarios del bloque 3 describen una intervención inmediata con máximo de 82,0 y margen de 3,0, y una intervención a la 01:00 con máximo de 83,7 y margen de 1,3. Son supuestos ilustrativos: la intervención detiene la deriva y el sensor vuelve hacia su nivel normal. La implementación puede recalcular las curvas desde el valor final 80,9, manteniendo explícito su carácter simulado.

La meta de agua usa índice 100 como línea base, índice 75 como meta de reducción del 25% e índice actual 82,5, equivalente al 70% de avance hacia esa meta. Las trayectorias y palancas de intervención son ilustrativas. El ejemplo de producción identifica una detención de la bomba 3 durante 40 minutos desde las 03:10.

## Las trece decisiones del dashboard

1. **Orden de lectura:** conclusión, números, gráfico y contexto. El chat y la ficha del modelo acompañan a los costados en escritorio.
2. **Título como conclusión:** expresa qué pasará y cuándo. El nombre del sensor vive en una línea de contexto menor.
3. **Cuatro números con etiqueta:** valor actual, margen, hora de cruce y frecuencia. La hora de cruce recibe el énfasis de riesgo.
4. **Cuatro significados cromáticos:** gris para historia, verde para futuro, naranjo para riesgo y límite, azul para agente e historial. El color siempre tiene texto de apoyo.
5. **Anotaciones directas:** Ahora, Límite 85, Cruce probable, Central y Pronóstico de las 20:00.
6. **Guía verbal:** historia, pronóstico, banda del 80%, límite y pronóstico previo se explican con frases breves.
7. **Filtros legibles:** horizonte, historia y track record aparecen como contexto en palabras.
8. **Vecinos comparables:** misma escala y estilo, con poco texto y sin exagerar el ruido de cada serie.
9. **Cambios declarados:** el nuevo hallazgo se anuncia en texto persistente. Un movimiento corto acompaña su aparición; no hay parpadeo continuo.
10. **Contexto aún no revisado:** una etiqueta informa lo que la persona no ha abierto; no afirma medir la mirada ni atención real.
11. **Ayuda controlable:** Vigía propone, muestra su razón y admite proactividad baja, media o alta. La persona elige la acción.
12. **Canvas maleable:** la conversación modifica un modelo de tarea acotado. El gráfico se dibuja con código determinista, conservando su vocabulario visual.
13. **Error visible:** el historial del modelo permanece inspeccionable aunque la predicción previa haya sido peor.

## Doble lectura y omnicanalidad

Cada gráfico tiene un enlace contextual que puede codificarse en un QR visible. Escanearlo abre exactamente la tarjeta y el sensor, con una capa personal según el perfil elegido. No se requiere reconocimiento visual de un gráfico arbitrario ni reconocimiento facial.

El perfil administrador modifica el estado compartido que se proyecta. El visualizador conserva sus cambios dentro de su propia sesión. Las alertas llevan a su evidencia, y las decisiones de demostración pueden aparecer en un historial visible.

La narración de cinco agentes —Vigía, Pronosticador, Diseñador, Explicador y Guardián— se representa con funciones concretas y mensajes de simulación. Transformers.js interpreta pedidos en el navegador; no se promete un sistema autónomo de cinco modelos generativos.

## Alcance de la evidencia

La presentación vincula estas decisiones con Healey y Enns (2012), Toreini et al. (2022), Yang et al. (2025), Cao, Jiang y Xia (2025), y Zhao et al. (2025). El prototipo reproduce principios y datos de la charla, sin validar de nuevo esas publicaciones ni presentar los resultados como prueba de eficacia en planta.

La propia presentación señala límites: muestras pequeñas en estudios de interfaces maleables y agentes, situaciones de laboratorio, saliencia medida sobre capturas, ausencia de eye-tracking en el producto, preprint y datos simulados. Mostrar el historial de error es una hipótesis de diseño a validar con usuarios.
