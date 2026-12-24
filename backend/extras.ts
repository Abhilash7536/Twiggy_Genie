import type { Express } from "express";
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

export function weatherRoute(app: Express) {
	app.get("/api/weather", async (_, res) => {
		const p = await getProfile(res.locals.uid);
		if (!p) throw Error("Complete your profile first");
		res.json({ current: await conditions(p.city as keyof typeof centers) });
	});
}
