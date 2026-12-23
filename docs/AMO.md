# Firefox Add-ons submission draft

- **Name** Relayfox
- **Category** Other / Productivity where available
- **License** MIT
- **Homepage** https://github.com/KaanCanINC/relayfox
- **Support** https://github.com/KaanCanINC/relayfox/issues
- **Privacy** https://github.com/KaanCanINC/relayfox/blob/main/PRIVACY.md
- **Package** relayfox-2.1.0-firefox.zip, listed distribution, unsigned submission
- **Target** Desktop Firefox 142+, tested on Linux. Exclude Android.

## Summary

Share a Firefox tab with Codex for reading or interaction. Requires the local Relayfox plugin and Node.js 22+.

## Description

Pair Firefox with the Relayfox plugin once. Choose one Codex session and decide which tab it can read. Ask for a page summary, collect links, or allow interaction with forms. Screenshots require separate consent.

Tab access ends after 15 minutes, navigation, disconnection or a session switch. You can stop sharing sooner and forget the pairing at any time.

This extension requires Codex with local plugin support and Node.js 22 or later on the same computer. The built-in setup guide links to the companion plugin on GitHub. This is a community extension independent of OpenAI and Mozilla.

Sharing exposes page content, URLs and optional images to the local AI client and potentially its AI provider. Avoid sensitive pages. Interaction mode can submit forms and change account data. Read the privacy notice before sharing.

## Reviewer notes

The extension ZIP contains unminified local files only. No build pipeline is required for the Firefox code. The separate GitHub companion is an MCP server bundled from the plugin source. A local marketplace is included at .agents/plugins/marketplace.json. It binds to 127.0.0.1 only. No hosted Relayfox account is needed.

Permissions: activeTab for an explicit toolbar choice, scripting for the packaged DOM operations and storage for the local pairing. The extension declares websiteContent and browsingActivity. It does not request blanket site access, cookie access or private windows. No remote code is downloaded. The developer should confirm final data declarations against the submission form.

To evaluate without a personal AI account, use the synthetic browser integration test described in TESTING.md. The harness uses a local MCP SDK client and bundled Node server with clean profiles. For a manual test, follow README.md, open a regular web page, select Relayfox, pair, grant read-only access and request a snapshot. Then check that interaction is refused, enable interaction on a test page, try a form field, and forget pairing.

## Screenshot captions

1. Connect the desktop plugin using a one-time pairing token.
2. Choose a permission for a single Firefox tab.
3. Confirm which Codex session can access the page.

## Release order

1. Obtain owner approval. Confirm repository name, default branch main and publisher identity. Resolve any existing repository conflict without overwriting it.
2. Publish the repository and a candidate tag only after authorization. Confirm GitHub marketplace installation using the published URL. Check issue tracker, privacy and support links. Enable private security reports if available.
3. Confirm the add-on identifier is available in the Mozilla developer dashboard. Review declarations and the complete policy text. Submit the extension ZIP and screenshots only with explicit permission. AMO submission can trigger public distribution.
4. After review, test the actual signed build, including a browser restart. Replace preview directions with the verified listing URL. Keep cloud ChatGPT and unsupported platforms out of compatibility claims.
