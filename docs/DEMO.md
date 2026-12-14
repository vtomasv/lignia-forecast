# Demostración de Lignia en planta

**Duración sugerida de 8 a 10 minutos.** Usa un computador para proyectar, un móvil para controlar y otro navegador o teléfono para interpretar el papel de un operario. Los QR de estas capturas son ilustrativos. Escanea el que genera tu propia sesión.

## Antes de proyectar

1. En el proyecto, ejecuta `npm ci` la primera vez y luego `npm start`. Mantén encendido el equipo. Conecta los dispositivos a la misma red de confianza y permite las conexiones entrantes del servidor si macOS lo solicita.
2. Abre [el panel local](http://localhost:4173). En el perfil de administrador, entra a **En línea** y consulta **Ver PIN de administrador móvil**. Oculta el PIN antes de proyectar. Si configuraste un PIN propio, usa ese código.
3. Abre **En línea → Abrir pantalla en otra pestaña**. Lleva esa pestaña al proyector, pulsa **Pantalla completa** y deja la pestaña original como control. El administrador puede volver al caso base desde **En línea → Restablecer el panel → Restablecer pantalla**. Esto afecta a todos los participantes de la instancia y conserva su bitácora y sus avisos.
4. Abre **Forecast** y selecciona S31 si la sesión ya tenía otra vista. Muestra la hora en naranjo, el pronóstico verde y el error de 3,7 puntos en azul. Pulsa **Escenarios**, alterna las dos intervenciones y vuelve a **Pronóstico**. Despliega **Sensores vecinos** y confirma que comparten escala. Las curvas del ejercicio son simuladas.
5. En un navegador aparte puedes abrir [S31](http://localhost:4173/?preview=forecast) o [Plywood](http://localhost:4173/?preview=consumo) en privado. Estos enlaces de demostración no cambian la selección del muro.

![Pantalla compartida de S31 con el código de acceso](screenshots/10-pantalla-planta.png)

## 1. Preguntar desde el móvil

Escanea el QR de la planta con la cámara del teléfono. Escribe un nombre, elige **Administrador** e ingresa el PIN. En Dot, pulsa el micrófono, detén la grabación, revisa el texto y envíalo. Activa el altavoz para escuchar las respuestas. Si el teléfono abre una dirección HTTP, puedes dictar con el teclado o adjuntar una grabación. El micrófono integrado en la web requiere un origen HTTPS de confianza o localhost.

Haz estos pedidos de uno en uno.

| Pedido a Dot | Qué observar |
| --- | --- |
| «Muestra S31 con seis horas de historia y tres de pronóstico» | El presente queda a las 00:00. La escala incluye la última hora elegida. |
| «Compara los escenarios de S31» | Se distinguen el escenario central y las dos intervenciones. |
| «Muestra el consumo de vapor del semestre completo» | Se abre Plywood con las tres series publicadas de enero a junio. |
| «Proyecta el consumo de vapor de julio» | El escenario de Línea 2 es 1.173 kg/m³. El último mes observado permanece en junio con 1.125 kg/m³. |
| «Amplía el gráfico y muestra solo Línea 2 de abril a junio» | La pantalla compartida enfoca tres meses y una sola serie. |
| «Muéstralo como tabla» | Aparecen 1.074, 1.090 y 1.125 kg de vapor por m³ de chapa. |
| «¿Qué debería comprobar antes de explicar el aumento?» | Dot propone comprobaciones. El estudio mensual no permite atribuir una causa a un turno. |
| «Salir del zoom» y luego «Muestra el gráfico del semestre completo» | Vuelve a las tres series y seis meses. |

Con los seis meses seleccionados, fija el punto de julio en el gráfico, revisa los extremos del escenario y pulsa **Preguntar a Dot**. Apaga **Proyección** para volver a la historia. El QR dentro del gráfico permite abrir la misma selección como vista privada.

En **Personalizar** cambia el mensaje del turno, la posición de un bloque y activa **Añadir indicador calculado**. Compara Línea 2 con Línea 1 en junio. La diferencia es de **168 kg/m³**. Guarda la vista como «Reunión de turno».

## 2. Contrastar perfiles

En otro teléfono escanea el QR, elige **Operario** y pide «Mostrar solo Línea 2». El estado **Siguiendo planta** cambia a **Vista personal**. El proyector conserva la selección de administración. En **Control de planta** puedes reanudar el seguimiento. Al pedir **Solicitar control**, el administrador puede pulsar **Dar control** junto al nombre del operario. Cambia a **Trampas** desde el teléfono y comprueba que la pantalla sigue el cambio. Pulsa **Retirar** o espera cinco minutos para finalizar el permiso.

<img src="screenshots/09-dot-movil.png" alt="Prioridad del turno en Dot para operarios" width="320">

En una ventana independiente abre el enlace del QR y elige **Subgerente**. Con las tres series de enero a junio, revisa el acumulado ponderado por volumen y guarda una vista ejecutiva privada. Marca su estrella en **Mis vistas** y abre el panel directamente en otra pestaña para comprobar que se conserva. Para recuperar las mismas vistas y avisos en otro equipo, genera un código desde el perfil en **Vincular mi Dot de otro dispositivo**. Ingrésalo con el mismo rol en el segundo equipo antes de entrar.

## 3. Disparar una tarea personal

1. Desde administración abre **Consumo de vapor** y termina el período en **mayo**. La Línea 2 registra 1.090 kg/m³.
2. En el móvil del operario pide «Avísame si la Línea 2 supera 1.100 kg/m³ y crea una tarea». Abre el borrador y revisa la métrica y el umbral. También puedes entrar directamente en **Avisos → Crear aviso**.
3. Selecciona **Crear una tarea para mí**, escribe «Revisar receta y volumen con el turno» y pulsa **Activar aviso**.
4. Desde administración cambia el mes final a **junio**. El valor pasa a 1.125 kg/m³ y la tarea llega al operario. En **Avisos → Tareas**, ábrela y pulsa **Completar**. Cambiar el tipo de gráfico conserva la misma condición y evita entregas duplicadas.
5. Repite la regla eligiendo **Preparar un análisis para mi rol**. Como ya se cumple, el mensaje aparece de inmediato. Revisa el período, la recomendación y la referencia de la fuente en la bandeja.
6. Para un aviso por hora, pide «Recuérdame en cinco minutos» o elige la fecha manualmente. El servidor registra la entrega aunque el navegador esté cerrado. Los mensajes se leen dentro de Lignia.

## 4. Convertir experiencia en una pauta

Desde **Bitácora → Registrar decisión**, registra un ejemplo ficticio de discusión del caso. Conserva la misma selección de series y meses para recuperarlo después.

| Campo | Ejemplo para el ejercicio |
| --- | --- |
| Decisión tomada | Solicitar el desglose por receta antes de explicar el aumento. |
| Resultado observado | Falta el registro de humedad inicial para comparar ambos meses. |
| Destinatarios | Operarios |
| Pauta para el próximo turno | Verificar que haya humedad inicial y volumen por receta antes de atribuir una causa. |

En **Registrar el criterio del experto** incluye qué cambió la interpretación, por ejemplo «Los dos meses usan recetas diferentes». Añade como explicación alternativa «También varió el volumen producido» y sugiere pedir el desglose por receta. Estos textos son ejemplos ficticios para el ejercicio.

Para reutilizar el caso, activa **Reutilizar en otros meses si se cumple una condición**, selecciona **Vapor L2**, **Mayor que** y escribe **1080**. La pauta se aplicará tanto a mayo como a junio, siempre que la Línea 2 esté visible. Abril registra 1.074 y queda fuera.

Puedes escribir la pauta o elegir **Destilar una pauta con Dot → Proponer pauta con OpenAI** y editarla. Esta opción envía al servicio el resumen, la decisión, el resultado, el criterio opcional y el rol destinatario. Usa únicamente datos autorizados. Pulsa **Guardar para revisión** y, como administrador, examina el caso y pulsa **Aprobar pauta**. Al volver a esa selección, Dot recupera la pauta para operarios. **Retirar** evita que se recomiende en consultas futuras.

## 5. Explorar el simulador y la API

Pide «Muestra solo los sensores S29 y S31» y luego «Abre el pronóstico de S31». El límite 85 y el cruce central a la 01:50 pertenecen al simulador. Compara escenarios y consulta [la lectura JSON del panel](http://localhost:4173/api/v1/dashboard). Comprueba el campo `simulated` antes de interpretar cualquier valor. [Guía para otra IA](API.md).

Para continuar con el [taller de gráficos y decisiones](TALLER-CMPC.md), abre **Taller CMPC** al pie del panel. Al terminar regresa a **Consumo de vapor** o recupera la vista guardada.

## Si algo falla

- **El QR no abre.** En **Conectar celular → Dirección de red y acceso por voz**, actualiza la red y comprueba que la dirección sea la del notebook. Las redes de invitados a veces aíslan los equipos. Prueba otra red compartida o un punto de acceso.
- **El móvil solo cambia su propia vista.** Comprueba el indicador **Vista personal**. Solicita control y, desde administración, autoriza la sesión correcta.
- **La voz no se transcribe.** Confirma que Dot tenga OpenAI disponible y usa un audio breve, de hasta 6 MB. En modo local funcionan los pedidos por texto y el dictado del teclado.
- **La tarea no llega.** Revisa la pestaña **Reglas**, la condición y el último mes de la pantalla compartida. Las exploraciones privadas quedan fuera del seguimiento.
- **Para detener la instancia**, pulsa Control+C en la terminal donde ejecutaste el servidor. Las decisiones, las reglas y los mensajes persisten en la base SQLite configurada.
