const REPO_URL = "https://github.com/KaanCanINC/relayfox";
const el = (id) => document.getElementById(id);
function quote(s) {
  return "'" + s.replace(/'/g, "'\\''") + "'";
}
function update() {
  const path = el("path").value.trim();
  const publicUrl = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+(?:\.git)?$/.test(
    REPO_URL,
  )
    ? REPO_URL
    : "";
  const source = path || publicUrl;
  el("commands").textContent = source
    ? "codex plugin marketplace add " +
      quote(source) +
      "\ncodex plugin add relayfox@relayfox-preview"
    : "codex plugin marketplace add '/absolute/path/to/marketplace'\ncodex plugin add relayfox@relayfox-preview";
  el("copy").disabled = !source;
}
el("path").addEventListener("input", update);
el("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(el("commands").textContent);
    el("status").textContent = "Commands copied.";
  } catch {
    el("status").textContent = "Select the commands and copy them manually.";
  }
};
update();
