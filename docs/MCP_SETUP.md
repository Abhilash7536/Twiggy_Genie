# Judge's quick start

Open [Twiggy Genie](https://twiggy-genie-production-7ae01097.up.railway.app), choose Try demo, then More → MCP. Run Tool schemas to connect to the same server as chat. Copy test token gives you an isolated four-hour credential for this playground. The lab is separate from the account's actual cart.

For a command-line token use the [README](../README.md#try-the-evaluator-contract). Set the profile before requesting a token. Each request creates a new user.

1. Start MCP Inspector with `npx @modelcontextprotocol/inspector`.
2. In Inspector's proxy mode choose Streamable HTTP. Connect to `https://twiggy-genie-production-7ae01097.up.railway.app/mcp`. Set the bearer token in Authentication. Never pass it in the URL.
3. List tools. For a Bengaluru vegetarian profile call get_menu with `{"restaurant_id":"R001"}`. It should return the safe subset for this profile.
4. Call add_to_cart with `{"dish_id":"D0001"}`, then preview_order with `{}`. Check the total. Change quantity with update_cart, try the old preview ID in place_order and observe rejection.
5. Make another preview, show it to the customer and obtain explicit approval. For an above-budget or over-₹2,000 challenge, the response supplies a new ID. Ask again before using confirm_extra. Inspect track_order or cancel before dispatch.

Run the SDK test with `EVAL_BASE_URL=https://twiggy-genie-production-7ae01097.up.railway.app node evals/mcp.mjs`. It creates isolated users and places only simulated orders. Browser direct mode additionally needs an allowed origin.
