# Twiggy Genie

Simulated food ordering through a web chat and an authenticated remote Model Context Protocol server. Uses the original India AI Open catalogue with 120 restaurants and 3,000 dishes. No payment or physical delivery takes place.

## Run the app

Use Node.js 24 and npm. From the repository root run

```sh
npm ci
cp .env.example .env
npm run build
npm start
```

On Windows PowerShell use `Copy-Item .env.example .env`. Open http://localhost:3000 and select **Try demo**. For HMR run `npm run dev` in a second terminal and open http://localhost:5173. To restart with a fresh demo account sign out and select Try demo again.

- Local development without DATABASE_URL uses PostgreSQL compiled to WebAssembly (PGlite) in .twiggy-db. One process at a time. Each API start initializes and checks the catalogue. Run `npm run seed` separately with the API stopped to recheck it.
- Without GEMINI_API_KEY, chat is a labelled, limited rule-based demonstration. Set the key and an available function-calling GEMINI_MODEL on the server for full conversation. Configure the two rates for cost estimates. Never commit .env.
- For hosted storage use a TLS connection string from Supabase Connect in DATABASE_URL. See [database](supabase/README.md). The public URL and publishable browser key are preconfigured in .env.example. To use another project change both and rebuild. Set the Supabase Auth site URL and allowed redirects for your deployment. Email confirmation may be required.
- See [web](frontend/README.md), [server](backend/README.md), [architecture](ARCHITECTURE.md), [tests](TESTING.md), [walkthrough](WALKTHROUGH.md) and [progress](TASKS.md).

## How the parts fit

```text
Browser chat -> /api/chat -> Gemini + dialogue rules -> MCP client
                                                          |
External MCP client ---------------------------------> POST /mcp
                                                          |
Browser cart -> /api/tools/:name ---------------> commerce transactions
                                                          |
                                     Supabase PostgreSQL / local PGlite
```

## Try the evaluator contract

Use bash, replacing BASE for a deployment.

```bash
BASE=http://localhost:3000
TOKEN=$(curl -fsS "$BASE/api/eval/token" -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' \
  | node -pe "JSON.parse(require('fs').readFileSync(0,'utf8')).token")
curl -fsS "$BASE/api/tools/get_menu" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"restaurant_id":"R001"}'
curl -N "$BASE/api/chat" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"message":"Order spicy vegetarian food under 300, no peanuts, within 30 minutes"}'
```

Each token represents a new four-hour test user. For MCP Inspector run `npx @modelcontextprotocol/inspector`, select Streamable HTTP, enter the absolute URL ending in /mcp and set Authorization to Bearer followed by a space and the token value. If using direct browser mode add the exact Inspector origin to WEB_ORIGIN. Connect, list tools, then try

1. search_restaurants with {"max_price":300,"min_spice":4,"max_eta":30}.
2. get_menu with a returned restaurant_id. Choose a returned dish.
3. add_to_cart with {"dish_id":"D0001","quantity":1} for a separate example in Bengaluru with the profile above. This dosa costs ₹343 and does not meet a ₹300 cap.
4. view_cart and preview_order with {}. Show the result to the user.
5. Only after approval call place_order with {"confirmation_id":"<from preview>"}. If challenged, ask again and send the new ID with confirm_extra true.
6. track_order or cancel_order with {"order_id":"<from placement>"}. Cancellation closes at dispatch.

The commerce routes use the same inputs. Sending raw commerce JSON to /mcp will fail because it expects MCP JSON-RPC.

## Deployment

For Railway follow [the Railway guide](RAILWAY.md). For Render use the included render.yaml or configure a Node web service with Node 24, build command `npm ci && npm run build`, start command `npm start`, and health path /health. Add server secrets via the hosting dashboard. Set WEB_ORIGIN to the exact public origin with scheme, no trailing slash. For the single-host build leave VITE_API_URL blank. Supply both VITE_SUPABASE variables during build and runtime. Set TRUST_PROXY=1 only behind a single trusted reverse proxy.

For separate Vercel hosting, use the repository root, build command `npm run build` and output folder frontend/dist. Add VITE_API_URL pointing to the HTTPS API and the two browser Supabase variables. Include the Vercel origin in WEB_ORIGIN. Keep /api/eval/token and /mcp on the same backend domain. Smoke-test both after deployment, including a double-click on checkout. Keep the backend awake during judging.

## Evaluation

See [evaluation method](evals/README.md) and [latest report](evals/eval-results.md). Live Gemini performance and hosted verification are pending. Local diagnostics must not be presented as model results. See TASKS.md for scope and limitations.

### Local verification on 22 December 2026

61 automated tests passed. Chromium checkout passed at 1440 and 390 pixels. The rule-based diagnostic passed 35 of 40 first-turn cases (87.5%), up from 32. The evaluator flagged zero constraint violations, averaged 1.35 tool calls and 672 ms per request, and measured 1,420 ms p95. Cases 5, 15, 20, 29 and 34 returned no match and failed the expected-outcome checks. No paid model was used. This leaves the real Gemini evaluation, hosted login and external MCP smoke test pending.
