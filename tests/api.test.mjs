import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

let worker;
before(async () => {
  const { outputFiles } = await build({
    entryPoints: ["src/index.ts"],
    bundle: true,
    loader: { ".sql": "text" },
    write: false,
    format: "esm",
    target: "es2022",
    conditions: ["workerd", "worker"],
  });
  worker = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      bindings: { AUTH_MODE: "local" },
      script: outputFiles[0].text,
      compatibilityDate: "2026-01-01",
      d1Databases: ["DB"],
    }),
  );
  const db = await worker.getD1Database("DB");
  for (const file of (await readdir("migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sql = await readFile("migrations/" + file, "utf8");
    await db.batch(
      sql
        .split(";")
        .filter((s) => s.trim())
        .map((s) => db.prepare(s)),
    );
  }
});
after(async () => worker?.dispose());
function client(token) {
  return async (path, method = "GET", data, status = 200) => {
    const response = await worker.dispatchFetch("https://kiba.local" + path, {
      method,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    const result = await response.text();
    if (status === null) return response.status;
    assert.equal(response.status, status, method + " " + path + " " + result);
    return result ? JSON.parse(result) : null;
  };
}
async function guest() {
  const { token } = await client()("/v1/sessions", "POST", undefined, 201);
  assert.ok(token);
  return client(token);
}
const events = "/v1/events";
const wheel = {
  title: "Sorteo",
  game: "mlbb",
  format: "wheel",
  players: ["Akira", "Neko", "Kuro"],
  prizes: ["500", "250"],
};
test("Salud, autenticación, clanes y aislamiento entre organizadores", async () => {
  assert.deepEqual(await client()("/health"), { ok: true });
  await client()(events, "GET", undefined, 401);
  const a = await guest(),
    b = await guest();
  const { data: clan } = await a(
    "/v1/clans",
    "POST",
    { name: "Oni", members: wheel.players },
    201,
  );
  const input = { ...wheel, players: undefined, clanId: clan.id };
  await b(events, "POST", input, 404);
  const { data } = await a(events, "POST", input, 201);
  assert.deepEqual(data.players, clan.members);
  assert.equal(data.clan, clan.name);
  await b(events + "/" + data.id, "GET", undefined, 404);
  await b(events + "/" + data.id + "/draw", "POST", { revision: 1 }, 404);
  assert.deepEqual(await b(events), []);
});
test("Rechaza campos del servidor, duplicados, arte externo y exceso de participantes", async () => {
  const send = await guest();
  for (const bad of [
    { owned: true },
    { awards: [] },
    { cover: "https://test.invalid" },
    { players: ["a", "A"] },
    { players: Array.from({ length: 51 }, (_, i) => String(i)) },
  ]) {
    await send(events, "POST", { ...wheel, ...bad }, 422);
  }
  assert.deepEqual(await send(events), []);
});
test("Dos giros simultáneos adjudican un premio y el reinicio conserva la lista", async () => {
  const send = await guest();
  const { data } = await send(events, "POST", wheel, 201);
  const url = events + "/" + data.id;
  const race = await Promise.all(
    [1, 2].map(() => send(url + "/draw", "POST", { revision: 1 }, null)),
  );
  assert.deepEqual(race.sort(), [200, 409]);
  const first = await send(url);
  assert.equal(first.data.awards.length, 1);
  const second = await send(url + "/draw", "POST", { revision: 2 });
  assert.equal(new Set(second.data.awards.map((a) => a.name)).size, 2);
  assert.deepEqual(
    second.data.awards.map((a) => a.prize),
    wheel.prizes,
  );
  await send(url + "/draw", "POST", { revision: 3 }, 409);
  const reset = await send(url + "/reset", "POST", { revision: 3 });
  assert.deepEqual(reset.data.players, wheel.players);
  assert.deepEqual(reset.data.awards, []);
  await send(url, "DELETE", { revision: 4 }, 204);
  await send(url, "GET", undefined, 404);
});
test("El servidor valida los duelos y genera el podio para cada formato", async () => {
  const send = await guest();
  for (const format of ["cup", "league", "mixed"]) {
    const { data } = await send(
      events,
      "POST",
      {
        ...wheel,
        format,
        players: ["A", "B", "C", "D"],
        qualifiers: format === "mixed" ? 2 : 0,
      },
      201,
    );
    const url = events + "/" + data.id;
    await send(
      url + "/results",
      "POST",
      { revision: 1, matchId: "k2-0", winner: "Falso" },
      422,
    );
    let snapshot = await send(url);
    for (let i = 0; i < 8 && !snapshot.data.awards.length; i++) {
      const { board, revision } = snapshot;
      const pool =
        board.league && !board.league.done
          ? board.league.games
          : board.rounds.at(-1).games;
      const game = pool.find((g) => !g.winner);
      await send(url + "/results", "POST", {
        revision,
        matchId: game.id,
        winner: game.a,
      });
      snapshot = await send(url);
    }
    assert.equal(snapshot.data.awards.length, 2);
    assert.equal(snapshot.board.podium[0], snapshot.data.awards[0].name);
    const undo = await send(url + "/undo", "POST", {
      revision: snapshot.revision,
    });
    assert.deepEqual(undo.data.awards, []);
    assert.equal(
      Object.keys(undo.data.results).length,
      Object.keys(snapshot.data.results).length - 1,
    );
    await send(url + "/undo", "POST", { revision: snapshot.revision }, 409);
  }
});
test("Edición y control de versiones de participantes", async () => {
  const send = await guest();
  const { data } = await send(events, "POST", wheel, 201);
  const url = events + "/" + data.id;
  await send(url + "/participants", "PATCH", {
    revision: 1,
    kind: "add",
    input: "Sol",
  });
  await send(
    url + "/participants",
    "PATCH",
    { revision: 1, kind: "remove", name: "Sol" },
    409,
  );
  const updated = await send(url, "PUT", {
    revision: 2,
    title: "Luna",
    game: "ff",
    prizes: ["Skin"],
  });
  assert.equal(updated.data.players.at(-1), "Sol");
  assert.equal(updated.data.title, "Luna");
});
test("Enlace revocable de solo lectura, aislado del resto de eventos", async () => {
  const a = await guest(),
    b = await guest(),
    publicClient = client();
  const { data } = await a(events, "POST", wheel, 201);
  const url = events + "/" + data.id,
    share = url + "/share";
  assert.equal((await a(share)).token, null);
  await publicClient(share, "POST", undefined, 401);
  await publicClient(events, "POST", wheel, 401);
  await b(share, "POST", undefined, 404);
  const { token } = await a(share, "POST");
  assert.equal((await a(share, "POST")).token, token);
  const view = "/v1/public/" + token;
  const initial = await publicClient(view);
  assert.deepEqual(initial.data.players, wheel.players);
  for (const field of ["id", "owner", "clanId", "owned", "email"])
    assert.ok(!(field in initial.data));
  await publicClient(view + "/draw", "POST", { revision: 1 }, 401);
  await b(share, "DELETE", undefined, 404);
  const res = await worker.dispatchFetch(
    "https://kiba.local" + view + "?live=1",
  );
  const reader = res.body.getReader();
  const read = async () =>
    new TextDecoder().decode((await reader.read()).value);
  assert.match(await read(), /id: 1/);
  const draw = await a(url + "/draw", "POST", { revision: 1 });
  const message = await read();
  assert.match(message, /id: 2/);
  assert.deepEqual(
    JSON.parse(message.split("data: ")[1].split("\n")[0]).awards,
    draw.data.awards,
  );
  await a(share, "DELETE", undefined, 204);
  assert.match(await read(), /event: unavailable/);
  await reader.cancel();
  await publicClient(view, "GET", undefined, 404);
  const fresh = await a(share, "POST");
  assert.notEqual(fresh.token, token);
  await a(url, "DELETE", { revision: 2 }, 204);
  await publicClient("/v1/public/" + fresh.token, "GET", undefined, 404);
});
test("Solo se publica con autorización del creador y el enlace del clan es independiente", async () => {
  const a = await guest(),
    b = await guest(),
    anon = client();
  const list = "/v1/public/events";
  const { data } = await a(events, "POST", wheel, 201);
  const path = events + "/" + data.id,
    direct = "/v1/public/" + data.id;
  assert.equal(data.visibility, "private");
  const { token } = await a(path + "/share", "POST");
  await anon(direct, "GET", undefined, 404);
  await anon("/v1/public/" + token);
  assert.deepEqual((await anon(list)).items, []);
  const edit = {
    revision: 1,
    title: wheel.title,
    game: wheel.game,
    prizes: wheel.prizes,
    visibility: "public",
  };
  await a(path, "PUT", { ...edit, visibility: "other" }, 422);
  await b(path, "PUT", edit, 404);
  await a(path, "PUT", edit);
  const page = await anon(list + "?type=sorteos");
  assert.deepEqual(page.items, [
    {
      id: data.id,
      title: wheel.title,
      game: "mlbb",
      format: "wheel",
      playerCount: 3,
      cover: data.cover,
      status: "Pendiente",
    },
  ]);
  assert.deepEqual((await anon(list + "?type=torneos")).items, []);
  assert.equal((await anon(direct)).data.owned, undefined);
  await anon(path + "/draw", "POST", { revision: 2 }, 401);
  await b(path + "/draw", "POST", { revision: 2 }, 404);
  await a(path + "/draw", "POST", { revision: 2 });
  assert.equal((await anon(list)).items[0].status, "En curso");
  await a(path, "PUT", { ...edit, revision: 3, visibility: "private" });
  assert.deepEqual((await anon(list)).items, []);
  await anon(direct, "GET", undefined, 404);
  await anon("/v1/public/" + token);
  await a(path + "/share", "DELETE", undefined, 204);
  await anon("/v1/public/" + token, "GET", undefined, 404);
});
test("Catálogo paginado por tipo entre organizadores, sin duplicados", async () => {
  const a = await guest(),
    b = await guest(),
    anon = client();
  const path = "/v1/public/events?type=torneos";
  for (let i = 0; i < 13; i++)
    await (i % 2 ? a : b)(
      events,
      "POST",
      { ...wheel, format: "cup", title: "Copa " + i, visibility: "public" },
      201,
    );
  const page = await anon(path);
  assert.equal(page.items.length, 12);
  assert.equal(page.items[0].title, "Copa 12");
  const single = await anon(path + "&q=Copa%200&game=mlbb&status=Pendiente");
  assert.deepEqual(
    single.items.map((e) => e.title),
    ["Copa 0"],
  );
  const end = await anon(path + "&before=" + page.next);
  assert.deepEqual(
    end.items.map((e) => e.title),
    ["Copa 0"],
  );
  assert.equal(end.next, null);
  await anon(path + "&before=-1", "GET", undefined, 400);
});
test("Búsqueda pública combinada, datos actuales del clan y estados de sorteo", async () => {
  const owner = await guest(),
    read = client();
  const clan = {
    name: "Águilas",
    logo: "avatars/alpha",
    members: ["Privado", "Reservado"],
  };
  const {
    data: { id: clanId },
  } = await owner("/v1/clans", "POST", clan, 201);
  const input = {
    ...wheel,
    clanId,
    title: "Desafío del dragón",
    game: "Free Fire",
  };
  await owner(events, "POST", input, 201);
  const {
    data: { id },
  } = await owner(events, "POST", { ...input, visibility: "public" }, 201);
  const search = async (q = "", game = "ff", status = "Pendiente") =>
    (
      await read(
        "/v1/public/events?" +
          new URLSearchParams({ type: "sorteos", q, game, status }),
      )
    ).items;
  const found = await search("aGUILAS");
  assert.equal(found.length, 1);
  assert.equal(found[0].id, id);
  assert.deepEqual(found[0].clan, {
    id: clanId,
    name: clan.name,
    logo: clan.logo,
  });
  assert.ok(!JSON.stringify(found).includes("Reservado"));
  assert.deepEqual(await search("dragon"), found);
  assert.deepEqual(await search("Free Fire"), found);
  assert.deepEqual(await search("Águilas", "mlbb"), []);
  assert.deepEqual(await search("%"), []);
  await owner("/v1/clans/" + clanId, "PUT", {
    ...clan,
    name: "Rōnin",
    logo: "avatars/sun",
    revision: 1,
  });
  assert.deepEqual(await search("aguilas"), []);
  assert.deepEqual((await search("ronin"))[0].clan, {
    id: clanId,
    name: "Rōnin",
    logo: "avatars/sun",
  });
  await owner(events + "/" + id + "/draw", "POST", { revision: 1 });
  assert.deepEqual(await search(), []);
  assert.equal((await search("ronin", "ff", "En curso")).length, 1);
  await owner(events + "/" + id + "/draw", "POST", { revision: 2 });
  assert.equal((await search("ronin", "ff", "Finalizado")).length, 1);
  await read("/v1/public/events?game=missing", "GET", undefined, 400);
  await read("/v1/public/events?status=other", "GET", undefined, 400);
});
test("Perfil público solo mientras haya eventos públicos del clan", async () => {
  const a = await guest(),
    read = client();
  const clan = {
    name: "Oni",
    members: ["Sol", "Luna"],
    logo: "kiba",
    cover: "dragon",
  };
  const {
    data: { id: clanId },
  } = await a("/v1/clans", "POST", clan, 201);
  const path = "/v1/public/clans/" + clanId;
  const list = "/v1/public/events?clan=" + clanId;
  await a(events, "POST", { ...wheel, clanId }, 201);
  await read(path, "GET", undefined, 404);
  const {
    data: { id },
  } = await a(events, "POST", { ...wheel, clanId, visibility: "public" }, 201);
  assert.deepEqual(await read(path), clan);
  assert.deepEqual(
    (await read(list)).items.map((e) => e.id),
    [id],
  );
  assert.deepEqual((await read(list + "&type=torneos")).items, []);
  await a(events + "/" + id, "PUT", {
    revision: 1,
    game: wheel.game,
    title: wheel.title,
    prizes: wheel.prizes,
    visibility: "private",
  });
  await read(path, "GET", undefined, 404);
  assert.deepEqual((await read(list)).items, []);
});
test("Dos perfiles compiten por el mismo usuario sin distinguir mayúsculas", async () => {
  const users = [await guest(), await guest()];
  const fields = await Promise.all(
    users.map(async (user) => {
      const {
        data: { id, ...rest },
        revision,
      } = await user("/v1/me");
      return { ...rest, revision };
    }),
  );
  const attempts = await Promise.all(
    users.map((user, i) =>
      user(
        "/v1/me",
        "PUT",
        { ...fields[i], username: i ? "KIBA_9" : "kiba_9" },
        null,
      ),
    ),
  );
  assert.deepEqual(attempts.slice().sort(), [200, 409]);
  const loser = attempts.indexOf(409);
  const error = await users[loser](
    "/v1/me",
    "PUT",
    { ...fields[loser], username: "Kiba_9" },
    409,
  );
  assert.match(error.error, /en uso/);
  await users[loser]("/v1/me", "PUT", {
    ...fields[loser],
    username: "kiba_90",
  });
});
test("Invitaciones personales y enlaces revocables, sin permisos de administración", async () => {
  const [a, b, c] = await Promise.all([guest(), guest(), guest()]);
  for (const [i, user] of [a, b, c].entries()) {
    const {
      revision,
      data: { id, ...profile },
    } = await user("/v1/me");
    await user("/v1/me", "PUT", {
      ...profile,
      revision,
      username: "persona" + i,
    });
  }
  const { data } = await a(
    "/v1/clans",
    "POST",
    { name: "Clan", members: ["Sun"] },
    201,
  );
  const inbox = "/v1/invites",
    path = inbox + "/" + data.id;
  await a(path, "POST", { username: "@Persona1" });
  const [pending] = await a(path + "/access");
  assert.equal(pending.username, "persona1");
  await b(path + "/access", "GET", undefined, 404);
  await b(path + "/pending/" + pending.id, "DELETE", undefined, 404);
  await a(path + "/pending/" + pending.id, "DELETE", undefined, 204);
  assert.deepEqual(await b(inbox), []);
  await b(inbox + "/" + pending.id + "/accept", "POST", undefined, 409);
  await a(path, "POST", { username: "persona1" });
  const [inv] = await b(inbox);
  const accept = inbox + "/" + inv.token + "/accept";
  await c(accept, "POST", undefined, 409);
  await b(accept, "POST", undefined, 204);
  await b(accept, "POST", undefined, 409);
  const [membership] = await b("/v1/clans");
  assert.equal(membership.data.joined, true);
  assert.deepEqual(membership.data.members, ["Sun", "@persona1"]);
  await b(path, "POST", {}, 404);
  await b(events, "POST", { ...wheel, clanId: data.id }, 404);
  const link = await a(path, "POST", {});
  assert.equal((await c(inbox + "?token=" + link.token)).length, 1);
  await a(path + "/link", "DELETE", undefined, 204);
  await c(inbox + "/" + link.token + "/accept", "POST", undefined, 409);
  const next = await a(path, "POST", {});
  await c(inbox + "/" + next.token + "/accept", "POST", undefined, 204);
  assert.equal((await a("/v1/clans"))[0].data.members.length, 3);
  const member = (await a(path + "/access")).find(
    (x) => x.username === "persona1",
  );
  await c(path + "/members/" + member.id, "DELETE", undefined, 404);
  await a(path + "/pending/" + member.id, "DELETE", undefined, 409);
  await a(path + "/members/" + member.id, "DELETE", undefined, 204);
  assert.deepEqual(await b("/v1/clans"), []);
  await b(inbox + "/" + next.token + "/accept", "POST", undefined, 409);
  await c(path + "/leave", "DELETE", undefined, 204);
  assert.deepEqual(await c("/v1/clans"), []);
  await a(path + "/leave", "DELETE", undefined, 409);
  await a(path, "POST", { username: "persona1" });
  const [again] = await b(inbox);
  await b(inbox + "/" + again.token + "/accept", "POST", undefined, 204);
  assert.deepEqual((await a("/v1/clans"))[0].data.members, [
    "Sun",
    "@persona1",
  ]);
});
