# Lignia Forecast · Guía para la charla

Prototipo local con datos, identidades, pronósticos y alertas simulados. El notebook sirve la aplicación; los celulares se conectan directamente al notebook por la misma red.

## Preparación

1. Activa el punto de acceso del celular y conecta el notebook a ese punto de acceso. También puedes usar una red Wi‑Fi compartida.
2. Abre una terminal en la carpeta del proyecto. Después de clonar el repositorio, ejecuta `npm ci` y `npm run prepare:ai` una vez con internet. Esto instala los componentes y descarga el modelo multilingüe verificado.
3. Ejecuta `npm start`. El inicio prepara la aplicación y muestra la dirección local y las direcciones disponibles en la red. Las siguientes sesiones pueden iniciarse sin internet si ya están preparados los componentes y la IA.
4. Abre la dirección local en el notebook y deja esa ventana proyectada.
5. Abre la opción de conexión móvil en la app y escanea el QR con la cámara del celular. El QR debe contener la dirección de red del notebook, nunca `localhost`.
6. Si macOS pregunta si debe permitir conexiones entrantes para Node, permite las conexiones para que el celular pueda entrar.

En macOS también se incluye un iniciador para abrir desde Finder en `Iniciar Lignia.command`. Completa primero la preparación anterior. Mantén abierta la ventana del iniciador durante la charla. Para detenerlo, vuelve a la terminal y pulsa Control+C. En otros sistemas, usa `npm start` desde la terminal.

Si cambias de Wi‑Fi o de punto de acceso, vuelve a revisar la dirección de red y genera o muestra el QR actualizado. El notebook debe permanecer encendido y despierto.

## Perfiles simulados

| Perfil | Qué ocurre al explorar o cambiar un gráfico |
| --- | --- |
| Administrador | Modifica el canvas compartido. La pantalla proyectada y las otras sesiones compartidas reflejan el cambio. |
| Visualizador | Explora una copia personal del canvas. Sus cambios se ven solo en su celular. |

Los perfiles sirven para demostrar la experiencia de uso. No son una autenticación real ni deben usarse para proteger información de producción. El acceso se limita a la conectividad de la red local y a que el servidor esté abierto.

## Guion sugerido de 6 minutos

1. **Ver en un segundo.** Abre el pulso de los 48 sensores. Muestra el conjunto en gris y destaca la desviación de S31 con un único acento de riesgo. Cambia entre la vista neutra y la que revela la anomalía.
2. **Ver lo que viene.** Abre Forecast S31. La conclusión es que el sensor cruza el límite a la 01:50. Señala el rango probable de 01:10 a 02:50 y los 19 de 20 escenarios que cruzan antes de las 03:00.
3. **Conversar con el canvas.** Pide “Agrega los sensores vecinos”, “Muéstrame los escenarios” y “¿Por qué sube el S31?”. Las vistas se dibujan con las mismas escalas y reglas visuales.
4. **Decidir con incertidumbre.** Compara seguir igual, intervenir ahora e intervenir a la 01:00. Explica que son futuros ilustrativos, no instrucciones reales a una planta. Abre el historial: el pronóstico previo sobreestimó la subida en 3,7 puntos.
5. **Del muro al bolsillo.** Escanea el QR de un gráfico para abrirlo directamente en el celular. Como visualizador, cambia de vista: el proyector conserva la suya. Cambia al perfil administrador y vuelve a modificar el canvas: el notebook refleja el cambio.
6. **La alerta que lleva a la evidencia.** Programa una alerta simulada con demora. Mantén la app del celular abierta. Cuando llegue, abre la alerta para ir al gráfico de S31.
7. **Tocar el futuro.** Abre la meta de agua y ajusta el objetivo. El gráfico y las palancas ilustrativas se adaptan al nuevo objetivo.

## Conversación y modelo en el navegador

El agente admite preguntas y cambios acotados a esta demostración. Los pedidos conocidos funcionan de inmediato mediante reglas. La opción de activar IA en el navegador carga un modelo multilingüe local para clasificar la intención con Transformers.js; no necesita un LLM ejecutándose en el notebook ni una API de pago.

El repositorio público incluye el preparador del modelo y las licencias; los archivos pesados de IA se generan localmente y no se guardan en Git. `npm run prepare:ai` descarga una revisión fija del modelo, verifica sus hashes SHA256 y copia el motor desde las dependencias instaladas. Una vez preparados, cada navegador recibe unos 150 MB desde el notebook por la red local y procesa allí los pedidos. No necesita internet durante la charla. Para restaurar los archivos si faltan, repite `npm run prepare:ai` con internet y vuelve a compilar. La caché depende del navegador; en HTTP móvil puede requerir una nueva transferencia. Si la activación falla, los comandos preparados siguen disponibles y la pantalla lo informa.

El modelo interpreta la intención; los valores, explicaciones operativas y cambios de interfaz se resuelven dentro de la simulación. No es un agente general ni opera equipos.

## Alertas y celular

Las alertas simuladas llegan en tiempo real a las sesiones conectadas mientras la página está abierta. El teléfono puede limitar sonido, vibración o actividad de una pestaña en segundo plano.

La dirección local normalmente usa HTTP. Las notificaciones nativas y el acceso a la cámara dentro de una web suelen exigir HTTPS; por eso el flujo principal usa avisos dentro de la app y el lector QR de la cámara del teléfono. Esta demo no envía notificaciones push con la aplicación cerrada. El lector QR nativo abre el enlace del gráfico sin necesitar acceso a la cámara desde la web.

## Si el teléfono no abre la app

- Comprueba que ambos dispositivos están en la misma red y que el notebook sigue conectado al punto de acceso.
- Usa la dirección de red que aparece en la app o al iniciar el proyecto. `localhost` en el teléfono apunta al teléfono.
- Comprueba que el servidor siga abierto y que macOS permita conexiones entrantes.
- Algunos puntos de acceso o redes de invitados impiden la comunicación entre dispositivos. Si ocurre, prueba otra red compartida.
- Para descartar un problema con el QR, escribe manualmente en el teléfono la dirección de red indicada por la aplicación.
