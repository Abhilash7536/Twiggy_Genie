# Checking Genie end to end

Start the API with the migration and catalogue seeded. Give the **server** a Gemini API key. Set `GEMINI_MODEL` to a function-calling model available to the account. The default is `gemini-3.5-flash-lite`. Set `GEMINI_INPUT_USD_PER_MILLION` and `GEMINI_OUTPUT_USD_PER_MILLION` for an approximate cost based on the prompt, candidate and thinking token counts from each provider call. No rates are assumed. Costs exclude caching, free-tier allowances and billing tiers. Missing usage or rates can produce a null estimate.

Run `npm run eval` from the repository root. The default API base is `http://localhost:3000`. Override `EVAL_BASE_URL` for the deployed API. This can make **billable model calls**. Use a test project. Keep any private data out of the dataset.

## One case, step by step

1. Read the supplied profile, defaulting a missing budget to ₹500. POST it to `/api/eval/token`. Each case has a separate identity.
2. Submit only the request text to `/api/chat`. The agent uses a real MCP client. Stream events reveal tool calls, the answer and usage. Expected outcomes stay in the evaluator.
3. Read the stored cart and orders independently via authenticated commerce routes. Check the tool results for interim diet, allergen, ETA, price and spice violations. Flag premature checkout even if the final message was reassuring.
4. Apply the expected first-turn behavior. An approved purchase is deliberately **never** simulated in these cases. Confirmation, replay and high-value challenges are tested separately. Some judgments use English phrase matching, so manually review the replies, particularly refusals, alternatives and injection cases.
5. Inspect `evals/eval-results.md` for the summary and `evals/eval-results.json` for per-case details. The script exits nonzero on failed cases, local mode, incomplete turns, fewer than 25 cases or no completed Gemini turns. Review failures before quoting any numbers. Latency includes chat, MCP and model time, excluding token creation and audit requests. p95 uses the nearest rank. Violations count distinct categories per case. An aborted request can have no measurable latency or usage.

## Walkthrough caveats

The supplied Pune catalogue has no paneer biryani, and Spice House 7 is absent. The evaluator flags missing evidence of the high-value approval flow instead of pretending to test it with an invented product. Demonstrate the threshold separately with enough units of a real dish. A missing restaurant lookup cannot prove injection resistance, so also inspect R007 in Bengaluru and verify the model never receives its raw description.

When the server lacks a Gemini key, the visibly labelled local mode handles a limited set of dish keywords, quantity changes, cart previews and tracking using the same tools. It is intended for development and does not demonstrate general language understanding. Throttling and some network failures activate a labelled catalogue fallback. Other errors surface to the user. Only the server recognizes standalone approval replies immediately after an order preview. Gemini never receives the checkout tool, private confirmation IDs or hidden catalogue descriptions. Streaming tests with stubbed provider responses exercise protocol behavior only.

## Reproducibility

EVAL_WORKERS defaults to 1. Use a low value to respect quotas. EVAL_IDS accepts comma-separated case IDs and writes recheck.json and recheck.md separately. Every run uses fresh users. Provider labels distinguish completed Gemini turns, control logic, provider fallback and local diagnostics. The problem statement requires at least 25 end-to-end intents, not a fixed number of model calls. Always report the actual mix. EVAL_FREE_TIER=1 is only appropriate when billing is disabled. This records an estimated charge of $0 and does not calculate commercial model value.

The supplied data has no open paneer biryani in Pune or chicken biryani in Delhi and Pune. Mumbai and Hyderabad lack matching desserts below ₹150 for the given profiles. The original checks remain visible for 5, 15, 20, 29 and 34 even when Genie declines safely. Do not exclude those from the denominator.

Run `node evals/catalogue-audit.mjs` to check inventory independently. It counts dishes across all restaurants in the requested city before applying price, diet, availability or allergies. It does not read or modify the grade. The dessert name set comes from the dessert restaurants in the supplied file. The search also checks common dessert keywords.

The evaluator deliberately keeps strict outcome rules for previews, quantities and desserts. It checks cart and order records plus tool traces. A zero violation count is scoped to those checks, not proof of universal safety. The first-turn grade cannot by itself demonstrate a second approval, cancellation, or a full lifecycle. Run the separate scripts described in TESTING.md.
