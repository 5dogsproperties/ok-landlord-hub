import assert from "node:assert/strict";
import worker from "./index.js";

const ORIGIN = "https://oklandlordhub.com";
const KEY = "re_test_key";
const calls = [];

globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), init });
  return new Response(JSON.stringify({ id: "contact_1" }), { status: 200 });
};

function post(body, { origin = ORIGIN, path = "/api/subscribe", contentType = "application/json", accept = "application/json" } = {}) {
  const headers = { "Content-Type": contentType, Accept: accept };
  if (origin) headers.Origin = origin;
  return new Request("https://oklandlordhub-subscribe.oklandlordhub.workers.dev" + path, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

let passed = 0;
async function test(name, fn) {
  calls.length = 0;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify({ id: "contact_1" }), { status: 200 });
  };
  await fn();
  passed += 1;
  console.log("ok", name);
}

await test("preflight allows the site origin", async () => {
  const res = await worker.fetch(new Request("https://oklandlordhub-subscribe.oklandlordhub.workers.dev/api/subscribe", {
    method: "OPTIONS",
    headers: { Origin: ORIGIN, "Access-Control-Request-Method": "POST" },
  }), {});
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.match(res.headers.get("Access-Control-Allow-Methods"), /POST/);
  assert.equal(calls.length, 0);
});

await test("preflight rejects other origins", async () => {
  const res = await worker.fetch(new Request("https://oklandlordhub-subscribe.oklandlordhub.workers.dev/api/subscribe", {
    method: "OPTIONS",
    headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "POST" },
  }), {});
  assert.equal(res.status, 403);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), null);
});

await test("posts email, unsubscribed false, and the audience segment id", async () => {
  const res = await worker.fetch(
    post({ email: "Ada@Example.com", company: "", source: "oklandlordhub-home" }),
    { RESEND_API_KEY: KEY, RESEND_AUDIENCE_ID: "seg_ok_123" }
  );
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  const sent = calls.at(-1);
  assert.equal(sent.url, "https://api.resend.com/contacts");
  assert.equal(sent.init.headers.Authorization, "Bearer " + KEY);
  assert.deepEqual(JSON.parse(sent.init.body), {
    email: "Ada@example.com",
    unsubscribed: false,
    segments: [{ id: "seg_ok_123" }],
  });
});

await test("RESEND_SEGMENT_ID wins over RESEND_AUDIENCE_ID", async () => {
  const res = await worker.fetch(
    post({ email: "a@b.co", company: "" }),
    { RESEND_API_KEY: KEY, RESEND_AUDIENCE_ID: "aud_old", RESEND_SEGMENT_ID: "seg_new" }
  );
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(calls.at(-1).init.body).segments, [{ id: "seg_new" }]);
});

await test("omits segments when no id is configured", async () => {
  const res = await worker.fetch(post({ email: "a@b.co", company: "" }), { RESEND_API_KEY: KEY });
  assert.equal(res.status, 200);
  const payload = JSON.parse(calls.at(-1).init.body);
  assert.equal(payload.email, "a@b.co");
  assert.equal(payload.unsubscribed, false);
  assert.equal(Object.hasOwn(payload, "segments"), false);
});

await test("honeypot skips Resend", async () => {
  const res = await worker.fetch(post({ email: "a@b.co", company: "Acme" }), { RESEND_API_KEY: KEY });
  assert.equal((await res.json()).ok, true);
  assert.equal(calls.length, 0);
});

await test("rejects a bad email and a foreign origin", async () => {
  const bad = await worker.fetch(post({ email: "not-an-email", company: "" }), { RESEND_API_KEY: KEY });
  assert.equal(bad.status, 400);
  const foreign = await worker.fetch(
    post({ email: "a@b.co", company: "" }, { origin: "https://evil.example" }),
    { RESEND_API_KEY: KEY }
  );
  assert.equal(foreign.status, 403);
  assert.equal(calls.length, 0);
});

await test("existing contact is success and joins the segment", async () => {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url) === "https://api.resend.com/contacts") {
      return new Response(JSON.stringify({ message: "Contact already exists" }), { status: 409 });
    }
    return new Response(JSON.stringify({ id: "seg_ok_123" }), { status: 200 });
  };
  const res = await worker.fetch(
    post({ email: "a@b.co", company: "" }),
    { RESEND_API_KEY: KEY, RESEND_AUDIENCE_ID: "seg_ok_123" }
  );
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ok, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, "https://api.resend.com/contacts/a%40b.co/segments/seg_ok_123");
  assert.equal(calls[1].init.headers.Authorization, "Bearer " + KEY);
});

await test("missing API key does not call Resend", async () => {
  const res = await worker.fetch(post({ email: "a@b.co", company: "" }), {});
  assert.equal(res.status, 500);
  assert.equal(calls.length, 0);
});

await test("urlencoded form returns HTML", async () => {
  const bad = await worker.fetch(new Request("https://oklandlordhub-subscribe.oklandlordhub.workers.dev/api/subscribe", {
    method: "POST",
    headers: {
      Origin: ORIGIN,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "text/html",
    },
    body: "email=nope&company=&source=oklandlordhub-home",
  }), { RESEND_API_KEY: KEY });
  const badHtml = await bad.text();
  assert.equal(bad.status, 400);
  assert.match(bad.headers.get("Content-Type"), /text\/html/);
  assert.match(badHtml, /mailto:5dogsproperties@gmail.com/);

  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify({ id: "c" }), { status: 200 });
  };
  const ok = await worker.fetch(new Request("https://oklandlordhub-subscribe.oklandlordhub.workers.dev/api/subscribe", {
    method: "POST",
    headers: {
      Origin: "https://www.oklandlordhub.com",
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "text/html",
    },
    body: "email=ada%40example.com&company=&source=oklandlordhub-home",
  }), { RESEND_API_KEY: KEY, RESEND_SEGMENT_ID: "seg_ok_123" });
  const okHtml = await ok.text();
  assert.equal(ok.status, 200);
  assert.match(okHtml, /You're on the list/);
  assert.equal(ok.headers.get("Access-Control-Allow-Origin"), "https://www.oklandlordhub.com");
  assert.deepEqual(JSON.parse(calls.at(-1).init.body), {
    email: "ada@example.com",
    unsubscribed: false,
    segments: [{ id: "seg_ok_123" }],
  });
});

await test("unknown path is 404 and GET is 405", async () => {
  const missing = await worker.fetch(post({ email: "a@b.co" }, { path: "/other" }), { RESEND_API_KEY: KEY });
  assert.equal(missing.status, 404);
  const get = await worker.fetch(new Request("https://oklandlordhub-subscribe.oklandlordhub.workers.dev/api/subscribe"), { RESEND_API_KEY: KEY });
  assert.equal(get.status, 405);
});

await test("oversized body is rejected before Resend", async () => {
  const res = await worker.fetch(post({ email: "a@b.co", company: "x".repeat(5000) }), { RESEND_API_KEY: KEY });
  assert.equal(res.status, 413);
  assert.equal(calls.length, 0);
});

console.log(passed + " tests passed");
