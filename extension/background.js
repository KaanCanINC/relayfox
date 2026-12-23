const grants = new Map(),
  sessions = new Map();
let selected = null;
function revoke(id) {
  if (grants.delete(id))
    browser.action.setBadgeText({ tabId: id, text: "" }).catch(() => {});
}
function switchTo(id) {
  if (id !== selected) for (const tab of [...grants.keys()]) revoke(tab);
  selected = id;
}
browser.tabs.onRemoved.addListener(revoke);
browser.tabs.onUpdated.addListener((id, c) => {
  if (c.status === "loading" || c.url) revoke(id);
});
function expire() {
  for (const [id, g] of grants) if (Date.now() >= g.until) revoke(id);
}
async function mac(secret, body) {
  const e = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    e.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, e.encode(body));
  return Array.from(new Uint8Array(signature), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
async function dispatch(id, socket, req) {
  const seen = new Map();
  try {
    if (selected !== id)
      throw Error("Select this session in the Relayfox popup first.");
    const result = await run(req, seen);
    if (selected !== id) throw Error("Session changed");
    for (const [tab, g] of seen) check(tab, g);
    if (new TextEncoder().encode(JSON.stringify(result)).length > 900000)
      throw Error("Reduce the page size");
    if (socket.readyState === 1)
      socket.send(JSON.stringify({ token: req.token, result }));
  } catch (e) {
    if (socket.readyState === 1)
      socket.send(JSON.stringify({ token: req.token, error: e.message }));
  }
}
async function contact(slot, stored, code) {
  const existing = [...sessions.values()].find(
    (s) => s.slot === slot && s.socket.readyState === 1,
  );
  if (existing) return true;
  if (!code) {
    try {
      const response = await fetch(
        "http://127.0.0.1:" + (37510 + slot) + "/relayfox/ready",
        {
          credentials: "omit",
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(800),
        },
      );
      if (response.status !== 204) return false;
      if (!stored) return true;
    } catch {
      return false;
    }
  }
  return new Promise((resolve) => {
    const ws = new WebSocket(
      "ws://127.0.0.1:" + (37510 + slot) + "/relayfox/v3",
    );
    let expected,
      heartbeat,
      session,
      record,
      online = false,
      done = false;
    const timer = setTimeout(finish, code ? 5500 : 1600);
    function finish() {
      clearTimeout(timer);
      done = true;
      if (sessions.get(session)?.socket !== ws) ws.close();
      resolve(online);
    }
    ws.onclose = () => {
      clearInterval(heartbeat);
      if (sessions.get(session)?.socket === ws) {
        sessions.delete(session);
        if (selected === session) switchTo(null);
      }
      if (!done) finish();
    };
    ws.onmessage = async (e) => {
      try {
        const m = JSON.parse(e.data);
        if (sessions.get(session)?.socket === ws)
          return dispatch(session, ws, m);
        if (done) return;
        if (
          !session &&
          m.type === "relayfox-v3" &&
          /^[a-f0-9-]{36}$/.test(m.session) &&
          /^[a-zA-Z0-9_-]{43}$/.test(m.nonce)
        ) {
          online = true;
          if (!stored && !code) return finish();
          session = m.session;
          const id = stored?.id || crypto.randomUUID().replaceAll("-", "");
          const client = crypto.randomUUID();
          const context = [
            "relayfox-v3",
            session,
            m.nonce,
            client,
            id,
            location.origin,
          ].join("|");
          const key = stored?.key || (await mac(code, "remember|" + context));
          record = { id, key };
          expected = await mac(key, "server|" + context);
          ws.send(
            JSON.stringify({
              type: code ? "pair" : "resume",
              id,
              client,
              proof: await mac(key, "client|" + context),
            }),
          );
        } else if (
          expected &&
          m.type === "paired" &&
          m.proof === expected &&
          !sessions.has(session)
        ) {
          if (code) await browser.storage.local.set({ pairing: record });
          if (done || ws.readyState !== 1) return finish();
          sessions.set(session, {
            slot,
            socket: ws,
            label: "Session " + session.slice(0, 6).toUpperCase(),
          });
          if (!selected || code) switchTo(session);
          heartbeat = setInterval(() => {
            if (ws.readyState === 1) ws.send('{"type":"heartbeat"}');
          }, 18000);
          finish();
        } else finish();
      } catch {
        finish();
      }
    };
  });
}
async function handle(m) {
  expire();
  if (m.mode === "disconnect") {
    await browser.storage.local.remove("pairing");
    switchTo(null);
    const sockets = [...sessions.values()].map((s) => s.socket);
    sessions.clear();
    const results = await Promise.all(
      sockets.map(
        (socket) =>
          new Promise((resolve) => {
            const done = (ok) => {
              clearTimeout(timer);
              socket.close();
              resolve(ok);
            };
            const timer = setTimeout(() => done(false), 1200);
            socket.addEventListener("message", (e) => {
              if (e.data === '{"type":"forgotten"}') done(true);
            });
            if (socket.readyState === 1) socket.send('{"type":"forget"}');
            else done(false);
          }),
      ),
    );
    return { paired: false, confirmed: results.some(Boolean) };
  }
  if (m.mode === "pair") {
    if (sessions.size || !/^RF3-[0-9]-[A-Za-z0-9_-]{43}$/.test(m.code))
      return { error: "Check the pairing token." };
    await contact(Number(m.code[4]), null, m.code);
    if (!selected)
      return {
        error: "Pairing failed. Check the plugin and request a new token.",
      };
    return { paired: true };
  }
  if (m.mode === "status") {
    const { pairing } = await browser.storage.local.get("pairing");
    const online = (
      await Promise.all(
        Array.from({ length: 10 }, (_, slot) => contact(slot, pairing)),
      )
    ).some(Boolean);
    if (!selected && sessions.size) switchTo(sessions.keys().next().value);
    return {
      online,
      paired: !!selected,
      remembered: !!pairing,
      selected,
      sessions: [...sessions].map(([id, s]) => ({ id, label: s.label })),
      grant: grants.get(m.id),
    };
  }
  if (m.mode === "switch") {
    if (!sessions.has(m.session)) return { error: "Session has ended." };
    switchTo(m.session);
    return {};
  }
  if (m.mode === "stop") {
    revoke(m.id);
    return {};
  }
  if (!selected || m.session !== selected)
    return { error: "Refresh and confirm the connected session." };
  if (!["read", "write"].includes(m.mode)) return { error: "Invalid mode" };
  const t = await browser.tabs.get(m.id);
  if (
    selected !== m.session ||
    !t.active ||
    t.incognito ||
    !/^https?:/.test(t.url || "") ||
    t.url !== m.url
  )
    return { error: "Use the current regular web tab." };
  const grant = {
    origin: new URL(t.url).origin,
    mode: m.mode,
    until: Date.now() + 900000,
    pixels: !!m.pixels,
  };
  grants.set(t.id, grant);
  setTimeout(expire, 900010);
  await browser.action.setBadgeText({
    tabId: t.id,
    text: m.mode === "write" ? "RW" : "R",
  });
  return { grant };
}
let queue = Promise.resolve();
browser.runtime.onMessage.addListener((m, sender) => {
  if (sender.url !== browser.runtime.getURL("popup.html"))
    return Promise.resolve({ error: "Invalid sender" });
  queue = queue
    .then(() => handle(m))
    .catch(() => ({
      error: "Local connection failed. Refresh and try again.",
    }));
  return queue;
});
function check(id, g) {
  if (!g || grants.get(id) !== g || Date.now() >= g.until)
    throw Error("Tab not shared or permission changed");
}
async function run(r, seen) {
  expire();
  if (r.op === "tabs")
    return [...grants]
      .filter(([, g]) => !r.remote || g.remote)
      .map(([id, g]) => ({
        id,
        origin: g.origin,
        until: g.until,
        mode: r.remote ? "read" : g.mode,
        pixels: !r.remote && g.pixels,
      }));
  if (r.op === "batch") {
    if (!Array.isArray(r.steps) || r.steps.length > 12)
      throw Error("Invalid batch");
    const out = [];
    for (const s of r.steps) {
      if (!["snapshot", "extract", "wait"].includes(s.op))
        throw Error("Read operations only");
      out.push(await run({ ...s, remote: r.remote }, seen));
    }
    return out;
  }
  const g = grants.get(r.tab);
  check(r.tab, g);
  if (
    r.remote &&
    (!g.remote || !["snapshot", "extract", "wait"].includes(r.op))
  )
    throw Error("Remote access unavailable");
  if (seen.has(r.tab)) check(r.tab, seen.get(r.tab));
  seen.set(r.tab, g);
  if (
    ![
      "snapshot",
      "extract",
      "wait",
      "click",
      "fill",
      "select",
      "scroll",
      "screenshot",
    ].includes(r.op)
  )
    throw Error("Unknown operation");
  if (
    ["click", "fill", "select", "scroll"].includes(r.op) &&
    g.mode !== "write"
  )
    throw Error("Interaction permission required");
  const t = await browser.tabs.get(r.tab);
  check(r.tab, g);
  if (new URL(t.url).origin !== g.origin) throw Error("Origin changed");
  if (r.op === "screenshot") {
    if (!g.pixels) throw Error("Screenshot permission required");
    if (!t.active) throw Error("Select the shared tab before capturing");
    let changed = false;
    const monitor = (info) => {
      if (info.windowId === t.windowId) changed = true;
    };
    browser.tabs.onActivated.addListener(monitor);
    try {
      const data = await browser.tabs.captureVisibleTab(t.windowId, {
        format: "jpeg",
        quality: 60,
      });
      const after = await browser.tabs.get(r.tab);
      if (
        changed ||
        !after.active ||
        after.windowId !== t.windowId ||
        after.url !== t.url
      )
        throw Error("Tab changed during capture");
      return data;
    } finally {
      browser.tabs.onActivated.removeListener(monitor);
    }
  }
  const [out] = await browser.scripting.executeScript({
    target: { tabId: r.tab },
    func: dom,
    args: [{ ...r, until: g.until, origin: g.origin }],
  });
  if (!out || out.error || out.result === undefined)
    throw Error(out?.error?.message || "Page unavailable");
  return out.result;
}
