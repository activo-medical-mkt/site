/**
 * Blog posts written in the repo instead of the CMS. Same shape as a CMS post,
 * so the Worker renders them through the same /blog/_blog-post shell and lists
 * them next to the CMS posts (blog index, home, sitemap, llms.txt, related).
 * A CMS post with the same slug never replaces one of these.
 */

const SITE = "https://activomedical.com";
const IMG = SITE + "/images/fotos/revision-de-metricas-de-campanas";

const AUTHOR = {
  name: "Joshua Ramirez",
  avatar: "",
  role: null,
  bio: "Joshua Ramírez es especialista en marketing digital para el sector salud, con más de 8 años trabajando específicamente con clínicas y médicos independientes en la construcción de estrategias de búsqueda, contenido y publicidad. Su enfoque combina rigor técnico —tiene formación en desarrollo de software— con una maestría en Mercadotecnia de la Universidad Xochicalco, campus Tijuana."
};

function ext(href, text) {
  return `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
}

const MEDICION_BODY = `
<p>Llega el reporte del mes: 80 conversiones, el costo por conversión a la baja, todo en verde. Luego abres la agenda y cuentas 20 primeras citas que llegaron por anuncios. Los números de este ejemplo son inventados; la brecha no. Es de lo primero que buscamos cuando revisamos la cuenta de publicidad de un consultorio.</p>
<p>El problema casi nunca es el anuncio. Es la medición: conversiones contadas dos veces, métricas que no tienen nada que ver con pacientes y plataformas que se adjudican al mismo paciente. Y no es un error de principiante. Aparece también en cuentas que manejan agencias con años en el mercado.</p>
<p>Cuando la medición está mal, todo lo demás se decide mal. Subes presupuesto a la campaña que no trae citas, apagas la que sí, y el algoritmo aprende a buscar a la gente equivocada.</p>

<h2>Qué significa medir bien una campaña médica</h2>
<p>Medir bien es poder responder con datos una pregunta: <strong>cuántas citas agendadas, y cuántas atendidas, salieron de cada campaña, y cuánto costó cada una</strong>. Un clic, un mensaje o una visita a tu página son pasos en el camino. No son el resultado.</p>
<p>Todo lo que sigue son las formas más comunes en que un reporte se aleja de esa respuesta.</p>

<h2>Error 1: contar la misma conversión dos veces</h2>
<p>Es el error que más infla los reportes, y pasa de varias formas:</p>
<ul>
<li><strong>La misma acción medida por dos caminos.</strong> La etiqueta de Google Ads registra el formulario y, además, se importa el mismo evento desde Google Analytics. Si las dos quedan como acción principal, cada formulario cuenta doble. Google importa las conversiones de Analytics como secundarias justo para evitarlo (${ext("https://support.google.com/google-ads/answer/2375435", "Ayuda de Google Ads")}), y aclara que solo elimina duplicados dentro de una misma acción de conversión, no entre dos distintas (${ext("https://support.google.com/google-ads/answer/17111689", "conversiones de varias fuentes")}).</li>
<li><strong>"Cada una" en lugar de "Una".</strong> Para contactos y formularios, Google recomienda contar una conversión por clic en el anuncio (${ext("https://support.google.com/google-ads/answer/3438531", "opciones de recuento")}). Con "Cada una", el paciente que envía el formulario dos veces o recarga la página aparece como dos.</li>
<li><strong>Pixel de Meta y API de Conversiones sin identificador común.</strong> Si mandas el mismo evento desde el navegador y desde el servidor, Meta solo los junta cuando comparten el nombre del evento y el mismo <code>event_id</code> (${ext("https://developers.facebook.com/documentation/ads-commerce/conversions-api/deduplicate-pixel-and-server-events", "documentación de Meta")}). Sin eso, cada contacto vale por dos.</li>
<li><strong>Una página de gracias que cuenta cada visita.</strong> Si la conversión se dispara al abrir <code>/gracias</code>, cuentan las recargas, el botón de atrás y quien la abre desde el historial.</li>
<li><strong>El mismo paciente por tres canales.</strong> Escribe por WhatsApp, luego llama y al final llena el formulario. Son tres conversiones y una sola persona. Esto no se arregla en la plataforma: se arregla contando pacientes, no contactos.</li>
</ul>
<p><strong>Cómo detectarlo:</strong> toma una semana y compara las conversiones que reporta cada plataforma contra los mensajes, llamadas y formularios que de verdad recibió recepción. Si la plataforma tiene más que tu bandeja de entrada, hay duplicados.</p>

<h2>Error 2: medir cosas que no tienen que ver con pacientes</h2>
<p>Alcance, impresiones, likes, seguidores y clics son fáciles de subir, y por eso llenan tantos reportes. Ninguno se traduce por sí solo en una consulta.</p>
<p>Hay métricas más engañosas porque suenan a resultado:</p>
<ul>
<li><strong>Clic en el botón de WhatsApp.</strong> Mide que alguien tocó el botón, no que mandó un mensaje.</li>
<li><strong>Conversaciones iniciadas en Meta.</strong> Cuenta las conversaciones que empiezan después de 7 días sin actividad (${ext("https://en-gb.facebook.com/business/help/2038363993156008", "definición de Meta")}). Incluye a quien pregunta el precio y no vuelve a contestar.</li>
<li><strong>Llamadas desde el anuncio.</strong> Incluye las de cinco segundos, los números equivocados y los proveedores.</li>
</ul>
<p>Ninguna de estas métricas está mal como señal. El error es reportarlas como si fueran pacientes. La distancia entre un mensaje y una cita es tan grande que le dedicamos un artículo completo: <a href="${SITE}/blog/recibes-muchos-mensajes-pero-pocos-agendan">recibes muchos mensajes pero pocos agendan</a>.</p>
<table>
<thead><tr><th>Métrica</th><th>Qué mide en realidad</th><th>Para qué sirve</th></tr></thead>
<tbody>
<tr><td>Alcance e impresiones</td><td>Cuánta gente vio el anuncio</td><td>Revisar si el anuncio se está mostrando</td></tr>
<tr><td>Clics al sitio</td><td>Visitas a tu página</td><td>Revisar si la página carga y convence</td></tr>
<tr><td>Clic en WhatsApp</td><td>Toques al botón</td><td>Señal intermedia de interés</td></tr>
<tr><td>Conversación iniciada</td><td>Un primer mensaje tras 7 días sin hablar</td><td>Volumen de interés</td></tr>
<tr><td>Cita agendada</td><td>Un paciente con fecha y hora</td><td>Resultado</td></tr>
<tr><td>Cita atendida</td><td>Un paciente que llegó</td><td>El resultado real y la base del costo por paciente</td></tr>
</tbody>
</table>

<h2>Error 3: sumar lo que reporta cada plataforma</h2>
<p>Google Ads, Meta y Google Analytics usan reglas distintas para decidir a qué anuncio le toca una conversión. En Meta, según la configuración, una conversión se atribuye a quien hizo clic en los últimos 7 días o a quien solo vio el anuncio el día anterior (${ext("https://en-gb.facebook.com/business/help/460276478298895", "configuración de atribución")}). Google Ads tiene sus propios modelos y ventanas (${ext("https://support.google.com/google-ads/answer/6259715", "modelos de atribución")}), y Google Analytics recomienda el modelo basado en datos (${ext("https://support.google.com/analytics/answer/10596866", "atribución en GA4")}).</p>
<p>En la práctica: una paciente ve tu anuncio en Instagram, días después te busca en Google, hace clic en tu anuncio de búsqueda y agenda. Meta la cuenta. Google Ads también. Si sumas los dos reportes, tienes dos pacientes donde hay una.</p>
<p>La regla es sencilla: <strong>no sumes reportes de plataformas</strong>. Usa una sola fuente para el total (tu agenda o tu sistema de citas) y usa cada plataforma solo para comparar sus propias campañas entre sí.</p>

<h2>Error 4: enseñarle al algoritmo la señal equivocada</h2>
<p>Las campañas automáticas de Google y Meta buscan más de lo que les digas que es una conversión. Si la conversión es un clic en WhatsApp, te van a traer gente que hace clic en WhatsApp: barata, en volumen y muchas veces sin intención de agendar.</p>
<p>Por eso un costo por conversión que baja puede ser una mala noticia. Si la conversión principal es la equivocada, que baje su costo solo significa que el algoritmo encontró gente más barata que hace esa acción. Es una de las razones por las que <a href="${SITE}/blog/por-que-mis-anuncios-de-marketing-digital-no-funcionan">los anuncios parecen funcionar en el panel y no en la agenda</a>.</p>
<p>Google lo dice en su guía de conversiones sin conexión: lo recomendable es optimizar hacia el contacto calificado o el que se convirtió en cliente, no hacia cualquier contacto (${ext("https://support.google.com/google-ads/answer/2998031", "importación de conversiones")}).</p>

<h2>Error 5: no cerrar el ciclo con la agenda</h2>
<p>La mayoría de las cuentas deja de medir cuando llega el mensaje. Lo que pasa después, si agendó, si llegó y qué tratamiento se hizo, vive en la libreta de recepción, en el WhatsApp del consultorio o en la memoria de la asistente. La plataforma nunca se entera.</p>
<p>Sin ese dato no puedes saber lo único que importa: cuánto te cuesta un paciente en cada campaña. Y el algoritmo tampoco puede aprender a buscar más pacientes como los que sí llegaron.</p>
<p>Google tiene dos herramientas para cerrar ese ciclo: la <strong>importación de conversiones sin conexión</strong> (${ext("https://support.google.com/google-ads/answer/2998031", "guía")}) y las <strong>conversiones avanzadas para clientes potenciales</strong> (${ext("https://support.google.com/google-ads/answer/15713840", "guía")}), que te dejan avisarle a Google cuáles contactos terminaron en cita. Si las usas, comparte solo lo indispensable, nunca información clínica, y respeta tu aviso de privacidad. Lo explicamos en <a href="${SITE}/blog/marketing-medico-y-manejo-de-datos-sensibles">marketing médico y manejo de datos sensibles</a>.</p>

<h2>Cómo medir bien, paso a paso</h2>
<ol>
<li><strong>Define una sola conversión principal.</strong> La cita agendada, o el contacto calificado mientras todavía no puedas medir citas. Todo lo demás se queda como acción secundaria.</li>
<li><strong>Quita los duplicados.</strong> Una sola acción principal por evento, recuento en "Una" para contactos y el mismo <code>event_id</code> entre el Pixel y la API de Conversiones.</li>
<li><strong>Separa tus campañas en WhatsApp.</strong> Usa un enlace <code>wa.me</code> con un mensaje prellenado distinto para cada campaña (${ext("https://faq.whatsapp.com/5913398998672934", "cómo crear el enlace")}). Así recepción sabe de dónde vino cada chat sin preguntar.</li>
<li><strong>Separa tus llamadas.</strong> Un número de seguimiento por canal o, como mínimo, la extensión de llamada de Google Ads con su propio registro.</li>
<li><strong>Etiqueta tus enlaces con UTM.</strong> <code>utm_source</code>, <code>utm_medium</code> y <code>utm_campaign</code>, siempre en minúsculas, porque Google Analytics distingue mayúsculas (${ext("https://support.google.com/analytics/answer/10917952?hl=es-419", "guía de UTM")}). En Google Ads deja activo el etiquetado automático.</li>
<li><strong>Anota en recepción el origen de cada cita.</strong> Una columna en la agenda basta: canal y campaña, tomados del mensaje prellenado o de la pregunta "¿cómo nos encontró?".</li>
<li><strong>Devuelve las citas a las plataformas.</strong> Cuando tengas volumen suficiente, súbelas con la importación sin conexión para que el algoritmo optimice hacia pacientes, no hacia clics.</li>
</ol>

<h3>Los cinco números que deberías ver cada mes</h3>
<ul>
<li>Inversión por canal.</li>
<li>Contactos reales, sin duplicados.</li>
<li>Citas agendadas por campaña.</li>
<li>Citas atendidas.</li>
<li>Costo por paciente atendido: inversión entre citas atendidas.</li>
</ul>
<p>Si tu reporte no trae al menos los últimos tres, no te está diciendo si tu publicidad funciona.</p>

<h2>10 preguntas para auditar tu medición (o la de tu agencia)</h2>
<ol>
<li>¿Cuál es la conversión principal de cada campaña? ¿Es una cita o un contacto calificado?</li>
<li>¿Hay dos acciones principales midiendo lo mismo, por ejemplo la etiqueta de Google Ads y una importación de Analytics?</li>
<li>¿Las conversiones de contacto cuentan "Una" o "Cada una"?</li>
<li>Si usas Pixel y API de Conversiones, ¿comparten <code>event_id</code>?</li>
<li>¿La conversión se dispara al abrir una página de gracias que se puede recargar?</li>
<li>¿Las conversiones reportadas coinciden con los mensajes y llamadas que de verdad llegaron?</li>
<li>¿El reporte suma los resultados de Google y Meta como si no se traslaparan?</li>
<li>¿Cada campaña tiene su propio mensaje de WhatsApp, número o UTM?</li>
<li>¿Recepción anota de dónde vino cada cita?</li>
<li>¿Sabes cuánto te costó cada paciente atendido el mes pasado, por canal?</li>
</ol>
<p>Si contestas "no sé" a más de dos, el reporte que recibes no te está contando la historia completa. Casi nunca es mala fe: es configuración que nadie revisó.</p>

<h2>Qué esperar después de corregir la medición</h2>
<p>Lo más probable es que las conversiones bajen. No te asustes: es el número real apareciendo. A partir de ahí puedes comparar campañas de forma justa y mover el presupuesto hacia las que traen pacientes.</p>
<p>Dale tiempo antes de sacar conclusiones. Las campañas que cambian su conversión principal vuelven a aprender, y unas semanas de datos limpios dicen más que un mes de datos inflados. Explicamos los tiempos normales en <a href="${SITE}/blog/cuanto-tarda-en-dar-resultados-el-marketing-digital-medico">cuánto tarda en dar resultados el marketing médico</a>.</p>

<h2>Fuentes</h2>
<ul>
<li>${ext("https://support.google.com/google-ads/answer/3438531", "Google Ads: opciones de recuento de conversiones")}</li>
<li>${ext("https://support.google.com/google-ads/answer/2375435", "Google Ads: crear conversiones a partir de eventos de Google Analytics")}</li>
<li>${ext("https://support.google.com/google-ads/answer/17111689", "Google Ads: conversiones de varias fuentes")}</li>
<li>${ext("https://support.google.com/google-ads/answer/2998031", "Google Ads: importación de conversiones sin conexión")}</li>
<li>${ext("https://support.google.com/google-ads/answer/15713840", "Google Ads: conversiones avanzadas para clientes potenciales")}</li>
<li>${ext("https://support.google.com/google-ads/answer/6259715", "Google Ads: modelos de atribución")}</li>
<li>${ext("https://support.google.com/analytics/answer/10596866", "Google Analytics: introducción a la atribución")}</li>
<li>${ext("https://support.google.com/analytics/answer/10917952?hl=es-419", "Google Analytics: parámetros UTM")}</li>
<li>${ext("https://developers.facebook.com/documentation/ads-commerce/conversions-api/deduplicate-pixel-and-server-events", "Meta: eliminar duplicados entre el Pixel y la API de Conversiones")}</li>
<li>${ext("https://en-gb.facebook.com/business/help/2038363993156008", "Meta: conversaciones de mensajes iniciadas")}</li>
<li>${ext("https://en-gb.facebook.com/business/help/460276478298895", "Meta: configuración de atribución")}</li>
<li>${ext("https://faq.whatsapp.com/5913398998672934", "WhatsApp: cómo usar el enlace para chatear")}</li>
</ul>

<hr/>
<p><em>En <a href="${SITE}/">Activo Medical</a>, <a href="${SITE}/marketing-medico-tijuana/">agencia de marketing médico en Tijuana</a> y Guadalajara, manejamos <a href="${SITE}/google-ads-para-medicos/">Google Ads para médicos</a> con la medición conectada a la agenda (ver <a href="${SITE}/marketing-medico-tijuana/google-ads-medicos/">Google Ads en Tijuana</a> y <a href="${SITE}/marketing-medico-guadalajara/google-ads-medicos/">en Guadalajara</a>). Si quieres saber si tu reporte cuadra con tu agenda, revisamos tu cuenta contigo. Más guías en el <a href="${SITE}/blog/">blog</a>.</em></p>
`.trim();

const BROKERS_IMG = SITE + "/images/fotos/intermediario-asesorando-a-pacientes";

const BROKERS_BODY = `
<p>Si atiendes pacientes de Estados Unidos en Tijuana, es muy probable que un broker te haya ofrecido mandarte pacientes. Algunos médicos llenan buena parte de su agenda así, y tiene sentido que lo hagan: el broker ya tiene el anuncio, habla inglés, contesta a cualquier hora y le resuelve al paciente el cruce, el traslado y el hotel.</p>
<p>El problema no es el broker. Es depender de él. Cada paciente que llega por esa vía cuesta una comisión, llega con lo que alguien más le prometió y, cuando quiera volver o recomendarte, lo más probable es que vuelva a pasar por el broker. Este artículo explica qué cedes en ese trato y cómo empezar a llegar tú mismo al paciente del extranjero, sin romper de golpe con nadie.</p>

<h2>Qué es un broker de turismo médico</h2>
<p>Un broker, facilitador o agencia de turismo médico es un intermediario entre el paciente y el médico. Pone la publicidad en Estados Unidos o Canadá, recibe al interesado, le presenta opciones de cirujanos o clínicas y coordina la logística del viaje. A cambio cobra una comisión, que según el acuerdo sale del precio que paga el paciente, de lo que le paga la clínica o de las dos partes.</p>
<p>Para el paciente, el atractivo es claro: alguien que habla su idioma le arma todo el viaje. Para el médico, el atractivo es recibir pacientes sin invertir en publicidad. Esa segunda parte es la que conviene revisar con calma.</p>

<h2>Lo que cedes cuando tu agenda depende de un broker</h2>

<h3>Margen en cada paciente</h3>
<p>La comisión se paga por cada paciente, el primero y el número cien. La publicidad propia también cuesta, pero lo que construyes (tu sitio, tu ficha de Google, tus reseñas, tu contenido) sigue trabajando aunque dejes de pagar un anuncio. La comisión no deja nada construido.</p>

<h3>El control del mensaje</h3>
<p>El paciente conoce primero la versión del broker: el precio que le cotizó, los tiempos de recuperación que le explicó y lo que le dijo de ti. Si ese mensaje no coincide con lo que tú harías o dirías en consulta, la diferencia la enfrentas tú, frente al paciente, el día de la valoración.</p>

<h3>La relación con el paciente</h3>
<p>Los datos de contacto, el historial de la conversación y la confianza inicial se quedan del lado del broker. Cuando ese paciente quiere un segundo procedimiento o le recomienda tu trabajo a su hermana, muchas veces el camino vuelve a pasar por el intermediario, y vuelves a pagar comisión por alguien que ya te conocía.</p>

<h3>Tu reputación en línea</h3>
<p>Muchas reseñas y testimonios terminan en el perfil del broker, no en el tuyo. Es justo lo que un paciente nuevo revisa antes de decidir. La Sociedad Americana de Cirujanos Plásticos advierte que es difícil evaluar desde lejos las credenciales de un cirujano en el extranjero (${ext("https://www.plasticsurgery.org/news/articles/medical-tourism-what-you-need-to-know-about-traveling-for-plastic-surgery", "ASPS")}), así que el paciente informado busca tu nombre, tu certificación y tus reseñas. Si casi todo eso vive en la página de alguien más, tu prestigio trabaja para su marca.</p>

<h3>Tu agenda</h3>
<p>Si un solo broker te manda buena parte de tus pacientes, él decide cuántos llegan. Puede subir su comisión, empezar a mandar a otro cirujano o cambiar sus prioridades, y tu agenda cambia con él. Es la misma lógica que explicamos sobre los directorios médicos en <a href="${SITE}/blog/conviene-invertir-en-doctoralia-y-top-doctors">¿conviene invertir en Doctoralia y Top Doctors?</a>: rentas un canal que no es tuyo.</p>

<h2>Por qué te conviene más tu propia publicidad</h2>
<p>El paciente estadounidense que piensa operarse en Tijuana ya busca por su cuenta. Investiga, compara y desconfía, como explicamos en <a href="${SITE}/blog/como-navegan-pacientes-clinicas-tijuana-marketing-medico">cómo se comportan en línea los pacientes que buscan clínicas en Tijuana</a>. Los CDC, por ejemplo, le recomiendan revisar la formación y credenciales del médico y planear su seguimiento antes de viajar (${ext("https://www.cdc.gov/yellow-book/hcp/health-care-abroad/medical-tourism.html", "CDC Yellow Book")}). Ese paciente quiere hablar con quien lo va a operar, no solo con quien le vende el paquete.</p>
<p>Tu propia publicidad te pone frente a él en ese momento:</p>
<ul>
<li><strong>Cada paciente cuesta lo que cuesta tu anuncio, no un porcentaje fijo.</strong> Y conforme crece tu posicionamiento orgánico, una parte de los pacientes llega sin costo por clic.</li>
<li><strong>Tú explicas tu procedimiento, tu precio y tu recuperación</strong> con tus palabras, desde el primer mensaje.</li>
<li><strong>El paciente, su contacto y su recomendación se quedan contigo.</strong> El segundo procedimiento y el referido no pagan comisión.</li>
<li><strong>Las reseñas construyen tu nombre</strong> en Google, en tu sitio y en las respuestas de la inteligencia artificial, que cada vez más pacientes usan para elegir médico. Lo explicamos en <a href="${SITE}/blog/que-es-aeo-inteligencia-artificial-recomiende-consultorio-medico">qué es AEO y cómo lograr que la IA recomiende tu consultorio</a>.</li>
<li><strong>Puedes llegar al paciente del otro lado de la frontera.</strong> Google Ads permite mostrar tus anuncios a personas que están en San Diego, Los Ángeles o donde decidas, incluidas las que buscan servicios en Tijuana desde allá (${ext("https://support.google.com/google-ads/answer/1722038", "opciones de ubicación de Google Ads")}).</li>
</ul>
<p>Lo que sí exige es trabajo que el broker hoy hace por ti: atender en inglés, contestar rápido y acompañar al paciente con la logística. No es poco, pero es trabajo que se queda en tu consultorio.</p>

<h2>Broker o publicidad propia: la comparación</h2>
<table>
<thead><tr><th></th><th>Broker</th><th>Publicidad propia</th></tr></thead>
<tbody>
<tr><td>Costo por paciente</td><td>Comisión fija en cada caso</td><td>Inversión en anuncios y contenido, que baja conforme creces en orgánico</td></tr>
<tr><td>Quién habla primero con el paciente</td><td>El broker</td><td>Tu equipo</td></tr>
<tr><td>De quién es el contacto</td><td>Del broker</td><td>Tuyo</td></tr>
<tr><td>Dónde quedan las reseñas</td><td>Muchas veces en su perfil</td><td>En tu perfil de Google y tu sitio</td></tr>
<tr><td>Segundo procedimiento y referidos</td><td>Suelen volver a pasar por él</td><td>Llegan directo</td></tr>
<tr><td>Velocidad para arrancar</td><td>Inmediata</td><td>Semanas o meses, según el canal</td></tr>
<tr><td>Logística e inglés</td><td>La resuelve él</td><td>La resuelves tú o tu equipo</td></tr>
</tbody>
</table>

<h2>Qué necesitas para llegar tú mismo al paciente del extranjero</h2>
<ol>
<li><strong>Un sitio en inglés hecho para ese paciente</strong>, con tus credenciales, precios orientativos, cómo es el viaje y cómo es la recuperación. Ver <a href="${SITE}/paginas-web-para-medicos/">páginas web para médicos</a>.</li>
<li><strong>Tu perfil de Google Business completo</strong>, con fotos, servicios en inglés y reseñas de tus propios pacientes.</li>
<li><strong>Campañas de Google Ads dirigidas a las ciudades de donde vienen tus pacientes</strong>, separadas por procedimiento. Ver <a href="${SITE}/marketing-medico-tijuana/google-ads-medicos/">Google Ads para médicos en Tijuana</a>.</li>
<li><strong>Contenido que responda los miedos del paciente</strong>: seguridad, recuperación, cómo cruzar, qué pasa si hay una complicación.</li>
<li><strong>Alguien que conteste en inglés y rápido</strong>, por WhatsApp, teléfono y formulario. Si los mensajes llegan pero no agendan, revisa <a href="${SITE}/blog/recibes-muchos-mensajes-pero-pocos-agendan">recibes muchos mensajes pero pocos agendan</a>.</li>
<li><strong>Medición conectada a la agenda</strong>, para saber cuánto te cuesta cada paciente directo y compararlo con la comisión. Ver <a href="${SITE}/blog/errores-de-medicion-en-campanas-de-marketing-medico">por qué tus campañas reportan más pacientes de los que llegan a consulta</a>.</li>
</ol>
<p>Explicamos cada punto con más detalle en <a href="${SITE}/blog/atraer-pacientes-estados-unidos-consultorio-tijuana">cómo atraer pacientes de Estados Unidos a tu consultorio en Tijuana</a>.</p>

<h2>Cómo dejar de depender del broker, por etapas</h2>
<p>No hace falta cortar con nadie de un día para otro. Lo sensato es construir tu canal mientras el broker te sigue mandando pacientes, e ir cambiando la proporción.</p>
<ol>
<li><strong>Mide de dónde viene hoy tu agenda.</strong> Cuántos pacientes llegan por broker, cuántos directos y cuánto pagas de comisión al mes. Ese número es tu punto de comparación.</li>
<li><strong>Arma la base.</strong> Sitio en inglés, perfil de Google y un sistema para pedir reseñas a cada paciente, también a los que llegaron por broker, siempre que tu acuerdo lo permita.</li>
<li><strong>Empieza con un procedimiento.</strong> Lanza campañas propias para el tratamiento que más te deja y compara su costo por paciente contra la comisión.</li>
<li><strong>Recupera a tus pacientes.</strong> Dales un canal directo para su seguimiento, sus dudas y sus siguientes procedimientos, dentro de lo que permita tu contrato.</li>
<li><strong>Amplía lo que funcione.</strong> Conforme tus canales propios traigan pacientes a un costo menor que la comisión, sube su presupuesto y deja al broker como complemento, no como base.</li>
</ol>
<p>Cuenta con que el canal propio tarda en madurar, sobre todo la parte orgánica. Ver <a href="${SITE}/blog/cuanto-tarda-en-dar-resultados-el-marketing-digital-medico">cuánto tarda en dar resultados el marketing médico</a>.</p>

<h2>Preguntas para revisar tu acuerdo con un broker</h2>
<ul>
<li>¿Cuánto pagas por paciente y quién lo paga: tú, el paciente o los dos?</li>
<li>¿Hay exclusividad? ¿Puedes anunciarte por tu cuenta en las mismas ciudades?</li>
<li>¿De quién son los datos del paciente cuando termina el tratamiento?</li>
<li>¿Pagas comisión si ese paciente vuelve por otro procedimiento o te recomienda?</li>
<li>¿Qué precio y qué resultados le promete el broker al paciente sobre tu trabajo?</li>
<li>¿Dónde quedan las reseñas y las fotos de tus casos?</li>
<li>¿Qué pasa con tus pacientes si el acuerdo termina?</li>
</ul>
<p>Si varias respuestas te incomodan, no significa que el broker actúe de mala fe. Significa que el acuerdo está hecho para que el negocio crezca de su lado, y que te conviene construir el tuyo.</p>

<h2>Fuentes</h2>
<ul>
<li>${ext("https://www.cdc.gov/yellow-book/hcp/health-care-abroad/medical-tourism.html", "CDC Yellow Book: turismo médico")}</li>
<li>${ext("https://www.plasticsurgery.org/news/articles/medical-tourism-what-you-need-to-know-about-traveling-for-plastic-surgery", "American Society of Plastic Surgeons: lo que hay que saber antes de viajar para una cirugía")}</li>
<li>${ext("https://support.google.com/google-ads/answer/1722038", "Google Ads: opciones avanzadas de ubicación")}</li>
</ul>

<hr/>
<p><em>En <a href="${SITE}/">Activo Medical</a>, <a href="${SITE}/marketing-medico-tijuana/">agencia de marketing para médicos en Tijuana</a>, ayudamos a clínicas a llegar directo al paciente de Estados Unidos, con <a href="${SITE}/google-ads-para-medicos/">Google Ads</a>, <a href="${SITE}/seo-aeo-para-medicos/">SEO y AEO</a> y sitios en inglés, para <a href="${SITE}/marketing-cirujanos-plasticos-tijuana/">cirujanos plásticos</a>, <a href="${SITE}/marketing-dentistas-tijuana/">dentistas</a> y otras especialidades. Más guías en el <a href="${SITE}/blog/">blog</a>.</em></p>
`.trim();

export const LOCAL_POSTS = [
  {
    slug: "brokers-de-turismo-medico-vs-publicidad-propia",
    title: "Cómo depender menos de los brokers de cirugía sin perder pacientes del extranjero",
    seo_title: "Brokers de turismo médico vs. publicidad propia para clínicas",
    og_title: "Cómo depender menos de los brokers de cirugía sin perder pacientes del extranjero",
    excerpt: "Los brokers resuelven la logística y traen pacientes, pero cada uno cuesta una comisión y la relación se queda de su lado. Qué cedes y cómo llegar tú mismo al paciente de Estados Unidos.",
    meta_description: "Qué cedes cuando tu agenda depende de un broker de turismo médico y cómo llegar tú mismo, con tu propia publicidad, al paciente de Estados Unidos.",
    og_description: "Qué cedes con un broker de turismo médico y cómo llegar tú mismo al paciente de Estados Unidos.",
    category: "Turismo Médico",
    tags: ["Turismo médico", "Brokers", "Pacientes de Estados Unidos", "Tijuana", "Google Ads"],
    author: AUTHOR,
    hero_image: BROKERS_IMG + ".webp",
    hero_thumb: BROKERS_IMG + "-800.webp",
    og_image: BROKERS_IMG + "-og-1200x630.webp",
    canonical_url: "/blog/brokers-de-turismo-medico-vs-publicidad-propia",
    robots: "index,follow",
    twitter_card: "summary_large_image",
    locale: "es",
    read_time: 8,
    published_at: "2026-12-08T18:00:00.000Z",
    updated_at: "2026-12-08T18:00:00.000Z",
    body_html: BROKERS_BODY
  },
  {
    slug: "errores-de-medicion-en-campanas-de-marketing-medico",
    title: "Por qué tus campañas reportan más pacientes de los que llegan a consulta",
    seo_title: "Errores de medición que inflan los reportes de marketing médico",
    og_title: "Por qué tus campañas reportan más pacientes de los que llegan a consulta",
    excerpt: "Conversiones duplicadas, métricas que no son pacientes y plataformas que se adjudican la misma cita: los errores de medición que inflan los reportes de publicidad médica, incluso los de agencias.",
    meta_description: "Conversiones duplicadas, métricas que no son pacientes y plataformas que cuentan la misma cita. Cómo medir tus campañas médicas contra tu agenda real.",
    og_description: "Los errores de medición que inflan los reportes de publicidad médica y cómo medir tus campañas contra citas reales.",
    category: "Marketing Médico",
    tags: ["Medición", "Google Ads", "Meta Ads", "Conversiones", "WhatsApp"],
    author: AUTHOR,
    hero_image: IMG + ".webp",
    hero_thumb: IMG + "-800.webp",
    og_image: IMG + "-og-1200x630.webp",
    canonical_url: "/blog/errores-de-medicion-en-campanas-de-marketing-medico",
    robots: "index,follow",
    twitter_card: "summary_large_image",
    locale: "es",
    read_time: 9,
    published_at: "2026-12-08T16:00:00.000Z",
    updated_at: "2026-12-08T16:00:00.000Z",
    body_html: MEDICION_BODY
  }
];

const BY_SLUG = new Map(LOCAL_POSTS.map((p) => [p.slug, p]));

export function getLocalPost(slug) {
  return BY_SLUG.get(slug) || null;
}
