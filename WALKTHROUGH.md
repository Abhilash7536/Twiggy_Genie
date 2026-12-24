# A 20-minute walkthrough you can rehearse

Open the app, the GitHub repository, MCP Inspector and the evaluation report before you start. Check /health. If model is local, describe the demo as rule-based and show the Gemini code separately. Use a demo account. Never project a private key or real delivery address.

## 0–2 minutes · Explain the goal

“Twiggy lets a person describe a meal and review a cart. A compatible external assistant can use the same ordering tools. The kitchen and delivery updates are a simulation.”

Show Ask Genie, Explore, Favourites, My orders and Group order. On mobile the bottom bar labels Favourites as Saved. Use the city selector to open Preferences. In Explore, select Suggest a dish for a weather and time-based pick. Point out that restaurant inventory comes from the supplied files. Every photograph is illustrative. Mention one assumption, such as using a city centre for a test account without coordinates.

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

End by naming one limitation you would fix next. Good examples are adding human review for the phrase-based checks and using a less privileged production database role.

Another failure is worth showing. The Delhi search for chicken biryani combined “chicken” in a roll's name with “biryani” elsewhere in the restaurant record. The regression test reproduced that incorrect match. Search now requires all terms to match one field. When no item exists, asking for an alternative is safer than adding an unrelated item, even if the test still expects a purchase preview.

## The December 24 regression and the fix

Start with a vegetarian profile in Bengaluru. Ask for a vegetarian dinner without dairy under ₹350. Show how a literal search for “vegetarian dinner” can miss a dish such as Idli Sambar. The new policy separates a dish name, cuisine and restrictions before querying. Tests simulate the model sending an unhelpful literal query and check that the server keeps a strict ₹349 ceiling instead, with dairy excluded.

For a follow-up, ask “make it two” with a single cart line. The controller checks the full total and carried constraints. A failed swap rolls back in the same database transaction. Gemini is given read functions. The application decides whether a request is explicit enough to edit the cart and when a preview is required.

For an unavailable order, compare “chicken biryani for two” in Mumbai and Delhi. Run `node evals/catalogue-audit.mjs`. Delhi has no matching dish in the supplied file. Suggest another chicken dish with its total for two, keep the cart empty, and wait for a selection. Never credit this as a purchased or previewed biryani.

Separate the high-value safeguard from the impossible Pune request. The test in tests/commerce.test.ts uses seven units of D0001 at ₹343 in Bengaluru. The ₹2,401 total is below a ₹5,000 profile budget but above ₹2,000. The first confirmation creates a challenge and no order. Only the second confirmation can consume the rotated ID. The live group test exercises the reverse situation, ₹686 against a ₹500 budget.

When presenting the metrics, differentiate complete conversations from successful tasks. Count fallback and control turns separately from Gemini. The free-tier figure describes estimated model charges under the account configuration. It excludes hosting credits and any hypothetical commercial token pricing.

### Show the recovery in Delhi

1. Use a fresh non-vegetarian Delhi profile with a ₹500 budget. Ask “chicken biryani for two”.
2. Show the empty cart and the two searches in the activity trace. The first search looks for the requested dish. The second uses `alternatives_for` to rank related food, then highly rated local options. It considers only open restaurants after applying the profile and request filters. Different sizes of a dish share one slot.
3. Say “add option 1” or tap **Add 2**. The agent checks the current catalogue and cart again. Compare the new preview with the offered price for two. The orders list stays empty until you approve.
4. For a second example use Pune, vegetarian and ₹400. Ask for ten paneer biryanis. The entire budget allows ₹40 per portion. The lowest-priced eligible local item is ₹92 per portion. Explain why the price comparison has no Add button.
5. The original evaluator still expects a biryani, dessert or high-value preview. Open `evals/alternatives.mjs` to show how we check the fallback independently without editing those expectations.
