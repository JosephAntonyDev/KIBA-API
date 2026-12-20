import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions, Response } from "miniflare";

test("Firebase, D1 vacía, CORS y perfiles aislados", async (t) => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "test", alg: "RS256" };
  const now = Math.floor(Date.now() / 1000);
  const project = "demo";
  const origin = "https://front.test";
  const token = (sub, provider = "password", extra = {}) =>
    new SignJWT({
      sub,
      auth_time: now,
      iat: now,
      exp: now + 3600,
      iss: "https://securetoken.google.com/" + project,
      aud: project,
      firebase: { sign_in_provider: provider },
      ...extra,
    })
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .sign(privateKey);
  const { outputFiles } = await build({
    entryPoints: ["src/index.ts"],
    bundle: true,
    loader: { ".sql": "text" },
    write: false,
    format: "esm",
    conditions: ["workerd", "worker"],
  });
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: outputFiles[0].text,
      compatibilityDate: "2026-01-01",
      d1Databases: ["DB"],
      bindings: { FIREBASE_PROJECT_ID: project, FRONTEND_ORIGIN: origin },
      outboundService: () =>
        new Response(JSON.stringify({ keys: [jwk] }), {
          headers: { "content-type": "application/json" },
        }),
    }),
  );
  t.after(() => worker.dispose());
  const request = (jwt, body) =>
    worker.dispatchFetch("https://api.test/v1/me", {
      method: body ? "PUT" : "GET",
      headers: {
        origin,
        authorization: "Bearer " + jwt,
        "content-type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  assert.equal(
    (
      await worker.dispatchFetch("https://api.test/v1/sessions", {
        method: "POST",
      })
    ).status,
    404,
  );
  for (const jwt of [
    "bad",
    await token("a", "password", { iss: "https://other.test" }),
    await token("a", "anonymous"),
    await token("a", "password", { aud: "other" }),
    await token("a", "password", { exp: now - 20 }),
  ]) {
    assert.equal((await request(jwt)).status, 401);
  }
  const a = await token("a");
  const response = await request(a);
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
  assert.equal(response.status, 200);
  const {
    revision,
    data: { id, ...fields },
  } = await response.json();
  const update = {
    ...fields,
    revision,
    username: "Akira",
    name: "Akira",
    favorites: ["mlbb"],
  };
  for (const username of [
    "abc",
    " hola",
    "a bcd",
    "nombre@",
    "x".repeat(21),
    undefined,
  ]) {
    assert.equal((await request(a, { ...update, username })).status, 422);
  }
  assert.equal((await request(a, update)).status, 200);
  assert.equal((await (await request(a)).json()).data.username, "akira");
  assert.equal((await request(a, update)).status, 409);
  assert.equal(
    (await (await request(await token("a", "google.com"))).json()).data.name,
    "Akira",
  );
  assert.notEqual(
    (await (await request(await token("b", "google.com"))).json()).data.name,
    "Akira",
  );
});
