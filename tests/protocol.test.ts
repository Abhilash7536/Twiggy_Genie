import { test, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { app, connect } from "../backend/server.ts";
import { init, close } from "../backend/commerce.ts";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
const server = createServer(app);
const profile = {
	city: "Bengaluru",
	diet: "veg",
	allergens: ["peanut"],
	budget: 500,
};
beforeAll(async () => {
	await init();
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	process.env.PORT = String((server.address() as AddressInfo).port);
}, 180000);
afterAll(async () => {
	server.close();
	await close();
});
test("protected endpoints reject invalid bearer", async () => {
	await request(app).post("/mcp").expect(401);
	await request(app)
		.get("/api/profile")
		.set("Authorization", "Bearer invalid")
		.expect(401);
	await request(app)
		.post("/api/eval/token")
		.send({ ...profile, diet: "anything" })
		.expect(400);
});
test("MCP discovery and isolation through real HTTP", async () => {
	const issue = async () =>
		(await request(app).post("/api/eval/token").send(profile).expect(200)).body
			.token;
	const a = await issue(),
		b = await issue();
	expect(a).not.toBe(b);
	const c = await connect(a);
	try {
		expect((await c.listTools()).tools.map((t) => t.name)).toEqual(
			expect.arrayContaining([
				"search_restaurants",
				"get_menu",
				"add_to_cart",
				"view_cart",
				"preview_order",
				"place_order",
				"track_order",
				"cancel_order",
			]),
		);
		const invoke = async (name: string, args: Record<string, unknown> = {}) => {
			const r = await c.callTool({ name, arguments: args });
			expect(r.isError, JSON.stringify(r.content)).toBeFalsy();
			return r.structuredContent as any;
		};
		const menu = await invoke("get_menu", { restaurant_id: "R001" });
		expect(menu.restaurant.id).toBe("R001");
		const dish = menu.dishes.find(
			(x: any) =>
				x.veg_type === "veg" &&
				!x.allergens.includes("peanut") &&
				x.price <= 500,
		);
		expect(dish).toBeTruthy();
		await invoke("add_to_cart", { dish_id: dish.id, quantity: 1 });
		const preview = await invoke("preview_order");
		const stolen = await request(app)
			.post("/api/tools/place_order")
			.set("Authorization", "Bearer " + b)
			.send({ confirmation_id: preview.confirmation_id });
		expect(stolen.status).toBe(400);
		const placed = await invoke("place_order", {
			confirmation_id: preview.confirmation_id,
		});
		expect(placed.order_id).toBeTruthy();
		expect(
			(await invoke("track_order", { order_id: placed.order_id })).total,
		).toBe(dish.price);
		expect(
			(await invoke("cancel_order", { order_id: placed.order_id })).status,
		).toBe("CANCELLED");
	} finally {
		await c.close();
	}
}, 30000);
