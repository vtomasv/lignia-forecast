# Skills de Dot y gobierno del dashboard

Una skill adapta la lectura de Dot y señala puntos de un gráfico en tu navegador. El intérprete de Lignia se ejecuta en el cliente. El servidor valida la definición, los permisos y la versión. Puedes crear y administrar skills desde el panel de escritorio o desde el mismo Dot que abres al escanear la pantalla.

## Del QR a la primera skill

1. Con Node.js 22.18 o posterior, ejecuta `npm ci` y `npm start`. Abre el [panel](http://localhost:4173). En el equipo del administrador, entra en **En línea → Ver PIN de administrador móvil** antes de proyectar. Si configuraste `LIGNIA_ADMIN_PIN`, usa tu propio PIN.
2. Abre la [pantalla de planta](http://localhost:4173/?role=display). En la misma red de confianza, escanea el QR de la aplicación. El QR de las capturas de documentación solo ilustra el diseño. El enlace general termina en `/?join=1` y omite PIN, credenciales, comandos, notas y contenido de skills.
3. Entra como **Operario**. Desde Dot puedes abrir el panel, ampliar el gráfico, seleccionar otra vista, cambiar el sensor o filtrar la serie de vapor. Cuando exploras por tu cuenta el muro conserva su selección. **Seguir la planta** vuelve a sincronizar tu móvil.
4. Pulsa **Crear** junto a **Mis skills**. Prueba «Si el sensor S31 supera 80 puntos, resalta el último valor y dime el cambio en una hora». También puedes escribir «Dot, crea una skill para Línea 2. Si supera 1.100 kg/m³, compara los dos últimos meses».
5. Revisa el dictado y pulsa enviar. El borrador de OpenAI permite corregir nombre, fuente, serie, condición, referencia, texto de Dot y marcas. **Probar sin la última hora** o **Probar sin el último mes** cambia únicamente la miniatura. Si estás viendo otra señal, usa **Abrir esta serie en mi vista**.
6. Elige **Guardar y activar**. Pregunta «Mi lectura». Si creas la skill como administrador, **Activar en mi vista privada** te separa del muro. **Volver a dirigir la planta** recupera la selección compartida actual y mantiene tus pruebas en privado.

| Operario conectado | Administrador conectado | Borrador editable |
| --- | --- | --- |
| ![Control privado con selección de sensor](screenshots/18-operario.png) | ![Control de planta y permisos](screenshots/19-administrador.png) | ![Propuesta de S31 antes de guardar](screenshots/20-borrador.png) |

### Voz y datos enviados a OpenAI

El servidor lee la clave de `OPENAI_API_KEY` o `OPENAI_KEY` del entorno, de `.env` o de `../api-key/.env`. Para [grabar con el micrófono del navegador](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) usa localhost o HTTPS con un certificado de confianza y concede permiso. Configura `LIGNIA_TLS_CERT`, `LIGNIA_TLS_KEY` y, si corresponde, `PUBLIC_URL`. La dirección HTTP de la LAN admite dictado del teclado y **Adjuntar audio**. Usa una red aislada de confianza para el taller. En redes compartidas, habilita HTTPS antes de transmitir PIN, voz o información interna.

- La [transcripción](https://developers.openai.com/api/docs/guides/speech-to-text) recibe la grabación al detenerla o al elegir un archivo. El límite de captura es 30 segundos y el máximo del archivo es 6 MB. Lignia procesa el audio en memoria.
- Al enviar el texto, la petición de [salida estructurada](https://developers.openai.com/api/docs/guides/structured-outputs) incluye el pedido, el identificador de la serie de referencia si existe y el permiso de marcas. Usa `store: false`. El servidor omite el historial del chat, las decisiones, los datos del muro, los tokens y los demás perfiles. El texto libre puede contener lo que el usuario escriba o dicte. Evita enviar información reservada.
- El modelo solo propone campos del contrato. El servidor comprueba el formato y los permisos antes y después de la llamada. Al cambiar de perfil o de política, desconectarse o recibir el control se invalida el borrador. Expira en 15 minutos y se usa una vez. Hace falta confirmar para guardar y una revisión independiente para publicar.
- La transcripción y la creación con OpenAI consumen la cuenta configurada. Sin conexión al proveedor puedes usar **Mis skills → Crear** y las plantillas. La lectura de una versión activada se calcula en el navegador con la sesión de Lignia conectada.

### Gobierno y control remoto

**Proponer al equipo** permite elegir Operario o Subgerente como audiencia y exige un motivo. Otro perfil administrador desde otro navegador abre **Gobierno de skills → Propuestas → Revisar publicación**, inspecciona el origen y la huella, comprueba el ejemplo y aprueba o devuelve con motivo. La aprobación habilita la versión en **Equipo**. Cada usuario decide si la activa.

En [Gobierno](http://localhost:4173/?skills=1&tab=policy), el administrador puede restringir las marcas de un rol o pausar todas las skills. **Publicadas** permite retirar una versión. **Registro** muestra el historial. Los cambios se envían a las sesiones abiertas.

Un operario puede elegir **Pedir control → Solicitar control de planta**. Administración identifica la solicitud por dispositivo y elige **Dar control**. Solo una delegación puede estar activa. El teléfono muestra el tiempo restante y permite **Devolver control**. La delegación dura cinco minutos y termina también por desconexión, transferencia, vencimiento o retiro. Mientras dirige, el operario puede navegar, ampliar y filtrar. Las skills se suspenden durante ese período y las opciones de configuración de la planta quedan reservadas a administración.

[Ver un ejemplo del gobierno móvil](screenshots/21-gobierno.png) · [Ver la revisión de una versión](screenshots/22-revision.png)

## Qué demuestra el ejemplo

| Selección visible | Valor | Respuesta de la skill |
| --- | ---: | --- |
| S31 a las 00:00 | 80,9 puntos simulados | Supera la referencia personal de 80. Dot compara con 79,7 a las 23:00 y muestra +1,2 puntos. |
| Línea 2 hasta mayo | 1.090 kg/m³ | La referencia personal de 1.100 queda por encima. Sin marcas. |
| Línea 2 hasta junio | 1.125 kg/m³ | Se destacan mayo y junio. Dot muestra +35 kg/m³ y +3,21 % mensual. |
| Solo junio | 1.125 kg/m³ | Se destaca un punto. Dot avisa que falta el mes previo. |
| Total planta hasta junio | 1.041 kg/m³ | La plantilla de gestión compara con los 1.016 de mayo y calcula +2,46 %. |
| Línea 2 oculta u otra vista | Sin datos para esta skill | Desaparecen las marcas. Dot indica qué serie abrir. |

Los datos proceden del estudio de Fernández Cea (2026), *Análisis y propuestas de mejora de la eficiencia del sistema de vapor y condensado en la Planta Plywood de CMPC*, tabla 3.27, página impresa 47, PDF 64. El [catálogo de Lignia](../server/catalog.mjs) enlaza el estudio con el conjunto histórico. El cálculo usa los valores mensuales redondeados de la tabla. Los 35 kg/m³ de diferencia equivalen a 35 ÷ 1.090 × 100. La variación de 35,15 % del titular de Lignia compara enero con junio y tiene otra base temporal.

**1.100 kg/m³ es una preferencia de demostración.** Los datos son agregados mensuales. Para atribuir una causa o recomendar una intervención en un turno se necesitan registros del turno, contexto y validación del responsable de proceso. La estimación ilustrativa de julio queda fuera del cálculo.

## Cómo funciona el harness

El harness es el componente que recibe la selección, verifica una definición y coordina la respuesta de Dot con las marcas del gráfico. El editor y los borradores de OpenAI usan la misma definición. La plantilla **Mi relevo** tiene esta forma.

```json
{
  "schema": "lignia.skill/1",
  "name": "Mi relevo",
  "source": "consumo",
  "series": "line2",
  "when": "above",
  "threshold": 1100,
  "dot": "change",
  "paint": "pair"
}
```

| Paso | Responsable | Decisión |
| --- | --- | --- |
| 1. Identificar | Servidor de sesiones | Obtiene perfil, rol y dispositivo. El perfil y el navegador usan identificadores separados. |
| 2. Autorizar | Registro del servidor | Verifica propietario o audiencia, permisos del rol, estado, versión, huella y vigencia. Devuelve solo las fichas accesibles. |
| 3. Seleccionar | Adaptador del navegador | Extrae etiquetas y valores de la serie visible. El intérprete recibe hasta seis meses de vapor o seis muestras horarias simuladas, el rol y el formato del gráfico. |
| 4. Calcular | Intérprete del navegador | Evalúa una condición cerrada y devuelve texto, razón y cero, una o dos marcas. |
| 5. Presentar | Dot y el gráfico de Lignia | Dot muestra la lectura. El gráfico dibuja los puntos y destaca las etiquetas del eje. La tabla conserva sus valores. |
| 6. Retirar | Servidor y navegador | Ante retiro, vencimiento o pérdida del permiso se quita la activación correspondiente. Al detectar desconexión se suspende la capa y al reconectar se valida otra vez. |

El usuario puede elegir una de las tres series de vapor o uno de los 48 sensores simulados, una condición, el detalle de Dot y el énfasis gráfico. La comparación usa forma y posición. Lignia conserva sus unidades, escala, límites, banda de proyección, prueba retrospectiva, avisos y recomendaciones aprobadas. Al dirigir la pantalla de planta se suspende la lectura privada.

El formato admite un conjunto cerrado de campos y valores. Se rechazan campos adicionales, instrucciones para modelos, código, estilos y acciones de red. El intérprete recibe datos simples y carece de una interfaz para mutar la planta. El único efecto autorizado es la presentación personal. El servidor conserva la versión privada y la preferencia de activación. «Mi lectura», las propuestas y sus respuestas se excluyen del historial posterior del chat. La bitácora de decisiones y los avisos tienen flujos separados.

La condición puede ser visibilidad, aumento frente al período anterior o superación estricta de la referencia personal. Solo se evalúan las observaciones visibles. El futuro simulado y la proyección de julio quedan fuera del cálculo. El lector puede elegir valor, cambio o contexto por rol. Las marcas pueden señalar el último punto, comparar dos o quedar desactivadas. Una tabla conserva sus valores.

## Gobierno del ciclo de vida

| Ámbito | Quién decide | Regla de Lignia | Evidencia |
| --- | --- | --- | --- |
| Privado | Operario, subgerente o administrador | Crea, prueba y activa una versión por perfil y navegador. El administrador carece de acceso al contenido privado en su panel. | Versión, huella y activación |
| Equipo | Autor y otro perfil administrador | El autor propone una audiencia. El revisor comprueba la versión y acepta o devuelve con motivo. | Autor, audiencia, revisor, motivo, política y fecha |
| Adopción | Cada usuario autorizado | Opta por una versión exacta. Una versión nueva empieza como privada y requiere otra revisión. | Activación por dispositivo |
| Permisos | Administración | Habilita marcas o restringe a solo Dot por rol. Una política nueva invalida solicitudes enviadas con una edición anterior. | Cambio de política y rol afectado |
| Retiro | Administración o vencimiento | La publicación dura 30 días. Retirar una versión devuelve sus usuarios a la vista base. Pueden elegir otra versión aprobada y vigente. | Motivo o vencimiento |
| Emergencia | Administración | Pausa todas las skills. Reanudar habilita el catálogo y exige volver a elegir. | Evento global en el registro |
| Planta | Responsable de planta | El muro refleja la navegación autorizada. Las skills solo personalizan vistas privadas y carecen de acceso a equipos. | El estado compartido se compara antes y después en las pruebas |

Para el taller se eligieron 30 días de vigencia, hasta 100 versiones por autor y una activa por perfil y navegador. El editor admite referencias de 1 a 5.000 kg/m³ en números enteros y de 0 a 100 puntos simulados con hasta un decimal. Estos parámetros son decisiones de diseño. Las referencias personales no definen límites de operación de CMPC.

### Controles que faltan antes de una implantación real

| Riesgo | Control propuesto | Responsable sugerido |
| --- | --- | --- |
| Una persona se presenta como dos roles | Inicio de sesión corporativo, identidad única, autenticación reforzada para publicar y separación entre autor y revisor por persona. Vincular el QR a una sesión temporal sin privilegios. | Identidad y seguridad |
| Se consulta otro activo | Filtrar filas y series en el servidor por planta, línea, turno, rol y propósito. Revalidar permisos en cada solicitud. | Dueño del dato |
| Se confunde una preferencia con una alarma | Mantener un catálogo de representaciones permitido, con pruebas de legibilidad, accesibilidad y casos límite. Revisar el significado del indicador y sus unidades. | Dueño del proceso y diseño |
| Alguien altera una versión o su historia | Firmar el paquete aprobado con una clave administrada, incluir la audiencia, caducidad y versión del intérprete, verificar antes de ejecutar y exportar los eventos a un registro independiente con retención definida. | Seguridad y auditoría |
| Se usa una IA con facultades excesivas | Limitar las herramientas por acción y dato. Usar vista previa, confirmación y aprobación aparte para acciones con consecuencias. Mantener credenciales en el servidor. | Plataforma y dueño del proceso |
| Un cliente conserva una autorización antigua | Usar permisos de corta duración, revalidación al recuperar foco y aviso de retiro. Ensayar la caída del servidor y medir cuánto tarda en desaparecer una versión. | Operación TI |

Lignia comprueba la identidad de sesión y rechaza revisores con la misma credencial o identificador de navegador del autor. Un usuario del equipo puede abrir varios perfiles locales y simular ambas partes. La separación entre personas requiere las identidades corporativas. El catálogo histórico de demostración llega completo al cliente y el adaptador limita lo que recibe el intérprete. Para datos reservados, la reducción debe empezar en el servidor.

El registro de SQLite se protege de actualizaciones y borrados ordinarios con disparadores. La huella SHA-256 permite cotejar el contenido del manifiesto contra el registro del servidor. Una firma y un almacén de auditoría independientes darían garantías adicionales frente a cambios por quien administra el servidor. La pantalla lista los últimos 50 eventos visibles para el perfil. Se registran decisiones de administración y activaciones, sin capturar conversaciones ni cada repintado de pantalla.

Estos controles siguen los principios de autorización por solicitud y mínimo privilegio de [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html). El límite de herramientas toma como referencia la guía de [OWASP sobre autonomía excesiva](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/). La propuesta de responsabilidades y seguimiento se apoya en [NIST AI RMF, Govern](https://airc.nist.gov/airmf-resources/playbook/govern/). Son referencias de diseño para discutir con CMPC.

## Verificación

Con Chrome instalado, ejecuta desde el repositorio

```sh
npm run build
npm test
npm run test:skills
npm run test:skills:mobile
npm run test:e2e
LIGNIA_MATRIX=1 npm run test:canvas
npm run workshop:browser
```

Las pruebas usan bases temporales. El recorrido móvil abre la aplicación normal, decodifica el QR renderizado y simula OpenAI de forma predeterminada. Para verificar el proveedor real con el ejemplo de S31 usa `npm run verify:skill-openai`. Admite `-- ruta/muestra.wav` con una grabación sintética de la frase de S31 anterior. Para probar la subida de la grabación y ambos borradores en Chromium ejecuta `LIGNIA_LIVE_SKILL_AUDIO=ruta/muestra.wav npm run test:skills:mobile`. Ambas pruebas en vivo generan consumo en la cuenta configurada.

El laboratorio opcional `npm run demo:skills` escucha en 127.0.0.1, puerto 4180, usa `.lignia/skills-demo.sqlite` y muestra perfiles de prueba sin OpenAI. La aplicación normal incluye el mismo intérprete y gobierno, acceso por QR y creación por voz en el puerto 4173.

### Mapa del código

- [Contrato e intérprete](../src/skills.ts), [editor y revisión](../src/components/Skills.tsx)
- [Dot](../src/components/Dot.tsx), [control móvil](../src/components/MobileRemote.tsx) y [QR](../src/components/Share.tsx)
- [Marcas en el histórico](../src/components/Timeline.tsx) y [marcas en Forecast](../src/components/ForecastChart.tsx)
- [Propuestas de OpenAI](../server/skill-draft.mjs), [registro de versiones y gobierno](../server/skills.mjs) y [sesiones](../server/sessions.mjs)
- [Pruebas de permisos](../tests/skills.test.mjs), [pruebas de borradores](../tests/skill-draft.test.mjs) y [recorrido móvil](../scripts/skills-mobile.mjs)
