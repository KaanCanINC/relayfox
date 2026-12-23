# Maintainer release checklist

The owner must authorize each public action. No script in this repository submits an add-on or publishes a release.

- Inspect .agents/plugins/marketplace.json, plugins/relayfox/.codex-plugin/plugin.json and the local MCP command. Check dependency notices, the privacy notice and the separate desktop requirement.
- Run the build, security tests and browser matrix in TESTING.md. Verify that regenerated bundles are unchanged. Use scripts/package.py for the Firefox ZIP. Do not upload the entire repository as the extension.
- Review repository visibility, GitHub organization, primary branch, license and policy links before publishing. The intended GitHub repository is KaanCanINC/relayfox with branch main. No access tokens belong in this tree.
- After GitHub publication, install from its HTTPS URL in a fresh client. Verify the issue tracker, security reporting route and privacy links. If GitHub Pages is desired, deploy the static site/ directory separately. No Pages deployment is configured by default.
- Follow AMO.md for the Firefox listing. Check the preview screenshots for stale UI. Confirm account ownership, required declarations, reviewer notes and distribution timing before signing or submitting.
- Smoke-test the signed release and an upgrade. Link to the real listing after it exists. Use a new version number for any changed submitted build. The product remains beta until these steps are complete.
