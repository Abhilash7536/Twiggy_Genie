# Deploy a single host on Railway

1. Create a GitHub service from Abhilash7536/Twiggy_Genie on main. Keep root directory at the repository root. The Dockerfile builds the React client and serves it from Express. The API, MCP endpoint and browser share an origin.
2. Generate a public HTTPS domain. Set WEB_ORIGIN to its origin, without a trailing slash. Set TRUST_PROXY=1 only when the trusted entry point is a single proxy. Leave PORT and VITE_API_URL unset.
3. In service Variables, copy VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY from .env.example. These are public build arguments. Configure Supabase Auth redirects for the public URL.
4. Set DATABASE_URL privately using the Supabase project's Connect panel, Session pooler connection with the database password substituted and URL-encoded, using TLS. Never add it to Git. Use the project that already contains the private twiggy schema.
5. Set GEMINI_API_KEY and GEMINI_MODEL on the service. Use an available model with streaming and function calling. Set GEMINI_INPUT_USD_PER_MILLION and GEMINI_OUTPUT_USD_PER_MILLION to your actual rates for estimates.
6. Redeploy after configuring values. Verify /health returns ok true, storage postgres and model gemini. If a database connection fails, inspect logs, credentials and the pooler host before proceeding.
7. Use the README instructions to get a fresh evaluation token. Check /mcp using Inspector, sign in from a second browser profile, and repeat checkout and cancellation. Run the evaluation suite with EVAL_BASE_URL set to the deployed origin. Record failures and update the results before submitting.

For a short-lived preview only, TEMPORARY_DEMO=1 allows in-memory storage when DATABASE_URL is absent. The server reports storage temporary and loses all commerce state on restart. A configured DATABASE_URL always takes precedence. There is no automatic migration of preview sessions. Use a new demo session after changing storage. Do not use temporary mode for judging. Use only a Gemini project without paid billing if no spending is authorized.

### Email confirmation and password recovery

Open Supabase → Authentication → URL Configuration. Set Site URL to `https://twiggy-genie-production-7ae01097.up.railway.app` and add `https://twiggy-genie-production-7ae01097.up.railway.app/` to Redirect URLs. Replace both values if the public domain changes. A localhost Site URL opens the user's own device when Supabase falls back to its default. Keep email confirmation enabled. For local development add the exact local redirect separately.

Use the newest confirmation email only. If a link has already verified the account, open the public app and sign in. For an unconfirmed account choose Sign in → Need a confirmation email? and enter the original email address. The timer applies to resending mail. A provider-wide email limit can last longer.

Choose Sign in → Forgot password? to request a reset email. The app sends the exact public HTTPS root above as the recovery redirect even during local testing. Update `resetRedirect` in `frontend/src/Account.tsx` and the corresponding test in `frontend/tests/auth.mjs` if the domain changes. Keep the Supabase Reset Password template pointing to `{{ .ConfirmationURL }}` so Supabase verifies the link first.

The browser client validates the recovery session with Supabase and keeps it in memory for this page only. The reset page requires two matching entries and at least 8 characters, just like registration. The browser sends only the new password to Supabase. Set the minimum password length to 8 or higher under the Supabase email provider settings to enforce it for direct API requests too. Run `node frontend/tests/auth.mjs` with UI_URL set to the running app to check the flow using simulated Auth responses without sending emails.
