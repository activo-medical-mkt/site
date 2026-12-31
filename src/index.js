import { handleLead } from "./leads.js";
import { LOCAL_POSTS, getLocalPost } from "./local-posts.js";
import { handleAgreement } from "./agreements.js";

const DEFAULT_CMS_API = "https://app.seermantic.com/api/posts";
const DEFAULT_PROJECT_ID = "65bb6d01";
const FALLBACK_IMAGE = "https://activomedical.com/images/fotos/equipo-quirurgico-en-quirofano-og-1200x630.webp";
const SITE_ORIGIN = "https://activomedical.com";

/**
 * The old site kept images under /Assets/. The new site uses /images/.
 * Old URLs that were indexed or shared redirect to their new equivalent.
 * (The email-signature files still live under /Assets/ in the new site.)
 */
const LEGACY_ASSETS = {
  "/Assets/profile.webp": "/images/fotos/joshua-ramirez-especialista-marketing-medico.webp",
  "/Assets/joshua-ramirez-especialista-marketing-medico.webp": "/images/fotos/joshua-ramirez-especialista-marketing-medico.webp",
  "/Assets/Images/agencia de marketing para profesionales de la salud.jpg": "/images/fotos/equipo-quirurgico-en-quirofano-og-1200x630.webp",
  "/Assets/Images/agencia de marketing para profesionales de la salud.webp": "/images/fotos/medico-usando-tableta-digital.webp",
  "/Assets/Images/medico-usando-tableta-digital-og-1200x630.webp": "/images/fotos/equipo-quirurgico-en-quirofano-og-1200x630.webp",
  "/Assets/Images/medico-usando-tableta-digital.webp": "/images/fotos/medico-usando-tableta-digital.webp",
  "/Assets/Images/google-ads-interface-6078ab3859a0f-scaled.webp": "/images/fotos/google-ads-crear-campana.webp",
  "/Assets/Images/google-ads-crear-campana.webp": "/images/fotos/google-ads-crear-campana.webp",
  "/Assets/Images/doctora-sonriendo-en-consultorio-800.webp": "/images/fotos/doctora-sonriendo-en-consultorio-800.webp",
  "/Assets/Logos/activo-logo-white.svg": "/images/marca/activo-medical-marketing-white.svg"
};


function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

/** Turn a CMS response (live or KV copy) into { title, description, image, raw }. */
function parsePost(data) {
  // Unwrap various response envelope shapes
  const raw = (data && (
    (data.post && typeof data.post === "object" ? data.post : null) ||
    (data.item && typeof data.item === "object" ? data.item : null) ||
    (data.data && typeof data.data === "object"
      ? (data.data.post || data.data.item || data.data)
      : null) ||
    data
  )) || {};

  const title = raw.seo_title || raw.seoTitle || raw.title || "";
  const description =
    raw.meta_description || raw.metaDescription ||
    raw.seo_description || raw.seoDescription ||
    raw.excerpt || raw.summary || "";
  const image =
    raw.og_image || raw.ogImage ||
    raw.social_image || raw.socialImage ||
    raw.hero_image || raw.heroImage ||
    raw.cover_image || raw.coverImage ||
    raw.image || "";

  if (!title) return { error: "no-title" };
  return { title, description, image, raw };
}

/**
 * Posts merged into a landing page: /blog/<slug> answers 301 to the page, and
 * the post is left out of the sitemap, blog lists and related articles even
 * while its CMS copy is still published.
 */
const RETIRED_POSTS = {
  "marketing-para-doctores-tijuana": "/marketing-medico-tijuana/",
  "seo-medico-tijuana-atraer-pacientes-google": "/marketing-medico-tijuana/seo-para-medicos/",
  "atraer-pacientes-estados-unidos-consultorio-tijuana": "/blog/turismo-medico-tijuana-atraer-pacientes"
};

const KV_PREFIX = "post:";

/**
 * KV free tier allows 1,000 list operations a day but 100,000 reads, so the
 * set of stored posts lives in one key (slug -> updated_at). Pages and the
 * cron read it; only the hourly reconcile (or a missing index) lists.
 * The key sits outside KV_PREFIX, so listing posts never returns it.
 */
const INDEX_KEY = "index:posts";

async function listPostIndex(kv) {
  const index = new Map();
  let cursor;
  do {
    const page = await kv.list({ prefix: KV_PREFIX, cursor });
    page.keys.forEach((k) => index.set(k.name.slice(KV_PREFIX.length), (k.metadata && k.metadata.updated_at) || ""));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return index;
}

/** slug -> updated_at for every post in KV: one read, or a list if the index is missing. */
async function readPostIndex(kv) {
  const stored = await kv.get(INDEX_KEY, "json").catch(() => null);
  if (stored && typeof stored === "object" && !Array.isArray(stored)) return new Map(Object.entries(stored));
  return listPostIndex(kv);
}

/** Sorted by slug, so the same set of posts always serializes the same way. */
function serializePostIndex(index) {
  return JSON.stringify(Object.fromEntries([...index].sort(([a], [b]) => a.localeCompare(b))));
}

function writePostIndex(kv, index) {
  return kv.put(INDEX_KEY, serializePostIndex(index));
}

/**
 * KV first. The CMS pushes changes through /api/revalidate (webhook) and the
 * 5-minute sync catches anything missed, so page views don't depend on the CMS,
 * whose Bot Fight Mode challenges requests that originate from Googlebot. The
 * live CMS is only asked on a KV miss (e.g. a post published seconds ago).
 */
async function fetchPost(slug, env, ctx) {
  const local = getLocalPost(slug);
  if (local) return parsePost(local);
  const kv = env.POSTS_CACHE;
  if (kv) {
    try {
      const cached = await kv.get(KV_PREFIX + slug, "json");
      if (cached) {
        const post = parsePost(cached);
        if (!post.error) return post;
      }
    } catch (_) {}
  }
  const live = await fetchLivePost(slug, env);
  if (kv && live && !live.error && !live.notFound) {
    ctx.waitUntil(storePost(kv, slug, live.data).catch(() => {}));
  }
  return live;
}

function storePost(kv, slug, data) {
  return kv.put(KV_PREFIX + slug, JSON.stringify(data), {
    metadata: { updated_at: String((data && data.updated_at) || "") }
  });
}

/** Re-fetch one post from the CMS (no caches) and update or remove its KV copy. */
async function syncPost(slug, env, index) {
  const live = await fetchLivePost(slug, env, { fresh: true });
  if (live.notFound) {
    await env.POSTS_CACHE.delete(KV_PREFIX + slug);
    if (index) index.delete(slug);
    return "deleted";
  }
  if (live.error) throw new Error(String(live.error).slice(0, 160));
  await storePost(env.POSTS_CACHE, slug, live.data);
  if (index) index.set(slug, String((live.data && live.data.updated_at) || ""));
  return "stored";
}

/**
 * Cron: store new/changed posts and drop unpublished ones. Only posts whose
 * updated_at differs from the KV copy are fetched and written, which keeps a
 * 5-minute schedule well inside the KV free tier.
 */
async function syncAllPosts(env, { reconcile = false } = {}) {
  const kv = env.POSTS_CACHE;
  const token = String(env.CMS_PUBLIC_TOKEN || "").trim();
  if (!kv || !token) return;
  const apiBase = String(env.CMS_API_BASE || DEFAULT_CMS_API).replace(/\/+$/, "");
  const projectId = String(env.CMS_PROJECT_ID || DEFAULT_PROJECT_ID);
  const headers = { accept: "application/json", "user-agent": "ActivoMedical-Site-Worker/1.0", "x-cms-public-token": token };

  const listed = new Map(); // slug -> updated_at
  for (let page = 1; page <= 50; page++) {
    const res = await fetch(`${apiBase}?projectId=${encodeURIComponent(projectId)}&page=${page}&per_page=50`, { headers, cf: { cacheTtl: -1 } });
    if (!res.ok) throw new Error("list failed: " + res.status);
    const data = await res.json();
    const posts = data.posts || data.items || [];
    posts.forEach((p) => p && p.slug && !listed.has(p.slug) && listed.set(p.slug, String(p.updated_at || "")));
    if (posts.length < 50 || listed.size >= (data.total || Infinity)) break;
  }

  // slug -> updated_at of the KV copies. The hourly run lists the real keys
  // (catching posts stored on a page-view miss); the others read the index.
  const before = await kv.get(INDEX_KEY, "text").catch(() => null);
  let known = null;
  if (!reconcile && before) {
    try { known = new Map(Object.entries(JSON.parse(before))); } catch (_) {}
  }
  if (!known) known = await listPostIndex(kv);

  let stored = 0, deleted = 0, failed = 0;
  for (const [slug, updatedAt] of listed) {
    // Without updated_at we can't detect edits; only fill missing posts (webhooks cover edits).
    if (known.has(slug) && (!updatedAt || known.get(slug) === updatedAt)) continue;
    try {
      await syncPost(slug, env, known);
      stored++;
    } catch (e) {
      failed++;
      console.error("syncAllPosts " + slug + ": " + e.message);
    }
  }
  for (const slug of [...known.keys()]) {
    if (!listed.has(slug)) {
      await kv.delete(KV_PREFIX + slug);
      known.delete(slug);
      deleted++;
    }
  }
  // Write only when it changed: KV writes are capped at 1,000 a day too.
  if (serializePostIndex(known) !== before) await writePostIndex(kv, known);
  console.log(`syncAllPosts: ${listed.size} published, ${stored} stored, ${deleted} deleted, ${failed} failed${reconcile ? " (reconcile)" : ""}`);
}

/**
 * /sitemap.xml = the static sitemap (pages) + one entry per published post in
 * KV, so new posts are listed automatically. lastmod comes from the CMS
 * updated_at stored with each KV copy.
 */
async function handleSitemap(request, env) {
  const base = await env.ASSETS.fetch(new URL("/sitemap.xml", request.url));
  if (!base.ok) return base;
  let xml = await base.text();

  const index = env.POSTS_CACHE ? await readPostIndex(env.POSTS_CACHE) : new Map();
  LOCAL_POSTS.forEach((p) => index.set(p.slug, p.updated_at || p.published_at || ""));
  const entries = [];
  for (const [slug, updatedAt] of index) {
    if (!/^[a-z0-9-]+$/i.test(slug) || RETIRED_POSTS[slug]) continue;
    const updated = String(updatedAt || "").slice(0, 10);
    entries.push(
      "  <url>\n" +
      `    <loc>${SITE_ORIGIN}/blog/${slug}</loc>\n` +
      `    <xhtml:a href="${SITE_ORIGIN}/blog/${slug}">${SITE_ORIGIN}/blog/${slug}</xhtml:a>\n` +
      (/^\d{4}-\d{2}-\d{2}$/.test(updated) ? `    <lastmod>${updated}</lastmod>\n` : "") +
      "    <changefreq>monthly</changefreq>\n" +
      "    <priority>0.7</priority>\n" +
      "  </url>\n"
    );
  }

  xml = xml.replace("</urlset>", entries.join("") + "</urlset>");
  return new Response(xml, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300"
    }
  });
}

async function safeEqual(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b))
  ]);
  return crypto.subtle.timingSafeEqual(x, y);
}

/**
 * CMS webhook: POST {"projectId", "slugs": [...]} with x-cms-webhook-secret.
 * Answers 502 if any slug failed so the CMS retries.
 */
async function handleRevalidate(request, env) {
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
  const expected = String(env.CMS_WEBHOOK_SECRET || "");
  const provided = request.headers.get("x-cms-webhook-secret") || "";
  if (!expected || !env.POSTS_CACHE || !(await safeEqual(provided, expected))) {
    return json({ error: "unauthorized" }, 401);
  }
  let body;
  try {
    body = await request.json();
  } catch (_) {
    return json({ error: "invalid json" }, 400);
  }
  const projectId = String(env.CMS_PROJECT_ID || DEFAULT_PROJECT_ID);
  if (body.projectId && String(body.projectId) !== projectId) {
    return json({ error: "unknown project" }, 400);
  }
  const slugs = (Array.isArray(body.slugs) ? body.slugs : [])
    .map(String)
    .filter((slug) => /^[a-z0-9-]{1,160}$/i.test(slug))
    .slice(0, 20);

  const results = {};
  let failed = false;
  const index = slugs.length ? await readPostIndex(env.POSTS_CACHE) : null;
  for (const slug of slugs) {
    try {
      results[slug] = await syncPost(slug, env, index);
    } catch (e) {
      results[slug] = "error: " + e.message;
      failed = true;
    }
  }
  if (index) await writePostIndex(env.POSTS_CACHE, index);
  POST_INDEX = { at: 0, posts: null };
  return json({ ok: !failed, results }, failed ? 502 : 200);
}

/**
 * Fetch just the meta fields needed for OG tags from the CMS.
 * Returns null on any error so the caller can fall back to plain asset serving.
 */
async function fetchLivePost(slug, env, { fresh = false } = {}) {
  const token = String(env.CMS_PUBLIC_TOKEN || "").trim();
  if (!token) return { error: "no-token" };

  const apiBase = String(env.CMS_API_BASE || DEFAULT_CMS_API).replace(/\/+$/, "");
  const projectId = String(env.CMS_PROJECT_ID || DEFAULT_PROJECT_ID);
  const apiUrl = `${apiBase}/${encodeURIComponent(slug)}?projectId=${encodeURIComponent(projectId)}`;

  try {
    // Retry once on network errors / 429 / 5xx so a transient CMS hiccup
    // doesn't leave a crawler with an empty shell.
    let res;
    let lastErr = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        res = await fetch(apiUrl, {
          headers: {
            "accept": "application/json",
            "user-agent": "ActivoMedical-Site-Worker/1.0",
            "x-cms-public-token": token
          },
          // Cache only successful lookups. A bare cacheTtl applies to every
          // status, so one transient CMS error was being cached for 5 minutes
          // and replayed on the retry. The retry bypasses the cache entirely.
          cf: attempt === 0 && !fresh
            ? { cacheEverything: true, cacheTtlByStatus: { "200-299": 300, "404": 60, "400-403": -1, "405-599": -1 } }
            : { cacheTtl: -1 }
        });
        if (res.status !== 429 && res.status < 500) break;
      } catch (e) {
        res = null;
        lastErr = String((e && e.message) || e).slice(0, 80);
      }
    }
    if (!res) return { error: "fetch-failed: " + lastErr };
    if (res.status === 404) return { notFound: true };
    if (!res.ok) {
      let detail = "";
      try { detail = (await res.text()).replace(/\s+/g, " ").slice(0, 300); } catch (_) {}
      const h = ["cf-mitigated", "server", "cf-ray", "content-type"].map(k => k + "=" + res.headers.get(k)).join(" ");
      return { error: "cms-status-" + res.status + " [" + h + "] " + detail };
    }

    const data = await res.json();
    const parsed = parsePost(data);
    if (!parsed.error) parsed.data = data;
    return parsed;
  } catch (e) {
    return { error: "exception: " + String((e && e.message) || e).slice(0, 80) };
  }
}

/**
 * Use HTMLRewriter to bake OG / Twitter meta tags into the static shell
 * before the response leaves the edge — so Facebook's crawler sees them
 * without needing to execute JavaScript.
 */
function injectOgTags(htmlRes, post, slug, relatedPosts) {
  // No trailing slash: matches the sitemap and every internal link.
  const canonical = `${SITE_ORIGIN}/blog/${slug}`;
  const pageTitle = post.title
    ? post.title + " | Activo Medical Marketing"
    : "Blog de Marketing Médico | Activo Medical Marketing";
  const desc = post.description || "Estrategias de marketing digital para médicos y clínicas en México.";
  const image = post.image || FALLBACK_IMAGE;

  /** Shorthand handler that sets a single attribute */
  function attr(name, value) {
    return { element(el) { el.setAttribute(name, value); } };
  }

  return new HTMLRewriter()
    .on("#post-title-tag",       { element(el) { el.setInnerContent(pageTitle); } })
    .on("#post-meta-desc",       attr("content", desc))
    .on("#post-canonical",       attr("href", canonical))
    // The bare shell says noindex; a real post is indexable.
    .on("#post-robots",          attr("content", "index,follow,max-image-preview:large"))
    .on("#post-hreflang-en",    attr("href", canonical))
    .on("#post-hreflang-default",attr("href", canonical))
    .on("#post-og-title",        attr("content", pageTitle))
    .on("#post-og-desc",         attr("content", desc))
    .on("#post-og-url",          attr("content", canonical))
    .on("#post-og-image",        attr("content", image))
    .on("#post-twitter-title",   attr("content", pageTitle))
    .on("#post-twitter-desc",    attr("content", desc))
    .on("#post-twitter-image",   attr("content", image))
    .on("#post-cat-tag",         { element(el) { if (post.raw) el.setInnerContent(String(post.raw.category || "")); } })
    .on("#post-title",           { element(el) { if (post.raw) el.setInnerContent(String(post.raw.title || post.title)); } })
    .on("#post-excerpt",         { element(el) { if (post.raw) el.setInnerContent(String(post.raw.excerpt || "")); } })
    .on("#postArticle",          { element(el) {
      if (post.raw && post.raw.body_html) el.setInnerContent(`<div class="post-body">${post.raw.body_html}</div>`, { html: true });
      // Crawlable links to related posts (replaced by the page script once it renders the cards).
      if (relatedPosts && relatedPosts.length) el.append(postLinksHtml(relatedPosts, "Artículos relacionados"), { html: true });
    } })
    .on("#postBreadcrumbJsonLd", { element(el) {
      if (!post.raw) return;
      el.setInnerContent(safeJson({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Inicio", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_ORIGIN}/blog/` },
          { "@type": "ListItem", position: 3, name: String(post.raw.title || post.title), item: canonical }
        ]
      }), { html: true });
    } })
    .on("#postSchemaJsonLd",     { element(el) { if (post.raw) el.setInnerContent(safeJson(articleSchema(post, canonical)), { html: true }); } })
    .on("head",                  { element(el) { if (post.raw) el.append(`<script>window.__CMS_SSR_POST__=${safeJson(relatedPosts ? { ...post.raw, related: relatedPosts.map(cardForRelated) } : post.raw)};</script>`, { html: true }); } })
    .transform(htmlRes);
}

/**
 * The site owns its identity in structured data: whatever the CMS sends, the
 * Article points at this canonical, is published by Activo Medical Marketing
 * (linked to the home page Organization), is in Spanish, and has an author URL.
 */
function articleSchema(post, canonical) {
  const raw = post.raw || {};
  const base = raw.schema_jsonld && typeof raw.schema_jsonld === "object" && !Array.isArray(raw.schema_jsonld)
    ? { ...raw.schema_jsonld }
    : {};
  delete base.keywords; // CMS fills this with the article's H2 headings
  const author = base.author && typeof base.author === "object" && !Array.isArray(base.author) ? base.author : {};
  return {
    ...base,
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: base.headline || raw.title || post.title,
    description: base.description || post.description || undefined,
    image: base.image && base.image.length ? base.image : (post.image ? [post.image] : [FALLBACK_IMAGE]),
    datePublished: base.datePublished || raw.published_at || undefined,
    dateModified: base.dateModified || raw.updated_at || base.datePublished || raw.published_at || undefined,
    url: canonical,
    mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
    inLanguage: "es",
    author: authorSchema(author.name || (raw.author && raw.author.name) || ""),
    publisher: {
      "@type": "Organization",
      "@id": `${SITE_ORIGIN}/#organization`,
      name: "Activo Medical Marketing",
      url: `${SITE_ORIGIN}/`,
      logo: { "@type": "ImageObject", "@id": `${SITE_ORIGIN}/#logo`, url: `${SITE_ORIGIN}/images/marca/activo-icono-512.png`, width: 512, height: 512 }
    }
  };
}

/**
 * Joshua's author entity. Same @id as the founder on the home and landing
 * pages, so search engines and AI systems resolve every byline to one person
 * with his credentials. Other authors keep a plain Person.
 */
const AUTHOR_ID = `${SITE_ORIGIN}/#joshua-ramirez`;
function authorSchema(name) {
  const normalized = String(name || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  if (normalized && normalized !== "joshua ramirez") {
    return { "@type": "Person", name };
  }
  return {
    "@type": "Person",
    "@id": AUTHOR_ID,
    name: "Joshua Ramírez",
    jobTitle: "Especialista en Marketing Digital para el Sector Salud",
    url: `${SITE_ORIGIN}/#nosotros`,
    image: `${SITE_ORIGIN}/images/fotos/joshua-ramirez-especialista-marketing-medico.webp`,
    worksFor: { "@id": `${SITE_ORIGIN}/#organization` },
    sameAs: ["https://www.linkedin.com/in/joshuaramirez-l/"],
    alumniOf: { "@type": "CollegeOrUniversity", name: "Universidad Xochicalco" },
    knowsAbout: ["Marketing médico", "SEO", "Google Ads", "SEO local", "Search Marketing"],
    hasCredential: [
      {
        "@type": "EducationalOccupationalCredential",
        credentialCategory: "degree",
        name: "Maestría en Mercadotecnia",
        recognizedBy: { "@type": "CollegeOrUniversity", name: "Universidad Xochicalco" }
      },
      { "@type": "EducationalOccupationalCredential", credentialCategory: "degree", name: "Licenciatura en Administración de Empresas" },
      { "@type": "EducationalOccupationalCredential", credentialCategory: "degree", name: "Licenciatura en Comercio Internacional" },
      { "@type": "EducationalOccupationalCredential", credentialCategory: "certification", name: "Google Ads Certification" },
      { "@type": "EducationalOccupationalCredential", credentialCategory: "certification", name: "Google Analytics 4 Certification" }
    ]
  };
}

/** Shape the page script expects for each related post. */
function cardForRelated(p) {
  return {
    slug: p.slug, title: p.title, excerpt: p.excerpt || "", category: p.category || "",
    hero_image: p.hero_image || "", published_at: p.published_at || "",
    author: { name: (p.author && p.author.name) || "", avatar: (p.author && p.author.avatar) || "" }
  };
}

/** JSON safe to embed inside an inline <script>. */
function safeJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/* ------------------------------------------------------------------------
 * Post index + topical related posts (internal linking)
 * ---------------------------------------------------------------------- */
const STOPWORDS = new Set(("de la el los las un una unos unas y o u e en a al del por para con sin sobre entre que se su sus es son " +
  "como mas pero si no lo le les ya muy tu tus mi mis nos te me este esta estos estas ese esa eso cuando donde quien cual cuales " +
  "tiene tienen hacer hace puede pueden ser fue han hay vs the and for").split(" "));

function tokens(text) {
  return String(text || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

let POST_INDEX = { at: 0, posts: null };

/** All published posts from KV (newest first), cached briefly per isolate. */
async function getAllPosts(env) {
  const kv = env.POSTS_CACHE;
  if (!kv) return [...LOCAL_POSTS];
  if (POST_INDEX.posts && Date.now() - POST_INDEX.at < 60000) return POST_INDEX.posts;
  const names = [...(await readPostIndex(kv)).keys()].filter((slug) => !getLocalPost(slug) && !RETIRED_POSTS[slug]).map((slug) => KV_PREFIX + slug);
  const posts = (await Promise.all(names.map((n) => kv.get(n, "json").catch(() => null))))
    .map((d) => (d ? parsePost(d) : null))
    .filter((p) => p && !p.error && p.raw && p.raw.slug)
    .map((p) => p.raw)
    .concat(LOCAL_POSTS);
  posts.sort((a, b) => String(b.published_at || "").localeCompare(String(a.published_at || "")));
  POST_INDEX = { at: Date.now(), posts };
  return posts;
}

/**
 * Three related posts per post by topical overlap (title, tags, slug), with a
 * penalty for posts that already have many inbound links so that every post
 * ends up linked from somewhere. Deterministic: same input, same output.
 */
function assignRelated(posts) {
  const docs = posts.map((p) => ({
    slug: p.slug,
    set: new Set([...tokens(p.title), ...tokens(p.slug), ...(p.tags || []).flatMap(tokens)])
  }));
  const df = new Map();
  docs.forEach((d) => d.set.forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
  const idf = (w) => Math.log(1 + docs.length / (df.get(w) || 1));
  const inbound = new Map(docs.map((d) => [d.slug, 0]));
  const result = new Map();
  [...docs].sort((a, b) => a.slug.localeCompare(b.slug)).forEach((d) => {
    const scored = docs.filter((o) => o.slug !== d.slug).map((o) => {
      let score = 0;
      o.set.forEach((w) => { if (d.set.has(w)) score += idf(w); });
      return { slug: o.slug, score: score - 0.6 * inbound.get(o.slug) };
    }).sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));
    const pick = scored.slice(0, 3).map((x) => x.slug);
    pick.forEach((slug) => inbound.set(slug, inbound.get(slug) + 1));
    result.set(d.slug, pick);
  });

  // Repair pass: a post nobody picked takes the slot of the weakest pick of the
  // most similar post, as long as that slot's target stays linked at least once.
  const sim = (a, b) => { let t = 0; a.set.forEach((w) => { if (b.set.has(w)) t += idf(w); }); return t; };
  const bySlugDoc = new Map(docs.map((d) => [d.slug, d]));
  for (const orphan of docs.filter((d) => inbound.get(d.slug) === 0)) {
    const candidates = docs.filter((d) => d.slug !== orphan.slug)
      .sort((a, b) => sim(b, orphan) - sim(a, orphan) || a.slug.localeCompare(b.slug));
    for (const src of candidates) {
      const picks = result.get(src.slug);
      const weakest = [...picks].sort((x, y) => sim(src, bySlugDoc.get(x)) - sim(src, bySlugDoc.get(y)))[0];
      if (inbound.get(weakest) >= 2) {
        picks[picks.indexOf(weakest)] = orphan.slug;
        inbound.set(weakest, inbound.get(weakest) - 1);
        inbound.set(orphan.slug, 1);
        break;
      }
    }
  }
  return result;
}

const SR_ONLY = "position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0";

function escHtml(v) {
  return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Plain list of post links for crawlers (visually hidden; the page script replaces it). */
function postLinksHtml(posts, heading) {
  if (!posts.length) return "";
  return `<div style="${SR_ONLY}"><h2>${escHtml(heading)}</h2><ul>` +
    posts.map((p) => `<li><a href="/blog/${escHtml(p.slug)}">${escHtml(p.title)}</a> - ${escHtml(p.excerpt || "")}</li>`).join("") +
    "</ul></div>";
}

/** Blog index: put every post's link in the HTML (the grid itself is filled by JS). */
async function renderBlogIndex(htmlRes, env) {
  const posts = await getAllPosts(env).catch(() => []);
  if (!posts.length) return htmlRes;
  const html = postLinksHtml(posts, "Todos los artículos del blog");
  return new HTMLRewriter()
    .on("#blogGrid", { element(el) { el.append(html, { html: true }); } })
    .transform(htmlRes);
}

/**
 * Articles shown on each landing/service page ("Artículos relacionados").
 * The slugs are editorial; title, cover, excerpt and date are read from the
 * CMS copies in KV on every request, so they never go stale. The static HTML
 * keeps the same cards as a fallback.
 */
const PAGE_ARTICLES = {
  "/marketing-cirujanos-plasticos-tijuana/": ["turismo-medico-tijuana-atraer-pacientes", "como-navegan-pacientes-clinicas-tijuana-marketing-medico", "brokers-de-turismo-medico-vs-publicidad-propia"],
  "/marketing-dentistas-tijuana/": ["turismo-medico-tijuana-atraer-pacientes", "brokers-de-turismo-medico-vs-publicidad-propia", "como-navegan-pacientes-clinicas-tijuana-marketing-medico"],
  "/marketing-medico-guadalajara/google-ads-medicos/": ["por-que-mis-anuncios-de-marketing-digital-no-funcionan", "recibes-muchos-mensajes-pero-pocos-agendan", "cuanto-tarda-en-dar-resultados-el-marketing-digital-medico"],
  "/marketing-medico-guadalajara/": ["que-tipo-de-marketing-le-conviene-a-tu-consultorio", "que-es-aeo-inteligencia-artificial-recomiende-consultorio-medico", "cuanto-tarda-en-dar-resultados-el-marketing-digital-medico"],
  "/marketing-medico-guadalajara/paginas-web-para-medicos/": ["marketing-medico-y-manejo-de-datos-sensibles", "conviene-invertir-en-doctoralia-y-top-doctors", "como-navegan-pacientes-clinicas-tijuana-marketing-medico"],
  "/marketing-medico-guadalajara/seo-para-medicos/": ["que-es-aeo-inteligencia-artificial-recomiende-consultorio-medico", "como-navegan-pacientes-clinicas-tijuana-marketing-medico", "cuanto-tarda-en-dar-resultados-el-marketing-digital-medico"],
  "/marketing-medico-tijuana/google-ads-medicos/": ["por-que-mis-anuncios-de-marketing-digital-no-funcionan", "recibes-muchos-mensajes-pero-pocos-agendan", "turismo-medico-tijuana-atraer-pacientes"],
  "/marketing-medico-tijuana/": ["turismo-medico-tijuana-atraer-pacientes", "que-tipo-de-marketing-le-conviene-a-tu-consultorio", "recibes-muchos-mensajes-pero-pocos-agendan"],
  "/marketing-medico-tijuana/paginas-web-para-medicos/": ["marketing-medico-y-manejo-de-datos-sensibles", "conviene-invertir-en-doctoralia-y-top-doctors", "como-navegan-pacientes-clinicas-tijuana-marketing-medico"],
  "/seo-aeo-para-medicos/": ["que-es-aeo-inteligencia-artificial-recomiende-consultorio-medico", "cuanto-tarda-en-dar-resultados-el-marketing-digital-medico", "conviene-invertir-en-doctoralia-y-top-doctors"],
  "/marketing-medico-tijuana/seo-para-medicos/": ["como-navegan-pacientes-clinicas-tijuana-marketing-medico", "que-es-aeo-inteligencia-artificial-recomiende-consultorio-medico", "cuanto-tarda-en-dar-resultados-el-marketing-digital-medico"]
};

function relatedCatClass(category) {
  const k = String(category || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (k.includes("seo")) return "recent-post-cat--seo";
  if (k.includes("turismo")) return "recent-post-cat--turismo";
  if (k.includes("reputacion")) return "recent-post-cat--reputacion";
  return "recent-post-cat--default";
}

function relatedCardHtml(p) {
  const href = "/blog/" + escHtml(p.slug);
  const cover = p.hero_thumb || p.hero_image;
  const media = cover
    ? `<img src="${escHtml(cover)}" alt="Portada del artículo: ${escHtml(p.title)}" width="640" height="420" loading="lazy" decoding="async">`
    : '<div class="recent-post-media-fallback"></div>';
  let date = "";
  try { date = new Date(p.published_at).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }); } catch (_) {}
  return `<article class="recent-post-card"><a class="recent-post-media" href="${href}" tabindex="-1" aria-hidden="true">${media}</a>` +
    `<div class="recent-post-body"><span class="recent-post-cat ${relatedCatClass(p.category)}">${escHtml(p.category || "Blog")}</span>` +
    `<h3 class="recent-post-title"><a href="${href}">${escHtml(p.title)}</a></h3>` +
    `<p class="recent-post-excerpt">${escHtml(String(p.excerpt || "").replace(/\s+/g, " ").trim())}</p>` +
    `<div class="recent-post-meta">${escHtml(date)}</div></div></article>`;
}

/** Fill #related-articles-grid from the CMS copies; leave the static cards if nothing is available. */
async function renderRelatedArticles(htmlRes, slugs, env) {
  const all = await getAllPosts(env).catch(() => []);
  const bySlug = new Map(all.map((p) => [p.slug, p]));
  const picks = slugs.map((slug) => bySlug.get(slug)).filter(Boolean);
  if (!picks.length) return htmlRes;
  const html = picks.map(relatedCardHtml).join("");
  return new HTMLRewriter()
    .on("#related-articles-grid", { element(el) { el.setInnerContent(html, { html: true }); } })
    .transform(htmlRes);
}

/** Home page card: same markup as the static cards in index.html. */
function homeCardHtml(p) {
  const href = "blog/" + escHtml(p.slug);
  const cover = p.hero_image || p.hero_thumb;
  const img = cover ? `<img src="${escHtml(cover)}" alt="" width="1600" height="900" loading="lazy" decoding="async">` : "";
  const iso = String(p.published_at || "").slice(0, 10);
  let date = "";
  try { date = new Date(iso + "T12:00:00Z").toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(".", ""); } catch (_) {}
  return `<article class="article-card"><a href="${href}">${img}<div class="article-copy">` +
    (iso ? `<time datetime="${escHtml(iso)}">${escHtml(date)}</time>` : "") +
    `<h3>${escHtml(p.title)}</h3><p>${escHtml(String(p.excerpt || "").replace(/\s+/g, " ").trim())}</p></div></a></article>`;
}

/** Home page: "Artículos recientes" shows the three newest posts; the static cards stay if the CMS is unavailable. */
async function renderHome(htmlRes, env) {
  const posts = (await getAllPosts(env).catch(() => [])).slice(0, 3);
  if (posts.length < 3) return htmlRes;
  const html = posts.map(homeCardHtml).join("");
  return new HTMLRewriter()
    .on("#articulos-recientes .articles-grid", { element(el) { el.setInnerContent(html, { html: true }); } })
    .transform(htmlRes);
}

/** llms.txt = static file + one line per published post. */
async function handleLlmsTxt(request, env) {
  const base = await env.ASSETS.fetch(new URL("/llms.txt", request.url));
  if (!base.ok) return base;
  const posts = await getAllPosts(env).catch(() => []);
  if (!posts.length) return base;
  let txt = await base.text();
  const section = "## Artículos del Blog\n\n" + posts.map((p) =>
    `- [${p.title}](${SITE_ORIGIN}/blog/${p.slug}): ${String(p.excerpt || p.meta_description || "").replace(/\s+/g, " ").trim()}`
  ).join("\n") + "\n\n";
  txt = txt.includes("## Canales de Atención") ? txt.replace("## Canales de Atención", section + "## Canales de Atención") : txt + "\n" + section;
  return new Response(txt, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } });
}

/**
 * Post list built from the KV copies, used when the CMS refuses the request
 * (its Bot Fight Mode challenges requests that originate from Google's tools).
 * Same shape as the CMS list: { posts, total, page, per_page }.
 */
async function listPostsFromKv(env, url) {
  const kv = env.POSTS_CACHE;
  const names = kv ? [...(await readPostIndex(kv)).keys()].filter((slug) => !getLocalPost(slug) && !RETIRED_POSTS[slug]).map((slug) => KV_PREFIX + slug) : [];

  const category = (url.searchParams.get("category") || "").trim().toLowerCase();
  const search = (url.searchParams.get("search") || "").trim().toLowerCase();
  const posts = [];
  const raws = (await Promise.all(names.map((n) => kv.get(n, "json").catch(() => null)))).concat(LOCAL_POSTS);
  for (const raw of raws) {
    if (!raw || !raw.slug) continue;
    if (category && String(raw.category || "").toLowerCase() !== category) continue;
    if (search && !`${raw.title} ${raw.excerpt} ${raw.body_html}`.toLowerCase().includes(search)) continue;
    posts.push({
      slug: raw.slug,
      title: raw.title,
      excerpt: raw.excerpt || "",
      category: raw.category || "General",
      published_at: raw.published_at,
      read_time: raw.read_time || 1,
      hero_image: raw.hero_image || "",
      author: { name: (raw.author && raw.author.name) || "", avatar: (raw.author && raw.author.avatar) || "" },
      updated_at: raw.updated_at || null
    });
  }
  posts.sort((a, b) => String(b.published_at || "").localeCompare(String(a.published_at || "")));

  const perPage = Math.max(1, Math.min(50, parseInt(url.searchParams.get("per_page"), 10) || 10));
  const page = Math.max(1, parseInt(url.searchParams.get("page"), 10) || 1);
  return { posts: posts.slice((page - 1) * perPage, page * perPage), total: posts.length, page, per_page: perPage };
}

async function handleCmsProxy(request, env, url) {
  // Repo posts: the single post is answered here, and lists come from KV
  // (kept in sync with the CMS) merged with the repo posts, so pagination
  // and totals include both.
  const localSuffix = url.pathname.replace(/^\/api\/cms\/posts\/?/, "").replace(/\/+$/, "");
  if (localSuffix && getLocalPost(localSuffix)) {
    return json(getLocalPost(localSuffix), 200);
  }
  if (!localSuffix) {
    const merged = await listPostsFromKv(env, url).catch(() => null);
    if (merged && (env.POSTS_CACHE || merged.total)) return json(merged, 200);
  }

  const token = String(env.CMS_PUBLIC_TOKEN || "").trim();
  if (!token) {
    return json({ error: "CMS proxy token missing" }, 500);
  }

  const configuredBase = String(env.CMS_API_BASE || DEFAULT_CMS_API).trim() || DEFAULT_CMS_API;
  const upstream = new URL(configuredBase.replace(/\/+$/, ""));
  const suffix = url.pathname.replace(/^\/api\/cms\/posts/, "");
  upstream.pathname = upstream.pathname + suffix;

  url.searchParams.forEach((value, key) => upstream.searchParams.set(key, value));
  if (!upstream.searchParams.get("projectId")) {
    upstream.searchParams.set("projectId", String(env.CMS_PROJECT_ID || DEFAULT_PROJECT_ID));
  }

  const upstreamRes = await fetch(upstream.toString(), {
    method: "GET",
    headers: {
      "accept": "application/json",
      "x-cms-public-token": token
    }
  });

  // List request refused by the CMS: answer from KV instead of passing the error on.
  if (!upstreamRes.ok && upstreamRes.status !== 404 && !suffix.replace(/\//g, "")) {
    const fromKv = await listPostsFromKv(env, url).catch(() => null);
    if (fromKv) return json(fromKv, 200);
  }

  const headers = new Headers(upstreamRes.headers);
  headers.set("cache-control", "no-store");
  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    headers
  });
}

// The assets binding adds a missing trailing slash with a 307 (temporary).
// Make it a 301 so Google treats /page and /page/ as one URL for good.
function permanentSlashRedirect(res, url) {
  if (res.status !== 307) return res;
  const location = res.headers.get("location") || "";
  let target;
  try { target = new URL(location, url.origin); } catch (_) { return res; }
  if (target.origin !== url.origin || target.pathname !== url.pathname + "/") return res;
  return Response.redirect(target.href, 301);
}

function withUtf8Html(res) {
  const ct = res.headers.get("content-type");
  if (ct && ct.includes("text/html") && !ct.toLowerCase().includes("charset")) {
    const headers = new Headers(res.headers);
    headers.set("content-type", "text/html; charset=utf-8");
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers
    });
  }
  return res;
}

export default {
  async scheduled(event, env, ctx) {
    // Once an hour, rebuild the index from a real list of the keys.
    const reconcile = new Date(event.scheduledTime).getUTCMinutes() < 5;
    ctx.waitUntil(syncAllPosts(env, { reconcile }).catch((e) => console.error("syncAllPosts failed: " + e.message)));
  },

  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      const path = url.pathname;
      if (path === "/api/leads/contact") return await handleLead(request, env, url, "contact");
      if (path === "/api/leads/whatsapp") return await handleLead(request, env, url, "whatsapp");
      if (path.startsWith("/api/agreements/")) return await handleAgreement(request, env, url);
      const assets = env.ASSETS;

      if (!assets || typeof assets.fetch !== "function") {
        return new Response("Assets binding is missing", { status: 500 });
      }

      if (path === "/sitemap.xml") {
        return handleSitemap(request, env);
      }

      let legacyPath = path;
      try { legacyPath = decodeURIComponent(path); } catch (_) {}
      if (LEGACY_ASSETS[legacyPath]) {
        return Response.redirect(url.origin + encodeURI(LEGACY_ASSETS[legacyPath]), 301);
      }

      if (path === "/api/revalidate") {
        return handleRevalidate(request, env);
      }

      if (path.startsWith("/api/cms/posts")) {
        return handleCmsProxy(request, env, url);
      }

      // Redirect bare /marketing-medico-tijuana to trailing slash
      if (path === "/marketing-medico-tijuana") {
        return Response.redirect(url.origin + "/marketing-medico-tijuana/", 301);
      }

      // Redirect retired AEO consultoria URL to the online AEO course
      if (path === "/consultoria-aeo-para-medicos" || path === "/consultoria-aeo-para-medicos/") {
        return Response.redirect(`${url.origin}/cursos/visibilidad-ia-para-medicos/${url.search}`, 301);
      }

      // Retired posts point to the landing page that absorbed them
      const retiredSlug = path.match(/^\/blog\/([^/]+)\/?$/);
      if (retiredSlug && RETIRED_POSTS[retiredSlug[1]]) {
        return Response.redirect(url.origin + RETIRED_POSTS[retiredSlug[1]], 301);
      }

      // Blog listing
      if (path === "/blog" || path === "/blog/") {
        const index = withUtf8Html(await assets.fetch(url.origin + "/blog/"));
        return renderBlogIndex(index, env);
      }

      const pageKey = path.endsWith("/") ? path : path + "/";
      if (PAGE_ARTICLES[pageKey]) {
        const pageRes = permanentSlashRedirect(await assets.fetch(request), url);
        if (pageRes.ok && (pageRes.headers.get("content-type") || "").includes("text/html")) {
          return renderRelatedArticles(withUtf8Html(pageRes), PAGE_ARTICLES[pageKey], env);
        }
        return pageRes;
      }

      if (path === "/") {
        return renderHome(withUtf8Html(await assets.fetch(request)), env);
      }

      if (path === "/llms.txt") {
        return handleLlmsTxt(request, env);
      }

      // Blog article slug: /blog/<slug> or /blog/<slug>/ — single segment, no file extension
      const blogSlug = path.match(/^\/blog\/([^/]+)\/?$/);
      if (blogSlug && !blogSlug[1].includes(".")) {
        const slug = blogSlug[1];
        // One URL per post: /blog/<slug>/ -> /blog/<slug>
        if (path.endsWith("/")) {
          return Response.redirect(`${url.origin}/blog/${slug}${url.search}`, 301);
        }
        const htmlRes = await assets.fetch(url.origin + "/blog/_blog-post/index.html");
        // Fetch post meta and inject OG tags so Facebook / social crawlers
        // see the correct title, description and cover image without JS.
        const post = await fetchPost(slug, env, ctx);
        // Unknown slug: return a real 404 (not a 200 shell) so Google doesn't flag a soft 404.
        if (post && post.notFound) {
          const notFound = new HTMLRewriter()
            .on("#post-robots", { element(el) { el.setAttribute("content", "noindex,follow"); } })
            .on("#post-canonical", { element(el) { el.remove(); } })
            .transform(htmlRes);
          const res404 = withUtf8Html(notFound);
          return new Response(res404.body, { status: 404, headers: res404.headers });
        }
        // CMS lookup failed (not a 404): answer 503 so Google retries later
        // instead of indexing the empty shell as a soft 404. The shell still
        // loads for humans, whose browser can fetch the post client-side.
        if (!post || post.error) {
          console.error("CMS lookup failed for " + slug + ": " + ((post && post.error) || "unknown"));
          const shell = withUtf8Html(injectOgTags(htmlRes, { title: "", description: "", image: "" }, slug));
          const headers = new Headers(shell.headers);
          headers.set("retry-after", "120");
          headers.set("cache-control", "no-store");
          headers.set("x-ssr", "cms-unavailable");
          headers.set("x-ssr-reason", (post && post.error) || "unknown");
          return new Response(shell.body, { status: 503, headers });
        }
        let relatedPosts = null;
        try {
          const all = await getAllPosts(env);
          const bySlug = new Map(all.map((p) => [p.slug, p]));
          const picks = assignRelated(all).get(slug);
          if (picks) relatedPosts = picks.map((x) => bySlug.get(x)).filter(Boolean);
        } catch (_) {}
        const ok = withUtf8Html(injectOgTags(htmlRes, post, slug, relatedPosts));
        const okHeaders = new Headers(ok.headers);
        okHeaders.set("x-ssr", "hit");
        return new Response(ok.body, { status: ok.status, headers: okHeaders });
      }

      // All other requests: serve static assets as-is
      const res = permanentSlashRedirect(await assets.fetch(request), url);
      return withUtf8Html(res);
    } catch (error) {
      return new Response("Worker routing error", { status: 500 });
    }
  },
};
