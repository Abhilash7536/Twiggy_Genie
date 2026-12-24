# Judge's quick start

The [customer app](https://twiggy-genie-production-7ae01097.up.railway.app) shows the agent’s actions during chat. Use an external client for tool discovery and testing. The [evaluation report](../evals/eval-results.md) and [case details](../evals/eval-results.json) are available here on GitHub.

For an independent test without copying any credentials, run the following from the repository root after `npm ci`.

```bash
EVAL_BASE_URL=https://twiggy-genie-production-7ae01097.up.railway.app node evals/mcp.mjs
```

This creates fresh test users and simulated orders. To run tools interactively, follow the Inspector steps below. Each token lasts four hours. Keep the token private.

For a command-line token use the [README](../README.md#try-the-evaluator-contract). Set the profile before requesting a token. Each request creates a new user.

1. Start MCP Inspector with `npx @modelcontextprotocol/inspector`.
2. In Inspector's proxy mode choose Streamable HTTP. Connect to `https://twiggy-genie-production-7ae01097.up.railway.app/mcp`. Set the bearer token in Authentication. Never pass it in the URL.
3. List tools. For a Bengaluru vegetarian profile call get_menu with `{"restaurant_id":"R001"}`. It should return the safe subset for this profile.
4. Call add_to_cart with `{"dish_id":"D0001"}`, then preview_order with `{}`. Check the total. Change quantity with update_cart, try the old preview ID in place_order and observe rejection.
5. Make another preview, show it to the customer and obtain explicit approval. For an above-budget or over-₹2,000 challenge, the response supplies a new ID. Ask again before using confirm_extra. Inspect track_order or cancel before dispatch.

Run the SDK test with `EVAL_BASE_URL=https://twiggy-genie-production-7ae01097.up.railway.app node evals/mcp.mjs`. It creates isolated users and places only simulated orders. Browser direct mode additionally needs an allowed origin.
