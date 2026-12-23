# Relayfox privacy notice

**Applies to 2.1.0 · Maintainer KaanCanINC**

Relayfox connects a Firefox extension to a local Codex plugin. There is no Relayfox account, hosted Relayfox server, telemetry, advertising or analytics. The project maintainer does not receive your browsing data from Relayfox.

## When you connect

Opening or refreshing the popup checks fixed local addresses on 127.0.0.1 for a running plugin. It may exchange extension origin, session identifiers, random challenges and pairing proofs. Your client may retain the temporary token in the conversation that generated it. It expires in two minutes or on successful use. Do not share it.

A per-profile credential is stored in Firefox's local extension storage and in a user-specific JSON record under ~/.relayfox on the computer. Credentials are local files, not encrypted vaults. The extension does not sync them through Firefox Sync. They remain until revoked, removed or cleared by the user or browser. Device backups can contain copies.

## When you share a tab

A client may request the tab origin, URL including query parameters, title, rendered text, links, control labels and select options. A separate opt-in permits visible screenshots. Page contents and images can reveal personal information, messages or secrets. Interaction mode sends actions and input values to the website and can cause submissions and account changes. Do not share sensitive, payment, authentication or private communication pages.

The local plugin returns requested results to Codex. Codex may send them to its configured AI provider. Review that provider's retention policy and your organization’s settings before sharing. Relayfox does not maintain a browsing history or archive page results. It does not request direct access to cookies, passwords, browser history or private windows.

## Your controls

Each share is held in memory and expires after 15 minutes, navigation, connection loss, or switching sessions. Use **Stop sharing this tab** to revoke earlier. A request already executed or sent to your provider cannot be recalled.

**Forget pairing** clears the browser credential and requests removal of the desktop record while connected. The popup reports whether the companion confirmed removal. If offline or unconfirmed, a local record may remain under ~/.relayfox. Uninstalling one component does not guarantee deletion of the other component’s data. If reviewing these files, never paste their contents into a chat or report.

For privacy questions, contact [KaanCanINC via the project issue tracker](https://github.com/KaanCanINC/relayfox/issues) without personal data. For security issues see [SECURITY.md](SECURITY.md).
