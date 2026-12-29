# ServiceBridge

Universal, consent-first Open Agentic Web service broker (MVP Profile 0.3). Turns ordinary public small-business websites into verifiable service quotes with verbatim source provenance, robots.txt compliance, deterministic arithmetic, and human-confirmed inquiry preparation.

> Note on test targets: External business websites analyzed during live tests (across North America, Europe, and worldwide) are independent public websites read purely for demonstration and are not part of the ServiceBridge application.

## Architecture & Key Capabilities

- Dual Browser-Executed Multi-Agent Paths: (1) The workbench button runs a deterministic/BYOK 3-agent TypeScript pipeline (lib/agent-network.ts) with automatic one-click analysis of pending loaded sources; (2) the Agent Chat panel executes the declarative service_broker.network.json (from service_broker.hocon, written in JSON syntax) directly inside the official Cognizant Neuro SAN browser runtime (public/runtime/) with interactive consent.
- Zero-Key Deterministic Mode + BYOK / Mozilla Otari: Works out of the box with deterministic offer matching and line-item arithmetic (no LLM ever computes totals). Visitors can optionally connect Mozilla Otari (https://api.otari.ai/api/v1, with automatic EU routing to https://eu.api.otari.ai/api/v1 for otk_v1_eu_ keys and pasted token extraction, alibaba/qwen3.8-flash), OpenRouter, or any OpenAI-compatible endpoint directly from the browser.
- Strict Provenance & Safety: /api/fetch-site enforces SSRF blocking (no loopback/private IPs), robots.txt checking, 10s timeouts, 2 MB response limits, and per-client rate limiting. Extracts HTML tables and 10+ global currencies, attaches deterministic SHA-256 evidence hashes to every quoted line, and exports verifiable quote audit JSON (servicebridge.quote-audit.v1).
- Bidirectional Open Agentic Web: Other agent sites can call <origin>/service_broker read-only via public/bridge/action-bridge.html and public/bridge/bridge-actions.js (callerOrigins: ["*"]), while outbound calls to Lingo Bridge require per-request approval on a consent card.
- Reusable Community Tool (tools/public-offer-bridge/): Zero-dependency MIT ESM/CLI utility converting public HTML pages into structured offers, provenance citations, and a starter bridge-actions.js.

## Published Open Agentic Web Files (public/)

- public/agent-manifest.json - Service identity, Otari/BYOK router config, closed peer policy, and actions.
- public/service_broker.hocon - Source-of-truth HOCON network definition.
- public/service_broker.network.json - Compiled Neuro SAN network JSON (generated via build_network.mjs).
- public/links.json - Published network links file.
- public/agent-mcp.json, public/.well-known/nsdeploy.json, public/.well-known/nsdeploy-agent.json - Discovery descriptors.
- public/site-actions.js - Page-local website_* actions (get_site_state, analyze_public_site, universal primaryQuantity/secondaryQuantity update_quote_request).
- public/bridge/action-bridge.html, public/bridge/agent-manifest.json, public/bridge/bridge-actions.js - Cross-site read-only bridge (get_site_state, analyze_public_site).
- public/runtime/ - Official Cognizant agentify-website browser runtime (copied unchanged).

## Running Locally

1. pnpm install
2. pnpm dev
3. Open http://localhost:3000. Other agent websites calling this site receive only the read-only actions shared in public/bridge/bridge-actions.js and never receive private browser state.

## Data & Key Handling

- In Zero-Key mode, no API key is used and no data is sent to any LLM provider. When a public URL has thin static HTML (< 500 visible characters) or JSON-LD offers lacking units, /api/fetch-site may query the external text renderer https://r.jina.ai/ for that public URL after SSRF and robots.txt checks.
- In BYOK mode, the visitor API key is stored only in browser localStorage and sent directly from the browser to the chosen LLM router along with the visitor prompt and extracted public page offers. ServiceBridge servers never receive your API key.
- Private customer notes stay strictly in browser memory and are excluded from outbound partner requests and inquiry drafts by default.
- After testing with your own key, clear the key in AI Model Settings and close the browser tab.

## Linked Site (Peer-to-Peer)

- Partner Network URL: https://lingo-bridge-271272218381.us-central1.run.app/lingo_bridge (Lingo Bridge Assistant)
- Consent Gate: Before anything is sent, a consent card displays the partner origin and the first 140 characters of the outgoing request. Choosing Allow once sends only the current request; choosing Decline sends nothing.
- Data Sent: Only the brief summary text and target language (en or pl). Personal contact details and private customer notes are never included.
- Execution & Cost: The partner network runs locally in the visitor browser using the visitor active router/key and step limit, with no shared private page state; actual token usage includes full agent reasoning and exceeds the request-only preview estimate.

## Live Deployment & Verification

- Live HTTPS app: https://servicebridge-zeta.vercel.app
- Demo video: https://youtu.be/KJRrczAFnak
- Open Agentic Web directory PR: https://github.com/cognizant-ai-labs/agentic-web/pull/182
- Community CLI example: node tools/public-offer-bridge/index.mjs https://miraclecleancolorado.com/pricing/
- 19 zero-dependency Node unit tests (`ssrf`, `html-extract`, `quote`, `provenance`, `ai-settings`, `i18n`): pnpm test:unit
- Typecheck, lint, unit tests, build & 16 Playwright E2E tests: pnpm exec tsc --noEmit && pnpm lint && pnpm test:unit && pnpm build && pnpm test:e2e
- Test directly against production: BASE_URL=https://servicebridge-zeta.vercel.app pnpm test:e2e

## License

MIT
