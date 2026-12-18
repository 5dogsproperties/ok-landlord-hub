/**
 * OK Landlord Hub email capture.
 * POST /api/subscribe stores a contact in Resend and, when a segment id is
 * configured, adds that contact to the ok-landlord-hub segment.
 *
 * RESEND_API_KEY is a Worker secret. RESEND_SEGMENT_ID or RESEND_AUDIENCE_ID
 * is the segment id from the Resend dashboard (plain var, not a secret).
 * Audiences were replaced by segments; both env names read the same id.
 */

const ALLOWED_ORIGINS = new Set([
  "https://oklandlordhub.com",
  "https://www.oklandlordhub.com",
]);

const MAX_BODY_BYTES = 4096;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SEGMENT_RE = /^[A-Za-z0-9_-]{1,128}$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      if (!origin || !ALLOWED_ORIGINS.has(origin)) {
        return new Response(null, { status: 403, headers: baseHeaders() });
      }
      return new Response(null, {
        status: 204,
        headers: {
          ...baseHeaders(),
          ...corsHeaders(origin),
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Accept",
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    if (request.method !== "POST" || path !== "/api/subscribe") {
      const status = request.method !== "POST" && path === "/api/subscribe" ? 405 : 404;
      return respond(request, origin, status, {
        ok: false,
        error: status === 405 ? "Method not allowed" : "Not found",
      });
    }

    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return respond(request, origin, 403, { ok: false, error: "Origin not allowed" });
    }

    let raw;
    try {
      raw = await readBody(request);
    } catch (err) {
      const tooLarge = err && err.message === "too-large";
      return respond(request, origin, tooLarge ? 413 : 400, {
        ok: false,
        error: tooLarge ? "Request is too large" : "Invalid request",
      });
    }

    const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
    let payload;
    try {
      payload = parsePayload(raw, contentType);
    } catch {
      return respond(request, origin, 415, { ok: false, error: "Unsupported content type" });
    }
    if (!payload) {
      return respond(request, origin, 400, { ok: false, error: "Invalid request" });
    }

    if (honeypotTripped(payload.company)) {
      console.log(JSON.stringify({ event: "subscribe", outcome: "honeypot" }));
      return respond(request, origin, 200, { ok: true });
    }

    const email = normalizeEmail(payload.email);
    if (!email) {
      return respond(request, origin, 400, { ok: false, error: "Enter a valid email address." });
    }

    const source = normalizeSource(payload.source);
    const segment = segmentId(env);

    if (!env || !env.RESEND_API_KEY) {
      console.error(JSON.stringify({ event: "subscribe", outcome: "missing_api_key", source }));
      return respond(request, origin, 500, { ok: false, error: "Subscribe is unavailable right now." });
    }

    try {
      const created = await createContact(env.RESEND_API_KEY, email, segment);
      if (created.ok) {
        console.log(JSON.stringify({ event: "subscribe", outcome: "created", segment: Boolean(segment), source }));
        return respond(request, origin, 200, { ok: true });
      }
      if (created.already) {
        if (segment) {
          const joined = await addToSegment(env.RESEND_API_KEY, email, segment);
          if (!joined) {
            console.error(JSON.stringify({ event: "subscribe", outcome: "segment_error", source }));
            return respond(request, origin, 502, { ok: false, error: "Could not save that address." });
          }
        }
        console.log(JSON.stringify({ event: "subscribe", outcome: "exists", segment: Boolean(segment), source }));
        return respond(request, origin, 200, { ok: true });
      }
      console.error(JSON.stringify({ event: "subscribe", outcome: "resend_error", status: created.status, source }));
      return respond(request, origin, 502, { ok: false, error: "Could not save that address." });
    } catch (err) {
      console.error(JSON.stringify({ event: "subscribe", outcome: "network_error", source }));
      return respond(request, origin, 502, { ok: false, error: "Could not save that address." });
    }
  },
};

function segmentId(env) {
  const raw = String((env && (env.RESEND_SEGMENT_ID || env.RESEND_AUDIENCE_ID)) || "").trim();
  if (!raw) return "";
  if (!SEGMENT_RE.test(raw)) {
    console.error(JSON.stringify({ event: "subscribe", outcome: "bad_segment_id" }));
    return "";
  }
  return raw;
}

function normalizeEmail(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (trimmed.length < 3 || trimmed.length > 320) return "";
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return "";
  if (!EMAIL_RE.test(trimmed)) return "";
  const at = trimmed.lastIndexOf("@");
  return trimmed.slice(0, at) + "@" + trimmed.slice(at + 1).toLowerCase();
}

function normalizeSource(value) {
  if (typeof value !== "string") return "oklandlordhub-home";
  const source = value.trim();
  return /^[\w.-]{1,64}$/.test(source) ? source : "oklandlordhub-home";
}

function honeypotTripped(value) {
  if (value == null) return false;
  if (typeof value === "string") return value.trim() !== "";
  return true;
}

function parsePayload(raw, contentType) {
  if (!raw) return null;
  if (contentType.includes("application/json") || contentType === "") {
    try {
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object" || Array.isArray(data)) return null;
      return data;
    } catch {
      if (contentType.includes("application/json")) return null;
    }
  }
  if (contentType.includes("application/x-www-form-urlencoded") || contentType === "") {
    const params = new URLSearchParams(raw);
    if (![...params.keys()].length) return null;
    return {
      email: params.get("email"),
      company: params.get("company"),
      source: params.get("source"),
    };
  }
  throw new Error("unsupported");
}

async function readBody(request) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      const error = new Error("too-large");
      throw error;
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buf.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(buf);
}

async function createContact(apiKey, email, segment) {
  const body = { email, unsubscribed: false };
  if (segment) body.segments = [{ id: segment }];
  const res = await fetch("https://api.resend.com/contacts", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (res.ok) {
    await res.body?.cancel();
    return { ok: true, status: res.status };
  }
  const detail = await readError(res);
  if (alreadyExists(res.status, detail)) return { already: true, status: res.status };
  return { ok: false, status: res.status };
}

async function addToSegment(apiKey, email, segment) {
  const res = await fetch(
    "https://api.resend.com/contacts/" + encodeURIComponent(email) + "/segments/" + encodeURIComponent(segment),
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8000),
    }
  );
  if (res.ok || res.status === 409) {
    await res.body?.cancel();
    return true;
  }
  const detail = await readError(res);
  return alreadyExists(res.status, detail);
}

function alreadyExists(status, detail) {
  if (status === 409) return true;
  const msg = String(detail.message || detail.error || detail.name || "").toLowerCase();
  return msg.includes("already exists");
}

async function readError(res) {
  try {
    const text = await res.text();
    if (!text || text.length > 2000) return {};
    const data = JSON.parse(text);
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

function wantsHtml(request) {
  const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
  if (contentType.includes("application/json")) return false;
  const accept = request.headers.get("Accept") || "";
  if (accept.includes("application/json") && !accept.includes("text/html")) return false;
  return contentType.includes("application/x-www-form-urlencoded") || accept.includes("text/html");
}

function respond(request, origin, status, body) {
  const headers = { ...baseHeaders(), ...corsHeaders(origin) };
  if (request.method === "POST" && wantsHtml(request)) {
    const ok = body.ok === true;
    headers["Content-Type"] = "text/html; charset=utf-8";
    return new Response(htmlPage(ok), { status: ok ? 200 : status, headers });
  }
  headers["Content-Type"] = "application/json; charset=utf-8";
  return new Response(JSON.stringify(body), { status, headers });
}

function htmlPage(ok) {
  const title = ok ? "You're on the list" : "We couldn't save that address";
  const message = ok
    ? "We'll email you when a new Oklahoma playbook publishes."
    : 'That didn\'t go through. Email <a href="mailto:5dogsproperties@gmail.com">5dogsproperties@gmail.com</a> and we\'ll add you.';
  const color = ok ? "#133124" : "#9B1C1C";
  const background = ok ? "#E8F0EA" : "#FFFFFF";
  const border = ok ? "#1B4332" : "#9B1C1C";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${title}</title></head><body style="margin:0;background:#FAF8F4;color:#141C18;font:400 16px/1.5 system-ui,sans-serif"><main style="max-width:36rem;margin:8vh auto;padding:24px"><p style="margin:0;font:500 12.5px/1.2 ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;color:#1B4332">Updates · Oklahoma landlords</p><h1 style="margin:10px 0 0;font:600 32px/1.15 Georgia,serif;color:#141C18">${title}</h1><p style="margin:18px 0 0;padding:12px 14px;border-radius:10px;background:${background};color:${color};border:1px solid ${border}">${message}</p><p style="margin:18px 0 0"><a href="https://oklandlordhub.com/#updates" style="color:#1B4332">Back to OK Landlord Hub</a></p></main></body></html>`;
}

function baseHeaders() {
  return {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    Vary: "Origin",
  };
}

function corsHeaders(origin) {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return { "Access-Control-Allow-Origin": origin };
}
