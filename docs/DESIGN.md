# Lignia Forecast · Decisiones de diseño

La referencia del canvas es la lámina 107 del bloque 4 de **El poder de ver**, la presentación del taller de CMPC. La [captura de la aplicación original](screenshots/01-forecast-desktop.jpg) fija la distribución, la marca, los colores y las familias tipográficas. La [vista actual](screenshots/08-panel-dot.png) mantiene esas zonas y añade Dot, los controles de sesión y el QR. Las cifras del bloque 3 pertenecen a una versión anterior del ejercicio.

En un equipo de escritorio, los agentes están a la izquierda del gráfico y la ficha del modelo a la derecha. En modo planta, el gráfico gana espacio y el QR queda en la columna derecha. En el teléfono, Dot presenta una lectura del rol y una miniatura de la señal antes de abrir el panel.

La [captura del móvil](screenshots/09-dot-movil.png) y las del muro en [1366 × 768](screenshots/10-pantalla-planta.png) y [1920 × 1080](screenshots/14-muro-1080.png) muestran las adaptaciones. El QR general inicia el seguimiento de la pantalla compartida. La franja superior reserva espacio para los mensajes de turno y la leyenda del muro solo enumera las series activas.

## Datos narrativos de referencia

| Elemento | Estado final de referencia |
| --- | --- |
| Sensor protagonista | S31, línea 2, planta simulada |
| Historia | Últimas 12 h, muestras sintéticas cada 10 min |
| Horizonte | Próximas 6 h |
| Valor actual | 80,9 |
| Límite operacional ilustrativo | 85 |
| Margen actual | 4,1 puntos |
| Cruce central | 01:50 |
| Rango probable de cruce | 01:10–02:50 en el 80 % de los escenarios |
| Frecuencia | 19 de 20 escenarios cruzan antes de las 03:00 |
| Deriva | Sostenida desde las 14:20 |
| Modelo | Deriva S31 · v1 con ajuste de tendencia |
| Actualización conceptual | Cada 10 min |
| Track record | 3,7 puntos de error medio en las 4 h siguientes al pronóstico emitido a las 20:00. Sobreestimó la subida |
| Vecinos | S29, S30 y S32 en la misma escala, tamaño y estilo |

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
9. **Cambios declarados:** el nuevo hallazgo se anuncia en texto persistente. La persona puede marcarlo como revisado. No se usa parpadeo continuo.
10. **Contexto aún no revisado:** una etiqueta informa lo que la persona no ha abierto; no afirma medir la mirada ni atención real.
11. **Ayuda controlable:** Vigía propone, muestra su razón y admite proactividad baja, media o alta. La persona elige la acción.
12. **Canvas maleable:** la conversación modifica un modelo de tarea acotado. El gráfico se dibuja con código determinista, conservando su vocabulario visual.
13. **Error visible:** el historial del modelo permanece inspeccionable aunque la predicción previa haya sido peor.

## Color y contraste

| Significado | Identificación visual |
| --- | --- |
| Marca y estructura | Verde bosque `#203c30`, texto `#25382d`, fondo cálido `#f4f5ef`, superficies blancas. DM Sans, Manrope y Georgia para el nombre y el error del modelo. |
| Historia | Grafito `#4d5b54` continuo. En Plywood se distinguen las series de contexto por grosor, marcador y patrón. |
| Futuro | Verde `#356746` discontinuo y banda `#d5e5d7`. La intervención seleccionada tiene trazo grueso continuo. |
| Riesgo y referencia | Naranjo `#b66b2b`, marca circular y rótulo directo. El texto de alerta usa `#99531b`. |
| Asistencia y error | Azul grisáceo `#4d7594` con punteado en la estimación previa. El valor anterior permanece visible en la ficha al ocultar la línea. |

En Pulso, el acento de deriva solo se aplica a S31. En Trampas, la proporción se calcula sobre el total registrado en cada sector y conserva el denominador. En Estabilidad, una barra negativa se extiende hacia la izquierda del cero y una positiva hacia la derecha.

## Comprobación del pronóstico de S31

En la simulación, la proyección emitida a las 20:00 sube 1,12 puntos por hora y anticipa 84,6 para medianoche. La aplicación calcula el error absoluto en cada una de las 24 mediciones de diez minutos entre las 20:10 y las 00:00. El promedio redondeado es 3,7 puntos. Al fijar un punto en esas cuatro horas, se pueden contrastar la lectura, el pronóstico anterior y la diferencia. La ficha conserva el error al ocultar la curva azul. En un teléfono, el detalle del [sensor seleccionado](screenshots/15-lectura-movil.png) o del [mes proyectado](screenshots/16-escenario-movil.png) aparece bajo el eje de tiempo para mantener visibles la curva y la acción de consultar a Dot. [Ver la comparación de medianoche](screenshots/13-pronostico-anterior.png).

## Escenario mensual de Plywood

El único conjunto de CMPC con una serie mensual en este panel es el consumo de vapor de la tabla 3.27. Cada proyección usa la primera serie elegida y solo las observaciones visibles. El gráfico y la miniatura de Dot asignan el mismo ancho a todos los intervalos mensuales, incluido el proyectado. La vista de S31 reserva en ambos dispositivos el ancho proporcional a las horas de historia y de pronóstico seleccionadas. Con menos de tres meses, las barras, la tabla o la opción de proyección apagada, se muestra la historia disponible.

1. Se calculan los cambios entre meses consecutivos de la ventana visible.
2. La mediana de los cambios se suma al último dato. El mínimo y el máximo producen dos alternativas. La banda representa el rango de esos cambios y carece de cobertura probabilística asignada.
3. A partir de cuatro meses se reserva el último valor y se repite el cálculo con los anteriores. El error absoluto de esa única prueba aparece en azul.

Para Línea 2 entre enero y junio los cambios son +65, +48, +128, +16 y +35 kg/m³. La mediana es +48. Partiendo de 1.125, el escenario para julio es **1.173 kg/m³**, con extremos de 1.141 y 1.253. Al reservar junio, la mediana previa es +56,5. El cálculo da 1.146,5 frente a 1.125, con un error de 21,5 kg/m³. Estas cifras derivadas son ilustrativas. El estudio solo aporta mediciones hasta junio. La proyección queda fuera de las tablas observadas, los acumulados y las alertas de consumo.

## Doble lectura y omnicanalidad

Cada gráfico tiene un enlace contextual que puede codificarse en un QR visible. Escanearlo abre exactamente la tarjeta y el sensor, con una capa personal según el perfil elegido. No se requiere reconocimiento visual de un gráfico arbitrario ni reconocimiento facial.

El perfil administrador modifica el estado compartido que se proyecta. El visualizador conserva sus cambios dentro de su propia sesión. Las alertas llevan a su evidencia, y las decisiones de demostración pueden aparecer en un historial visible.

Dot ofrece cinco funciones en una conversación. Vigía prepara avisos, Pronosticador abre los escenarios, Diseñador cambia el gráfico, Explicador interpreta una selección y Guardián remite a la evidencia. El servicio de OpenAI se ejecuta a través del servidor. Las acciones siguen un esquema validado. Hay reglas locales y un clasificador opcional con Transformers.js.

## Alcance de la evidencia

La presentación vincula estas decisiones con Healey y Enns (2012), Toreini et al. (2022), Yang et al. (2025), Cao, Jiang y Xia (2025), y Zhao et al. (2025). El prototipo reproduce principios y datos de la charla, sin validar de nuevo esas publicaciones ni presentar los resultados como prueba de eficacia en planta.

La propia presentación señala límites: muestras pequeñas en estudios de interfaces maleables y agentes, situaciones de laboratorio, saliencia medida sobre capturas, ausencia de eye-tracking en el producto, preprint y datos simulados. Mostrar el historial de error es una hipótesis de diseño a validar con usuarios.
