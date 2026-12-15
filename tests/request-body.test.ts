import test from "node:test";
import assert from "node:assert/strict";
import { readJsonBody } from "../lib/security";

test("JSON body reader parses valid payloads within the byte limit", async () => {
  const request = new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Warung" }),
  });

  assert.deepEqual(await readJsonBody(request), {
    ok: true,
    value: { name: "Warung" },
  });
});

test("JSON body reader rejects oversized streamed payloads", async () => {
  const request = new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ note: "🙂".repeat(20) }),
  });

  assert.deepEqual(await readJsonBody(request, 32), {
    ok: false,
    status: 413,
    error: "Permintaan terlalu besar.",
  });
});

test("JSON body reader rejects an oversized declared content length", async () => {
  const request = new Request("http://localhost/api/test", {
    method: "POST",
    headers: {
      "Content-Length": "33",
      "Content-Type": "application/json",
    },
    body: "{}",
  });

  assert.deepEqual(await readJsonBody(request, 32), {
    ok: false,
    status: 413,
    error: "Permintaan terlalu besar.",
  });
});

test("JSON body reader returns a client error for malformed JSON", async () => {
  const request = new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: '{"name":',
  });

  assert.deepEqual(await readJsonBody(request), {
    ok: false,
    status: 400,
    error: "JSON permintaan tidak valid.",
  });
});

test("JSON body reader rejects deeply nested JSON before sanitization", async () => {
  const body = `${"[".repeat(65)}0${"]".repeat(65)}`;
  const request = new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });

  assert.deepEqual(await readJsonBody(request), {
    ok: false,
    status: 400,
    error: "Struktur JSON terlalu dalam.",
  });
});
