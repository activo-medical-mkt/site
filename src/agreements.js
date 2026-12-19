// Client agreements: email-verified online signing, a signed PDF built with
// pdf-lib, and a copy sent through Resend.
//
// Routes (all POST, JSON body with the viewer's verified `email`):
//   /api/agreements/<id>/status  -> is this email allowed, and is it signed?
//   /api/agreements/<id>/sign    -> record the signature, build the PDF, email it
//   /api/agreements/<id>/pdf     -> download the signed PDF
//
// The agreement page itself is a static asset at AGREEMENTS[id].page.
// Records live in the POSTS_CACHE KV namespace under the "agreement:" prefix,
// which the blog code never lists (it only lists "post:").
//
// Secrets / vars:
//   RESEND_API_KEY   (secret)  without it nothing is emailed; signing still works
//   AGREEMENTS_FROM  (var)     sender, default "Activo Medical <agreements@activomedical.com>"

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const AGREEMENTS = {
  "curo-vista-ba25c268f476": {
    title: "Curo Vista Working Agreement",
    page: "/agreements/curo-vista-ba25c268f476/",
    fileName: "Curo-Vista-Working-Agreement-signed.pdf",
    allowed: ["activomedicalmkt@gmail.com", "rossta71@gmail.com"],
    notify: "hello@activomedical.com",
    client: "Curo Vista",
    activo: {
      signature: "Joshua Ramírez",
      nameTitle: "Joshua Ramírez, Managing Director",
      date: "2026-12-19",
      lines: ["Activo Medical", "Joshua Ramírez · Managing Director", "joshua@activomedical.com", "+52 664 415 9650"],
    },
  },
};

const KV_KEY = (id) => "agreement:" + id;
const KV_PDF = (id) => "agreement:" + id + ":pdf";
const MAX_BODY = 8 * 1024;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const json = (status, body) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const clean = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

async function readJson(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new RangeError("too large");
  return JSON.parse(text || "{}");
}

async function sha256Hex(data) {
  const buf = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function toBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function longDate(iso) {
  if (!DATE_RE.test(iso || "")) return iso || "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

function publicRecord(rec) {
  if (!rec) return { signed: false };
  const { ip, userAgent, ...rest } = rec;
  return { signed: true, ...rest };
}

export async function handleAgreement(request, env, url) {
  const m = url.pathname.match(/^\/api\/agreements\/([a-z0-9-]+)\/(status|sign|pdf)$/);
  const cfg = m && AGREEMENTS[m[1]];
  if (!cfg) return json(404, { error: "not_found" });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  const id = m[1], action = m[2];

  let body;
  try { body = await readJson(request); } catch { return json(400, { error: "bad_request" }); }
  const email = clean(body.email, 254).toLowerCase();
  if (!cfg.allowed.includes(email)) return json(403, { error: "not_allowed" });

  const kv = env.POSTS_CACHE;
  const existing = await kv.get(KV_KEY(id), "json");

  if (action === "status") return json(200, publicRecord(existing));

  if (action === "pdf") {
    if (!existing) return json(404, { error: "not_signed" });
    const pdf = await kv.get(KV_PDF(id), "arrayBuffer");
    if (!pdf) return json(404, { error: "pdf_missing" });
    return new Response(pdf, {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${cfg.fileName}"`,
        "cache-control": "no-store",
      },
    });
  }

  // action === "sign"
  if (existing) return json(409, { error: "already_signed", ...publicRecord(existing) });
  const f = {
    entity: clean(body.entity, 160),
    representative: clean(body.representative, 160),
    noticeEmail: clean(body.noticeEmail, 254).toLowerCase(),
    startDate: clean(body.startDate, 10),
    signature: clean(body.signature, 120),
    nameTitle: clean(body.nameTitle, 160),
    signatureDate: clean(body.signatureDate, 10),
  };
  const missing = [];
  if (!f.representative) missing.push("representative");
  if (!EMAIL_RE.test(f.noticeEmail)) missing.push("noticeEmail");
  if (!DATE_RE.test(f.startDate)) missing.push("startDate");
  if (!f.signature) missing.push("signature");
  if (!f.nameTitle) missing.push("nameTitle");
  if (!DATE_RE.test(f.signatureDate)) missing.push("signatureDate");
  if (body.consent !== true) missing.push("consent");
  if (missing.length) return json(422, { error: "missing_fields", fields: missing });

  // Fingerprint the exact page that was signed.
  const pageRes = await env.ASSETS.fetch(new URL(cfg.page, url.origin));
  if (!pageRes.ok) return json(500, { error: "page_unavailable" });
  const html = await pageRes.text();

  const record = {
    agreementId: id,
    ...f,
    verifiedEmail: email,
    signedAt: new Date().toISOString(),
    documentSha256: await sha256Hex(html),
    ip: request.headers.get("cf-connecting-ip") || "",
    userAgent: clean(request.headers.get("user-agent") || "", 300),
  };

  let pdfBytes;
  try {
    pdfBytes = await buildAgreementPdf(html, record, cfg);
  } catch (e) {
    console.error("agreements: pdf build failed " + (e && e.stack || e));
    return json(500, { error: "pdf_failed" });
  }
  record.pdfSha256 = await sha256Hex(pdfBytes);

  await kv.put(KV_PDF(id), pdfBytes);
  await kv.put(KV_KEY(id), JSON.stringify(record));

  const emailed = await sendCopy(env, cfg, record, pdfBytes);
  if (emailed !== record.emailed) {
    record.emailed = emailed;
    await kv.put(KV_KEY(id), JSON.stringify(record));
  }
  return json(200, publicRecord(record));
}

async function sendCopy(env, cfg, rec, pdfBytes) {
  const key = String(env.RESEND_API_KEY || "").trim();
  if (!key) {
    console.warn("agreements: RESEND_API_KEY not set, signed copy not emailed");
    return false;
  }
  const to = [...new Set([rec.noticeEmail, rec.verifiedEmail])];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const html =
    `<p>Hi,</p><p>Thank you for signing the <strong>${esc(cfg.title)}</strong>. Your signed copy is attached.</p>` +
    `<p>Signed by ${esc(rec.signature)} (${esc(rec.nameTitle)}) on ${esc(longDate(rec.signatureDate))}.<br>` +
    `Start date: ${esc(longDate(rec.startDate))}</p>` +
    `<p>If anything looks wrong, just reply to this email.</p><p>Joshua Ramírez<br>Activo Medical</p>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: "Bearer " + key, "content-type": "application/json" },
      body: JSON.stringify({
        from: env.AGREEMENTS_FROM || "Activo Medical <agreements@activomedical.com>",
        to,
        bcc: [cfg.notify],
        reply_to: cfg.notify,
        subject: `Signed: ${cfg.title}`,
        html,
        attachments: [{ filename: cfg.fileName, content: toBase64(pdfBytes) }],
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      console.error(`agreements: resend HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
      return false;
    }
    return true;
  } catch (e) {
    console.error("agreements: resend failed " + e.message);
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Read the agreement's own HTML into simple blocks for the PDF        */
/* ------------------------------------------------------------------ */

const SKIP_CLASSES = ["parties-grid", "meta-bar", "sign-ways", "sig-grid"];
const VOID = new Set(["br", "input", "img", "meta", "link", "hr", "source", "wbr"]);

function decode(s) {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

export function parseAgreementHtml(html) {
  const start = html.indexOf("<main");
  const end = html.indexOf("</main>");
  const src = start >= 0 && end > start ? html.slice(start, end) : html;
  const blocks = [];
  const stack = [];
  let skipDepth = 0, bold = 0;
  let cur = null;          // current text-collecting block
  let table = null, row = null, cell = null;
  let numText = null;      // h2 number span
  let inNum = false, pledgeLabel = false;

  const runsTarget = () => (cell ? cell : cur && cur.runs ? cur.runs : null);
  const pushText = (t) => {
    if (inNum) { numText = (numText || "") + t; return; }
    if (pledgeLabel && cur) { cur.label = (cur.label || "") + t; return; }
    const target = runsTarget();
    if (!target) return;
    target.push({ text: t, bold: bold > 0 });
  };

  const re = /<!--[\s\S]*?-->|<\/?([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
  let mt;
  while ((mt = re.exec(src))) {
    if (mt[0].startsWith("<!--")) continue;
    if (mt[3] !== undefined) {
      if (skipDepth) continue;
      const t = decode(mt[3]).replace(/\s+/g, " ");
      if (t) pushText(t);
      continue;
    }
    const tag = mt[1].toLowerCase();
    const closing = mt[0][1] === "/";
    const attrs = mt[2] || "";
    const cls = ((attrs.match(/class="([^"]*)"/) || [])[1] || "").split(/\s+/);

    if (!closing) {
      if (VOID.has(tag)) {
        if (tag === "br" && !skipDepth) pushText("\n");
        continue;
      }
      const entry = { tag, cls, skip: false };
      stack.push(entry);
      if (skipDepth) { skipDepth++; entry.skip = true; continue; }
      if (cls.some((c) => SKIP_CLASSES.includes(c))) { skipDepth = 1; entry.skip = true; continue; }

      if (tag === "strong" || tag === "b") bold++;
      else if (tag === "h2") { cur = { type: "h2", runs: [] }; numText = null; }
      else if (tag === "span" && cls.includes("num") && cur && cur.type === "h2") inNum = true;
      else if (tag === "h3") cur = { type: "h3", runs: [] };
      else if (tag === "p" && !cell) cur = { type: "p", runs: [], small: cls.includes("note-sm") };
      else if (tag === "li") cur = { type: "li", runs: [] };
      else if (tag === "table") { table = { type: "table", head: [], rows: [] }; }
      else if (tag === "tr" && table) { row = { cells: [], hl: cls.includes("hl"), head: false }; }
      else if ((tag === "td" || tag === "th") && row) { cell = []; if (tag === "th") row.head = true; }
      else if (tag === "div" && cls.includes("takeaway")) cur = { type: "pledge", runs: [], label: "" };
      else if (tag === "div" && cls.includes("k") && cur && cur.type === "pledge") pledgeLabel = true;
      continue;
    }

    // closing tag
    let entry = stack.pop();
    while (entry && entry.tag !== tag && stack.length) entry = stack.pop();
    if (!entry) continue;
    if (entry.skip) { skipDepth = Math.max(0, skipDepth - 1); continue; }

    if (tag === "strong" || tag === "b") bold = Math.max(0, bold - 1);
    else if (tag === "span" && inNum) inNum = false;
    else if (tag === "h2" && cur) { cur.num = (numText || "").trim(); blocks.push(cur); cur = null; }
    else if ((tag === "h3" || (tag === "p" && !cell) || tag === "li") && cur && cur.type !== "pledge") { blocks.push(cur); cur = null; }
    else if ((tag === "td" || tag === "th") && row && cell) { row.cells.push(cell); cell = null; }
    else if (tag === "tr" && table && row) { (row.head ? table.head = row.cells : table.rows.push(row)); row = null; }
    else if (tag === "table" && table) { blocks.push(table); table = null; }
    else if (tag === "div" && pledgeLabel && entry.cls.includes("k")) pledgeLabel = false;
    else if (tag === "div" && cur && cur.type === "pledge" && entry.cls.includes("takeaway")) { blocks.push(cur); cur = null; }
  }

  // Tidy runs: trim block edges, drop empties.
  const tidy = (runs) => {
    const out = runs.filter((r) => r.text !== "");
    while (out.length && !out[0].text.trim()) out.shift();
    while (out.length && !out[out.length - 1].text.trim()) out.pop();
    if (out.length) {
      out[0] = { ...out[0], text: out[0].text.replace(/^\s+/, "") };
      const l = out.length - 1;
      out[l] = { ...out[l], text: out[l].text.replace(/\s+$/, "") };
    }
    return out;
  };
  return blocks
    .map((b) => {
      if (b.type === "table") {
        return { ...b, head: b.head.map((c) => tidy(c)), rows: b.rows.map((r) => ({ ...r, cells: r.cells.map(tidy) })) };
      }
      return { ...b, runs: tidy(b.runs || []), label: b.label ? b.label.trim() : b.label };
    })
    .filter((b) => b.type === "table" || (b.runs && b.runs.length));
}

/* ------------------------------------------------------------------ */
/* PDF layout                                                          */
/* ------------------------------------------------------------------ */

const C = {
  ink: rgb(34 / 255, 26 / 255, 99 / 255),
  violet: rgb(107 / 255, 92 / 255, 255 / 255),
  indigo: rgb(58 / 255, 47 / 255, 179 / 255),
  muted: rgb(83 / 255, 82 / 255, 110 / 255),
  line: rgb(225 / 255, 221 / 255, 241 / 255),
  lav: rgb(239 / 255, 235 / 255, 252 / 255),
  ice: rgb(244 / 255, 251 / 255, 255 / 255),
  mint: rgb(43 / 255, 211 / 255, 198 / 255),
  sub: rgb(201 / 255, 197 / 255, 242 / 255),
  white: rgb(1, 1, 1),
  ok: rgb(14 / 255, 122 / 255, 111 / 255),
};

// Activo logo mark + wordmark (from the site header SVG, viewBox 0 0 584 215.8).
const LOGO_PATHS = [
  "M73.7,0 124.6,92.2 73.7,118.9 22.8,92.2ZM73.7,48.1 56.4,79.4 73.7,88.8 91,79.4ZM16.8,104.6 40.6,117.2 31.7,133.9 0.6,133.9ZM146.8,133.9 115.7,133.9 106.8,117.2 130.6,104.6Z",
  "M201.8,33.2c-30.6,0-52.1,21.2-52.1,51.2s21.6,51.2,52.1,51.2c19.5,0,34.6-8.8,44-22.7L223.7,97.6c-5.4,8.2-12.9,12.4-22.3,12.4-12.2,0-23.9-8.7-23.9-25.5,0-15.1,10.2-25.5,23.9-25.5,9.6,0,16.9,4.3,21.7,12.5L246.9,58.3C238.3,42.5,221.1,33.2,201.8,33.2Zm133.8,1.8H252.6v24.7h28.1v74.1h26.8v-74.1h28.1v-24.7Zm35.3,0H344v98.8H370.9v-98.8Zm111,0H453.9l-23.6,70.8-23.6-70.8H378.3l36,98.8h31.6Zm49.8-1.8c-30.6,0-52.2,21.7-52.2,51.2s21.7,51.2,52.2,51.2,52.2-21.7,52.2-51.2S562.2,33.2,531.6,33.2Zm0,25.7c14.4,0,24.3,10.4,24.3,25.5s-9.9,25.5-24.3,25.5S507.3,99.6,507.3,84.5,517.2,58.9,531.6,58.9Z",
];

const FALLBACK = { "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", "→": "->", "≤": "<=", "≥": ">=", "✓": "", " ": " ", "…": "..." };

export async function buildAgreementPdf(html, rec, cfg) {
  const blocks = parseAgreementHtml(html);
  const doc = await PDFDocument.create();
  doc.setTitle(cfg.title + " (signed)");
  doc.setAuthor("Activo Medical");
  doc.setCreationDate(new Date(rec.signedAt));

  const F = {
    reg: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    sig: await doc.embedFont(StandardFonts.TimesRomanItalic),
  };
  const charset = new Set(F.reg.getCharacterSet());
  const safe = (s) => [...String(s)].map((ch) => (ch === "\n" || charset.has(ch.codePointAt(0)) ? ch : FALLBACK[ch] ?? "?")).join("");

  const W = 612, H = 792, M = 50, CW = W - 2 * M, TOP = H - 48, BOTTOM = 56;
  let page, y;
  const pages = [];
  const newPage = () => { page = doc.addPage([W, H]); pages.push(page); y = TOP; };
  const ensure = (h) => { if (y - h < BOTTOM) newPage(); };

  // Break runs into lines that fit `width`.
  function layout(runs, size, width, boldAll = false) {
    const words = [];
    for (const r of runs) {
      const font = r.bold || boldAll ? F.bold : F.reg;
      const parts = safe(r.text).split(/(\n| )/);
      for (const p of parts) {
        if (p === "") continue;
        if (p === "\n") words.push({ br: true });
        else if (p === " ") words.push({ space: true, font });
        else words.push({ text: p, font });
      }
    }
    const lines = [[]];
    let lineW = 0;
    for (const w of words) {
      if (w.br) { lines.push([]); lineW = 0; continue; }
      if (w.space) {
        if (lines[lines.length - 1].length) { lines[lines.length - 1].push({ text: " ", font: w.font }); lineW += w.font.widthOfTextAtSize(" ", size); }
        continue;
      }
      const ww = w.font.widthOfTextAtSize(w.text, size);
      if (lineW + ww > width && lines[lines.length - 1].length) {
        const last = lines[lines.length - 1];
        while (last.length && last[last.length - 1].text === " ") last.pop();
        lines.push([]); lineW = 0;
      }
      lines[lines.length - 1].push(w);
      lineW += ww;
    }
    return lines.map((l) => { while (l.length && l[l.length - 1].text === " ") l.pop(); return l; });
  }
  function drawLine(line, x, yy, size, color) {
    let cx = x;
    for (const seg of line) {
      page.drawText(seg.text, { x: cx, y: yy, size, font: seg.font, color });
      cx += seg.font.widthOfTextAtSize(seg.text, size);
    }
  }
  function paragraph(runs, { size = 9.5, lead = 13.5, x = M, width = CW, color = C.muted, gapAfter = 6 } = {}) {
    for (const line of layout(runs, size, width)) {
      ensure(lead);
      drawLine(line, x, y - size, size, color);
      y -= lead;
    }
    y -= gapAfter;
  }
  const text = (s, x, yy, size, font, color) => page.drawText(safe(s), { x, y: yy, size, font, color });
  const R = (t, b = false) => [{ text: t, bold: b }];

  /* ---- Page 1 header ---- */
  newPage();
  const bandH = 150;
  page.drawRectangle({ x: 0, y: H - bandH, width: W, height: bandH, color: C.ink });
  const ls = 0.115;
  for (const d of LOGO_PATHS) page.drawSvgPath(d, { x: M, y: H - 30, scale: ls, color: C.white });
  text("Signed online", W - M - F.bold.widthOfTextAtSize("Signed online", 9), H - 38, 9, F.bold, C.white);
  const sd = longDate(rec.signedAt.slice(0, 10));
  text(sd, W - M - F.reg.widthOfTextAtSize(safe(sd), 9), H - 51, 9, F.reg, C.sub);
  text("Working Agreement", M, H - 92, 26, F.bold, C.white);
  text("How we work together, what is included, how we stay compliant, and what we track in the first 90 days.", M, H - 111, 9.5, F.reg, C.sub);
  text("Between " + cfg.client + " and Activo Medical", M, H - 132, 9.5, F.bold, C.white);
  y = H - bandH - 22;

  /* ---- Parties ---- */
  const boxW = (CW - 14) / 2, boxH = 82, boxTop = y;
  page.drawRectangle({ x: M, y: boxTop - boxH, width: boxW, height: boxH, color: C.ice, borderColor: C.line, borderWidth: 0.8 });
  page.drawRectangle({ x: M + boxW + 14, y: boxTop - boxH, width: boxW, height: boxH, color: C.lav, borderColor: C.line, borderWidth: 0.8 });
  text("CLIENT · " + cfg.client.toUpperCase(), M + 12, boxTop - 18, 7.5, F.bold, C.indigo);
  [["Entity / Name", rec.entity || "-"], ["Representative", rec.representative], ["Notice email", rec.noticeEmail]].forEach(([k, v], i) => {
    const yy = boxTop - 36 - i * 15;
    text(k, M + 12, yy, 8.5, F.reg, C.muted);
    const lines = layout(R(v), 8.5, boxW - 100);
    drawLine(lines[0] || [], M + 88, yy, 8.5, C.ink);
  });
  const ax = M + boxW + 26;
  text("MARKETING PARTNER · ACTIVO MEDICAL", ax, boxTop - 18, 7.5, F.bold, C.indigo);
  cfg.activo.lines.forEach((l, i) => text(l, ax, boxTop - 36 - i * 13, 8.5, i === 0 ? F.bold : F.reg, i === 0 ? C.ink : C.muted));
  y = boxTop - boxH - 12;
  page.drawRectangle({ x: M, y: y - 24, width: CW, height: 24, color: C.ice, borderColor: C.line, borderWidth: 0.8 });
  text("Start date:", M + 12, y - 15.5, 8.5, F.bold, C.indigo);
  text(longDate(rec.startDate), M + 64, y - 15.5, 8.5, F.bold, C.ink);
  text("Term:  Month-to-month", W - M - 12 - F.bold.widthOfTextAtSize("Term:  Month-to-month", 8.5), y - 15.5, 8.5, F.bold, C.indigo);
  y -= 40;

  /* ---- Body ---- */
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === "h2") {
      ensure(44);
      y -= 6;
      const num = safe(b.num || "");
      text(num, M, y - 12, 12, F.bold, C.violet);
      const titleX = M + (num ? F.bold.widthOfTextAtSize(num, 12) + 8 : 0);
      drawLine(layout(b.runs, 12, CW)[0] || [], titleX, y - 12, 12, C.ink);
      y -= 18;
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.5, color: C.lav });
      y -= 10;
    } else if (b.type === "h3") {
      ensure(30);
      y -= 2;
      const t = safe(b.runs.map((r) => r.text).join("").toUpperCase());
      text(t, M, y - 9, 8, F.bold, C.indigo);
      y -= 16;
    } else if (b.type === "p") {
      paragraph(b.runs, b.small ? { size: 8, lead: 11.5 } : {});
    } else if (b.type === "li") {
      const lines = layout(b.runs, 9.5, CW - 14);
      lines.forEach((line, j) => {
        ensure(13.5);
        if (j === 0) page.drawCircle({ x: M + 4, y: y - 6.5, size: 1.8, color: C.indigo });
        drawLine(line, M + 14, y - 9.5, 9.5, C.muted);
        y -= 13.5;
      });
      y -= 3;
    } else if (b.type === "pledge") {
      const lines = layout(b.runs, 9, CW - 110);
      const h = lines.length * 12.5 + 20;
      ensure(h + 8);
      page.drawRectangle({ x: M, y: y - h, width: CW, height: h, color: C.ink });
      layout(R(b.label || "Pledge"), 7.5, 80, true).forEach((line, j) => drawLine(line, M + 12, y - 18 - j * 10, 7.5, C.mint));
      lines.forEach((line, j) => drawLine(line, M + 100, y - 18 - j * 12.5, 9, C.white));
      y -= h + 12;
    } else if (b.type === "table") {
      const cols = b.head.length || (b.rows[0] ? b.rows[0].cells.length : 1);
      const widths = cols === 3 ? [0.22, 0.58, 0.2] : cols === 2 ? [0.25, 0.75] : Array(cols).fill(1 / cols);
      const colW = widths.map((w) => w * CW);
      const pad = 6, size = 8.5, lead = 11.5;
      const drawHead = () => {
        ensure(20);
        let cx = M;
        b.head.forEach((c, k) => { text(c.map((r) => r.text).join("").toUpperCase(), cx + pad, y - 11, 7, F.bold, C.muted); cx += colW[k]; });
        y -= 16;
        page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.2, color: C.ink });
      };
      if (b.head.length) drawHead();
      for (const row of b.rows) {
        const cellLines = row.cells.map((c, k) => layout(c, size, colW[k] - 2 * pad));
        const h = Math.max(...cellLines.map((l) => l.length)) * lead + 2 * pad;
        if (y - h < BOTTOM) { newPage(); if (b.head.length) drawHead(); }
        if (row.hl) page.drawRectangle({ x: M, y: y - h, width: CW, height: h, color: C.lav });
        let cx = M;
        cellLines.forEach((lines, k) => {
          lines.forEach((line, j) => drawLine(line, cx + pad, y - pad - size - j * lead + 1, size, k === 0 ? C.ink : C.muted));
          cx += colW[k];
        });
        y -= h;
        page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: C.line });
      }
      y -= 10;
    }
  }

  /* ---- Signatures ---- */
  ensure(210);
  y -= 4;
  const sTop = y, sH = 92;
  const sBox = (x, fill, label, sig, nameTitle, date) => {
    page.drawRectangle({ x, y: sTop - sH, width: boxW, height: sH, color: fill, borderColor: C.line, borderWidth: 0.8 });
    text(label.toUpperCase(), x + 12, sTop - 18, 7.5, F.bold, C.indigo);
    text(sig, x + 12, sTop - 44, 17, F.sig, C.ink);
    page.drawLine({ start: { x: x + 12, y: sTop - 50 }, end: { x: x + boxW - 12, y: sTop - 50 }, thickness: 0.8, color: C.ink });
    text("Name / Title: ", x + 12, sTop - 66, 8.5, F.reg, C.muted);
    drawLine(layout(R(nameTitle, true), 8.5, boxW - 80)[0] || [], x + 12 + F.reg.widthOfTextAtSize("Name / Title: ", 8.5), sTop - 66, 8.5, C.ink);
    text("Date: ", x + 12, sTop - 80, 8.5, F.reg, C.muted);
    text(longDate(date), x + 12 + F.reg.widthOfTextAtSize("Date: ", 8.5), sTop - 80, 8.5, F.bold, C.ink);
  };
  sBox(M, C.ice, cfg.client, rec.signature, rec.nameTitle, rec.signatureDate);
  sBox(M + boxW + 14, C.lav, "Activo Medical", cfg.activo.signature, cfg.activo.nameTitle, cfg.activo.date);
  y = sTop - sH - 16;

  /* ---- Signature record ---- */
  const recLines = [
    ["Agreement ID", rec.agreementId],
    ["Signed online by", `${rec.signature} (${rec.nameTitle})`],
    ["Verified email", rec.verifiedEmail],
    ["Signed at (UTC)", rec.signedAt.replace("T", " ").replace(/\.\d+Z$/, " UTC")],
    ["IP address", rec.ip || "-"],
    ["Electronic consent", "Signer agreed to sign this agreement electronically"],
    ["Document SHA-256", rec.documentSha256],
  ];
  const rh = recLines.length * 11.5 + 28;
  ensure(rh);
  page.drawRectangle({ x: M, y: y - rh, width: CW, height: rh, borderColor: C.line, borderWidth: 0.8 });
  text("ELECTRONIC SIGNATURE RECORD", M + 12, y - 16, 7.5, F.bold, C.ok);
  recLines.forEach(([k, v], i) => {
    const yy = y - 30 - i * 11.5;
    text(k, M + 12, yy, 7.5, F.bold, C.muted);
    text(v, M + 110, yy, 7.5, F.reg, C.ink);
  });
  y -= rh;

  /* ---- Footer on every page ---- */
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 38 }, end: { x: W - M, y: 38 }, thickness: 0.6, color: C.line });
    p.drawText(safe("hello@activomedical.com · +52 664 415 9650"), { x: M, y: 25, size: 7.5, font: F.reg, color: C.muted });
    const r = safe(`${cfg.title} · Signed · Page ${i + 1} of ${pages.length}`);
    p.drawText(r, { x: W - M - F.reg.widthOfTextAtSize(r, 7.5), y: 25, size: 7.5, font: F.reg, color: C.muted });
  });

  return await doc.save();
}
