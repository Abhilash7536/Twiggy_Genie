import type { Express } from "express";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { centers, getProfile } from "./commerce.ts";
import { z } from "zod";
type Conditions = { temperature_2m: number; precipitation: number };
const cache = new Map<string, { until: number; data: Conditions | null }>();
// Only coarse city coordinates leave this server. Cache failures briefly too.
export async function conditions(city: keyof typeof centers) {
	const stored = cache.get(city);
	if (stored && stored.until > Date.now()) return stored.data;
	const [lat, lng] = centers[city];
	let data: Conditions | null = null;
	try {
		const res = await fetch(
			"https://api.open-meteo.com/v1/forecast?latitude=" +
				lat +
				"&longitude=" +
				lng +
				"&current=temperature_2m,precipitation",
			{ signal: AbortSignal.timeout(3500) },
		);
		if (res.ok)
			data = z
				.object({ temperature_2m: z.number(), precipitation: z.number() })
				.parse((await res.json()).current);
	} catch {
		/* Allow the time-based suggestion to stand alone. */
	}
	cache.set(city, { until: Date.now() + (data ? 900000 : 60000), data });
	return data;
}

export function extras(
	app: Express,
	connect: (token: string) => Promise<Client>,
) {
	app.get("/api/weather", async (_, res) => {
		const p = await getProfile(res.locals.uid);
		if (!p) throw Error("Complete your profile first");
		res.json({ current: await conditions(p.city as keyof typeof centers) });
	});
	app.post("/api/lab", async (req, res) => {
		if (!res.locals.token.startsWith("tg_")) return void res.sendStatus(403);
		const { method } = z
			.object({
				method: z.enum(["list", "search_restaurants", "view_cart", "get_menu"]),
			})
			.parse(req.body);
		const client = await connect(res.locals.token);
		try {
			if (method === "list")
				return void res.json((await client.listTools()).tools);
			const result = await client.callTool({
				name: method,
				arguments:
					method === "search_restaurants"
						? { limit: 3, max_price: 300 }
						: method === "get_menu"
							? { restaurant_id: "R001" }
							: {},
			});
			if (result.isError) throw Error("Sample unavailable for this profile");
			res.json(result.structuredContent);
		} finally {
			await client.close();
		}
	});
}
