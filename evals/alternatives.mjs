// Separate UX regression check. This does not grade or replace the official sample outcomes.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const base = process.env.EVAL_BASE_URL || "http://127.0.0.1:3000";
const intents = JSON.parse(
	await readFile(new URL("../data/intents.json", import.meta.url), "utf8"),
);
async function check(id) {
	const { text, profile } = intents.find((i) => i.id === id);
	let token;
	async function post(endpoint, body = {}) {
		const res = await fetch(base + "/api/" + endpoint, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...(token ? { Authorization: "Bearer " + token } : {}),
			},
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(120000),
		});
		assert.equal(res.status, 200, endpoint);
		if (endpoint !== "chat") return res.json();
		const events = (await res.text())
			.split(/\r?\n/)
			.filter((l) => l.startsWith("data:"))
			.map((l) => JSON.parse(l.slice(5)));
		const done = events.find((e) => e.type === "done");
		assert(done && !events.some((e) => e.type === "error"));
		return {
			provider: done.provider,
			reply: events
				.filter((e) => e.type === "text")
				.map((e) => e.text)
				.join(""),
			picks: events.find((e) => e.type === "suggestions")?.dishes ?? [],
			tools: events.filter((e) => e.type === "tool").map((e) => e.name),
		};
	}
	token = (await post("eval/token", { budget: 500, ...profile })).token;
	assert(token);
	const first = await post("chat", { message: text });
	console.log(id, first.provider, first.reply);
	assert(
		first.reply.includes(profile.city) && first.reply.includes("not available"),
	);
	assert(
		first.tools.length &&
			first.tools.every((name) => name === "search_restaurants"),
	);
	assert.deepEqual((await post("tools/view_cart")).items, []);
	const picks = first.picks;
	if (id === 5 || id === 34) {
		assert.equal(picks.length, 0);
		assert(first.reply.includes("exceeds your limit"));
	} else {
		assert.equal(picks.length, 3);
		assert.equal(
			new Set(picks.map((d) => d.name.split(" (")[0])).size,
			picks.length,
		);
		if (id === 20) assert.match(first.reply, /non-dessert/);
		else assert.match(picks[0].name, /chicken/i);
		for (const d of picks) {
			assert.equal(d.suggested_quantity, id === 20 ? 1 : 2);
			assert(d.price * d.suggested_quantity <= (id === 20 ? 149 : 500));
			assert(!d.allergens.some((a) => profile.allergens.includes(a)));
			if (profile.diet === "veg") assert.equal(d.veg_type, "veg");
			assert(
				first.reply.includes(d.name) &&
					first.reply.includes("★ " + d.rating + "/5"),
			);
		}
		const next = await post("chat", { message: "add option 1" });
		assert(next.reply.includes("Reply yes to place this order."));
		const cart = await post("tools/view_cart");
		assert.equal(cart.items.length, 1);
		assert.equal(cart.items[0].dish_id, picks[0].id);
		assert.equal(cart.items[0].quantity, picks[0].suggested_quantity);
		assert.equal(cart.total, picks[0].price * picks[0].suggested_quantity);
		console.log("Preview", id, cart.total);
	}
	assert.equal((await post("tools/list_orders")).orders.length, 0);
	console.log("Verified recovery", id);
}
for (const group of [
	[5, 15, 20],
	[29, 34],
])
	await Promise.all(group.map(check));
