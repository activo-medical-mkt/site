#!/usr/bin/env node
'use strict';

// Copies the static site into public/ (served by the Worker's ASSETS binding)
// and minifies CSS and JS. The site is plain HTML/CSS/JS with WebP images
// already in place, so there is no other build step.

const fs   = require('fs');
const path = require('path');
const CleanCSS = require('clean-css');
const { minify: terserMinify } = require('terser');

const SITE = path.join(__dirname, 'activo-medical-website', 'site');
const DEST = path.join(__dirname, 'public');
const headersFile = path.join(__dirname, '_headers');

for (const requiredFile of [
  path.join(SITE, 'index.html'),
  path.join(SITE, 'blog', '_blog-post', 'index.html'),
  path.join(SITE, 'blog', 'index.html'),
  path.join(SITE, 'sitemap.xml'),
  headersFile,
]) {
  fs.accessSync(requiredFile, fs.constants.R_OK);
}

// sitemap.xml repeats each <loc> as an <xhtml:a> so it is clickable in browsers (see
// sitemap.css). Fail the build if they ever drift apart, so search engines and people
// always see the same URLs.
{
  const sitemap = fs.readFileSync(path.join(SITE, 'sitemap.xml'), 'utf8');
  for (const [, entry] of sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = (entry.match(/<loc>\s*([^<]+?)\s*<\/loc>/) || [])[1];
    const link = entry.match(/<xhtml:a href="([^"]+)">([^<]+)<\/xhtml:a>/);
    if (!link || link[1] !== loc || link[2] !== loc) {
      throw new Error(`sitemap.xml: add <xhtml:a href="${loc}">${loc}</xhtml:a> under <loc>${loc}</loc>`);
    }
  }
}

fs.rmSync(DEST, { recursive: true, force: true });
fs.cpSync(SITE, DEST, { recursive: true });
fs.copyFileSync(headersFile, path.join(DEST, '_headers'));
console.log('📁 Files copied');

// Static assets add a missing trailing slash with a 307 (temporary). List a
// 301 for every page folder so Google treats /page and /page/ as one URL.
// Paths the Worker runs first for get the same fix in src/index.js.
{
  const rules = [
    '/consultoria-aeo-para-medicos /cursos/visibilidad-ia-para-medicos/ 301',
    '/consultoria-aeo-para-medicos/ /cursos/visibilidad-ia-para-medicos/ 301',
  ];
  (function findPages(dir, rel) {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      if (!fs.statSync(full).isDirectory() || name.startsWith('_')) continue;
      const route = rel + '/' + name;
      if (route === '/blog' || route === '/agreements') continue;
      if (fs.existsSync(path.join(full, 'index.html'))) rules.push(`${route} ${route}/ 301`);
      findPages(full, route);
    }
  })(DEST, '');
  fs.writeFileSync(path.join(DEST, '_redirects'), rules.join('\n') + '\n');
  console.log(`↪️  ${rules.length} trailing-slash redirects`);
}

function walk(dir, results = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, results);
    else results.push(full);
  }
  return results;
}

const allFiles = walk(DEST);

// Level 1 only: level 2 merges rules and can reorder the cascade.
const cc = new CleanCSS({ level: 1, returnPromise: false });
let cssCount = 0;
for (const f of allFiles.filter(f => f.endsWith('.css'))) {
  const out = cc.minify(fs.readFileSync(f, 'utf8'));
  if (out.errors && out.errors.length) {
    console.warn('⚠️  CSS minify error in', f, out.errors);
    continue;
  }
  fs.writeFileSync(f, out.styles, 'utf8');
  cssCount++;
}
console.log(`🎨 CSS minified (${cssCount} files)`);

(async () => {
  let jsCount = 0;
  for (const f of allFiles.filter(f => f.endsWith('.js'))) {
    try {
      const out = await terserMinify(fs.readFileSync(f, 'utf8'), { compress: true, mangle: true });
      if (out.code) {
        fs.writeFileSync(f, out.code, 'utf8');
        jsCount++;
      }
    } catch (err) {
      console.warn('⚠️  JS minify error in', path.basename(f), err.message);
    }
  }
  console.log(`⚡ JS minified (${jsCount} files)`);
  console.log('✅ Built public/ directory');
})();
