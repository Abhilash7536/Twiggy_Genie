# Database and seed

Run `npm run seed` from the repository root. Initialization applies the versioned SQL and imports the supplied JSON in one catalogue transaction. Reruns update differing rows by their original text ID. A full row comparison, 120 distinct restaurants, 3,000 distinct dishes and 25 menu items per restaurant must all pass. The CSV duplicates the JSON and is unnecessary. Spice 0 is valid in the data despite the dataset notes saying 1–5.

For hosted use, configure the backend-only `DATABASE_URL` with a TLS-enabled PostgreSQL connection from the Supabase Connect panel. Use the project's owner connection for this version, which initializes the schema automatically. Never expose this URL as a Vite variable. In development, omitting the URL starts a persistent PGlite database in `.twiggy-db`. Vitest always uses an isolated in-memory database. The embedded option supports a single server process.

## Access and ownership

The tables are inside the private `twiggy` schema. No browser role receives access. RLS read policies use the per-transaction verified identity, and evaluation tokens are stored only as hashes. Sessions expire after four hours. The next issued evaluation token cleans expired evaluation profiles and their dependent rows. Normal profiles use verified Supabase Auth IDs. No direct foreign key to auth.users is used because temporary users have no Supabase login.

Owners bypass RLS, so the server explicitly scopes queries by user as well. Production hardening would separate migration and runtime credentials and add narrowly scoped database write policies. A service accepting real orders would also need stronger payment and identity controls.

## Explaining a checkout

1. The profile row lock serializes cart changes and checkout for one user. Different users can proceed independently.
2. Each edit increases the cart version and clears the chat's pending confirmation. A preview stores the exact profile, cart, prices and version for five minutes. A newer preview replaces the old one.
3. The server recalculates all items and compares the snapshot. Orders exceeding the stored budget or ₹2,000 require a new ID and an additional positive confirmation.
4. Consumption, item snapshots, the status schedule and cart clearing commit together. A failed write rolls everything back.
5. The latest scheduled event whose time has arrived determines status. Events are 15 seconds apart. Cancelling before dispatch removes future events and inserts CANCELLED. No process timer has to survive a restart.

Supabase's [RLS enabled without policy advisory](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) applies to evaluation_sessions by design. Session hashes must not be selectable by browser roles. Only the privileged backend resolves those credentials.
