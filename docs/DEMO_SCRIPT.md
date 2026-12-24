# Three-minute live demo

1. Start a fresh demo, set Bengaluru, vegetarian, peanut allergy and ₹500 in Preferences.
2. Ask “Order something spicy under ₹300 that arrives in 30 minutes, no peanuts.” Open Why this dish and the tool activity. Explain ETA as prep plus distance-based travel.
3. Say “Make it two.” If the quantity breaks the original cap, show why the cart stays unchanged. Start a new chat and clear the cart before another scenario.
4. Use [MCP Inspector](MCP_SETUP.md) to list tools, then open the [evaluation report](../evals/eval-results.md) on GitHub. Explain the difference between task success, constraint violations and provider availability.
5. In Group order, start a group, share its invite only with a second test browser and add a dish there. Refresh in the host window, review and import. Confirm the simulated order and open My orders.
6. Show [the guardrails](GUARDRAILS.md) and discuss one failure. For the full interview see [the walkthrough](../WALKTHROUGH.md).

Before presenting, check the health URL for postgres and gemini, then run one real conversation. The health field indicates configuration only. Keep browser microphone permission optional.
