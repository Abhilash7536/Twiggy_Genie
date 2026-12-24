# Round 2 verification checklist

| Area | Evidence | Remaining check |
| --- | --- | --- |
| Identity | API tokens, Supabase Auth client, profile and isolation tests | Complete a fresh email sign-up, verification, sign-out and returning login in the deployed site with your own test inbox. |
| Commerce | Supabase seed, ETA and closed-restaurant tests, live simulated checkout and cancellation | Keep test location in the selected city. |
| MCP | Official SDK over public Streamable HTTP, 12 typed tools. See evals/mcp.mjs | Inspector is an optional second client. Rehearse the bearer setup if demonstrating it. |
| Agent | Live test profiles and chat. See evals/eval-results.md and the run notes in README.md | Quotas and free-form language can change responses. |
| Guardrails | Diet, allergens, ownership, injected content, cart edits, approval expiry, replay and over-budget checks | No blanket guarantee for hidden tests. |
| Evaluation | Forty supplied first-turn tasks, compared with stored cart and order state. See evals/catalogue-audit.mjs | Five requested outcomes lack city inventory. Explain those cases during the walkthrough. |
| Additional features | Demo checkout at desktop and mobile widths, browser tests for direct navigation and Favourites, two-user host import, weather and tool discovery | Test microphone and read-aloud in your presentation browser. Speech support depends on device permissions. |
| Engineering | GitHub, Railway, Supabase, tests and links in README | Check trial balance and health on the day of judging. Use a sample address. |

## Submission

- Verify the public repository and deployed URL in a private browser.
- Rehearse [the demo](docs/DEMO_SCRIPT.md) and [walkthrough](WALKTHROUGH.md).
- Enter the public site, repository and requested MCP details on the competition portal. Never submit server secrets.
