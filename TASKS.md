# Round 2 audit

| Area | Local result | Evidence and remaining work | Public verification |
| --- | --- | --- | --- |
| M1 identity | PARTIAL | frontend/src/Account.tsx, backend/server.ts, tests/protocol.test.ts. Demo bearer isolation passed. Email sign-up and sign-in still need a live test | Supabase project healthy, Auth settings reachable |
| M2 commerce | PASS | backend/commerce.ts, tests/commerce.test.ts. Filters, ETA, simulator, cancellation and transactions | Hosted catalogue imported, API pending |
| M3 MCP | PASS | backend/tools.ts and tests/protocol.test.ts. Official SDK client on a local port, typed schemas and approvals | Inspector on public URL pending |
| M4 agent | PARTIAL | backend/agent.ts, tests/agent.test.ts. Local rules and simulated Gemini stream tested. Real model outstanding | NOT VERIFIED |
| M5 safeguards | PASS for tested cases | Server checks and injected-description exclusion. No exhaustive safety claim | NOT VERIFIED |
| M6 evaluation | PARTIAL | evals/eval-results.md. Local diagnostic only. Repeat all 40 with Gemini and review failures | NOT VERIFIED |
| G1–G3 | PARTIAL | SSE traces, persistent orders accessible via list_orders, latest-order updates. Memory relies on the model. One conversation per profile | NOT VERIFIED |
| Bonuses | PARTIAL | Browser voice controls, Hinglish rules and prompts, IST meal ideas. No group cart or weather data | NOT VERIFIED |
| Engineering | PARTIAL | TypeScript, Vitest, Playwright, Dockerfile and deployment configs. Lint has warnings. Vite warns about a large JS bundle. Uses custom controls instead of shadcn | Public GitHub source, live service pending |

## Remaining checklist

- [x] Read brief, inspect data and document the design.
- [x] Initialize app, migrate and seed Supabase, implement commerce and MCP.
- [x] Add agent, UI, diagnostics and walkthrough.
- [ ] Set hosting secrets, deploy and test Supabase login and database writes.
- [ ] Run Gemini evaluation and record real cost and latency.
- [ ] Test public MCP with Inspector and rehearse the demonstration.
- [ ] Optional shared cart and weather suggestions after mandatory verification.
