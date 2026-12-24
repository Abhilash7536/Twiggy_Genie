# Twiggy Genie web client

From the repository root, run `npm ci`, then `npm start` and `npm run dev` in separate terminals. Open http://localhost:5173. Use the root .env for both processes. Vite forwards /api to port 3000 in development. For separate hosting set VITE_API_URL to your backend origin, and add the frontend origin to the server's WEB_ORIGIN list.

Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY before building to enable email registration, sign-in, session restoration and sign-out. Only publishable credentials belong in Vite variables. The demo button always creates a fresh evaluation account with Bengaluru, vegetarian and ₹500 defaults. Change these in Preferences. Demo sessions are held in session storage. All orders are simulated.

## Walkthrough

1. Account.tsx authenticates via Supabase or requests an isolated demo credential. Profile editing goes through the authenticated backend. App keys the workspace by account to prevent chat or cart state carrying over between people.
2. api.ts attaches the bearer token. Its stream decoder collects arbitrary network chunks into complete SSE messages and ignores keepalive comments.
3. Chat.tsx displays the current conversation, actual tool activity and dish suggestions. Voice dictation fills the composer for review. Speech playback and dictation depend on browser support. New chat clears the current history after confirmation. There is no permanent archive.
4. Food.tsx searches the server catalogue and opens menus. Card thumbnails use illustrative Unsplash images by category (https://unsplash.com/license). A cutlery icon remains if an image is unavailable. Only the text and structured metadata describe the actual menu entry.
5. main.tsx manages the cart, calls preview_order before checkout, presents the server's totals, and asks again if place_order returns a second confirmation challenge. Tracking updates use an authenticated SSE request. The database and commerce service enforce ownership and validate orders.

## Smoke test

Start the API and Vite, install Chromium via `npx playwright install chromium`, then run `npm run e2e`. Set CHROMIUM_PATH to use a compatible system browser. Set UI_URL to test a different host. Tests create fresh demo sessions and simulated orders on desktop and mobile. Run `node frontend/tests/extras.mjs` for navigation, favourites, group invitations, weather picks and chat activity. Use [MCP Inspector](../docs/MCP_SETUP.md) for the technical walkthrough and [GitHub](../evals/eval-results.md) for the evaluation report.
