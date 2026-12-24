import { storageMode } from "./storage.ts";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { deepStrictEqual } from "node:assert";
type Row = Record<string, unknown>;
export type Query = <T extends Row = Row>(
	sql: string,
	args?: unknown[],
) => Promise<T[]>;
let pool: pg.Pool | undefined, local: PGlite | undefined;
export async function transaction<T>(
	fn: (q: Query) => Promise<T>,
	uid?: string,
): Promise<T> {
	const run = async (q: Query) => {
		await q("set local search_path = twiggy, pg_catalog");
		if (uid) await q("select set_config('twiggy.uid',$1,true)", [uid]);
		return fn(q);
	};
	if (local)
		return local.transaction((tx) =>
			run(
				async <T extends Row>(sql: string, args?: unknown[]) =>
					(await tx.query<T>(sql, args)).rows,
			),
		);
	if (!pool) throw Error("Database not started");
	const client = await pool.connect();
	try {
		await client.query("begin");
		const result = await run(
			async <T extends Row>(sql: string, args?: unknown[]) =>
				(await client.query<T>(sql, args)).rows,
		);
		await client.query("commit");
		return result;
	} catch (e) {
		await client.query("rollback");
		throw e;
	} finally {
		client.release();
	}
}
export async function init() {
	if (!local && !pool) {
		const mode = storageMode(process.env);
		if (mode === "postgres")
			pool = new pg.Pool({
				connectionString: process.env.DATABASE_URL,
				max: 6,
			});
		else {
			local = new PGlite(
				mode === "temporary"
					? "memory://"
					: process.env.PGLITE_DIR || ".twiggy-db",
			);
		}
	}
	const ddl = ["20261222121640_commerce.sql", "20261222121641_group_orders.sql"]
		.map((name) =>
			readFileSync(
				new URL(`../supabase/migrations/${name}`, import.meta.url),
				"utf8",
			),
		)
		.join("\n");
	if (local)
		await local.transaction(async (tx) => {
			await tx.exec(ddl);
		});
	else
		await transaction(async (q) => {
			await q(ddl);
		});
	await transaction(async (q) => {
		for (const [table, n] of [
			["restaurants", 120],
			["dishes", 3000],
		] as const) {
			const rows: { id: string }[] = JSON.parse(
				readFileSync(new URL(`../data/${table}.json`, import.meta.url), "utf8"),
			);
			if (rows.length !== n || new Set(rows.map((r) => r.id)).size !== n)
				throw Error(`Bad catalogue ${table}`);
			const columns =
				table === "restaurants"
					? "name city cuisine description lat lng rating open_hours is_open price_band"
					: "restaurant_id name veg_type jain_friendly spice_level allergens price prep_minutes rating";
			const updates = columns
				.split(" ")
				.map((c) => `${c}=excluded.${c}`)
				.join(",");
			await q(
				"insert into " +
					table +
					" select * from jsonb_populate_recordset(null::" +
					table +
					",$1::jsonb) on conflict(id) do update set " +
					updates +
					" where " +
					table +
					".* is distinct from excluded.*",
				[JSON.stringify(rows)],
			);
			deepStrictEqual(
				await q(`select * from ${table} order by id`),
				rows.sort((a, b) => a.id.localeCompare(b.id)),
			);
		}
		if (
			(
				await q(
					"select restaurant_id from dishes group by restaurant_id having count(*)<>25",
				)
			).length
		)
			throw Error("Restaurant links invalid");
	});
}
export async function close() {
	await local?.close();
	await pool?.end();
	local = undefined;
	pool = undefined;
}
