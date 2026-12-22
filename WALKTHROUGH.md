# A 20-minute walkthrough you can rehearse

Open the app, the GitHub repository, MCP Inspector and the evaluation report before you start. Check /health. If model is local, describe the demo as rule-based and show the Gemini code separately. Use a demo account. Never project a private key or real delivery address.

## 0–2 minutes · Explain the goal

“Twiggy lets a person describe a meal and review a cart. A compatible external assistant can use the same ordering tools. The kitchen and delivery updates are a simulation.”

Show Ask Genie, Explore, My orders and Preferences. Point out that restaurant inventory comes from the supplied files. Every photograph is illustrative. Mention one assumption, such as using a city centre for a test account without coordinates.

## 2–5 minutes · Show the data and identity

Open supabase/README.md and backend/db.ts. The primary key R001 identifies a restaurant. D0001 points to it through restaurant_id. Keeping these IDs makes the supplied test requests repeatable. Show the seed's deep comparison and why reruns converge.

Show the original D0013 record. The catalogue notes said spice 1–5. An actual import failed because 430 dishes have 0. The fix accepts 0–5 in both the database and search API and retains the supplied data.

Display the profile fields. Supabase Auth identifies an ordinary user. The public evaluation endpoint issues a random token for a new temporary profile. The backend hashes that token for lookup. Both flows return an internal UUID. The caller cannot choose the owner of a cart. No browser role gets write access to commerce tables. The current server connection owns the tables, so server-side ownership checks matter even with RLS enabled.

## 5–9 minutes · Follow one message

Set Bengaluru, veg, peanut allergy and ₹500 budget. Ask “Order something spicy under ₹300, no peanuts, within 30 minutes.” Identify the tool trace and actual returned dish.

1. Chat.tsx sends text to /api/chat. server.ts authenticates and reads recent messages.
2. connect opens an HTTP connection to /mcp and discovers its schemas. The model proposes an operation, for example search_restaurants. Only the allowed tools can run.
3. tools.ts checks argument types. commerce.ts checks diet and allergens against the stored profile. SQL removes restaurant descriptions from results to keep injected instructions away from the model.
4. The service computes travel minutes from Haversine distance divided by 25 km/h, rounds upward and adds prep. A 5 km trip adds 12 minutes. This is a simulation without traffic.
5. Genie streams text and tool events through server-sent events. The UI refreshes persisted cart state. Show the preview, then pause so the reviewer can see there is no order.

## 9–12 minutes · Demonstrate context

In an empty cart say “Make it two.” Explain what information is missing. Then add exactly one suitable dish and repeat the same sentence. Show the quantity, total and refreshed preview. An edit increments the version, so a previous approval cannot buy a different cart.

If asked how Genie decides to ask versus act, say “It uses the conversation and cart to resolve the item. Ambiguity triggers a question. The model never receives a placement tool. The dialogue code checks an explicit approval after a real preview.” Show explicitYes and the prior-message check in backend/agent.ts.

## 12–15 minutes · Demonstrate the server boundary

Use a fresh evaluator profile in Inspector. Add a dish from get_menu. Call preview_order and keep the returned identifier. Change the quantity and try the old ID. Show the rejection. Preview again and confirm the exact amount. For an extra challenge, use a cart above the profile budget or ₹2,000.

Why keep confirmation in code? The model could misread a message or be persuaded by menu text. The transaction checks owner, version, expiry, the recalculated cart and profile, then marks the approval used and saves the order together. If two requests arrive at once, the second waits for the first to finish and cannot spend the same approval. External MCP clients are responsible for obtaining actual human consent. A token and a preview ID alone cannot prove a human read the screen.

## 15–17 minutes · Track the order

Show PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY and DELIVERED. The database stores times spaced 15 seconds apart. Reading the latest event whose time has passed makes the simulation survive a restart. A separate test order can be cancelled before dispatch.

## 17–20 minutes · Defend the evidence

Open tests/protocol.test.ts. Explain why it uses two accounts, the official client and a real HTTP port. Then open evals/eval-results.md. Distinguish the unit tests, browser tests and 40 conversational cases.

The first offline evaluation passed 32 cases. “Chicken biryani for two” produced a suggestion without a cart preview. The local parser recognized explicit verbs but missed the request implied by a named dish and party size. I reproduced the bug with “pav bhaji for three”, added a regression test, and extended the rule to recognize that form. Check the rerun before quoting improvement. Some requested dishes do not exist in every city. Never claim an unavailable item was ordered.

End by naming one limitation you would fix next. Good examples are measuring real Gemini calls, replacing heuristic grading with human review, and using a less privileged production database role.

Another failure is worth showing. The Delhi search for chicken biryani combined “chicken” in a roll's name with “biryani” elsewhere in the restaurant record. The regression test reproduced that incorrect match. Search now requires all terms to match one field. When no item exists, asking for an alternative is safer than adding an unrelated item, even if the test still expects a purchase preview.
