# Lignia Forecast

### Del dato a la próxima decisión.

Un dashboard industrial que permite **ver lo que viene, explorar alternativas y decidir desde cualquier pantalla**. El notebook proyecta la operación; el celular puede dirigirla o convertirse en una vista personal. Un equipo de agentes interpreta pedidos y transforma el canvas sin romper sus reglas visuales.

![Node.js 22 o superior](https://img.shields.io/badge/Node.js-22%2B-294b37?style=flat-square&logo=nodedotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-294b37?style=flat-square&logo=react&logoColor=white)
![TypeScript 5](https://img.shields.io/badge/TypeScript-5-294b37?style=flat-square&logo=typescript&logoColor=white)
![Transformers.js 4.3.2](https://img.shields.io/badge/Transformers.js-4.3.2-b66b2b?style=flat-square)
![Forecast simulado](https://img.shields.io/badge/Forecast-simulado-4d7594?style=flat-square)

[Empezar](#empezar) · [Qué puedes explorar](#qué-puedes-explorar) · [Celular y perfiles](#del-muro-al-bolsillo) · [IA en el navegador](#ia-en-el-navegador) · [Arquitectura](#arquitectura) · [Guion de demo](#un-recorrido-de-seis-minutos)

**Taller CMPC.** Desde el dashboard se puede abrir la evidencia publicada de Plywood, personalizar una vista por persona y ejecutar ejercicios de conocimiento, identidad y revisión de skills. El taller también se puede llevar en un HTML autónomo. [Guion y preparación](docs/TALLER-CMPC.md).

![Lignia Forecast en escritorio: conclusión, indicadores, historia, pronóstico y contexto del modelo](docs/screenshots/01-forecast-desktop.jpg)

> **¿Qué va a pasar? ¿Qué tan seguros estamos? ¿Qué hacemos ahora?**
>
> Tres preguntas ordenan toda la experiencia: una conclusión visible, incertidumbre que se puede leer y acciones que permiten comparar antes de decidir.

## La idea

Lignia Forecast convierte la propuesta de la charla **El poder de ver: Datos, percepción y pareidolia para CMPC en el 2050** en un prototipo funcional. Reúne percepción preatentiva, pronósticos con incertidumbre, interfaces que se adaptan mediante conversación y continuidad entre una pantalla compartida y un teléfono.

La demostración usa una planta ficticia de 48 sensores. Casi todas las señales permanecen estables. **S31 comienza a desviarse desde las 14:20** y plantea una decisión para el turno de noche: seguir igual, intervenir ahora o esperar una hora.

Los datos, identidades, modelos operacionales y acciones de planta son simulados. La sincronización entre dispositivos y la interpretación semántica con Transformers.js sí están implementadas. El prototipo no se conecta a sistemas de CMPC. La presentación original no se distribuye en este repositorio.

## Qué puedes explorar

| Vista | La pregunta que responde | Interacciones principales |
| --- | --- | --- |
| **Forecast** | ¿Qué ocurrirá si seguimos así? | Historia y futuro en un eje, banda del 80%, límite, historial de error, sensores vecinos y escenarios. |
| **Pulso de sensores** | ¿Qué señal necesita atención entre 48? | Pequeños múltiplos con escala común; alternar una vista neutra y el acento que revela la deriva. |
| **Meta de agua** | ¿Cómo cambia el camino al mover el objetivo? | Arrastrar la meta y explorar trayectorias y palancas ilustrativas de ahorro. |
| **Producción** | ¿Qué equipo explica la caída del turno? | Comparar disponibilidad por equipo y encontrar la detención simulada de la bomba 3. |

### Un pronóstico que cuenta una consecuencia

El título no dice solamente “Sensor S31”. Dice: **“Si seguimos así, S31 cruza el límite a la 01:50.”** La historia, el futuro y la incertidumbre se leen juntos; el error del modelo anterior permanece visible.

| Dato del caso base | Valor |
| --- | --- |
| Valor actual de S31 | **80,9 puntos** |
| Límite operacional ilustrativo | **85** |
| Margen disponible | **4,1 puntos** |
| Cruce central del límite | **01:50** |
| Rango probable del cruce | **01:10–02:50**, 80% central de los escenarios simulados |
| Frecuencia de riesgo | **19 de 20** escenarios cruzan antes de las 03:00 |
| Error del pronóstico anterior | **3,7 puntos**; sobreestimó la subida |
| Vecinos comparables | **S29, S30 y S32**, con la misma escala |

El horizonte puede cambiar entre 3, 6 y 12 horas; la historia, entre 6, 12 y 24 horas. Tocar un punto del gráfico permite llevar una pregunta al equipo de agentes. El reloj del caso se fija en las **00:00** para que la historia se pueda repetir durante una presentación.

### Tres futuros, una decisión humana

![Comparación de los tres escenarios de intervención sobre S31](docs/screenshots/02-scenarios.jpg)

| Alternativa simulada | Resultado ilustrativo |
| --- | --- |
| **Seguir así** | S31 cruza el límite a la **01:50**. |
| **Intervenir ahora** | Máximo de **82,0**, con **3,0 puntos** de margen. |
| **Intervenir a la 01:00** | Máximo de **83,7**, con **1,3 puntos** de margen. |

Las curvas y los cuantiles se generan de forma determinista para mantener consistentes los valores de la narración. No constituyen un pronóstico entrenado o calibrado con operación real. La intervención es una comparación visual: ningún botón opera equipos.

### Lo que necesita atención aparece

![Pulso de los 48 sensores con el acento preatentivo sobre S31](docs/screenshots/03-sensor-pulse.jpg)

El pulso mantiene el ruido cotidiano en segundo plano y reserva un acento para la desviación. El cambio entre **Sin acento** y **Resaltar deriva** permite mostrar, en vivo, cómo la codificación visual modifica la velocidad de lectura.

El mismo vocabulario se conserva en toda la app:

| Color | Significado |
| --- | --- |
| Gris | Historia y observación. |
| Verde | Futuro y pronóstico. |
| Naranjo | Riesgo y límite operacional. |
| Azul | Agente e historial del modelo. |

El color se acompaña de palabras. Las anotaciones están junto a los datos, los vecinos comparten escala y las novedades se anuncian con texto persistente. La ayuda del Vigía admite proactividad baja, media o alta, explica su sugerencia y espera una decisión. La interfaz también respeta la preferencia del sistema de reducir movimiento.

Las [trece decisiones de diseño](docs/DESIGN.md) explican estas elecciones y su relación con la presentación.

### Agua: arrastrar una meta para explorar el camino

![Exploración de la meta de agua con trayectoria y palancas de intervención](docs/screenshots/06-water-goal.jpg)

La vista hídrica toma una línea base de **100**, un índice actual de **82,5** y una meta original de **75**, equivalente a reducir el consumo de agua por tonelada en 25%. El punto de partida representa el **70% de avance hacia esa meta original**.

Puedes mover el objetivo entre 70 y 82 y observar cómo cambia la trayectoria ilustrativa. Tres palancas acompañan la exploración: recircular agua de proceso, detectar fugas y optimizar el lavado de pulpa, con efectos, costos e incertidumbre explícitos. Son supuestos de demostración, no resultados de una optimización industrial.

### Producción: comparar equipos para encontrar una causa

![Disponibilidad por equipo con la detención simulada de la bomba 3](docs/screenshots/07-production.jpg)

Los pequeños múltiplos conservan la misma escala para mostrar la detención de la **bomba 3 entre las 03:10 y las 03:50**. La vista vincula ese evento de 40 minutos con una disponibilidad simulada de **88,9%** y un impacto ilustrativo de **−6,4%** en la producción del turno. La comparación lleva la atención al equipo que explica el caso preparado.

## Empezar

Necesitas **Node.js 22 o posterior**, npm y un navegador moderno. La preparación inicial descarga las dependencias y los archivos de IA; después, la demostración puede funcionar sin internet sobre una red local.

```sh
git clone https://github.com/vtomasv/lignia-forecast.git
cd lignia-forecast
npm ci
npm run prepare:ai
npm start
```

Abre **[http://localhost:4173](http://localhost:4173)** en el notebook. El inicio compila la interfaz, levanta el servidor y muestra la dirección de red y un QR en la terminal.

Mantén esa ventana abierta durante la demo. **Control+C** detiene el servidor.

En macOS, después de la preparación inicial, también puedes abrir **[Iniciar Lignia.command](Iniciar%20Lignia.command)** con doble clic desde Finder.

### Qué se descarga y qué se versiona

El repositorio contiene el código, el archivo de dependencias bloqueadas, las pruebas, la documentación, las capturas y los avisos de terceros. Los pesos del modelo y los motores de ejecución son archivos generados y **no se incluyen en Git**.

`npm run prepare:ai` los prepara en `public/models/` y `public/wasm/`. El modelo se descarga desde una revisión fija de Hugging Face y sus archivos se comprueban con **SHA256**. El motor WASM procede de la dependencia instalada de ONNX Runtime Web. Los detalles y las licencias están en [Componentes de terceros](docs/THIRD_PARTY_NOTICES.md).

El manifiesto `public/models/lignia-model.json` también se genera durante la preparación y queda fuera de Git. Registra la revisión, los tamaños, las rutas y los hashes de los archivos locales.

Puedes ejecutar la preparación otra vez: reutiliza los archivos que ya coinciden con los valores verificados.

## Del muro al bolsillo

1. Conecta el notebook y los celulares a la **misma red Wi-Fi o punto de acceso**.
2. En el dashboard, abre **Conectar celular**.
3. Escanea el QR con la cámara del teléfono.
4. Elige un perfil y entra a la sesión.

El QR contiene la dirección del notebook en esa red. **`localhost` sirve para el notebook; en un celular apuntaría al propio celular.** La app vuelve a consultar las direcciones de red periódicamente y permite elegir otra o escribirla manualmente si cambias de conexión.

### Una operación, tres maneras de participar

| Perfil | Qué puede hacer | Dónde se ve el cambio |
| --- | --- | --- |
| **Administrador** | Cambiar vistas, sensores, filtros y escenarios; enviar alertas y reiniciar la demo. | En el canvas compartido, los otros administradores y las pantallas de proyección. |
| **Visualizador** | Explorar una copia personal y recibir las alertas de la sesión. | Sus exploraciones se ven solo en esa pestaña. Puede recuperar la vista del notebook desde Control de demo. |
| **Proyección** | Seguir el canvas compartido sin editarlo. | En la pantalla preparada para la audiencia. |

Los perfiles son **abiertos y simulados**: no tienen contraseña. Cualquier participante que llegue a la app puede elegir Administrador. El nombre y el contexto de negocio permiten representar distintos personajes de la charla; no se consulta una identidad corporativa.

### Un QR para el dashboard y otro para el gráfico

**Conectar celular** permite compartir el dashboard completo, una pantalla de proyección o solo la tarjeta elegida. Los enlaces de gráfico conservan vista, sensor, escenario, horizonte, historia, meta de agua y modo del pulso. Al abrirlos, el teléfono presenta una capa personal.

El reconocimiento se basa en un **marcador QR visible**. No se usa reconocimiento facial ni se intenta identificar un recorte arbitrario de un gráfico sin marcador.

### La alerta lleva a la evidencia

<p align="center">
  <img src="docs/screenshots/04-mobile-alert.jpg" alt="Alerta simulada en el celular con acceso al gráfico de S31" width="320" />
</p>

Desde **Control de demo**, el administrador puede enviar una alerta inmediatamente o programarla para dentro de **5, 10 o 15 segundos**. Las sesiones conectadas reciben el aviso; **Ver el gráfico de S31** abre el forecast correspondiente. El historial permite consultar los avisos después.

El sonido se habilita en cada dispositivo mediante una acción del usuario. La vibración se utiliza cuando el teléfono la admite.

Estas alertas funcionan **dentro de la página abierta**. El navegador puede suspender una pestaña en segundo plano o con el teléfono bloqueado. No son SMS, WhatsApp ni notificaciones push con la aplicación cerrada.

## IA en el navegador

![Equipo de agentes y conversación que modifica el canvas](docs/screenshots/05-browser-agent.jpg)

La experiencia presenta cinco funciones complementarias:

| Agente | Papel en la demo |
| --- | --- |
| **Vigía** | Detecta la deriva del caso simulado y propone una exploración. |
| **Pronosticador** | Explica el futuro y compara las alternativas preparadas. |
| **Diseñador** | Cambia el modelo del canvas: vista, sensores, vecinos y filtros. |
| **Explicador** | Expone la evidencia, la incertidumbre y el error anterior. |
| **Guardián** | Explica permisos y mantiene las acciones dentro del alcance de la demo. |

Son roles de una interacción preparada, no cinco modelos generativos autónomos.

### Cómo entiende un pedido

1. Los comandos habituales se reconocen inmediatamente mediante reglas.
2. Si activas **Configurar IA del navegador → Activar IA semántica**, se carga un modelo multilingüe cuantizado de embeddings en un **Web Worker**.
3. Transformers.js calcula la similitud entre tu pedido y los ejemplos de acciones disponibles.
4. Solo una intención reconocida con suficiente confianza produce un cambio permitido del canvas.
5. La respuesta indica si utilizó **IA en tu navegador** o una **respuesta preparada de la demo**.

Por ejemplo:

```text
Agrega los sensores vecinos
```

Se convierte en una actualización acotada del estado:

```json
{
  "view": "forecast",
  "showNeighbors": true
}
```

El renderizador dibuja la nueva vista con las mismas escalas y convenciones. La conversación no genera ni ejecuta código.

### Qué corre dónde

- **Modelo:** `Xenova/paraphrase-multilingual-MiniLM-L12-v2`, revisión `2c4055b12046f11709e9df2c122e59ffbdc2f900`, pesos ONNX `q8`.
- **Preparación:** una descarga inicial de aproximadamente **135 MB** de modelo y tokenizador al notebook, más los motores compatibles.
- **Activación por navegador:** el teléfono o notebook recibe el modelo y unos **14–27 MB** del motor WASM desde el servidor local; la inferencia se calcula en ese navegador.
- **Red durante la demo:** los archivos de IA se sirven desde el notebook. Las descargas remotas del modelo están deshabilitadas en la app.
- **Caché:** se usa donde el navegador la ofrece. En HTTP de red local, la caché segura puede no estar disponible y una recarga puede requerir transferir los archivos otra vez.

No hay claves de API, llamadas a servicios de inferencia ni un LLM ejecutándose en el notebook. Las respuestas operacionales, las trayectorias y sus cifras están preparadas. El modelo real resuelve la **interpretación semántica de la intención**.

Si no activas la IA o el dispositivo no puede cargarla, los comandos preparados permanecen disponibles y la interfaz informa el estado.

### Pedidos para probar

| Pedido | Resultado |
| --- | --- |
| “Agrega los sensores vecinos” | Añade S29, S30 y S32 al forecast. |
| “Muéstrame S29” | Abre el pronóstico del sensor elegido. |
| “Compara intervenir ahora o esperar” | Presenta los tres futuros de S31. |
| “Intervenir a la 01:00” | Selecciona la alternativa diferida. |
| “¿Cuánto se equivocó el modelo?” | Explica y muestra el historial anterior. |
| “Muéstrame los 48 sensores” | Abre el pulso de la planta. |
| “Meta de agua en 72” | Cambia a la exploración hídrica con ese objetivo. |
| “¿Por qué el turno produjo menos?” | Abre la comparación por equipo. |
| “Próximas 12 h” | Extiende el horizonte del forecast. |
| “¿Quién puede ver mis cambios?” | Explica los perfiles y la visibilidad. |

Con la IA activada, prueba una formulación menos literal: **“Quiero echar una mirada al vecindario de esta señal”** o **“Me interesa el responsable de la menor fabricación nocturna”**.

## Un recorrido de seis minutos

| Momento | Acción | Qué mostrar |
| --- | --- | --- |
| **00:00 · Ver** | Abre Pulso de sensores y alterna Sin acento / Resaltar deriva. | Una tabla mental de 48 señales se transforma en un hallazgo visible. |
| **01:00 · Anticipar** | Abre S31 y señala conclusión, banda y límite. | El futuro tiene un rango; la línea central no es una certeza. |
| **02:00 · Conversar** | Pide vecinos y después compara intervenciones. | El canvas responde a la pregunta sin cambiar su lenguaje visual. |
| **03:00 · Decidir** | Selecciona actuar ahora y luego esperar. | Cada hora de espera consume margen; el error previo sigue a la vista. |
| **04:00 · Llevar** | Escanea un QR como visualizador y cambia de vista. Luego cambia a Administrador. | Una exploración es personal; la otra modifica la proyección. |
| **05:00 · Alertar** | Programa un aviso en 5 segundos y ábrelo desde el celular. | La alerta lleva al gráfico que permite entenderla. |

Para cerrar, abre Meta de agua y mueve el objetivo. El mismo patrón de interacción también permite explorar una meta de eficiencia.

Antes de presentar, prepara los archivos de IA, prueba la conexión entre dispositivos, habilita el sonido donde lo necesites y activa el modelo en los navegadores que usarás. El [guion ampliado](docs/DEMO.md) reúne la preparación y los pasos de la charla.

## Arquitectura

```mermaid
flowchart LR
  subgraph LAN["Misma red local"]
    S["Notebook · Node.js<br/>Express + Socket.IO<br/>Estado compartido en memoria"]
    A["Celular · Administrador<br/>Dirige el canvas"]
    P["Notebook o proyector<br/>Sigue el canvas compartido"]
    V["Celular · Visualizador<br/>Exploración personal"]
    A -->|"Cambios validados"| S
    S -->|"Estado compartido"| P
    S -->|"Alertas y contexto compartido"| V
    S -->|"HTML, gráficos y archivos de IA"| A
  end
  A -.- WA["Worker del navegador<br/>Transformers.js + ONNX WASM"]
  V -.- WV["Worker del navegador<br/>Transformers.js + ONNX WASM"]
```

| Capa | Responsabilidad |
| --- | --- |
| **React + TypeScript** | Interfaz adaptable a escritorio y móvil, perfiles y estado del canvas. |
| **SVG determinista** | Historia, pronóstico, cuantiles, pequeños múltiplos y escenarios. |
| **Express** | Servir la aplicación compilada, archivos de IA y datos explícitos de las tarjetas. |
| **Socket.IO** | Presencia, cambios compartidos, alertas y actividad de la sesión. |
| **Transformers.js + ONNX Runtime Web** | Interpretación semántica local mediante un Worker de un solo hilo. |
| **Vite** | Desarrollo y compilación de la aplicación. |

### Estado y permisos

El servidor valida los campos y valores aceptados antes de aplicar cambios del administrador. Un visualizador no puede modificar el estado compartido mediante el canal de edición; su canvas se mantiene localmente. La proyección solo sigue los cambios de la sesión.

Las alertas y la actividad reciente viven en memoria. Al detener el servidor se reinician. El estado personal pertenece a la pestaña del visualizador y no se guarda en una base de datos.

### Una tarjeta también se puede leer como datos

La opción **Inspeccionar modelo y datos** muestra el contenido estructurado de la vista. El servidor expone además:

| Ruta | Contenido |
| --- | --- |
| `GET /api/health` | Estado de la aplicación y cantidad de sesiones. |
| `GET /api/network` | Direcciones de red y URL preferida para los QR. |
| `GET /api/card/S31` | Tarjeta simulada de S31, límite, cruce, escenarios e historial. |

Estas rutas permiten consultar los valores exactos que se dibujan en los gráficos.

## Desarrollo y comprobaciones

### Comandos

| Comando | Qué hace |
| --- | --- |
| `npm ci` | Instala las versiones resueltas en `package-lock.json`. |
| `npm run prepare:ai` | Descarga y verifica el modelo; prepara el motor local. |
| `npm start` | Compila y sirve la demo en el puerto 4173, con direcciones y QR. |
| `npm run dev` | Inicia Vite en 5173 y el servidor en 4173. |
| `npm run build` | Comprueba TypeScript y genera `dist/`. |
| `npm run serve` | Sirve una compilación ya existente. |
| `npm test` | Ejecuta las pruebas con el runner integrado de Node.js. |

Para una presentación y sus QR, usa **`npm start`**. En desarrollo, la interfaz de Vite se abre en `http://localhost:5173`; su conexión con el servidor se configura en [vite.config.ts](vite.config.ts).

### Qué verifican las pruebas

La suite reúne **18 comprobaciones** sobre tres áreas:

- **Datos:** continuidad entre historia y futuro, horarios alrededor de medianoche, cruce central, cuantiles y máximos de intervención; los sensores estables conservan sus propios valores.
- **Interpretación:** pedidos en español, alternativas de intervención, límites de filtros y metas, respuestas de sensores estables y rechazo de acciones desconocidas.
- **Conexiones reales:** propagación del canvas entre sesiones, rechazo de ediciones sin permiso, alertas y reconexión, confirmación de lectura, cancelación de temporizadores al reiniciar y contratos HTTP.

```sh
npm test
npm run build
```

Las pruebas de conexión abren puertos locales temporales. No requieren un modelo de IA descargado. La activación del modelo y la experiencia entre pantallas se verifican adicionalmente en el navegador.

La [validación automática de GitHub Actions](.github/workflows/ci.yml) ejecuta `npm ci`, `npm run build` y `npm test` con Node.js 22 en cada push a `main` y en los pull requests. No descarga los pesos del modelo.

### Configuración

| Variable | Valor habitual | Uso |
| --- | --- | --- |
| `PORT` | `4173` | Puerto de la demo. |
| `HOST` | `0.0.0.0` | Interfaces en las que escucha el servidor. |
| `PUBLIC_URL` | Detección automática | Fija la dirección que se codifica en el QR. |
| `LIGNIA_MODEL_CACHE` | Directorio temporal del sistema | Permite reutilizar una copia del modelo durante su preparación. |

Ejemplos para macOS o Linux:

```sh
PORT=4174 npm start
PUBLIC_URL=http://IP-DEL-NOTEBOOK:4173 npm start
LIGNIA_MODEL_CACHE=/ruta/a/cache npm run prepare:ai
```

Si cambias el puerto durante el desarrollo con Vite, ajusta también el destino de sus proxies. La configuración no necesita claves de API ni archivos de secretos.

### Estructura del proyecto

```text
.
├── src/
│   ├── ai/                   # Intenciones, Worker semántico y estado del modelo
│   ├── components/           # Gráficos, QR y cuadro de conexión
│   ├── App.tsx               # Canvas, agentes, perfiles y controles de demo
│   ├── data.ts               # Generador, escenarios y tarjetas estructuradas
│   ├── useLignia.ts           # Sesión y sincronización entre dispositivos
│   └── styles.css            # Diseño adaptable y movimiento reducido
├── server/                   # HTTP, sesiones, validación y eventos en tiempo real
├── scripts/                  # Inicio y preparación reproducible de la IA
├── tests/                    # Datos, interpretación e integración entre sesiones
├── public/
│   ├── models/               # Licencia y archivos de modelo preparados localmente
│   └── wasm/                 # Avisos y motores preparados desde las dependencias
├── docs/
│   ├── screenshots/          # Capturas reales de la aplicación
│   ├── DEMO.md               # Guion ampliado para presentar
│   ├── DESIGN.md             # Las trece decisiones visuales
│   └── THIRD_PARTY_NOTICES.md # Origen y licencias de terceros
└── Iniciar Lignia.command     # Iniciador para macOS
```

`node_modules/`, `dist/`, archivos temporales, salidas locales de acceso y binarios generados quedan fuera del repositorio.

## Si el celular no conecta

- Comprueba que el notebook y el teléfono estén en la misma red y que el servidor siga abierto.
- Usa la dirección mostrada por **Conectar celular**, no `localhost`.
- Si macOS solicita permitir conexiones entrantes de Node, permítelas para esta demostración.
- Si cambiaste de Wi-Fi o punto de acceso, actualiza las direcciones en el cuadro del QR.
- Algunas redes de invitados y puntos de acceso aíslan a los dispositivos. Prueba una red que permita comunicación entre ellos.
- Para descartar el lector QR, escribe manualmente en el celular la dirección indicada por la app.

La demo funciona sin publicar un sitio ni abrir puertos en un router. El alcance de acceso depende de la red en la que se ejecute el servidor.

## Alcance y límites

Este proyecto está preparado para **explicar y demostrar una experiencia**. Conserva deliberadamente algunas condiciones que deben entenderse al usarlo:

- Los perfiles son una simulación, sin autenticación de producción ni controles corporativos de identidad.
- Las señales y los pronósticos son sintéticos; la probabilidad y el error mostrados pertenecen al caso ilustrativo.
- La IA reconoce un conjunto de intenciones; las respuestas operacionales están preparadas y no representan asesoramiento autónomo.
- Las alertas requieren la página abierta y conectada; sonido, vibración y segundo plano dependen del dispositivo.
- El QR necesita un marcador visible y conectividad con el notebook.
- No hay persistencia de sesiones, decisiones o alertas después de detener el servidor.
- La interacción se adapta a móvil; algunos gráficos amplios permiten desplazamiento horizontal para conservar sus etiquetas.

## Documentación y créditos

- [Guía para la charla](docs/DEMO.md): preparación, secuencia y solución de problemas.
- [Decisiones de diseño](docs/DESIGN.md): conclusión, saliencia, contexto, control del agente y confianza.
- [Componentes de terceros](docs/THIRD_PARTY_NOTICES.md): modelo multilingüe, ONNX Runtime y Transformers.js.

La propuesta visual y narrativa parte de la charla de **Tomás Vera · Zenta Group** sobre datos y percepción para CMPC. El prototipo reproduce sus casos y decisiones de diseño con datos simulados, sin distribuir el documento original ni datos privados de una planta.
