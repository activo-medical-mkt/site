/* ===================================================================
   BLOG PAGE — CMS fetch + filter + search logic
   =================================================================== */
(function () {
    'use strict';

    var state = {
        posts: [],
        page: 1,
        perPage: 6,
        activeCategory: 'all',
        searchQuery: ''
    };

    function esc(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function fmt(dateStr) {
        var d = new Date(dateStr);
        if (isNaN(d.getTime())) return dateStr || '';
        return d.toLocaleDateString('es-MX', { timeZone: 'America/Tijuana', day: 'numeric', month: 'short', year: 'numeric' });
    }

    function slugify(text) {
        return String(text || '')
            .toLowerCase()
            .replace(/&/g, 'and')
            .replace(/[^a-z0-9\s-]/g, '')
            .trim()
            .replace(/\s+/g, '-');
    }

    function catKey(post) {
        if (post.cat_key) return post.cat_key;
        var label = String(post.category || '').toLowerCase().trim();
        if (label === 'ai & automation' || label === 'ai and automation' || label === 'ai') return 'ai';
        if (label === 'automation') return 'automation';
        if (label === 'data & analytics' || label === 'data and analytics' || label === 'analytics') return 'data';
        if (label === 'seo') return 'seo';
        if (label === 'strategy') return 'strategy';
        if (label === 'content') return 'content';
        if (label === 'product') return 'product';
        return slugify(post.category || 'content') || 'content';
    }

    function initials(name) {
        var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return 'AM';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[1][0]).toUpperCase();
    }

    function placeholderClass(key) {
        var map = {
            ai: 'blog-img--ai',
            seo: 'blog-img--seo',
            strategy: 'blog-img--strategy',
            data: 'blog-img--data',
            content: 'blog-img--content',
            product: 'blog-img--product'
        };
        return map[key] || 'blog-img--ai2';
    }

    function postUrl(slug) {
        var safeSlug = String(slug || 'demo').trim();
        return '/blog/' + encodeURIComponent(safeSlug);
    }

    function normalizePost(post) {
        var authorName = (post.author && post.author.name) || post.author_name || 'Activo Medical';
        return {
            slug: post.slug,
            title: post.title || 'Artículo',
            excerpt: post.excerpt || '',
            category: post.category || 'Contenido',
            cat_key: catKey(post),
            hero_image: post.hero_image || '',
            published_at: post.published_at || '',
            read_time: post.read_time || null,
            author: {
                name: authorName,
                initials: (post.author && post.author.initials) || initials(authorName)
            }
        };
    }

    function parsePostsPayload(payload) {
        if (Array.isArray(payload)) return payload;
        if (!payload || typeof payload !== 'object') return [];

        if (Array.isArray(payload.posts)) return payload.posts;
        if (Array.isArray(payload.items)) return payload.items;
        if (payload.data) {
            if (Array.isArray(payload.data)) return payload.data;
            if (Array.isArray(payload.data.posts)) return payload.data.posts;
            if (Array.isArray(payload.data.items)) return payload.data.items;
        }
        return [];
    }

    function isPublished(post) {
        var raw = post.status || post.state || post.publish_status || post.visibility;
        if (raw === undefined || raw === null || raw === '') return true;
        var status = String(raw).toLowerCase();
        return status === 'published' || status === 'live' || status === 'public';
    }

    function sortNewestFirst(posts) {
        return posts.slice().sort(function (a, b) {
            var da = new Date(a.published_at || a.publishedAt || a.created_at || a.createdAt || 0).getTime() || 0;
            var db = new Date(b.published_at || b.publishedAt || b.created_at || b.createdAt || 0).getTime() || 0;
            return db - da;
        });
    }

    // Resized copies of CMS images on the live domain (js/main.js, window.activoCmsSrcset); empty elsewhere.
    function cmsImgAttrs(url, sizes) {
        var srcset = window.activoCmsSrcset ? window.activoCmsSrcset(url) : '';
        return srcset ? ' srcset="' + esc(srcset) + '" sizes="' + sizes + '"' : '';
    }

    function renderFeatured(post) {
        var featured = document.querySelector('.blog-featured');
        if (!featured) return;

        featured.style.display = '';
        featured.setAttribute('data-cat', post.cat_key);

        var imageHtml = post.hero_image
            ? '<img src="' + esc(post.hero_image) + '"' + cmsImgAttrs(post.hero_image, '(max-width: 900px) 100vw, 50vw') + ' alt="' + esc(post.title) + '" loading="eager" fetchpriority="high" style="width:100%;height:100%;object-fit:cover;display:block;">'
            : '<div class="blog-img-placeholder ' + placeholderClass(post.cat_key) + '">' +
                '<div class="blog-img-grid"><div class="blog-img-dot"></div><div class="blog-img-dot"></div><div class="blog-img-dot"></div><div class="blog-img-dot"></div><div class="blog-img-dot"></div><div class="blog-img-dot"></div></div>' +
                '<svg class="blog-img-icon" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>' +
              '</div>';

        featured.innerHTML =
            '<a href="' + postUrl(post.slug) + '" class="blog-featured-image">' + imageHtml + '</a>' +
            '<div class="blog-featured-body">' +
                '<span class="blog-cat-tag blog-cat--' + esc(post.cat_key) + '"' + '>' + esc(post.category) + '</span>' +
                '<h2 class="blog-featured-title">' + esc(post.title) + '</h2>' +
                '<p class="blog-featured-excerpt">' + esc(post.excerpt) + '</p>' +
                '<div class="blog-card-meta">' +
                    '<div class="blog-author-av">' + esc(post.author.initials) + '</div>' +
                    '<div class="blog-author-info">' +
                        '<span class="blog-author-name">' + esc(post.author.name) + '</span>' +
                        '<span class="blog-meta-date">' + esc(fmt(post.published_at)) + '</span>' +
                    '</div>' +
                    '<a href="' + postUrl(post.slug) + '" class="blog-read-more">Leer artículo<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></a>' +
                '</div>' +
            '</div>';
    }

    function renderGrid(posts) {
        var grid = document.getElementById('blogGrid');
        if (!grid) return;

        grid.innerHTML = posts.map(function (post) {
            var imageHtml = post.hero_image
                ? '<img src="' + esc(post.hero_image) + '"' + cmsImgAttrs(post.hero_image, '(max-width: 600px) 100vw, (max-width: 900px) 50vw, 33vw') + ' alt="' + esc(post.title) + '" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;">'
                : '<div class="blog-img-placeholder ' + placeholderClass(post.cat_key) + '">' +
                    '<svg class="blog-img-icon" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>' +
                  '</div>';

            return '<article class="blog-card" data-cat="' + esc(post.cat_key) + '">' +
                '<a href="' + postUrl(post.slug) + '" class="blog-card-image-link">' + imageHtml + '</a>' +
                '<div class="blog-card-body">' +
                    '<span class="blog-cat-tag blog-cat--' + esc(post.cat_key) + '"' + '>' + esc(post.category) + '</span>' +
                    '<h3 class="blog-card-title"><a href="' + postUrl(post.slug) + '">' + esc(post.title) + '</a></h3>' +
                    '<p class="blog-card-excerpt">' + esc(post.excerpt) + '</p>' +
                    '<div class="blog-card-meta">' +
                        '<div class="blog-author-av">' + esc(post.author.initials) + '</div>' +
                        '<div class="blog-author-info">' +
                            '<span class="blog-author-name">' + esc(post.author.name) + '</span>' +
                            '<span class="blog-meta-date">' + esc(fmt(post.published_at)) + '</span>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</article>';
        }).join('');
    }

    function categoryLabelFromKey(key) {
        var labels = {
            ai: 'AI & Automation',
            seo: 'SEO',
            strategy: 'Strategy',
            data: 'Data & Analytics',
            content: 'Contenido',
            product: 'Product'
        };
        if (labels[key]) return labels[key];
        return String(key || '')
            .split('-')
            .filter(Boolean)
            .map(function (part) { return part.charAt(0).toUpperCase() + part.slice(1); })
            .join(' ');
    }

    function renderFilterButtons(posts) {
        var filters = document.querySelector('.blog-filters');
        if (!filters) return;

        var byKey = {};
        (posts || []).forEach(function (post) {
            var key = String(post.cat_key || '').trim();
            if (!key || byKey[key]) return;
            byKey[key] = String(post.category || '').trim() || categoryLabelFromKey(key);
        });

        var preferredOrder = ['seo', 'ai', 'strategy', 'data', 'content', 'product'];
        var keys = Object.keys(byKey).sort(function (a, b) {
            var ia = preferredOrder.indexOf(a);
            var ib = preferredOrder.indexOf(b);
            if (ia !== -1 && ib !== -1) return ia - ib;
            if (ia !== -1) return -1;
            if (ib !== -1) return 1;
            return byKey[a].localeCompare(byKey[b]);
        });

        var html = '<button class="blog-filter-btn" data-cat="all">Todos</button>';
        keys.forEach(function (key) {
            html += '<button class="blog-filter-btn" data-cat="' + esc(key) + '">' + esc(byKey[key]) + '</button>';
        });

        filters.innerHTML = html;
    }

    function searchText(value) {
        return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    }

    function renderResults() {
        var featured = state.posts[0];
        var matches = state.posts.filter(function (post) {
            if (state.activeCategory !== 'all' && post.cat_key !== state.activeCategory) return false;
            var text = [post.title, post.excerpt, post.category, post.author.name].join(' ');
            return searchText(text).includes(state.searchQuery);
        });
        var showFeatured = matches[0] === featured && !!featured;
        document.querySelector('.blog-featured').hidden = !showFeatured;
        if (showFeatured) renderFeatured(featured);

        var gridPosts = showFeatured ? matches.slice(1) : matches;
        var shown = state.page * state.perPage;
        renderGrid(gridPosts.slice(0, shown));
        if (!matches.length) {
            document.getElementById('blogGrid').innerHTML =
                '<p class="blog-empty" role="status">No encontramos artículos para esta búsqueda.</p>';
        }
        document.querySelector('.blog-load-more-wrap').hidden = shown >= gridPosts.length;
        document.querySelectorAll('.blog-filter-btn').forEach(function (button) {
            var selected = button.dataset.cat === state.activeCategory;
            button.classList.toggle('active', selected);
            button.setAttribute('aria-pressed', String(selected));
        });
    }

    function wireInteractions() {
        document.querySelector('.blog-filters').addEventListener('click', function (event) {
            var button = event.target.closest('.blog-filter-btn');
            if (!button) return;
            state.activeCategory = button.dataset.cat;
            state.page = 1;
            renderResults();
        });

        document.querySelector('.blog-search').addEventListener('input', function (event) {
            state.searchQuery = searchText(event.target.value.trim());
            state.page = 1;
            renderResults();
        });

        document.querySelector('.blog-load-more').addEventListener('click', function () {
            state.page += 1;
            renderResults();
        });
    }

    function fetchPosts() {
        if (!window.CMSClient || typeof window.CMSClient.fetchPosts !== 'function') {
            throw new Error('CMS client not loaded.');
        }

        return window.CMSClient.fetchPosts(1, 20)
            .then(function (res) {
                var payload = res && res.data ? res.data : {};
                var seen = {};
                var posts = parsePostsPayload(payload)
                    .filter(function (p) { return !!p && !!p.slug; })
                    .filter(isPublished)
                    .filter(function (p) {
                        if (seen[p.slug]) return false;
                        seen[p.slug] = true;
                        return true;
                    });

                return sortNewestFirst(posts).map(normalizePost);
            });
    }

    function renderCmsLoadError() {
        var featured = document.querySelector('.blog-featured');
        var grid = document.getElementById('blogGrid');
        if (featured) featured.hidden = true;
        if (grid) grid.innerHTML = '<p class="blog-empty" role="status">No pudimos cargar los artículos. Recarga la página para volver a intentarlo.</p>';
        document.querySelector('.blog-load-more-wrap').hidden = true;
    }

    function boot() {
        wireInteractions();

        fetchPosts()
            .then(function (posts) {
                state.posts = posts;
                renderFilterButtons(posts);
                renderResults();
            })
            .catch(function (err) {
                console.error('[blog] CMS fetch failed:', err);
                renderCmsLoadError();
            });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }

})();
