# Server map

Start at index.ts. It waits for database initialization before listening. server.ts checks the bearer token, obtains a user ID, serves the compiled website and opens streams. tools.ts declares typed inputs and outputs for HTTP and MCP, then calls commerce.ts. db.ts owns transactions. agent.ts decides which actions can reach the MCP client.

Read CONTRACT.md for payloads. For authenticated routes provide an access token from Supabase Auth or the evaluator endpoint. All amounts use integer INR. The 12 tools include the 8 mandatory names plus update_cart, clear_cart, swap_cart_item and list_orders. A quantity of zero removes an existing line via update_cart.

The MCP transport is stateless. Application state lives in PostgreSQL. CHAT and tracking use browser SSE over authenticated fetch. Tool responses are visible to that user. Untrusted descriptions never enter the tool results.
