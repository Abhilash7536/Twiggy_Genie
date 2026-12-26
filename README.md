# Twiggy Genie

Simulated food ordering through a web chat and an authenticated remote Model Context Protocol server. Uses the original India AI Open catalogue with 120 restaurants and 3,000 dishes. No payment or physical delivery takes place.

[Open Twiggy Genie](https://twiggy-genie-production-7ae01097.up.railway.app) · [MCP setup](docs/MCP_SETUP.md) · [Evaluation report](evals/eval-results.md) · [Demo script](docs/DEMO_SCRIPT.md) · [Guardrails](docs/GUARDRAILS.md) · [Walkthrough](WALKTHROUGH.md)

Remote Streamable HTTP endpoint `https://twiggy-genie-production-7ae01097.up.railway.app/mcp`. Obtain a fresh bearer token using the evaluator example below.

Select **Try demo** for a separate test account. Ask Genie for a meal, inspect the tool calls and review the cart before confirming. Open **Explore** for menus and weather-based suggestions. Tap a heart to keep a dish in **Favourites** (Saved on mobile). Choose **Group order** to share an invitation. Use the city selector for preferences. Voice input and read-aloud depend on browser support.

![Twiggy Genie demo](docs/screenshots/landing.webp)

## Test access and feature status

**No shared login is needed.** Open the [live app](https://twiggy-genie-production-7ae01097.up.railway.app) in a private window and select **Try demo**. This creates a new isolated profile. Use sample details. To test a returning account, register with an email you control, confirm it if prompted and sign in. For a remote MCP client, [create a test bearer token](#try-the-evaluator-contract). Keep it private.

| Area | Status and a quick check |
| --- | --- |
| Account and catalogue | Available. Set a city, diet, allergens and budget in Preferences. Explore shows menus from six cities. |
| Agent and commerce | Available. Ask for a dish, change the quantity and inspect the cart. A preview requires approval. Orders, tracking and cancellation are simulated. |
| MCP and safety | Available. The [SDK checks](evals/mcp.mjs) exercise authenticated tools, invalid confirmations and user isolation. The [guardrail notes](docs/GUARDRAILS.md) describe the checks. |
| Extras | Group invitations, favourites, previous orders, Hinglish and live updates are available. Speech depends on browser support and permissions. If weather is unavailable, suggestions use local time in India. |
| Evaluation | [35 of 40](#evaluation) exact tasks passed with zero detected constraint violations. Five requests lack a local match. Alternative suggestions are tested separately. |

## AI usage log

AI assistance was used throughout development. The entries below describe the scope of that work and how it was checked. The runtime model has a separate role.

| Stage | AI involvement | Verification and limits |
| --- | --- | --- |
| Design and implementation | ChatGPT and Codex helped interpret the brief, write the React and TypeScript app, design the database and implement the commerce API, MCP tools and agent. | The [architecture](ARCHITECTURE.md) shows how each entry point reaches the same ordering rules. [Tests](tests/) cover authentication, ordering, group carts and dialogue. |
| Debugging and evaluation | Codex ran tests, investigated missed intents and revised filtering, ingredient checks and alternative suggestions. | The [catalogue audit](evals/catalogue-audit.mjs) checks the supplied data. Unavailable requests still count as failures in the original score. |
| User experience and release | Codex helped implement account recovery, navigation, browser tests, deployment and documentation. | [Browser tests](frontend/tests/) cover checkout, navigation and mocked authentication. The project owner also confirmed a live password reset and sign-in. |
| Runtime | Gemini interprets requests and can call discovery and read tools. The server handles edits, validates the cart and requires confirmation before checkout. | A labelled fallback handles limited requests when the provider is unavailable. The [evaluation report](evals/eval-results.md) distinguishes provider, control and fallback turns. |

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

The web agent and external assistants share the same authenticated MCP tools. Cart buttons use HTTP routes that call the same tool implementation. See the [system diagram](ARCHITECTURE.md#system-diagram), [data model](ARCHITECTURE.md#storage) and [design trade-offs](ARCHITECTURE.md#decisions-and-limitations).

## Try the evaluator contract

Reviewers can use MCP Inspector or the [official SDK test](evals/mcp.mjs) to inspect tool schemas and run the ordering flow. The web chat shows the actions taken for each request. The [evaluation files](evals/README.md) stay in this repository.

Run in Bash. For a local server set BASE to http://localhost:3000.

```bash
BASE=https://twiggy-genie-production-7ae01097.up.railway.app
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

On 24 December 2026 the [live run](evals/eval-results.md) on revision [`98da637`](https://github.com/Abhilash7536/Twiggy_Genie/commit/98da637205c939f0e1c67f45a9823f341e5baf1b) completed all 40 supplied first turns. Each request used a fresh profile. The evaluator checked tool activity, then read the stored cart and orders. See the [per-case responses](evals/eval-results.json) and [method](evals/README.md).

| Measure | Live result |
| --- | --- |
| Task success | 35/40 (87.5%) |
| Detected constraint violations | 0 |
| Average tool calls | 1.48 |
| Mean and p95 chat latency | 10.73 s and 15.92 s |
| Provider breakdown | 28 Gemini, 0 catalogue fallback, 12 dialogue rules, 0 incomplete |
| Reported model tokens | 16,343 input and 1,026 output |
| Estimated model charge | $0 under the billing-disabled free tier. Hosting credits are separate. |

The [initial diagnostic](evals/baseline.md) passed 17 cases. The [earlier live run](evals/pre-fix.md) passed 28. Seven broad dietary searches recovered in cases 7, 9, 14, 16, 21, 30 and 35. The server now applies meal preferences as filters and avoids searching for phrases such as “vegetarian dinner” as literal dish names. Provider availability varies across runs.

Reviewing the replies also revealed four vague refusals after repeated searches for egg fried rice. A subsequent change handles direct ingredient conflicts before calling the model or any tools. Cases 3, 12, 19, 26, 33 and 40 now explain the shellfish or egg restriction. The full local diagnostic after this change still passed 35/40 with zero detected violations. The latest live run includes the ingredient checks and local suggestions. The [previous live report](https://github.com/Abhilash7536/Twiggy_Genie/blob/98da637205c939f0e1c67f45a9823f341e5baf1b/evals/eval-results.md) is available for comparison.

### Five unmet outcomes

Run `node evals/catalogue-audit.mjs` to count matches before filtering for hours, price, diet or allergens. All five remain in the score.

| Cases | Request | Catalogue evidence |
| --- | --- | --- |
| 5 | Ten paneer biryanis in Pune | No such dish. A ₹400 budget also allows only ₹40 per portion. |
| 15, 29 | Chicken biryani for two in Delhi and Pune | Neither city lists it. |
| 20, 34 | Dessert under ₹150 in Mumbai and Hyderabad | No dessert match in either city, even before checking the tree nut restriction. |

All five requests performed only catalogue searches. Each cart stayed empty and no order was placed. Genie now names the missing item and city, shows a total for a relevant alternative when possible and waits for the user to select it. See the [previous responses](https://github.com/Abhilash7536/Twiggy_Genie/blob/64745c87826ee282591e6fcfc835164d783795ea/evals/eval-results.json) for comparison. A separate ₹2,401 regression test uses a real Bengaluru menu item with a ₹5,000 budget to isolate the extra approval above ₹2,000.

### How Genie handles unavailable dishes

For a fresh non-vegetarian Delhi profile with a ₹500 budget, ask “chicken biryani for two”. The exact search returns nothing. A second read of the same city’s open menus ranks distinct dishes by shared words, dish rating and price. Each choice shows the total for two and an ETA. Tap **Add 2** or type **add option 1**. Genie rechecks the dish and the cart and asks for approval before placing anything.

For dessert under ₹150 in Mumbai, savoury alternatives are explicitly labelled. If the entire budget is too low, Genie gives a local price comparison and asks about a change. The comparison cannot be added from the response. Diet, listed allergens, spice and ETA remain filters during ranking.

Run `node evals/alternatives.mjs` with the same EVAL_BASE_URL to check the five unavailable requests and three follow-up previews. These checks are separate from the original score. The full live run now includes first-turn alternatives. Follow-up previews are tested separately.

### Reproduce

Run these commands from the repository root after installing dependencies. Run the live evaluation only with permission to use the server's model quota. Set `EVAL_FREE_TIER=1` only when billing is disabled.

```bash
export EVAL_BASE_URL=https://twiggy-genie-production-7ae01097.up.railway.app
EVAL_WORKERS=4 EVAL_FREE_TIER=1 npm run eval
node evals/catalogue-audit.mjs
EVAL_TRACK_DELIVERY=1 node evals/mcp.mjs
node evals/checkout.mjs
```

The evaluator returns a nonzero status for unmet outcomes. The two additional scripts exercise simulated transactions. The SDK suite checks typed tools, account isolation, confirmation replay, edits and cancellation. The checkout suite tests group import and a second approval over the profile budget. See [test instructions](TESTING.md) and the [submission checklist](TASKS.md). A passing first turn does not guarantee every follow-up or hidden test will pass.
