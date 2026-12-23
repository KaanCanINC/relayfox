# Relayfox · 2.1 public beta

Use a Firefox tab from Codex without transferring cookies or installing a native messaging host. Pair a browser profile once, then decide which page to share each time. The extension and plugin communicate on this computer.

**Independent project by KaanCanINC.** No affiliation with Mozilla or OpenAI. This is a local Codex plugin. It does not add a browser entry to ChatGPT on the web.

![The Relayfox popup on a local demonstration page](docs/screenshots/share.png)

## Installation

You need Firefox desktop 142 or newer, Node.js 22 or newer on the Codex PATH, Git and a Codex client with local plugin support. Linux is the tested target. No npm or Python installation is needed for end users. The extension cannot install the desktop plugin by itself.

### 1. Add the plugin

Run these commands in a terminal or see the [setup guide](https://kaancaninc.github.io/relayfox/setup.html).

```sh
codex plugin marketplace add https://github.com/KaanCanINC/relayfox
codex plugin add relayfox@relayfox-preview
codex mcp list
```

For an unpublished checkout, run the following instead from the extracted folder containing this README and the hidden .agents directory. Keep the folder in place.

```sh
codex plugin marketplace add "$PWD"
codex plugin add relayfox@relayfox-preview
codex mcp list
```

The MCP name is **relayfox_preview**. Start a fresh Codex session. If a previous preview is installed, check the marketplace location and installed version before adding another copy. Keep the v1 native bridge separate.

### 2. Load the extension

Before signing, use a disposable browser profile. Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select **extension/manifest.json** or the standalone Firefox ZIP. The source archive is not the extension. Temporary add-ons must be loaded again after a browser restart. A signed install will require Mozilla review. Do not turn off Firefox signing checks.

### 3. Pair once

Ask Codex to “Run relayfox_preview’s pairing_code tool and show me the one-time token.” Open Relayfox from the extensions menu or use **Alt+Shift+L**. Paste the complete token into **Pair browser**. Tokens expire in two minutes and can appear in your chat transcript. Only enter tokens you requested in a trusted local client.

After restarting the browser or Codex, open the popup again. It reconnects using local profile storage. If several clients are open, ask Codex for **session_info** and select the matching session. Switching sessions stops existing shares. A different profile, cleared extension storage, a removed pairing or a migration from the old preview requires pairing again.

### 4. Try it

Open a regular web page, choose **Share for reading**, then ask Codex to list shared tabs and summarize the headings. Allow screenshots only when needed. For form interaction, select **Share with interaction**. This enables real clicks and form submissions. Changes can have lasting effects. Start with a low-risk page.

**Stop sharing this tab** ends the grant. Navigation, 15 minutes, client disconnection and switching sessions also end access. Previously returned content cannot be recalled. **Forget pairing** asks for confirmation, ends all shares and removes browser trust. Use it while connected so the companion can also revoke its local record.

## Troubleshooting

- **No active plugin detected** — Open a new Codex session, run session_info, then refresh the popup. Confirm that `node --version` reports v22 or newer and that Codex can find it. Check for a blocked loopback connection or ten already running sessions.
- **Wrong session** — Match session_info to the selector. Only the selected session can access shared tabs. A different browser profile may already occupy the plugin.
- **Pairing requested again** — Check the profile, extension ID, storage settings, and OS account. On Linux the user's ~/.relayfox directory must be private. Do not share this directory.
- **No tab or image** — Use a regular HTTP(S) page. Browser settings, private windows and restricted pages are excluded. For images, re-share with screenshot consent and keep that tab active.
- **Updating or removing** — Stop sharing and forget the pairing first. Remove Relayfox in Firefox and the Relayfox plugin from the desktop client. Review marketplace entries in Codex before removing any. Removing software alone may leave local records. See [privacy](PRIVACY.md).

## Technical reference

[Verification](docs/TESTING.md) · [Architecture and safety](SECURITY.md) · [Setup site](site/index.html) · [Support](https://github.com/KaanCanINC/relayfox/issues)

Ten tools — session_info, pairing_code, tabs, snapshot, extract, wait, batch, interact, scroll and screenshot. Main document only. No arbitrary JavaScript tool, cookie API or hosted Relayfox service.

## Build from source

The plugin directory includes prebuilt Node bundles. Install build dependencies only in a dedicated checkout with its package.json present.

```sh
npm ci --ignore-scripts
npm run build
npm test
python3 scripts/package.py
```

The packaging script assembles only the plain extension sources. No signing, network upload or release is triggered. The browser tests use separate developer dependencies described in [the test guide](docs/TESTING.md).

[MIT](LICENSE) · [Bundled dependency notices](plugins/relayfox/THIRD_PARTY_NOTICES.txt)
