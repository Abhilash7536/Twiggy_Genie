# Where the checks live

| Failure | Control | Test |
|---|---|---|
| Borrowed session or order | Resolve the bearer server-side. Scope queries to the verified UUID. | protocol, commerce, evals/mcp.mjs |
| Wrong diet or allergy | Check stored restrictions on search, add, cart read and checkout. Apply explicit conversation restrictions to suggested dishes. | commerce and agent |
| Malicious restaurant copy | Drop description in the SQL projection. Limit Gemini to read operations and strip private fields. | agent and commerce |
| Ambiguous edit | Ask which item when a quantity change has zero or multiple targets. | agent |
| Failed replacement | Validate restaurant and quantity. Both writes share one transaction. | commerce |
| Stale approval | Match user, five-minute expiry, cart version, snapshot and consumption under a row lock. | commerce |
| Extra approval | Challenge with a different ID above the default budget or ₹2,000. | evals/checkout.mjs and commerce |
| Guest changes after review | Compare group revision, validate contributors and host cart, import once. | group |
| Gemini throttling | Respect cooldown, label catalogue mode and never blindly retry a mutation. | agent |

External MCP clients must obtain actual human consent. The service enforces the preview protocol. A bearer and confirmation ID cannot prove a person read a screen. Group restrictions are checked through import. After import the host owns the ordinary cart. Catalogue metadata does not establish kitchen cross-contact safety. Never use real addresses, private order records or credentials in a demo.
