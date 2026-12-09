const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const HUBSPOT_FORM = "https://api.hsforms.com/submissions/v3/integration/submit/51333853/4e2ebbc8-4c36-4205-8c96-21a77b675888";
const FORMSPREE_FORM = "https://formspree.io/f/xzdkodev";
const MAX_BODY_BYTES = 16 * 1024;
const ACTIONS = { contact: "lead_contact", whatsapp: "lead_whatsapp" };
const HUBSPOT_REQUIRED = ["firstname", "phone", "email"];
const HUBSPOT_OPTIONAL = ["especialidad", "principal_reto"];

const reply = (status, error) => Response.json(error ? { error } : { ok: true }, {
  status,
  headers: { "cache-control": "no-store" },
});
const trimmed = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
const sendJson = (url, body, extraHeaders = {}) => fetch(url, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json", ...extraHeaders },
  body: JSON.stringify(body),
  // Workers reject redirect: "error" without a compatibility flag. With
  // "manual" a redirect comes back as a 3xx, which response.ok treats as a failure.
  redirect: "manual",
  signal: AbortSignal.timeout(8000),
});

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return {};
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new RangeError("Request body too large");
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

function pageUrl(value, origin) {
  try {
    const page = new URL(trimmed(value, 2048));
    return page.origin === origin ? page.href : origin + "/";
  } catch {
    return origin + "/";
  }
}

async function logDelivery(target, response) {
  const text = await response.text().catch(() => "");
  console.error(`leads: ${target} HTTP ${response.status} ${text.slice(0, 300)}`);
}

// Formspree can restrict a form to the site's domain; send the same Origin
// and Referer a browser on activomedical.com would. Formshield (its spam
// filter) flags requests with no User-Agent, which is what a Worker fetch
// sends by default, so pass on the visitor's own browser headers.
const VISITOR_HEADERS = ["user-agent", "accept-language"];

async function sendFormspree(body, origin, pageUri, request) {
  const visitor = {};
  for (const name of VISITOR_HEADERS) {
    const value = request.headers.get(name);
    if (value) visitor[name] = value.slice(0, 512);
  }
  const response = await sendJson(FORMSPREE_FORM, body, { ...visitor, origin, referer: pageUri });
  if (!response.ok) await logDelivery("formspree", response);
  return response.ok;
}

async function forwardContact(values, pageUri, pageName, request) {
  const fields = [...HUBSPOT_REQUIRED, ...HUBSPOT_OPTIONAL]
    .filter((name) => values[name])
    .map((name) => ({ name, value: values[name] }));
  const hutk = request.headers.get("cookie")?.match(/(?:^|;\s*)hubspotutk=([a-f0-9]{32})(?:;|$)/i)?.[1];
  const context = { pageUri, pageName, ...(hutk && { hutk }) };
  const response = await sendJson(HUBSPOT_FORM, { fields, context });
  if (!response.ok) await logDelivery("hubspot", response.clone());
  if (response.ok || response.status !== 400) return response.ok;

  // Keep the existing retry for optional fields that don't match HubSpot's configured options.
  const data = await response.json().catch(() => ({}));
  const errors = Array.isArray(data.errors) ? data.errors : [];
  const rejected = new Set(errors.flatMap((item) =>
    [...String(item?.message || "").matchAll(/fields\.(\w+)/g)].map((match) => match[1])
  ));
  const retained = fields.filter(({ name }) => !HUBSPOT_OPTIONAL.includes(name) || !rejected.has(name));
  if (retained.length === fields.length || HUBSPOT_REQUIRED.some((name) => rejected.has(name))) return false;
  return (await sendJson(HUBSPOT_FORM, { fields: retained, context })).ok;
}

export async function handleLead(request, env, url, channel) {
  if (request.method !== "POST") return reply(405, "method");
  if (request.headers.get("origin") !== url.origin) return reply(403, "origin");
  if (!/^application\/json\b/i.test(request.headers.get("content-type") || "")) return reply(415, "content_type");
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return reply(413, "size");

  let payload;
  try {
    payload = await readBody(request);
  } catch (error) {
    return error instanceof RangeError ? reply(413, "size") : reply(400, "input");
  }
  const token = typeof payload?.token === "string" ? payload.token.trim() : "";
  if (!token || token.length > 2048) return reply(403, "turnstile");

  const fields = payload.fields || {};
  const name = trimmed(fields.firstname, 160);
  const phone = trimmed(fields.phone, 32);
  const email = trimmed(fields.email, 254);
  const digits = phone.replace(/\D/g, "").length;
  if (name.length < 2 || !/^[+\d ().-]+$/.test(phone) || digits < 7 || digits > 16 ||
      (channel === "contact" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return reply(400, "input");
  }
  // A pasted secret can carry a trailing newline or spaces.
  const secret = String(env.TURNSTILE_SECRET_KEY || "").trim();
  if (!secret) {
    console.error("leads: TURNSTILE_SECRET_KEY is not set");
    return reply(503, "verification_unavailable");
  }

  let verification;
  try {
    const remoteip = request.headers.get("cf-connecting-ip");
    const response = await sendJson(SITEVERIFY, {
      secret,
      response: token,
      ...(remoteip && { remoteip }),
    });
    if (!response.ok) {
      console.error("leads: siteverify HTTP " + response.status);
      return reply(503, "verification_unavailable");
    }
    verification = await response.json();
  } catch (error) {
    console.error("leads: siteverify failed: " + (error && error.message));
    return reply(503, "verification_unavailable");
  }
  const errorCodes = Array.isArray(verification?.["error-codes"]) ? verification["error-codes"] : [];
  if (errorCodes.length) console.error("leads: siteverify error-codes " + errorCodes.join(","));
  if (errorCodes.some((code) =>
    ["internal-error", "missing-input-secret", "invalid-input-secret"].includes(code)
  )) return reply(503, "verification_unavailable");
  if (verification?.success !== true || verification.hostname !== url.hostname ||
      verification.action !== ACTIONS[channel]) return reply(403, "turnstile");

  const pageUri = pageUrl(payload.pageUri, url.origin);
  const specialty = trimmed(fields.especialidad, 160);
  try {
    const forwarded = channel === "contact"
      ? await forwardContact({
        firstname: name, phone, email, especialidad: specialty, principal_reto: trimmed(fields.principal_reto, 506),
      }, pageUri, trimmed(payload.pageName, 250), request)
      : await sendFormspree({
        Nombre: name,
        Telefono: phone,
        Pais: trimmed(fields.country, 80),
        Motivo: trimmed(fields.topic, 160),
        Ciudad: trimmed(fields.city, 80),
        Especialidad: specialty,
        Pagina: pageUri,
        Fecha: trimmed(fields.date, 80),
        _subject: `Nuevo contacto por WhatsApp: ${name.replace(/[\r\n]+/g, " ")}`,
      }, url.origin, pageUri, request);
    return forwarded ? reply(200) : reply(502, "delivery");
  } catch (error) {
    console.error(`leads: ${channel} delivery failed: ` + (error && error.message));
    return reply(502, "delivery");
  }
}
