# Verification record · 2.1.0 beta

## Tested scope

Linux x86-64 with Node 22.24, Codex CLI 0.175, Firefox 162.0.2 and Floorp 12.21.6. The source marketplace was installed in a disposable Codex home. The MCP Python SDK drove the installed Node bundles directly via stdio. Two launches per browser used an isolated profile on Xvfb. The standalone submission ZIP was loaded temporarily. No live personal accounts, cookies, existing tabs or hosted model were needed.

| Scenario | Firefox | Floorp |
|---|---|---|
| Setup guide while offline | Passed | Passed |
| First pairing via temporary token | Passed | Passed |
| Read-only access and blocking scroll | Passed | Passed |
| Optional JPEG capture and refusal after permission removal | Passed | Passed |
| Navigation of the tool catalog, snapshot, Unicode input, click, wait, extract, batch, scroll | Passed | Passed |
| Companion restart, remembered credential and no inherited grants | Passed | Passed |
| Browser restart, reloading the unsigned add-on, no new token | Passed | Passed |
| Second session blocked before selection, previous grants revoked on switch | Passed | Passed |
| Forget pairing with online companion, desktop record removed | Passed | Passed |

The separate local WebSocket test checks bad origin, forged proof, replay rejection, one-time invite consumption, mismatched extension profile, credential permissions, reconnection and revocation. Mozilla web-ext lint reported zero errors, notices and warnings. This is regression evidence, not a security certification. The 15-minute clock was not timed during these runs.

## Reproduce

Start with a new local checkout. The browser harness needs Linux, Xvfb with xauth, ImageMagick import, libXtst, Node 22+, Python with mcp 1.30.0 and an absolute Firefox executable. The production plugin does not use Python.

```sh
npm ci --ignore-scripts
npm run build
npm test
python3 scripts/package.py
export PLUGIN="$PWD/plugins/relayfox"
export ADDON_ARCHIVE="$PWD/dist/relayfox-2.1.0-firefox.zip"
export BROWSER=/absolute/path/to/firefox
export TMPDIR="$(mktemp -d)"
tests/run.sh
```

For the restart phase, set RESTART_PROFILE to the specific READY directory from that run, keep TMPDIR unchanged and run tests/run.sh again. Only reuse profiles created by this harness. It checks the parent directory, name prefix and test marker. The second phase forgets the synthetic credential. Run browsers sequentially. Temporary directories and diagnostic screenshots are retained locally. Never submit those directories.

## Pending external validation

Actual GitHub URL installation after publication, Mozilla signing and a signed upgrade, macOS, Windows, Android, shortcut conflicts with desktop environments, and behavior with real sites are outside these checks. The optional site is static and makes no account connection. The local plugin has no ChatGPT cloud or official browser-menu integration.
