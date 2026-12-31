/* ===================================================================
   BLOG POST — fetch, render, TOC, scroll-spy, share
   ===================================================================
   API contract:
     GET {API_BASE}/posts/{slug}

   Response shape:
   {
     "slug": "my-post",
     "title": "...",
     "excerpt": "...",
     "category": "SEO",
     "cat_key": "seo",            // maps to blog-cat--* classes
     "hero_image": "https://...", // optional
     "author": {
       "name": "...",
       "initials": "JR",
       "bio": "..."
     },
     "published_at": "2026-03-12",
     "read_time": 6,
     "tags": ["SEO", "Data"],
     "body_html": "<h2>...</h2><p>...</p>...",
     "related": [
       { "slug": "...", "title": "...", "excerpt": "...",
         "category": "...", "cat_key": "...",
         "author": { "name": "...", "initials": "..." },
         "published_at": "..." }
     ]
   }
   =================================================================== */
(function () {
    'use strict';

    function fmt(dateStr) {
        var d = new Date(dateStr);
        return d.toLocaleDateString('es-MX', { timeZone: 'America/Tijuana', day: 'numeric', month: 'short', year: 'numeric' });
    }

    function slug(text) {
        return text.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').trim();
    }

    function $ (sel) { return document.querySelector(sel); }

    function toCatKey(post) {
        if (post.cat_key) return post.cat_key;
        var label = String(post.category || '').toLowerCase().trim();
        if (label === 'ai & automation' || label === 'ai and automation' || label === 'ai') return 'ai';
        if (label === 'automation') return 'automation';
        if (label === 'data & analytics' || label === 'data and analytics' || label === 'analytics') return 'data';
        if (label === 'seo') return 'seo';
        if (label === 'strategy') return 'strategy';
        if (label === 'content') return 'content';
        if (label === 'product') return 'product';
        return String(post.category || 'content')
            .toLowerCase()
            .replace(/&/g, 'and')
            .replace(/[^a-z0-9\s-]/g, '')
            .trim()
            .replace(/\s+/g, '-') || 'content';
    }

    function initials(name) {
        var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return 'SM';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[1][0]).toUpperCase();
    }

    function estimateReadTime(post) {
        if (post.read_time) return post.read_time;
        var plainText = String(post.body_html || '').replace(/<[^>]*>/g, ' ');
        var words = plainText.trim().split(/\s+/).filter(Boolean).length;
        return Math.max(1, Math.round(words / 220));
    }

    function pickFirst() {
        for (var i = 0; i < arguments.length; i += 1) {
            var value = arguments[i];
            if (value !== undefined && value !== null && String(value).trim() !== '') {
                return value;
            }
        }
        return '';
    }

    function toArray(value) {
        if (Array.isArray(value)) return value;
        if (typeof value === 'string') {
            return value.split(',').map(function (v) { return String(v || '').trim(); }).filter(Boolean);
        }
        return [];
    }

    function extractPostPayload(data) {
        if (!data || typeof data !== 'object') return data || {};
        if (data.post && typeof data.post === 'object') return data.post;
        if (data.item && typeof data.item === 'object') return data.item;
        if (data.data && typeof data.data === 'object') {
            if (data.data.post && typeof data.data.post === 'object') return data.data.post;
            if (data.data.item && typeof data.data.item === 'object') return data.data.item;
            return data.data;
        }
        return data;
    }

    function normalizePost(raw) {
        var authorBlock = raw.author || raw.authorInfo || raw.author_info || {};
        var authorName = authorBlock.name || raw.author_name || raw.authorName || 'Equipo Activo';
        var seoBlock = raw.seo || raw.seo_meta || raw.seoMeta || {};
        var relatedRaw = raw.related || raw.related_posts || raw.relatedPosts || [];

        var normalized = {
            slug: pickFirst(raw.slug, raw.post_slug, raw.postSlug),
            title: pickFirst(raw.title, raw.headline, 'Artículo'),
            seo_title: pickFirst(raw.seo_title, raw.seoTitle, raw.seo_heading, seoBlock.title, seoBlock.seo_title, seoBlock.seoTitle),
            excerpt: pickFirst(raw.excerpt, raw.summary, raw.description),
            meta_description: pickFirst(raw.meta_description, raw.metaDescription, raw.seo_description, raw.seoDescription, seoBlock.description, seoBlock.meta_description, seoBlock.metaDescription),
            category: raw.category || 'Contenido',
            cat_key: toCatKey(raw),
            hero_image: pickFirst(raw.hero_image, raw.heroImage, raw.cover_image, raw.coverImage, raw.image),
            social_image: pickFirst(raw.og_image, raw.ogImage, raw.social_image, raw.socialImage),
            published_at: pickFirst(raw.published_at, raw.publishedAt, raw.publish_date, raw.publishDate, raw.datePublished),
            read_time: estimateReadTime(raw),
            tags: toArray(raw.tags),
            body_html: pickFirst(raw.body_html, raw.bodyHtml, raw.content_html, raw.contentHtml, raw.html, '<p>No content yet.</p>'),
            schema_jsonld: pickFirst(raw.schema_jsonld, raw.schemaJsonLd, raw.structured_data, raw.structuredData, seoBlock.schema_jsonld, seoBlock.schemaJsonLd),
            author: {
                name: authorName,
                initials: authorBlock.initials || initials(authorName),
                bio: pickFirst(authorBlock.bio, raw.author_bio, raw.authorBio)
            },
            related: (function () {
                var seen = {};
                return relatedRaw.filter(function (p) {
                    if (!p || !p.slug || seen[p.slug]) return false;
                    seen[p.slug] = true;
                    return true;
                }).slice(0, 3);
            }()).map(function (p) {
                var relatedAuthor = (p.author && p.author.name) || p.author_name || 'Equipo Activo';
                return {
                    slug: p.slug,
                    title: p.title || 'Artículo',
                    excerpt: p.excerpt || '',
                    category: p.category || 'Contenido',
                    cat_key: toCatKey(p),
                    img_class: p.img_class,
                    hero_image: p.hero_image || '',
                    published_at: p.published_at || '',
                    author: {
                        name: relatedAuthor,
                        initials: (p.author && p.author.initials) || initials(relatedAuthor)
                    }
                };
            })
        };
        return normalized;
    }

    function applySeo(post) {
        document.title = (post.seo_title || post.title) + ' | Activo Medical Marketing';

        var metaDesc = document.getElementById('post-meta-desc');
        if (metaDesc) {
            metaDesc.setAttribute('content', post.meta_description || post.excerpt || post.title);
        }

        var canonicalHref = 'https://activomedical.com/blog/' + encodeURIComponent(String(post.slug || '').trim());
        var canonical = document.getElementById('post-canonical');
        if (canonical) canonical.setAttribute('href', canonicalHref);

        var hreflangEn = document.getElementById('post-hreflang-en');
        if (hreflangEn) hreflangEn.setAttribute('href', canonicalHref);

        var hreflangDefault = document.getElementById('post-hreflang-default');
        if (hreflangDefault) hreflangDefault.setAttribute('href', canonicalHref);

        var ogTitle = document.getElementById('post-og-title');
        if (ogTitle) ogTitle.setAttribute('content', (post.seo_title || post.title) + ' | Activo Medical Marketing');

        var ogDesc = document.getElementById('post-og-desc');
        if (ogDesc) ogDesc.setAttribute('content', post.meta_description || post.excerpt || post.title);

        var ogUrl = document.getElementById('post-og-url');
        if (ogUrl) ogUrl.setAttribute('content', canonicalHref);

        var ogType = document.getElementById('post-og-type');
        if (ogType) ogType.setAttribute('content', 'article');

        var socialImage = String(post.social_image || post.hero_image || '').trim() || 'https://activomedical.com/images/fotos/equipo-quirurgico-en-quirofano-og-1200x630.webp';

        var ogImage = document.getElementById('post-og-image');
        if (ogImage) ogImage.setAttribute('content', socialImage);

        var twitterCard = document.getElementById('post-twitter-card');
        if (twitterCard) twitterCard.setAttribute('content', 'summary_large_image');

        var twitterTitle = document.getElementById('post-twitter-title');
        if (twitterTitle) twitterTitle.setAttribute('content', (post.seo_title || post.title) + ' | Activo Medical Marketing');

        var twitterDesc = document.getElementById('post-twitter-desc');
        if (twitterDesc) twitterDesc.setAttribute('content', post.meta_description || post.excerpt || post.title);

        var twitterImage = document.getElementById('post-twitter-image');
        if (twitterImage) twitterImage.setAttribute('content', socialImage);

        // If SSR already injected the schema for this exact slug, skip re-injection
        // to avoid a duplicate-canonical flicker that confuses crawlers.
        var existing = document.getElementById('postSchemaJsonLd');
        var ssrSlug = window.__CMS_SSR_POST__ && window.__CMS_SSR_POST__.slug;
        if (existing && ssrSlug && ssrSlug === post.slug) {
            return;
        }
        if (existing) existing.remove();

        if (!post.slug) return;

        var authorName = (post.author && post.author.name) || 'Activo Medical';

        var schemaToUse = post.schema_jsonld || {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: post.seo_title || post.title,
            description: post.meta_description || post.excerpt || post.title,
            datePublished: post.published_at || undefined,
            dateModified: post.published_at || undefined,
            author: {
                '@type': 'Person',
                '@id': 'https://activomedical.com/#joshua-ramirez',
                name: authorName,
                url: 'https://activomedical.com/#nosotros'
            },
            image: [
                {
                    '@type': 'ImageObject',
                    url: socialImage,
                    width: 1200,
                    height: 630
                }
            ],
            mainEntityOfPage: {
                '@type': 'WebPage',
                '@id': canonicalHref
            },
            publisher: {
                '@type': 'Organization',
                '@id': 'https://activomedical.com/#organization',
                name: 'Activo Medical Marketing',
                url: 'https://activomedical.com/',
                logo: {
                    '@type': 'ImageObject',
                    '@id': 'https://activomedical.com/#logo',
                    url: 'https://activomedical.com/images/marca/activo-icono-512.png',
                    width: 512,
                    height: 512
                }
            }
        };

        var normalizedSchema = normalizeSchemaForOutput(schemaToUse, canonicalHref);
        var newScript = document.createElement('script');
        newScript.type = 'application/ld+json';
        newScript.id = 'postSchemaJsonLd';
        newScript.textContent = typeof normalizedSchema === 'string' ? normalizedSchema : JSON.stringify(normalizedSchema);
        document.head.appendChild(newScript);

        // Update BreadcrumbList position 3 with actual post title + URL
        var breadcrumbScript = document.getElementById('postBreadcrumbJsonLd');
        if (breadcrumbScript) {
            var breadcrumb = {
                '@context': 'https://schema.org',
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'Inicio', item: 'https://activomedical.com/' },
                    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://activomedical.com/blog/' },
                    { '@type': 'ListItem', position: 3, name: post.title || 'Artículo', item: canonicalHref }
                ]
            };
            breadcrumbScript.textContent = JSON.stringify(breadcrumb);
        }
    }

    /* ── RENDER POST ────────────────────────────────────────────────── */
    function renderPost(post) {
        // Meta + SEO fields
        applySeo(post);

        // Hero fields
        var catTag = document.getElementById('post-cat-tag');
        if (catTag) {
            catTag.textContent = post.category;
            catTag.className = 'blog-cat-tag blog-cat--' + (post.cat_key || 'ai');
        }
        setText('post-title', post.title);
        setText('post-excerpt', post.excerpt || '');
        setText('post-author-name', post.author.name);
        setText('post-date', fmt(post.published_at));
        setText('post-read-time', post.read_time + ' min de lectura');

        var av = document.getElementById('post-author-av');
        if (av) {
            av.textContent = post.author.initials;
        }

        // Hero image
        var heroImg = document.getElementById('post-hero-image');
        if (heroImg) {
            if (post.hero_image) {
                heroImg.innerHTML = '<img src="' + esc(post.hero_image) + '"' + cmsImgAttrs(post.hero_image, '(max-width: 1312px) 100vw, 1312px') + ' alt="' + esc(post.title) + '" loading="eager" fetchpriority="high">';
            } else {
                heroImg.innerHTML = '<div class="post-hero-image-placeholder"></div>';
            }
        }

        // Article body
        var article = document.getElementById('postArticle');
        if (article) {
            var tags = (post.tags || []).map(function (t) {
                // Decode any HTML entities (e.g. &nbsp;) that may have been saved in tag text
                var decoded = t.replace(/&nbsp;/gi, ' ')
                               .replace(/&amp;/gi, '&')
                               .replace(/&lt;/gi, '<')
                               .replace(/&gt;/gi, '>')
                               .replace(/&quot;/gi, '"')
                               .replace(/&#(\d+);/g, function(_, n) { return String.fromCharCode(n); })
                               .trim();
                return '<a href="/blog/" class="post-tag">' + esc(decoded) + '</a>';
            }).join('');

            article.innerHTML =
                '<div class="post-body" id="postBody">' + post.body_html + '</div>' +
                (tags ? '<div class="post-tags">' + tags + '</div>' : '');
        }

        var body = document.getElementById('postBody');
        if (body) {
            body.querySelectorAll('table').forEach(function (table) {
                var scroll = document.createElement('div');
                scroll.className = 'post-table-scroll';
                table.before(scroll);
                scroll.append(table);
            });
            body.querySelectorAll('a[href]').forEach(function (link) {
                var href = link.getAttribute('href');
                if (!/^https:\/\/activomedical\.com\/blog(?:\/|$)/i.test(href)) return;
                var url = new URL(href);
                link.href = url.pathname + url.search + url.hash;
            });
            body.querySelectorAll('[src^="/Assets/"]').forEach(function (media) {
                media.src = 'https://activomedical.com' + media.getAttribute('src');
            });
        }

        // Author card
        var authorCard = document.getElementById('postAuthorCard');
        if (authorCard) {
            authorCard.innerHTML =
                '<div class="post-author-card-av">' +
                    esc(post.author.initials) +
                '</div>' +
                '<div class="post-author-card-info">' +
                    '<span class="post-author-card-label">Escrito por</span>' +
                    '<div class="post-author-card-name">' + esc(post.author.name) + '</div>' +
                    (post.author.bio ? '<p class="post-author-card-bio">' + esc(post.author.bio) + '</p>' : '') +
                '</div>';
        }

        // Related posts
        renderRelated(post.related || []);

        // TOC
        buildToc();

        // Share buttons
        initShare(post.title);
    }

    function setText(id, val) {
        var el = document.getElementById(id);
        if (el) el.textContent = val;
    }

    function esc(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function absolutizeUrl(value, origin) {
        var str = String(value || '').trim();
        if (!str) return str;
        if (/^https?:\/\//i.test(str)) return str;
        if (str.indexOf('//') === 0) return 'https:' + str;
        if (str.indexOf('/') === 0) {
            try {
                return new URL(str, origin).toString();
            } catch (_) {
                return str;
            }
        }
        return str;
    }

    function absolutizeSchemaUrls(input, origin) {
        if (Array.isArray(input)) {
            return input.map(function (item) { return absolutizeSchemaUrls(item, origin); });
        }

        if (!input || typeof input !== 'object') return input;

        var out = {};
        Object.keys(input).forEach(function (key) {
            var value = input[key];
            if ((key === 'url' || key === '@id') && typeof value === 'string') {
                out[key] = absolutizeUrl(value, origin);
            } else {
                out[key] = absolutizeSchemaUrls(value, origin);
            }
        });
        return out;
    }

    function normalizeSchemaForOutput(schema, origin) {
        if (!schema) return schema;

        if (typeof schema === 'string') {
            try {
                var parsed = JSON.parse(schema);
                return absolutizeSchemaUrls(parsed, origin);
            } catch (_) {
                return schema;
            }
        }

        if (typeof schema === 'object') {
            return absolutizeSchemaUrls(schema, origin);
        }

        return schema;
    }

    // Resized copies of CMS images on the live domain (js/main.js, window.activoCmsSrcset); empty elsewhere.
    function cmsImgAttrs(url, sizes) {
        var srcset = window.activoCmsSrcset ? window.activoCmsSrcset(url) : '';
        return srcset ? ' srcset="' + esc(srcset) + '" sizes="' + sizes + '"' : '';
    }

    /* ── RELATED POSTS ──────────────────────────────────────────────── */
    function renderRelated(posts) {
        if (!posts.length) return;
        var section = document.getElementById('postRelated');
        var grid    = document.getElementById('postRelatedGrid');
        if (!section || !grid) return;

        grid.innerHTML = posts.map(function (p) {
            return '<article class="blog-card">' +
                '<a href="/blog/' + encodeURIComponent(p.slug) + '" class="blog-card-image-link">' +
                    (p.hero_image
                        ? '<img src="' + esc(p.hero_image) + '"' + cmsImgAttrs(p.hero_image, '(max-width: 600px) 100vw, (max-width: 900px) 50vw, 33vw') + ' alt="' + esc(p.title) + '" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;">'
                        : '<div class="blog-img-placeholder ' + (p.img_class || 'blog-img--ai') + '">' +
                            '<svg class="blog-img-icon" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>' +
                          '</div>') +
                '</a>' +
                '<div class="blog-card-body">' +
                    '<span class="blog-cat-tag blog-cat--' + esc(p.cat_key) + '"' + '>' + esc(p.category) + '</span>' +
                    '<h3 class="blog-card-title"><a href="/blog/' + encodeURIComponent(p.slug) + '">' + esc(p.title) + '</a></h3>' +
                    '<p class="blog-card-excerpt">' + esc(p.excerpt) + '</p>' +
                    '<div class="blog-card-meta">' +
                        '<div class="blog-author-av">' + esc(p.author.initials) + '</div>' +
                        '<div class="blog-author-info">' +
                            '<span class="blog-author-name">' + esc(p.author.name) + '</span>' +
                            '<span class="blog-meta-date">' + fmt(p.published_at) + '</span>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</article>';
        }).join('');

        section.style.display = '';
    }

    /* ── BUILD TOC ──────────────────────────────────────────────────── */
    function buildToc() {
        var body = document.getElementById('postBody');
        var nav  = document.getElementById('postTocNav');
        if (!body || !nav) return;

        var headings = body.querySelectorAll('h2, h3, h4');
        if (!headings.length) return;

        var items = [];
        headings.forEach(function (h) {
            // Ensure each heading has an id
            if (!h.id) {
                h.id = slug(h.textContent);
            }
            items.push({ id: h.id, text: h.textContent, tag: h.tagName });
        });

        nav.innerHTML = items.map(function (item) {
            var depthClass = item.tag === 'H3' ? 'h3' : (item.tag === 'H4' ? 'h4' : '');
            return '<a href="#' + item.id + '" class="post-toc-link ' + depthClass + '" data-target="' + item.id + '">' +
                item.text +
            '</a>';
        }).join('');

        // smooth scroll
        nav.querySelectorAll('a').forEach(function (a) {
            a.addEventListener('click', function (e) {
                e.preventDefault();
                var target = document.getElementById(a.dataset.target);
                if (target) {
                    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            });
        });

        initScrollSpy(items);
    }

    /* ── SCROLL SPY ─────────────────────────────────────────────────── */
    function initScrollSpy(items) {
        var links = document.querySelectorAll('.post-toc-link');
        if (!links.length) return;

        var offset = 120;

        function update() {
            var scrollY = window.scrollY + offset;
            var activeId = items[0] ? items[0].id : null;

            items.forEach(function (item) {
                var el = document.getElementById(item.id);
                if (el && el.getBoundingClientRect().top + window.scrollY <= scrollY) {
                    activeId = item.id;
                }
            });

            links.forEach(function (link) {
                link.classList.toggle('active', link.dataset.target === activeId);
            });
        }

        window.addEventListener('scroll', update, { passive: true });
        update();
    }

    /* ── SHARE BUTTONS ──────────────────────────────────────────────── */
    function initShare(title) {
        var url = window.location.href;

        // Copy link
        var copyBtn = document.getElementById('shareCopy');
        if (copyBtn) {
            copyBtn.addEventListener('click', function () {
                navigator.clipboard.writeText(url).then(function () {
                    copyBtn.classList.add('copied');
                    setTimeout(function () { copyBtn.classList.remove('copied'); }, 2000);
                });
            });
        }

        // X / Twitter
        var xBtn = document.getElementById('shareX');
        if (xBtn) {
            xBtn.href = 'https://x.com/intent/tweet?text=' + encodeURIComponent(title) + '&url=' + encodeURIComponent(url);
        }

        // LinkedIn
        var liBtn = document.getElementById('shareLinkedIn');
        if (liBtn) {
            liBtn.href = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url);
        }
    }

    function renderPostNotFound() {
        document.title = 'Artículo no disponible | Activo Medical Marketing';
        var article = document.getElementById('postArticle');
        var related = document.getElementById('postRelated');
        var authorCard = document.getElementById('postAuthorCard');
        if (related) related.style.display = 'none';
        if (authorCard) authorCard.innerHTML = '';

        setText('post-cat-tag', 'No disponible');
        setText('post-title', 'Este artículo no está disponible');
        setText('post-excerpt', 'Revisa la dirección o vuelve al índice del blog.');
        setText('post-author-name', '');
        setText('post-date', '');
        setText('post-read-time', '');

        if (article) {
            article.innerHTML = '<div class="post-body"><p>No encontramos este artículo.</p><p><a href="/blog/">Volver al blog</a></p></div>';
        }
    }

    function renderConfigError(message) {
        var article = document.getElementById('postArticle');
        var related = document.getElementById('postRelated');
        var authorCard = document.getElementById('postAuthorCard');
        if (related) related.style.display = 'none';
        if (authorCard) authorCard.innerHTML = '';

        setText('post-cat-tag', 'Conexión');
        setText('post-title', 'No pudimos cargar este artículo');
        setText('post-excerpt', message);
        setText('post-author-name', '');
        setText('post-date', '');
        setText('post-read-time', '');

        if (article) {
            article.innerHTML = '<div class="post-body"><p>' + esc(message) + '</p></div>';
        }
    }

    /* ── FETCH & BOOTSTRAP ──────────────────────────────────────────── */
    function boot() {
        var querySlug = (new URLSearchParams(window.location.search).get('slug') || '').trim();

        function resolveSlugFromPathname(pathname) {
            var parts = String(pathname || '').replace(/\/$/, '').split('/').filter(Boolean);
            if (!parts.length) return '';

            var blocked = {
                blog: true,
                post: true,
                'post.html': true,
                '_blog-post': true
            };

            if (parts[0] === 'blog' && parts.length > 1) {
                var candidate = String(parts[1] || '').trim();
                return blocked[candidate] ? '' : candidate;
            }

            var last = String(parts[parts.length - 1] || '').trim();
            return blocked[last] ? '' : last;
        }

        var pathSlug = resolveSlugFromPathname(window.location.pathname);
        var postSlug = querySlug || pathSlug;
        if (!querySlug) {
            try { postSlug = decodeURIComponent(pathSlug); }
            catch (_) { renderPostNotFound(); return; }
        }

        if (!postSlug) {
            renderPostNotFound();
            return;
        }

        var ssrPost = window.__CMS_SSR_POST__;
        if (ssrPost && typeof ssrPost === 'object') {
            var ssrNormalized = normalizePost(ssrPost);
            if (!ssrNormalized.slug) ssrNormalized.slug = postSlug;
            renderPost(ssrNormalized);
            return;
        }

        if (!window.CMSClient || typeof window.CMSClient.fetchPostBySlug !== 'function') {
            console.error('[blog-post] CMSClient not available');
            renderConfigError('Recarga la página para volver a intentarlo.');
            return;
        }

        window.CMSClient.fetchPostBySlug(postSlug)
            .then(function (res) {
                if (!res.ok && res.notFound) {
                    renderPostNotFound();
                    return;
                }
                var payload = extractPostPayload(res.data || {});
                var normalized = normalizePost(payload || {});
                if (!normalized.slug) normalized.slug = postSlug;
                renderPost(normalized);
            })
            .catch(function (err) {
                console.error('[blog-post] CMS fetch error:', err);
                renderConfigError('Recarga la página para volver a intentarlo.');
            });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }

})();
