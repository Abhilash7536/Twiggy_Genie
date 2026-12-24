import assert from "node:assert/strict";
const base = process.env.EVAL_BASE_URL || "http://localhost:3000";
async function request(path, token, body) {
	const res = await fetch(base + "/api/" + path, {
		method: body ? "POST" : "GET",
		headers: {
			"Content-Type": "application/json",
			...(token ? { Authorization: "Bearer " + token } : {}),
		},
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(90000),
	});
	assert.equal(res.status, 200, path);
	if (path === "chat") {
		const events = (await res.text())
			.split("\n")
			.filter((l) => l.startsWith("data:"))
			.map((l) => JSON.parse(l.slice(5)));
		assert(
			events.some((e) => e.type === "done"),
			"missing chat completion",
		);
		return events
			.filter((e) => e.type === "tool")
			.map((e) => ({ name: e.name, ...e.result }));
	}
	return res.json();
}
const session = async () =>
	(
		await request("eval/token", null, {
			city: "Bengaluru",
			diet: "veg",
			budget: 500,
			allergens: ["peanut"],
		})
	).token;
const [host, guest] = await Promise.all([session(), session()]);
const group = (t, fields) => request("group", t, fields);
const chat = (message) => request("chat", host, { message });
const room = await group(host, { action: "create" });
const invite = room.invite;
const dish = room.menu.find((d) => d.id === "D0001");
assert(dish);
await group(guest, { action: "set", invite, dish_id: dish.id, quantity: 1 });
const review = await group(host, { action: "view", invite });
assert.equal(review.picks.length, 1);
await group(host, { action: "import", invite, revision: review.revision });
console.log("Group invite and host import passed");
const edit = await chat("make it two");
assert(
	edit.some((e) => e.name === "preview_order" && e.total === 2 * dish.price),
);
const first = await chat("yes");
assert(first.some((e) => e.requires_reconfirmation && !e.order_id));
const second = await chat("yes");
assert(second.some((e) => e.order_id && e.total === 2 * dish.price));
console.log(
	"Quantity edit, budget warning, two approvals and simulated order passed",
);
const { current } = await request("weather", guest);
console.log(current ? "Weather data returned" : "Time fallback active");
const tools = await request("lab", guest, { method: "list" });
assert(tools.some((t) => t.name === "swap_cart_item"));
console.log("MCP lab passed");
