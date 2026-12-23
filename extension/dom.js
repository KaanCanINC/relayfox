async function dom(req) {
  if (location.origin !== req.origin) throw Error("Origin changed");
  const visible = (e) =>
    !!(
      e &&
      e.isConnected &&
      e.getClientRects().length &&
      getComputedStyle(e).visibility !== "hidden" &&
      getComputedStyle(e).display !== "none"
    );
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const safe = (e) =>
    !e.closest(
      "input[type=password],input[type=file],input[type=hidden], [autocomplete*=password], [autocomplete*=cc-], [autocomplete*=one-time-code]",
    );
  const label = (e) =>
    clean(
      e.getAttribute("aria-label") ||
        (e.labels &&
          Array.from(e.labels)
            .map((l) => l.innerText)
            .join(" ")) ||
        e.innerText ||
        e.getAttribute("placeholder") ||
        e.getAttribute("title") ||
        "",
    ).slice(0, 180);
  if (req.op === "snapshot") {
    if (!req.remote) globalThis.__relayfoxRefs = new Map();
    const elements = [];
    for (const e of document.querySelectorAll(
      "a[href],button,input,textarea,select,[role=button],[role=link],[contenteditable=true]",
    )) {
      if (!visible(e) || !safe(e)) continue;
      const ref = (globalThis.__relayfoxSeq =
        (globalThis.__relayfoxSeq || 0) + 1);
      if (!req.remote)
        globalThis.__relayfoxRefs.set(ref, {
          e,
          until: req.until,
          label: label(e),
          href: e.href,
        });
      elements.push({
        ref: req.remote ? undefined : ref,
        options:
          e.tagName === "SELECT"
            ? Array.from(e.options)
                .slice(0, 50)
                .map((o) => ({
                  label: o.label.slice(0, 100),
                  value: o.value.slice(0, 200),
                }))
            : undefined,
        tag: e.tagName.toLowerCase(),
        type: e.getAttribute("type"),
        label: label(e),
        href: e.tagName === "A" ? e.href.slice(0, 2048) : undefined,
      });
      if (elements.length >= 5000) break;
    }
    return {
      title: document.title,
      url: location.href,
      text: clean(document.body?.innerText).slice(0, 18000),
      total: elements.length,
      elements: elements.slice(
        Math.max(0, Number(req.offset) || 0),
        Math.max(0, Number(req.offset) || 0) +
          Math.min(250, Math.max(1, Number(req.limit) || 100)),
      ),
    };
  }
  if (["click", "fill", "select"].includes(req.op)) {
    const entry = globalThis.__relayfoxRefs?.get(Number(req.ref));
    const e = entry?.e;
    if (
      !visible(e) ||
      !safe(e) ||
      entry.until !== req.until ||
      entry.label !== label(e) ||
      entry.href !== e.href ||
      e.matches(":disabled")
    )
      throw Error("Missing or stale reference; take a snapshot");
    if (req.op === "click") e.click();
    if (req.op === "fill") {
      if (e.readOnly) throw Error("Read-only field");
      if (e.matches("input,textarea")) {
        const proto =
          e.tagName === "INPUT"
            ? HTMLInputElement.prototype
            : HTMLTextAreaElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value").set.call(
          e,
          String(req.value),
        );
      } else if (e.isContentEditable) e.textContent = String(req.value);
      else throw Error("Not editable");
      e.dispatchEvent(new Event("input", { bubbles: true }));
      e.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (req.op === "select") {
      if (e.tagName !== "SELECT") throw Error("Not a select");
      if (
        !Array.from(e.options).some(
          (o) => !o.disabled && o.value === String(req.value),
        )
      )
        throw Error("Unavailable option");
      e.value = String(req.value);
      e.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return { ok: true };
  }
  if (req.op === "scroll") {
    window.scrollBy(0, Math.max(-10000, Math.min(10000, Number(req.dy) || 0)));
    return { ok: true };
  }
  if (req.op === "wait") {
    const end =
      Date.now() + Math.min(15000, Math.max(0, Number(req.timeout) || 5000));
    do {
      if (document.body?.innerText.includes(String(req.text)))
        return { found: true };
      await new Promise((r) => setTimeout(r, 200));
    } while (Date.now() < end);
    return { found: false };
  }
  if (req.op === "extract") {
    const limit = Math.min(500, Math.max(1, Number(req.limit) || 100));
    return Array.from(document.querySelectorAll(req.selector))
      .filter((e) => visible(e) && safe(e))
      .slice(
        Math.max(0, Number(req.offset) || 0),
        Math.max(0, Number(req.offset) || 0) + limit,
      )
      .map((e) => ({
        text: clean(e.innerText).slice(0, 2000),
        href: e.tagName === "A" ? e.href.slice(0, 2048) : undefined,
      }));
  }
  throw Error("Unknown operation");
}
