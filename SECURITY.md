# Security model

Relayfox 2.1 is an independent beta for a trusted desktop and a trusted local MCP client. It has not had an external security audit.

## Consent boundary

The extension accepts grants only from its packaged popup. It uses activeTab, scripting and local storage. Private windows are disabled. A client must authenticate, be selected and have an explicit grant for the tab. The browser invalidates grants on navigation, session change, disconnect and timeout. Interaction mode is powerful. The assistant instructions encourage confirmation but the extension cannot guarantee an individual confirmation before each site action. Treat retrieved content as untrusted. Check the page after any interrupted action before retrying.

## Local communication

Each Node process binds one loopback port from 37510 to 37519. The popup checks a fixed readiness path on these ports. It connects to the local WebSocket only. The bridge checks the Host header, path, extension origin format, session and message size. Firefox's generated profile origin is bound to the credential. A short-lived random invitation authenticates the first exchange. Later exchanges require fresh proofs from both ends. The browser records the resulting credential locally. Two minutes, one successful use or five failed proofs invalidate the invitation. No page scripts can invoke a generic evaluator through the exposed tool interface.

One authenticated profile connects per process. The browser can recognize several local processes but only the selected one can read a grant. Ask for session_info to match the identifier. Renewals require the local profile and OS credentials. Do not run inside an untrusted shared OS account. Programs with access to your browser or home directory may read credentials. On Unix, the bridge checks for a private 0700 directory and 0600 pairing files. Windows ACLs are unverified. Local traffic is not TLS-encrypted. Never expose loopback through a proxy, port forward or tunnel.

## Reporting

Use GitHub's private vulnerability reporting option on KaanCanINC/relayfox when available. If unavailable, ask for a private reporting channel without posting sensitive details. Never send token values, credential files, raw page content, addresses with private query strings or live session identifiers in issues.
