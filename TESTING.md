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

Use the same UI_URL and CHROMIUM_PATH for `node frontend/tests/extras.mjs`. It checks desktop and mobile navigation, group links, favourites, weather or its fallback, tool activity and chat previews. It also checks for unwanted developer controls and requests to the retired playground. Run `node evals/mcp.mjs` for an independent SDK client and `node evals/checkout.mjs` for a group import followed by a two-step chat checkout. Set EVAL_BASE_URL for a hosted instance. Both create simulated orders. For a slower full delivery check, run `EVAL_TRACK_DELIVERY=1 node evals/mcp.mjs`. The test uses a ₹5,000 profile for a ₹2,401 order. It verifies that sending confirm_extra early still triggers a challenge, checks that the old ID fails and no order exists, then approves with the new ID. It also cancels a separate order. The optional polling loop waits for delivery and verifies that cancellation closes. The group checkout script independently tests a ₹686 total against a ₹500 budget. tests/group.test.ts covers expiry, host control, revision checks, privacy and preferences.

### Account flow

Run `node frontend/tests/auth.mjs` against a local build with both VITE_SUPABASE variables set. The mobile browser test intercepts Supabase Auth requests, checks the redirect destination, simulates the 60-second resend window and a shorter provider retry, and signs in with a simulated session. No email is sent. This test cannot check an inbox or Supabase's hosted URL configuration.
