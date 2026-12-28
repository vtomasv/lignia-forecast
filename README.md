# Lignia Forecast

Dashboard de planta para el taller de CMPC. Una pantalla muestra la operación compartida. Cada visitante escanea el QR, elige un rol y abre **Dot** para pedir un análisis, explorar en privado, usar la voz, registrar decisiones o crear avisos. Con las [skills de Dot](docs/SKILLS.md) puede describir por voz cómo quiere leer una señal y qué puntos destacar en su navegador.

**Para mostrar las siete decisiones**, abre [Canvas de CMPC](http://localhost:4173/canvas) y elige **Guía**. Incluye perfiles de prueba, Plywood, S31, inspector de A2UI y A2A, ensayos de errores, mediciones, calculadora y acta en CSV. Consulta el [guion y los límites de la demostración](docs/CANVAS.md).

![Canvas de Lignia con S31, Dot y la ficha del pronóstico](docs/screenshots/17-panel-skills.png)

**Una instancia nueva abre Forecast con el sensor S31.** La pantalla recupera la última selección de la planta al reiniciar. El botón **Plywood** conduce a los datos de CMPC y **Forecast** permite volver al simulador. En el menú de tres puntos están las nueve vistas.

Para explorar los ejemplos por separado, abre [el pronóstico original](http://localhost:4173/?preview=forecast) o [el histórico de Plywood](http://localhost:4173/?preview=consumo). Estos enlaces crean una vista de visitante privada y conservan tu perfil habitual y la pantalla compartida.

**Alcance de los datos.** S31 es una simulación del taller. Plywood utiliza registros publicados de enero a junio de 2026. La proyección adicional se identifica como escenario ilustrativo. La aplicación carece de telemetría en vivo, conexión a SCADA y ejecución de maniobras. «En línea» indica conexión con el servidor de la sesión.

[Mejoras W1 y ejemplos](docs/W1.md) · [Guion de demostración](docs/DEMO.md) · [API para otra IA](docs/API.md) · [Taller y laboratorio](docs/TALLER-CMPC.md) · [Diseño del canvas](docs/DESIGN.md) · [Dot móvil](docs/screenshots/18-operario.png) · [Gobierno](docs/screenshots/21-gobierno.png) · [Muro 1080p](docs/screenshots/14-muro-1080.png)

## Inicio

Usa Node.js 22.18 o posterior. En la carpeta del repositorio ejecuta

```sh
npm ci
npm start
```

Abre [el panel local](http://localhost:4173). En macOS también puedes abrir **Iniciar Lignia.command**. El servidor imprime la dirección del móvil y, si no se configuró un PIN propio, el PIN privado de administración. Mantén el proceso encendido. Control+C lo detiene.

Dot busca `OPENAI_API_KEY` o `OPENAI_KEY` en las variables del servidor, en `.env` del proyecto y en `../api-key/.env` del taller. El cliente nunca necesita una clave. Usa [.env.example](.env.example) como referencia. La interfaz, la sincronización, los filtros, los comandos locales, la bitácora y el seguimiento funcionan también sin OpenAI.

## De la planta al móvil

1. Conecta ambos equipos a la misma red de confianza. En el notebook, guarda el PIN antes de proyectar. Puedes consultarlo desde **En línea → Ver PIN de administrador móvil** si el servidor lo generó y entraste como administrador en localhost.
2. El QR integrado aparece en el panel derecho y en el zoom de escritorio. **Ampliar QR** abre un código mayor. Abre [Modo planta](http://localhost:4173/?role=display) para proyectar la vista compartida con su propio QR. **En línea → Abrir pantalla en otra pestaña** conserva el panel de control en la pestaña original. Los QR de las capturas de este documento son ejemplos. Escanea el código de la aplicación en ejecución.
3. Escanea el QR y elige tu perfil. Con **Ver panel** abres el gráfico en tu móvil. Desde Dot también puedes elegir la vista, el sensor o la serie de vapor y cambiar el zoom. Si usas **Esta vista** en el cuadro del QR, el enlace conserva la selección del gráfico. Los mensajes y permisos personales se mantienen fuera del enlace. El QR general abre **Siguiendo planta** para operarios y subgerentes. Al cambiar un filtro, pasas a una vista privada. Para volver a sincronizar, elige **Control de planta → Seguir la pantalla de planta**.
4. Prueba «Amplía el gráfico y muestra solo Línea 2 de abril a junio». Luego pide «Muéstralo como tabla» y «Salir del zoom». Para el simulador, pide «Muestra solo los sensores S29 y S31».
5. Con el micrófono, graba hasta 30 segundos, detén la captura, revisa la transcripción y pulsa enviar. El altavoz activa la lectura de respuestas con la voz del dispositivo. Con una URL HTTP de red local, usa el dictado del teclado o adjunta un audio de hasta 6 MB. La captura directa del navegador requiere HTTPS de confianza o localhost y permiso de micrófono.
6. Para usar el mismo perfil en dos dispositivos, abre el menú del perfil, **Vincular mi Dot de otro dispositivo** y genera un código. En el segundo selecciona el mismo rol e ingresa ese código antes de entrar. Caduca en dos minutos, sirve una vez y no sustituye el PIN del rol.

| Perfil | Vista y acciones |
| --- | --- |
| Administrador | Cambios compartidos desde móvil o PC. Configura títulos, mensajes, métricas, orden, vistas y metas. Puede explorar en privado, revisar pautas y skills, otorgar o retirar el control temporal. |
| Operario | Recibe prioridades del turno, consulta fuentes y registra decisiones. Tiene mensajes, reglas, tareas, vistas y skills propias. Puede solicitar control desde Dot o desde el panel. |
| Subgerente | Tiene las funciones del operario y una lectura inicial ejecutiva con el acumulado semestral al ver las tres series completas. Puede guardar varias vistas privadas. |
| Pantalla de planta | Sigue la sesión compartida, muestra el QR y omite el chat, la bandeja y los controles personales. |

En **Pedir control → Solicitar control de planta**, administración puede conceder cinco minutos de navegación a un solo dispositivo a la vez. La delegación termina al desconectarse, al vencer, al usar **Devolver control** o cuando administración la transfiere o retira. La configuración y la revisión de pautas siguen reservadas al administrador. El perfil anterior `viewer` sigue disponible para enlaces antiguos.

### Crear una skill hablando con Dot

1. Pulsa el micrófono **Crear** de Dot o entra en **Mis skills → Crear → Crear hablando**. Un administrador puede hacerlo desde **Gobierno de skills → Crear**.
2. Prueba «Si el sensor S31 supera 80 puntos, marca el último valor y dime el cambio en una hora». Para Plywood, prueba «Si la Línea 2 supera 1.100 kg/m³, destaca los dos últimos meses y calcula el cambio».
3. Revisa el dictado, envíalo y comprueba el borrador de OpenAI. Ajusta la condición, la respuesta y las marcas. Al confirmar, la versión se aplica en tu vista privada. El muro conserva la selección compartida.
4. Pide «Mi lectura» para consultar el resultado en el navegador. En **Mis skills** puedes volver a la vista base, crear otra versión o proponerla al equipo. El editor manual funciona sin OpenAI.

El [gobierno de skills](http://localhost:4173/?skills=1&tab=policy) requiere perfil de administrador. Incluye revisión por otra identidad y navegador, permisos de marcas por rol, vigencia de 30 días, retiro, pausa general y registro. Consulta la [guía de uso y límites de identidad del taller](docs/SKILLS.md).

### Leer y explorar el pronóstico

En **Forecast**, la conclusión, cuatro indicadores y un gráfico explican el cruce. El gris continuo representa la historia. El verde discontinuo indica el escenario central y la banda cubre el 80 % central de los escenarios simulados. El naranjo señala el límite y el cruce. El azul identifica al agente y el pronóstico anterior. Pulsa **Escenarios** para contrastar intervenir ahora y a la 01:00. Cambia la historia, el horizonte o los vecinos debajo del gráfico.

Fija un punto con un toque o usa las flechas, Inicio y Fin desde el gráfico. Pulsa **Preguntar a Dot** para analizar esa lectura. Desde las 20:00, la [comparación con la curva anterior](docs/screenshots/13-pronostico-anterior.png) muestra el error de la lectura elegida. Escape libera la selección. El QR del propio gráfico conserva el sensor, los filtros y el escenario. **Conectar celular** abre la sesión de planta general.

![Escenarios de intervención de S31](docs/screenshots/11-escenarios.png)

En **Plywood**, elige la línea y el período. Con tres meses visibles o más, **Proyección** extiende una serie un mes usando el cambio mediano. Las columnas y la tabla muestran los registros publicados. Los avisos de vapor se evalúan con el último valor observado. Consulta el [método de proyección](docs/DESIGN.md#escenario-mensual-de-plywood) y sus límites.

![Consumo histórico de Plywood y escenario mensual separado](docs/screenshots/12-plywood.png)

### Personalizar

En **Personalizar**, elige la vista principal, título, mensaje, iniciativa de Dot y bloques. En vapor puedes alternar las series, fijar una meta propia o crear un indicador de diferencia absoluta o porcentual entre dos series. El cálculo usa los valores redondeados publicados y se oculta cuando falta una serie. Escribe un nombre para guardar la configuración. Guardar el mismo nombre actualiza esa vista. Al aplicar una vista, el administrador actualiza la planta y los demás perfiles exploran en privado, salvo durante una delegación. En operarios y subgerencias, marca la estrella de una vista para que se abra al entrar al panel directamente desde cualquier dispositivo vinculado. El QR prioriza la pantalla que visitas.

### Mensajes y tareas

En **Avisos** o con «Avísame si la Línea 2 supera 1.100 kg/m³», revisa y confirma la condición. Puedes pedir un mensaje, una tarea, un análisis para tu rol o un recordatorio a una fecha. Por ejemplo, «Envíame un análisis si la Línea 2 supera 1.100 kg/m³». El análisis automático guarda la lectura del momento, su procedencia y una recomendación según el rol. Se calcula localmente, sin hacer llamadas a OpenAI. Las reglas observan la **pantalla de planta**. En vapor se usa el último mes del intervalo visible. En S31 se usa el valor al final del horizonte del escenario elegido. Una condición ya verdadera se activa de inmediato, se rearma al dejar de cumplirse y evita duplicados mientras siga verdadera.

Los mensajes aparecen dentro de Lignia. Si el móvil está cerrado, el servidor guarda la entrega y el usuario la ve al volver. Los recordatorios vencidos se recuperan al iniciar el servidor. Los cambios de estado que nunca llegaron al servidor no pueden reconstruirse. No se envían SMS, WhatsApp ni notificaciones del sistema con la aplicación cerrada.

### Memoria de decisiones

**Bitácora → Registrar decisión** conserva el estado, la observación, quién decidió, el resultado, una pauta y su audiencia. En **Registrar el criterio del experto** puedes anotar la señal que cambió su interpretación, otra explicación posible y la evidencia para contrastarlas. La opción de destilar con OpenAI es explícita y deja un borrador editable. Se puede escribir la pauta manualmente. Solo después de que administración la apruebe se recupera en contextos y perfiles compatibles. Para vapor, permite reutilizar la pauta en otros meses si una señal visible cumple una condición definida por el experto. El caso de origen debe cumplirla. Sin ese permiso se conserva el contexto de la selección original. Retirar la pauta impide nuevas recomendaciones. La recuperación consulta la base local y no entrena pesos del modelo. El laboratorio del taller conserva por separado sus ejercicios de evaluación, firma y reversión en el navegador.

## Evidencia

En **Fuentes** se pueden buscar los 17 trabajos distintos de los 18 PDF de la carpeta. Las dos copias de la memoria de Fernández Cea tienen el mismo texto en sus 159 páginas. El [catálogo](server/catalog.mjs) conserva títulos, archivos, alcance y páginas. El código distribuye datos seleccionados y fichas de lectura, sin copiar los PDF al servidor. Dot también admite preguntas por autor como «¿Qué dice el estudio de Atzl?».

| Vista | Procedencia y límites |
| --- | --- |
| Consumo de vapor | [Fernández Cea, UdeC, 2026](https://repositorio.udec.cl/items/1781d1c5-e15f-4426-8ef8-a2d0ccdd3da6), tablas 3.27 y 3.28, PDF 64–65. Seis agregados mensuales de 181 días. Conversión de t/m³ a kg/m³. La variación semestral usa los cocientes sin redondear del estudio. El acumulado de planta es 974 kg/m³, ponderado por volumen. |
| Trampas de vapor | Tabla 3.14, PDF 49. El catastro histórico registra 11 deficientes entre 128. Cada sector conserva su denominador. |
| Estabilidad | Tablas M.1 y M.2, PDF 130. Desviación estándar antes y después del recambio del 28 de julio. Las ventanas son distintas. La comparación no acredita ahorro realizado. |
| Potencial térmico | Tabla 3.29, PDF 67. Se estiman 3.649,22 t equivalentes/año para dos medidas bajo el escenario de 8.400 horas. Subtotal publicado antes del redondeo. |
| Formación TPM | Quezada Figueroa, 2021, anexo 8, PDF 60. Avance del sistema de gestión en cinco plantas de Biopackaging. Escala de 0 a 4. |
| Pronóstico, sensores, agua y producción | Simulador original de Lignia, disponible en **Forecast** y sus pestañas. El caso repetible de S31 usa corte a las 00:00, límite ilustrativo 85 y cruce central a la 01:50. |

## Configuración y privacidad

La aplicación sirve un único panel por instancia. React y TypeScript dibujan las vistas, Socket.IO sincroniza las sesiones y Node con SQLite guarda el estado local en `.lignia/plant.sqlite`. Los usuarios se vinculan mediante identificadores aleatorios de navegador por nombre y rol. Usa dispositivos de confianza. El historial de Dot conserva hasta 30 mensajes por perfil y pestaña en `sessionStorage`. En **Opciones de Dot → Borrar conversación** puedes quitar el hilo y solicitar el borrado de sus valoraciones. SQLite conserva los metadatos de las últimas 100 respuestas por perfil, con su valoración si la hay, sin copiar el texto del chat en ese registro. Las alertas generales simuladas, la actividad y los permisos temporales están en memoria. Las vistas, decisiones, mensajes privados, tareas, acuses de revisión y reglas sobreviven al reinicio. **Restablecer pantalla** conserva estos registros.

| Variable | Comportamiento |
| --- | --- |
| `HOST`, `PORT` | Variables del proceso. Por defecto escucha en todas las interfaces en 4173. `HOST=127.0.0.1 npm start` limita el acceso al equipo. |
| `PUBLIC_URL` | Origen accesible por el móvil para el QR. Si está vacío, se detecta la red local. La interfaz de conexión permite probar otra dirección. |
| `LIGNIA_TLS_CERT`, `LIGNIA_TLS_KEY` | Rutas a un certificado y su clave privada en el servidor para HTTPS. Usa un certificado confiable para el nombre que abre el móvil. |
| `LIGNIA_ADMIN_PIN` | Al definirlo se exige incluso en localhost. En su ausencia se genera un PIN por arranque para acceso remoto y se permite administrar directamente desde loopback. |
| `LIGNIA_MANAGER_PIN` | Si se configura, protege la entrada de subgerencias. El perfil de operario está abierto a la red del taller. |
| `LIGNIA_READER_KEY` | Token de lectura para pautas aprobadas con audiencia general. Sin él esa ruta queda cerrada. |
| `LIGNIA_DB` | Ruta local de SQLite. Conserva la base y sus archivos auxiliares fuera del directorio servido. |
| `OPENAI_MODEL`, `OPENAI_TRANSCRIPTION_MODEL` | Valores predeterminados `gpt-4.1-mini` y `gpt-transcribe`. Configurables por servidor. |

Para el chat, el servidor envía la pregunta, rol, contexto de la vista, selección solicitada y hasta cuatro mensajes recientes a [Responses](https://developers.openai.com/api/docs/quickstart) con `store: false` y [salida estructurada](https://developers.openai.com/api/docs/guides/structured-outputs). Para una skill, el servidor envía el pedido, la señal de referencia si existe y el permiso de dibujar marcas. La propuesta queda en memoria hasta confirmarla, reemplazarla o vencer. El formulario de bitácora envía la decisión, resultado, criterio experto opcional, resumen y audiencia solo al pedir una propuesta. Las preguntas libres y el historial reciente del chat también pueden contener texto que hayas escrito. Usa datos autorizados. La [transcripción](https://developers.openai.com/api/docs/guides/speech-to-text) envía la grabación a OpenAI y la aplicación no la guarda en disco. El servidor comprueba las opciones permitidas y los permisos antes de cambiar la vista. Una respuesta generada puede equivocarse. Contrasta los datos con **Ver fuente**.

El uso de OpenAI consume la cuenta configurada. En **Opciones de Dot** puedes desactivar el chat remoto. Si el servicio falla, se informa y se aplican reglas locales. Para una instancia exclusivamente local, configura `OPENAI_API_KEY=` en el entorno del servidor. La interpretación semántica opcional del simulador usa Transformers.js. Prepárala con `npm run prepare:ai` y recompila. Los archivos del modelo se verifican por hash y se excluyen de Git.

**Uso de taller en una red controlada.** Las direcciones de datos publicados, el panel y el simulador son de lectura abierta dentro de esa red. El PIN y las identidades locales no sustituyen SSO ni autorización corporativa. Evita datos sensibles, usa HTTPS y establece PIN propios antes de compartir un equipo. No expongas esta instancia directamente a internet.

## Desarrollo y pruebas

| Comando | Alcance |
| --- | --- |
| `npm run dev` | Vite en 5173 y API en 4173. El QR detecta el puerto del navegador de desarrollo y respeta un `PUBLIC_URL` explícito. Si 4173 está ocupado, usa por ejemplo `PORT=4175 npm run dev`. |
| `npm run build` / `npm run serve` | Compilar, o servir la compilación existente. |
| `npm test` | Datos, reglas, memoria, contratos OpenAPI validados con Ajv, aislamiento, sesiones y taller. Los tests de IA usan un doble local. |
| `npm run test:w1` | Tras compilar, prueba Dot, enlaces privados, historial, respuestas tardías, valoraciones y confirmación de alertas en escritorio y móvil. Consulta la [guía W1](docs/W1.md) para repetir los 15 criterios y las 12 variantes. |
| `npm run test:e2e` | Tras compilar, abre Chromium con sesiones aisladas. Decodifica los QR, comprueba perfiles, voz sintética, delegación, avisos y revisión humana. Usa `CHROME_BIN` si corresponde. |
| `npm run test:skills` | Comprueba la publicación, la adopción, la revocación y el permiso de marcas por rol en cinco sesiones. |
| `npm run test:skills:mobile` | Recorre el QR real de la aplicación, la voz con un doble de OpenAI, la aprobación móvil y el mando temporal sobre una base en memoria. |
| `npm run verify:skill-openai` | Verifica una propuesta de S31 con la API real. Consume la cuenta configurada. Admite una muestra de voz sintética en WAV con `-- ruta/muestra.wav`. |
| `npm run test:canvas` | Tras compilar, verifica teclado, gráficos, vistas privadas, etiquetas, tarjetas y límites de pantalla. Con `LIGNIA_MATRIX=1 npm run test:canvas` prueba la matriz completa de resoluciones, escenarios y filtros. Con `LIGNIA_WALL=1 npm run test:canvas` se limita la matriz al modo planta. |
| `npm run verify:openai` | Prueba opcional de pago con sensores ficticios. Añade `-- ruta/muestra.wav` para ensayar una grabación del comando «Amplía el gráfico y muestra solo los sensores S29 y S31». |
| `npm run workshop:browser` | Comprueba la navegación al taller, seis gráficos, perfiles y el HTML autónomo. |
| `npm run workshop:offline` | Genera `dist/LignIA_Taller_CMPC.html` para el taller sin servidor. Dot y la sincronización requieren el servidor de la aplicación. |

El proyecto parte de la presentación de Tomás Vera, Zenta Group, sobre datos, percepción y pareidolia para CMPC. Consulta los [avisos de terceros](docs/THIRD_PARTY_NOTICES.md).
