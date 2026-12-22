# Architecture

## Boundaries

Browser sign-in uses supabase-js with a publishable key. Express validates normal bearer tokens through Supabase getUser. A separate path resolves expiring test credentials by hash. Identity is supplied to the service after verification. CORS uses WEB_ORIGIN and the server enforces a per-IP rate limit for test accounts and chat.

The web chat is an MCP client. Each turn initializes the official SDK over loopback HTTP using the caller's credentials. Remote clients use the same /mcp endpoint. MCP is stateless between requests. The chat panel and order tracker subscribe using fetch streams. Buttons call /api/tools/:name directly. All entry points converge on invoke, which validates tool inputs with Zod and dispatches execute.

## Storage

- restaurants 1 → many dishes. Application-facing queries omit restaurant descriptions.
- profiles 1 → 1 carts, conversations and optionally evaluation_sessions. Cart item uniqueness is per user and dish.
- profiles 1 → many orders. Each order owns price snapshots and scheduled status records. user_preferences aggregates non-cancelled item frequencies. The model can retrieve order history through list_orders.
- order_confirmations keeps the latest approval snapshot for a user. A second preview supersedes the first. The active chat retains the pending result. Only recent messages are used for the prompt. New chat resets the conversation.

## Decisions and limitations

The agent extracts common constraints and sends a filtered function list to Gemini over streaming REST. The SDK never exposes arbitrary SQL to the model. Each model turn allows up to eight rounds and 14 tool calls. No writes are blindly retried. The chat approval path is separate from tool selection. A new text request can further restrict an order. Persisted diet and allergies are always rechecked. Missing dishes must lead to alternatives or clarification.

Checkout locks the user's profile, reads the live menu, recomputes line amounts and checks version, snapshot, owner and expiry. Profile and cart changes invalidate the previous preview. Above-budget or high-value orders rotate the confirmation ID. The final transaction consumes the ID, writes order details and clears the cart. A transaction error rolls the changes back.

The simulator uses the longest individual dish ETA for a cart. Prices exclude fees. Restaurant availability follows is_open. A scheduled status history avoids a queue worker. Tracking streams the latest order, reading every three seconds. A per-process busy flag limits concurrent chat turns. For multi-instance production use a shared conversation lock, distributed rate limiting and a dedicated database role. Avoid real payments and real customer addresses in this competition simulator.
