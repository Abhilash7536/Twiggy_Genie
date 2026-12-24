# Reproduce verification

Use Node 24 and npm ci. Run npm test, npm run lint and npm run build. Vitest isolates data from DATABASE_URL and runs test files sequentially to keep embedded database startup within memory limits. The first concurrent run timed out during initialization, so the suite now runs with one worker.

| File | Evidence |
| --- | --- |
| tests/commerce.test.ts | Data integrity, ownership, diet, aliases, ETA, closed venues, altered carts, expired receipts, concurrent submissions, second approvals, scheduled order state and search semantics |
| tests/agent.test.ts | Explicit approval, context, price caps, simulated Gemini stream, function signatures, hidden thought removal and tool permissions |
| tests/protocol.test.ts | Express and real SDK client over loopback HTTP. Issues fresh tokens, initializes MCP, discovers tools, previews, rejects cross-user checkout, places, tracks and cancels |
| frontend/tests/smoke.mjs | Desktop and mobile demo access, menu, cart, checkout, order and overflow checks. Images are blocked to exercise fallback UI |
| evals/run.ts | Forty independent conversational tasks and persisted cart/order checks |

## Browser

After building, run npm start and, in a second terminal, install Chromium with npx playwright install chromium. Set UI_URL to http://localhost:3000 and run npm run e2e. Without UI_URL the test uses Vite on 5173. To use a system Chromium, set CHROMIUM_PATH. The test uses demo credentials, so test email signup and sign-in separately.

## Before submission

Run the backend with DATABASE_URL and a working GEMINI_API_KEY. Check /health, then rerun npm run eval against the deployed origin. Read the JSON for individual answers. The command intentionally returns nonzero if any case fails or the real provider threshold is unmet. Do not treat a refusal for an unavailable dish as a successful purchase. Recheck the app after a restart and test the public MCP endpoint from outside your hosting network.

The live Supabase import was checked by counting a join of dishes and restaurants. The distinct IDs were 3,000 and 120, across six cities. Nine restaurants were closed and 430 dishes had spice level 0. All 12 base tables had RLS enabled. The application tests use PGlite and do not prove a hosted connection.

Use the same UI_URL and CHROMIUM_PATH for `node frontend/tests/extras.mjs`. It tests both widths, group links, favorites, the results tab, weather or its fallback, tool discovery and chat previews. Run `node evals/mcp.mjs` for an independent SDK client and `node evals/checkout.mjs` for a group import followed by a two-step chat checkout. Set EVAL_BASE_URL for a hosted instance. Both create simulated orders. tests/group.test.ts covers expiry, host control, revision checks, privacy and preferences.
