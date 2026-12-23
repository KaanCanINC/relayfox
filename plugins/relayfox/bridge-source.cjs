const { WebSocketServer } = require("ws");
const {
  randomBytes,
  createHmac,
  timingSafeEqual,
  randomUUID,
} = require("node:crypto");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const directory = path.join(os.homedir(), ".relayfox");
const session = randomUUID(),
  label = "Session " + session.slice(0, 6).toUpperCase();
const rand = () => randomBytes(32).toString("base64url");
const mac = (key, msg) => createHmac("sha256", key).update(msg).digest("hex");
const same = (a, b) =>
  typeof b === "string" &&
  /^[a-f0-9]{64}$/.test(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
function file(id, create = false) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw Error("Bad profile ID");
  if (create) fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const st = fs.lstatSync(directory);
  if (
    !st.isDirectory() ||
    (process.getuid && (st.uid !== process.getuid() || st.mode & 0o077))
  )
    throw Error("Unsafe pairing directory");
  return path.join(directory, id + ".json");
}
function read(id, origin) {
  const p = file(id),
    st = fs.lstatSync(p);
  if (
    !st.isFile() ||
    st.size > 1024 ||
    (process.getuid && (st.uid !== process.getuid() || st.mode & 0o077))
  )
    throw Error("Unsafe pairing file");
  const info = JSON.parse(fs.readFileSync(p, "utf8"));
  if (info.origin !== origin || !/^[a-f0-9]{64}$/.test(info.key))
    throw Error("Unknown pairing");
  return info.key;
}
let listener,
  active,
  invite,
  stopping = false;
const pending = new Map();
function listen(i) {
  if (stopping || i >= 10) return;
  const port = 37510 + i;
  const http = require("node:http").createServer((req,res)=>{
    const origin=req.headers.origin||"";
    if(req.method!=="GET"||req.url!=="/relayfox/ready"||req.headers.host!=="127.0.0.1:"+port||!/^moz-extension:\/\/[a-f0-9-]{36}$/i.test(origin)){
      res.writeHead(403);res.end();return;
    }
    res.writeHead(204,{"Access-Control-Allow-Origin":origin,"Cache-Control":"no-store","Connection":"close"});
    res.end();
  });
  const srv = new WebSocketServer({
    server:http,
    maxPayload: 1024 * 1024,
    perMessageDeflate: false,
    verifyClient: ({ origin, req }) =>
      req.headers.host === "127.0.0.1:" + port &&
      req.url === "/relayfox/v3" &&
      /^moz-extension:\/\/[a-f0-9-]{36}$/i.test(origin || "") &&
      srv.clients.size < 12,
  });
  listener = srv;
  srv.http=http;
  http.listen(port,"127.0.0.1");
  srv.on("error", (e) => {
    if (e.code === "EADDRINUSE") listen(i + 1);
    else console.error("Loopback unavailable:", e.code);
  });
  srv.on("connection", (socket, req) => {
    const origin = req.headers.origin,
      nonce = rand();
    const timer = setTimeout(() => socket.terminate(), 6500);
    socket.on("error", () => socket.terminate());
    socket.send(JSON.stringify({ type: "relayfox-v3", session, label, nonce }));
    socket.on("close", () => {
      clearTimeout(timer);
      if (active?.socket !== socket) return;
      active = null;
      for (const item of pending.values())
        item.reject(Error("Disconnected. Inspect the page before retrying."));
      pending.clear();
    });
    socket.on("message", (raw, binary) => {
      try {
        if (binary) throw Error();
        const m = JSON.parse(raw.toString());
        if (active?.socket !== socket) {
          if (
            active ||
            raw.length > 1024 ||
            !/^[a-f0-9]{32}$/.test(m.id) ||
            !/^[a-f0-9-]{36}$/.test(m.client)
          )
            throw Error();
          const context = [
            "relayfox-v3",
            session,
            nonce,
            m.client,
            m.id,
            origin,
          ].join("|");
          let key;
          if (m.type === "pair") {
            if (!invite || Date.now() >= invite.until || invite.attempts++ >= 5)
              throw Error();
            key = mac(invite.code, "remember|" + context);
          } else if (m.type === "resume") key = read(m.id, origin);
          else throw Error();
          if (!same(mac(key, "client|" + context), m.proof)) throw Error();
          if (m.type === "pair")
            fs.writeFileSync(
              file(m.id, true),
              JSON.stringify({ origin, key }),
              { flag: "wx", mode: 0o600 },
            );
          clearTimeout(timer);
          invite = null;
          active = { socket, id: m.id, key, origin };
          socket.send(
            JSON.stringify({
              type: "paired",
              proof: mac(key, "server|" + context),
            }),
          );
          return;
        }
        if (m.type === "forget") {
          if (read(active.id, origin) === active.key)
            fs.unlinkSync(file(active.id));
          socket.send(JSON.stringify({type:"forgotten"}));
          socket.close();
          return;
        }
        if (m.type === "heartbeat") {
          if (read(active.id, origin) !== active.key) throw Error();
          return;
        }
        const item = pending.get(m.token);
        if (!item) return;
        pending.delete(m.token);
        if (m.error) item.reject(Error(String(m.error)));
        else item.resolve(m.result);
      } catch {
        socket.close(1008, "Unable to authenticate");
      }
    });
  });
}
listen(0);
exports.status = () => ({ label, connected: !!active });
exports.pairingCode = () => {
  if (active)
    throw Error(label + " is paired. Select it in the Firefox popup.");
  if (!listener?.address())
    throw Error(
      "Local bridge unavailable. Close idle Codex sessions and retry.",
    );
  invite = {
    code: "RF3-" + (listener.address().port - 37510) + "-" + rand(),
    until: Date.now() + 120000,
    attempts: 0,
  };
  return invite.code;
};
exports.request = async (req) => {
  if (!active || active.socket.readyState !== 1)
    throw Error(
      "Open Relayfox in Firefox. Select " +
        label +
        " or pair once with pairing_code.",
    );
  if (read(active.id, active.origin) !== active.key)
    throw Error("Pairing revoked");
  if (pending.size >= 12) throw Error("Too many requests");
  const token = randomUUID(),
    data = JSON.stringify({ ...req, token });
  if (Buffer.byteLength(data) > 65536) throw Error("Request too large");
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(
        () => reject(Error("Timeout. Inspect page before retrying.")),
        22000,
      );
      pending.set(token, { resolve, reject });
      active.socket.send(data);
    });
  } finally {
    clearTimeout(timer);
    pending.delete(token);
  }
};
exports.close = () => {
  stopping = true;
  for (const s of listener.clients) s.terminate();
  listener.close();
  listener.http.close();
};
