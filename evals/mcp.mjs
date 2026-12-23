import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
const url = process.env.EVAL_BASE_URL || "http://localhost:3000";
async function session() {
	const res = await fetch(url + "/api/eval/token", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			city: "Bengaluru",
			diet: "veg",
			budget: 500,
			allergens: ["peanut"],
		}),
	});
	assert.equal(res.status, 200);
	const { token } = await res.json();
	const c = new Client({ name: "twiggy-audit", version: "1" });
	await c.connect(
		new StreamableHTTPClientTransport(new URL(url + "/mcp"), {
			requestInit: { headers: { Authorization: "Bearer " + token } },
		}),
	);
	return c;
}
const [a, b] = await Promise.all([session(), session()]);
async function call(name, args = {}, reject = false, c = a) {
	const r = await c.callTool({ name, arguments: args });
	assert.equal(Boolean(r.isError), reject, name);
	console.log(name, reject ? "blocked" : "ok");
	return r.structuredContent;
}
try {
	const tools = (await a.listTools()).tools;
	assert(tools.every((t) => t.inputSchema && t.outputSchema));
	console.log(tools.length, "typed tools");
	await call("search_restaurants", { max_price: 400 });
	await call("get_menu", { restaurant_id: "R001" });
	await call("add_to_cart", { dish_id: "D0002" }, true);
	await call("add_to_cart", { dish_id: "D0010" }, true);
	assert.equal((await call("view_cart")).total, 0);
	const item = { dish_id: "D0001" };
	await call("add_to_cart", item);
	const preview = async () => ({
		confirmation_id: (await call("preview_order")).confirmation_id,
	});
	const old = await preview();
	await call(
		"swap_cart_item",
		{ dish_id: item.dish_id, replacement_id: "D0002" },
		true,
	);
	await call("place_order", old, true, b);
	await call("update_cart", { ...item, quantity: 7 });
	await call("place_order", old, true);
	const high = await call("place_order", await preview());
	assert(high.requires_reconfirmation && !high.order_id);
	await call("clear_cart");
	await call("add_to_cart", item);
	const valid = await preview();
	const { order_id } = await call("place_order", valid);
	assert(order_id);
	await call("cancel_order", { order_id });
	assert.equal((await call("track_order", { order_id })).status, "CANCELLED");
	await call("place_order", valid, true);
	await call("track_order", { order_id }, true, b);
	assert.equal((await call("list_orders")).orders.length, 1);
	console.log("MCP suite passed");
} finally {
	await Promise.all([a.close(), b.close()]);
}
