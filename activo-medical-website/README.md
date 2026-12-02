# Activo Medical Marketing: nuevo homepage

Sitio en HTML, CSS y JavaScript sin frameworks ni paso de build. La carpeta `site/` contiene los archivos públicos.

## Estructura

```
activo-medical-website/
├── site/                         ← el sitio (lo único que se publica)
│   ├── index.html                homepage (fuente de los bloques compartidos)
│   ├── blog/                     índice, plantilla de artículos y estilos del blog
│   ├── marketing-medico-tijuana/index.html
│   ├── marketing-medico-guadalajara/index.html
│   ├── favicon.ico, apple-touch-icon.png
│   ├── css/main.css
│   ├── js/main.js
│   ├── fonts/                    Activo Sans (woff2) + licencia OFL
│   ├── images/
│   │   ├── marca/                logo en vector (header y footer), favicons e ícono 512 del schema
│   │   ├── iconos/               social-sprite.svg (redes, WhatsApp, teléfono, correo)
│   │   ├── plataformas/          logos de la franja "Tu consulta, visible en cada plataforma"
│   │   ├── especialidades/       íconos de las tarjetas de especialidades
│   │   ├── servicios/            una imagen por servicio (el nombre = data-service del HTML)
│   │   ├── casos/                fotos de casos de éxito (+ versión -1320/-1560 para celular)
│   │   ├── banderas/             banderas del selector de lada (código ISO en minúsculas)
│   │   ├── ilustraciones/        3D y arte de secciones
│   │   ├── fotos/                fotos y capturas sueltas
│   │   └── mapa-donde-trabajamos.svg
│   └── video/                    video del hero + su póster
└── _not-committed/               ← solo en tu computadora (git lo ignora)
    ├── scripts/                  herramientas: sync-shared, build-nav, build-sitemaps, build-logo, build-icons, optimize-images, build-map, serve
    ├── design-source/            fuentes para regenerar archivos: Mannin (logo), isotipo ACTIVO, favicon
    ├── imagenes-originales/      fotos sin optimizar (las usa optimize-images.py)
    ├── mapa/                     countries-50m.json (lo usa build-map.py)
    ├── plataformas/              logos de plataformas descargados (color y una tinta) + LEEME
    └── seo-aeo-strategy/         keywords, guía de contenido y notas de Google
```

En el repo solo va lo que el sitio necesita para funcionar (`site/`). Todo lo demás vive en `_not-committed/`: herramientas, fuentes de diseño, originales pesados, datos que se pueden volver a bajar y notas. Si clonas el repo en otra computadora, esa carpeta no viene; solo hace falta para correr los scripts.

## Correrlo en local

Desde la raíz del repo:

```powershell
python activo-medical-website/_not-committed/scripts/serve.py
```

Abre http://127.0.0.1:8791. El servidor abre `/blog/` y usa la misma plantilla para cada `/blog/<slug>`. La vista de prueba lee los artículos publicados del endpoint público de Activo Medical.

## Convenciones

- **Bloques compartidos.** El head común (íconos, seguimiento, CSS y JS), el header, la franja de plataformas, el popup y el footer se editan solo en `site/index.html`, entre `<!-- shared:nombre -->` y `<!-- /shared:nombre -->`. Después se corre `python -I scripts/sync-shared.py`, que los copia a las plantillas que usan esos bloques y ajusta las rutas (`../`). Los enlaces a secciones que no existen en esa página (por ejemplo `#lista-servicios`) se mandan al homepage. Con `--check` solo avisa si alguna página quedó desactualizada.
- **Menú "Servicios" por ciudad.** El header está partido en dos bloques (`shared:header` y `shared:header-end`). Entre los dos va el menú "Servicios", marcado con `<!-- nav:servicios -->`, y cada página tiene el suyo:
  - En el homepage es un enlace a `#servicios`.
  - En las páginas de Tijuana (el hub y sus subpáginas) es un menú con SEO, Google Ads y Páginas web de Tijuana, más "Todos los servicios en Tijuana". Guadalajara tiene el suyo igual.
  - Las subpáginas que aún no existen en este sitio apuntan a su URL en vivo. Cuando se migre una, cambia su enlace en el menú de todas las páginas de esa ciudad.
- **"Ubicaciones"** está en el bloque compartido; para agregar una ciudad se edita solo en `site/index.html`.
- **Páginas de ciudad.** Lo que está fuera de los bloques compartidos es propio de cada ciudad y se edita en su archivo. El plan, las reglas para que no queden como gemelas y los pendientes están en `_not-committed/planes-paginas-ciudad/`.
- **Rutas relativas.** Las rutas en `index.html` son relativas a `site/` (en las páginas de ciudad llevan `../`); `main.js` arma las suyas desde la raíz del sitio (`asset()`), así que funciona en cualquier carpeta; dentro de `main.css` llevan `../` (por ejemplo `../fonts/...`). Así el sitio funciona en cualquier carpeta o dominio.
- **Caché.** Cada vez que cambies `main.css` o `main.js`, sube el número en `index.html` (`css/main.css?v=1` → `?v=2`).
- **Imágenes.**
  - WebP, con nombres en español y descriptivos (sirven para SEO).
  - Siempre con `width`, `height` y `alt`; el `alt` va vacío solo si la imagen es decorativa.
  - Las fotos grandes de casos llevan `srcset` con una versión para celular.
  - Antes de agregar una foto nueva, ponla en `_not-committed/imagenes-originales/`, agrégala a la lista de `_not-committed/scripts/optimize-images.py` y corre el script.
- **Tamaños responsivos.**
  - Desde 768px (tablet y escritorio), el sitio mantiene las proporciones de 1920×1080: `1rem` vale 16px a 1920 y baja con la pantalla hasta 11px.
  - El texto de lectura usa `max(15px, …)` para nunca bajar de 15px.
  - Debajo de 768px van los layouts de celular.
  - Los cortes están en `main.css`: `min-width: 768px` y `max-width: 47.99rem`.
- **Logo.** Es un solo SVG con el texto convertido a trazos. No se edita a mano: se regenera con `_not-committed/scripts/build-logo.py`.

## Scripts

Se corren desde esta carpeta (`activo-medical-website/`). Cada uno reproduce exactamente los archivos que hoy están en `site/`. `optimize-images.py` y `build-map.py` leen de `_not-committed/`, así que solo funcionan donde esté esa carpeta (el mapa se puede volver a bajar de https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json).

| Script | Qué hace | Necesita |
|---|---|---|
| `python -I _not-committed/scripts/build-logo.py` | Genera `images/marca/activo-medical-marketing(-white).svg` a partir del isotipo y la fuente Mannin | `pip install fonttools brotli uharfbuzz` |
| `python -I _not-committed/scripts/sync-shared.py` | Copia los bloques compartidos del homepage a las páginas de ciudad | solo Python |
| `python -I -X utf8 _not-committed/scripts/build-nav.py` | Escribe los dos menús del header. "Ubicaciones" (bloque `nav:ubicaciones`, solo en `site/index.html`; después corre `sync-shared.py` para copiarlo): una pestaña por país con dos ciudades, sus servicios y especialidades; los países y ciudades se editan en `COUNTRIES` del script. "Servicios" (bloque `nav:servicios`) en todas las páginas: los servicios con página, los demás grupos del catálogo con una línea cada uno (enlazan al listado completo), las especialidades y la tarjeta de auditoría. Las páginas de Tijuana y Guadalajara enlazan a las versiones de su ciudad. Si agregas un grupo a `shared:services-catalog`, el script se detiene hasta que le pongas su línea en `MORE`; `--check` solo avisa | solo Python |
| `python -I _not-committed/scripts/build-icons.py` | Genera `favicon.ico`, los PNG de favicon, el icono de Apple y el icono de schema con la A original en blanco sobre índigo | `pip install pillow` |
| `python -I _not-committed/scripts/optimize-images.py` | Redimensiona y comprime las fotos sin pérdida visible (PSNR ≥ 40 dB) | `pip install pillow` |
| `python -I -X utf8 _not-committed/scripts/build-sitemaps.py` | Genera `sitemap.xml` (solo páginas; el Worker agrega los artículos) y la página `mapa-del-sitio/` con páginas y artículos. Al publicar un artículo, agrégalo a `POSTS` y vuelve a correrlo, luego `sync-shared.py` | solo Python |
| `python -I _not-committed/scripts/build-map.py` | Genera el mapa de "Dónde trabajamos" (países y ciudades destacados) | solo Python |

## SEO, schema, seguimiento y formularios

- **Head.** Título, descripción, canonical, Open Graph y favicons ya están puestos. Las URLs absolutas (`og:image`, el logo y las imágenes del schema) dan por hecho que `site/` se publica en la raíz de `https://activomedical.com/`.
- **Schema** (JSON-LD en `index.html`):
  - `Organization` sin dirección de calle: Tijuana como ciudad, `areaServed` con los 13 países de "Dónde trabajamos", la ficha de Google Maps (CID) en `hasMap` y `sameAs`, y el horario en `contactPoint`.
  - `Person` (Joshua Ramírez), `WebSite`, `WebPage` y `FAQPage`.
  - Las preguntas del `FAQPage` y el horario tienen que coincidir con lo que se ve en la página. Si cambias el texto, cámbialo también en el schema.
- **Seguimiento.** GTM, Meta Pixel y Clarity usan los mismos IDs que el sitio actual y solo cargan en activomedical.com, así que en local no mandan visitas.
- **Eventos de GTM.** El rediseño reutiliza `GTM-WJL56FB8`. Los tags del paso 1, los errores y el envío del widget están guardados en el workspace del contenedor, pendientes de publicación.

  | Evento en `dataLayer` | Evento GA4 (`G-VMY8K1WCSL`) | Cuándo se envía |
  |---|---|---|
  | `form_start` | `form_start` | Primer foco en un campo del formulario |
  | `strategy_step_1_complete` | `strategy_step_1_complete` | El formulario del hero o de contacto pasa la validación y abre el popup |
  | `strategy_form_error` | `strategy_form_error` | El popup de asesoría muestra un error de validación o de envío |
  | `form_submit_success` | `form_sent` | El Worker confirma el envío de la solicitud de asesoría |
  | `whatsapp_widget_open` | `whatsapp_widget_open` | Se abre el widget |
  | `whatsapp_widget_submit_success` | `whatsapp_widget_form_sent` (guardado en el workspace de GTM) | El Worker confirma el envío del formulario del widget |
  | `whatsapp_click_verified` | `whatsapp_click` | El visitante activa el enlace a WhatsApp o el widget intenta abrir WhatsApp automáticamente |

  La etiqueta **GA4 - Evento - Formulario WhatsApp Enviado** usa el activador de evento personalizado **Evento - Formulario WhatsApp Enviado** (`whatsapp_widget_submit_success`). El parámetro `form_origin` usa `{{dlv - form_origin}}` y recibe `header_cta`, `floating_button` o `page_link`.
  Los eventos del embudo de asesoría y `form_sent` incluyen `form_origin`. `strategy_form_error` incluye además `error_type` (`validation` o `submission`). Las dimensiones de evento **Origen del formulario** y **Tipo de error del formulario** están registradas en GA4.
- **Formularios.** El popup de asesoría envía al mismo formulario de HubSpot que usa el sitio actual y el widget de WhatsApp envía sus contactos a Formspree. Ambos pasan por el Worker (`/api/leads/contact` y `/api/leads/whatsapp`).
  - Campos que envía: `firstname`, `phone` (lada y número), `email`, `especialidad` y `principal_reto`.
  - Si el reto es "Otro", va como `Otro: …`. Si HubSpot rechaza un campo opcional, reenvía el resto para no perder el contacto.
  - El navegador usa la clave pública del widget. El Worker usa el secreto `TURNSTILE_SECRET_KEY` para validar cada token, el dominio y la acción antes de reenviar los datos.
  - En la vista local, los envíos se simulan sin contactar a HubSpot ni a Formspree.

## Antes de publicar en activomedical.com

- [ ] Integrar las dos plantillas del blog con las rutas del Worker existente y mantener su proxy de CMS y renderizado inicial. El servidor de Python es para la vista local.
- [ ] Quitar `<meta name="robots" content="noindex, nofollow">` del homepage y de las páginas de ciudad.
- [ ] Páginas de ciudad: resolver los pendientes de `_not-committed/planes-paginas-ciudad/` (cifras de casos, inglés, condados de EE. UU., clientes en Guadalajara) y migrar también sus subpáginas de SEO, Google Ads y páginas web, que siguen con el diseño anterior.
- [ ] Publicar el Worker junto con el rediseño y publicar los cambios del workspace en GTM. Probar que el Worker rechaza tokens faltantes o inválidos. Verificar el primer paso y un error de validación desde hero y contacto, una entrega aprobada a HubSpot y otra a Formspree. Comprobar en GTM que los errores y el paso 1 se registran como eventos y que cada entrega activa su propio evento de lead.
- [ ] Revisar con HubSpot y Formspree las entradas directas que sigan activas para que los destinos también queden protegidos.
- [ ] Revisar las reglas de marca de los logos de plataformas (Google, OpenAI, Meta, TikTok). Las librerías liberan el SVG, pero los logos siguen siendo marcas registradas. El detalle y los enlaces están en `_not-committed/plataformas/LEEME.md`.
- [ ] El `build.js` de la raíz del repo publica `legacy/site/`. Para lanzar el rediseño, queda pendiente cambiar la fuente del build al `site/` de esta carpeta y validar las rutas que usa el Worker.
