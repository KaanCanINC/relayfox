// Isolated live bridge security tests. Requires Node 22+ and ws on NODE_PATH.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { fork } = require("node:child_process");
const { createHmac, randomBytes, randomUUID } = require("node:crypto");
const WebSocket = require("ws");

if (process.argv[2] === "worker") {
  const bridge = require("../plugins/relayfox/bridge-source.cjs");
  process.on("message", async ({ id, op }) => {
    try {
      let result;
      if (op === "code") result = bridge.pairingCode();
      else if (op === "status") result = bridge.status();
      else if (op === "close") {
        bridge.close();
        result = true;
      } else result = await bridge.request({ op: "tabs" });
      process.send({ id, result });
      if (op === "close") process.disconnect();
    } catch (e) {
      process.send({ id, error: e.message });
    }
  });
} else {
  const origin = "moz-extension://12345678-1234-1234-1234-123456789abc";
  const mac = (key, s) => createHmac("sha256", key).update(s).digest("hex");
  function worker(home) {
    const p = fork(__filename, ["worker"], {
      env: { ...process.env, HOME: home, USERPROFILE: home },
      stdio: ["ignore", "ignore", "inherit", "ipc"],
    });
    let seq = 0;
    const pending = new Map();
    p.on("message", (m) => {
      const f = pending.get(m.id);
      if (f) {
        pending.delete(m.id);
        clearTimeout(f.timer);
        m.error ? f.reject(Error(m.error)) : f.resolve(m.result);
      }
    });
    p.on("exit", () => {
      for (const f of pending.values()) {
        clearTimeout(f.timer);
        f.reject(Error("worker exited"));
      }
      pending.clear();
    });
    const call = (op) =>
      new Promise((resolve, reject) => {
        const id = ++seq,
          timer = setTimeout(() => {
            pending.delete(id);
            reject(Error("worker timeout"));
          }, 5000);
        pending.set(id, { resolve, reject, timer });
        p.send({ id, op });
      });
    return { p, call };
  }
  function message(ws) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(Error("message timeout"));
      }, 3000);
      const onmsg = (b) => {
        cleanup();
        resolve(JSON.parse(b));
      };
      const onclose = () => {
        cleanup();
        reject(Error("closed"));
      };
      function cleanup() {
        clearTimeout(timer);
        ws.off("message", onmsg);
        ws.off("close", onclose);
      }
      ws.once("message", onmsg);
      ws.once("close", onclose);
    });
  }
  function connect(port, o = origin) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket("ws://127.0.0.1:" + port + "/relayfox/v3", {
        origin: o,
      });
      ws.on("error", () => {});
      ws.once("message", (raw) => resolve({ ws, hello: JSON.parse(raw) }));
      ws.once("error", reject);
      ws.once("unexpected-response", (_, res) => {
        res.resume();
        ws.terminate();
        reject(Error("HTTP " + res.statusCode));
      });
    });
  }
  const ctx = (hello, client, id) =>
    ["relayfox-v3", hello.session, hello.nonce, client, id, origin].join("|");
  async function auth(conn, type, key, id) {
    const client = randomUUID(),
      context = ctx(conn.hello, client, id);
    const reply = message(conn.ws);
    conn.ws.send(
      JSON.stringify({
        type,
        id,
        client,
        proof: mac(key, "client|" + context),
      }),
    );
    return { reply, context, client };
  }
  test(
    "live pairing, replay resistance, permissions and revocation",
    { timeout: 25000 },
    async () => {
      const home = fs.mkdtempSync(path.join(os.tmpdir(), "relayfox-security-"));
      const w = worker(home);
      let ws;
      try {
        let code;
        for (let i = 0; i < 30; i++) {
          try {
            code = await w.call("code");
            break;
          } catch (e) {
            if (i === 29) throw e;
            await new Promise((r) => setTimeout(r, 100));
          }
        }
        assert.match(code, /^RF3-[0-9]-[A-Za-z0-9_-]{43}$/);
        const port = 37510 + Number(code.split("-")[1]),
          id = randomBytes(16).toString("hex");
        await assert.rejects(connect(port, "https://evil.example"));
        let conn = await connect(port);
        ws = conn.ws;
        let a = await auth(conn, "pair", mac("wrong", "wrong"), id);
        await assert.rejects(a.reply);
        conn = await connect(port);
        ws = conn.ws;
        const client = randomUUID(),
          context = ctx(conn.hello, client, id);
        const pairingKey = mac(code, "remember|" + context);
        let reply = message(ws);
        ws.send(
          JSON.stringify({
            type: "pair",
            id,
            client,
            proof: mac(pairingKey, "client|" + context),
          }),
        );
        assert.equal((await reply).proof, mac(pairingKey, "server|" + context));
        const file = path.join(home, ".relayfox", id + ".json");
        const saved = JSON.parse(fs.readFileSync(file, "utf8"));
        assert.equal(saved.key, pairingKey);
        if (process.platform !== "win32") {
          assert.equal(fs.statSync(path.dirname(file)).mode & 0o077, 0);
          assert.equal(fs.statSync(file).mode & 0o077, 0);
        }
        ws.close();
        await new Promise((r) => ws.once("close", r));
        await new Promise((r) => setTimeout(r, 50));
        conn = await connect(port);
        ws = conn.ws;
        reply = message(ws);
        ws.send(
          JSON.stringify({
            type: "resume",
            id,
            client,
            proof: mac(pairingKey, "client|" + context),
          }),
        );
        await assert.rejects(reply); // prior nonce cannot be replayed
        conn = await connect(port);
        ws = conn.ws;
        reply = message(ws);
        ws.send(
          JSON.stringify({
            type: "pair",
            id,
            client,
            proof: mac(pairingKey, "client|" + context),
          }),
        );
        await assert.rejects(reply); // consumed invitation cannot be reused
        if (process.platform !== "win32") {
          fs.chmodSync(file, 0o644);
          try {
            conn = await connect(port);
            ws = conn.ws;
            a = await auth(conn, "resume", pairingKey, id);
            await assert.rejects(a.reply);
          } finally {
            fs.chmodSync(file, 0o600);
          }
        }
        conn = await connect(
          port,
          "moz-extension://abcdefab-1234-1234-1234-123456789abc",
        );
        ws = conn.ws;
        a = await auth(conn, "resume", pairingKey, id);
        await assert.rejects(a.reply); // origin must match the paired profile
        conn = await connect(port);
        ws = conn.ws;
        a = await auth(conn, "resume", "wrong-key", id);
        await assert.rejects(a.reply);
        conn = await connect(port);
        ws = conn.ws;
        a = await auth(conn, "resume", pairingKey, id);
        assert.equal(
          (await a.reply).proof,
          mac(pairingKey, "server|" + a.context),
        );
        // Browser-side revocation removes the persistent credential.
        const closed = new Promise((r) => ws.once("close", r));
        ws.send(JSON.stringify({ type: "forget" }));
        await closed;
        assert.equal(fs.existsSync(file), false);
        await new Promise((r) => setTimeout(r, 50));
        conn = await connect(port);
        ws = conn.ws;
        a = await auth(conn, "resume", pairingKey, id);
        await assert.rejects(a.reply);
        await assert.rejects(w.call("request"), /Open Relayfox/);
      } finally {
        ws?.terminate();
        try {
          await w.call("close");
        } finally {
          w.p.kill();
        }
        // Temporary test directory retained for inspection.
      }
    },
  );
}
