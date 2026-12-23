const el = (id) => document.getElementById(id);
let tab;
async function message(data) {
  const r = await browser.runtime.sendMessage(data);
  if (!r || r.error) throw Error(r?.error || "Bridge unavailable");
  return r;
}
function error(e) {
  el("status").textContent = e.message;
}
async function refresh() {
  try {
    [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    const r = await message({ mode: "status", id: tab?.id, url: tab?.url });
    el("connection").hidden = !!r.paired;
    el("sharing").hidden = !r.paired;
    el("disconnect").hidden = !r.remembered && !r.paired;
    el("pairForm").hidden = !r.online || !!r.paired;
    el("status").textContent = r.paired
      ? "Connected · pairing remembered"
      : r.online
        ? "Client online · pairing needed"
        : r.remembered
          ? "Pairing remembered · client offline"
          : "No active plugin detected";
    el("help").textContent = r.online
      ? "Ask Codex for relayfox_preview’s pairing_code. The token can appear in your chat and expires in two minutes."
      : "If installed, open a new Codex session and refresh. Otherwise, install the plugin.";
    if (!r.paired) return;
    const available = /^https?:/.test(tab?.url || "");
    const sessions = r.sessions || [];
    el("sessionLabel").hidden = sessions.length < 2;
    el("sessionInfo").hidden = sessions.length > 1;
    el("session").replaceChildren(
      ...sessions.map((s) => {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = s.label;
        opt.selected = s.id === r.selected;
        return opt;
      }),
    );
    el("sessionInfo").textContent =
      sessions.find((s) => s.id === r.selected)?.label || "";
    el("site").textContent = available
      ? new URL(tab.url).host
      : "Choose a web tab";
    const g = r.grant;
    el("access").textContent = g
      ? (g.mode === "write" ? "Interaction" : "Reading") +
        " until " +
        new Date(g.until).toLocaleTimeString()
      : "This tab is not shared";
    el("pixels").checked = !!g?.pixels;
    for (const mode of ["read", "write", "stop"])
      el(mode).disabled = !available || (mode === "stop" && !g);
  } catch (e) {
    el("sharing").hidden = true;
    el("connection").hidden = false;
    error(e);
  }
}
for (const mode of ["read", "write", "stop"])
  el(mode).onclick = async () => {
    try {
      await message({
        mode,
        session: el("session").value,
        id: tab.id,
        url: tab.url,
        pixels: el("pixels").checked,
      });
      await refresh();
    } catch (e) {
      error(e);
    }
  };
el("setup").onclick = async () => {
  try {
    await browser.tabs.create({ url: browser.runtime.getURL("setup.html") });
    window.close();
  } catch (e) {
    error(e);
  }
};
el("pairForm").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const code = el("code")
      .value.trim()
      .replace(/^"(.+)"$/, "$1");
    if (!/^RF3-[0-9]-[A-Za-z0-9_-]{43}$/.test(code))
      throw Error("Paste the complete pairing token.");
    await message({ mode: "pair", code });
    el("code").value = "";
    await refresh();
  } catch (e) {
    error(e);
  }
};
el("retry").onclick = refresh;
el("disconnect").onclick = async () => {
  try {
    if (!el("disconnect").dataset.armed) {
      el("disconnect").dataset.armed = "yes";
      el("disconnect").textContent = "Confirm forget";
      el("status").textContent =
        "This stops all sharing. Confirm within 5 seconds.";
      setTimeout(() => {
        el("disconnect").textContent = "Forget pairing";
        delete el("disconnect").dataset.armed;
        refresh();
      }, 5000);
      return;
    }
    const r = await message({ mode: "disconnect" });
    await refresh();
    el("status").textContent = r.confirmed
      ? "Pairing removed on both sides."
      : "Browser unpaired. Desktop removal was not confirmed.";
  } catch (e) {
    error(e);
  }
};
refresh();

el("session").onchange = async () => {
  try {
    await message({ mode: "switch", session: el("session").value });
    await refresh();
  } catch (e) {
    error(e);
  }
};
