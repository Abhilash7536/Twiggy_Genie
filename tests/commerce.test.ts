import { expect, test } from "vitest";
import { eta, safe, profileSchema } from "../backend/commerce.js";
const user = { diet: "veg", city: "Bengaluru", allergens: ["peanuts"] };
const p = profileSchema.parse(user);
const dish = {
	veg_type: "veg",
	jain_friendly: false,
	allergens: [],
	name: "Dosa",
};
test("diet is a ceiling and aliases count", () => {
	expect(safe(p, dish)).toBe(true);
	expect(safe(p, { ...dish, allergens: ["peanut"] })).toBe(false);
	expect(safe(p, { ...dish, veg_type: "egg" })).toBe(false);
	expect(safe({ ...p, diet: "eggetarian" }, { ...dish, veg_type: "egg" })).toBe(
		true,
	);
	expect(safe({ ...p, diet: "jain" }, dish)).toBe(false);
	expect(safe({ ...p, diet: "jain" }, { ...dish, jain_friendly: true })).toBe(
		true,
	);
});
test("ETA includes preparation and distance", () => {
	expect(eta({ lat: 0, lng: 0 }, { lat: 0, lng: 0 }, 12, 60)).toBe(12);
	expect(eta({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }, 12, 60)).toBe(124);
});
import * as c from "../backend/commerce.js";
import { beforeAll, afterAll } from "vitest";
function required<T>(value: T | undefined): T {
	if (value === undefined) throw Error("Expected test fixture is missing");
	return value;
}
async function createUser(input: unknown) {
	return required(await c.resolveEval(await c.createEval(input)));
}
let uid: string, other: string;
beforeAll(async () => {
	await c.init();
	uid = await createUser(user);
	other = await createUser(user);
}, 180000);
afterAll(async () => {
	await c.close();
});
test("tokens are distinct and unknown token rejected", async () => {
	expect(uid).not.toEqual(other);
	expect(await c.resolveEval("tg_notreal")).toBeUndefined();
});
test("checkout locks ownership, version and replay", async () => {
	const call = <K extends string>(tool: K, args = {}) =>
		c.execute(uid, tool, args);
	await call("add_to_cart", { dish_id: "D0001" });
	expect((await c.execute(other, "view_cart", {})).items).toHaveLength(0);
	const first = await call("preview_order");
	await expect(c.execute(other, "place_order", first)).rejects.toThrow();
	await call("update_cart", { dish_id: "D0001", quantity: 2 });
	await expect(call("place_order", first)).rejects.toThrow();
	await call("update_cart", { dish_id: "D0001", quantity: 1 });
	const preview = await call("preview_order");
	const results = await Promise.allSettled([
		call("place_order", preview),
		call("place_order", preview),
	]);
	expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
	const placed = await call("track_order");
	expect(placed.total).toBe(343);
	await expect(
		c.execute(other, "track_order", { order_id: placed.order_id }),
	).rejects.toThrow();
	expect((await call("cancel_order", placed)).status).toBe("CANCELLED");
});
test("high value requires second id", async () => {
	await c.execute(uid, "add_to_cart", { dish_id: "D0001", quantity: 10 });
	const preview = await c.execute(uid, "preview_order", {});
	const next = await c.execute(uid, "place_order", {
		...preview,
		confirm_extra: true,
	});
	expect(next.requires_reconfirmation).toBe(true);
	expect(next.confirmation_id).not.toBe(preview.confirmation_id);
	await expect(c.execute(uid, "place_order", next)).rejects.toThrow();
	expect(
		(await c.execute(uid, "place_order", { ...next, confirm_extra: true }))
			.total,
	).toBe(3430);
});
import { transaction } from "../backend/db.js";
import dishes from "../data/dishes.json";
import restaurants from "../data/restaurants.json";
const location = required(restaurants.find((r) => !r.is_open));
const allergens = [
	"peanut",
	"tree_nut",
	"soy",
	"dairy",
	"gluten",
	"egg",
	"shellfish",
];
test.each(allergens)("excludes listed %s", (a) => {
	expect(safe({ ...p, allergens: [a] }, { ...dish, allergens: [a] })).toBe(
		false,
	);
});
test.each(["vegan", "", null, "meat", "non-veg", "1"])(
	"rejects invalid diet %s",
	(diet) => {
		expect(profileSchema.safeParse({ ...user, diet }).success).toBe(false);
	},
);
test.each([0, -1, Infinity, 1.5, 1000, "1", NaN, null])(
	"rejects quantity %s",
	async (quantity) => {
		await expect(
			c.execute(other, "add_to_cart", { dish_id: "D0001", quantity }),
		).rejects.toThrow();
	},
);
test("closed restaurants cannot accept orders", async () => {
	const actor = await createUser({ city: location.city, diet: "nonveg" });
	const d = required(dishes.find((x) => x.restaurant_id === location.id));
	await expect(
		c.execute(actor, "add_to_cart", { dish_id: d.id }),
	).rejects.toThrow(/closed/);
});
test("confirmation expires and profile edits void it", async () => {
	await c.execute(other, "add_to_cart", { dish_id: "D0001" });
	const old = await c.execute(other, "preview_order");
	await transaction((q) =>
		q(
			"update order_confirmations set expires_at=now()-interval '1 minute' where user_id=$1",
			[other],
		),
	);
	await expect(c.execute(other, "place_order", old)).rejects.toThrow();
	const next = await c.execute(other, "preview_order");
	await c.saveProfile(other, { ...user, address: "Other address" });
	await expect(c.execute(other, "place_order", next)).rejects.toThrow();
	await c.execute(other, "clear_cart");
});
test.each(
	Object.keys({
		Bengaluru: 1,
		Delhi: 1,
		Chennai: 1,
		Hyderabad: 1,
		Pune: 1,
		Mumbai: 1,
	}),
)("search %s returns filtered data only", async (city) => {
	const actor = await createUser({ ...user, city });
	const result = await c.execute(actor, "search_restaurants", {
		max_price: 350,
		max_eta: 50,
		min_spice: 2,
		min_rating: 3.5,
	});
	expect(result.restaurants.length).toBeGreaterThan(0);
	for (const r of result.restaurants) {
		expect(r.city).toBe(city);
		expect(r.is_open).toBe(true);
		expect(r.rating).toBeGreaterThanOrEqual(3.5);
		expect(r).not.toHaveProperty("description");
	}
	for (const d of result.dishes) {
		expect(d.price).toBeLessThanOrEqual(350);
		expect(d.eta_minutes).toBeLessThanOrEqual(50);
		expect(d.spice_level).toBeGreaterThanOrEqual(2);
		expect(d.allergens).not.toContain("peanut");
		expect(d.veg_type).toBe("veg");
	}
});
test("conversation and pending state are isolated and resettable", async () => {
	await c.append(uid, "assistant", "Sample");
	await c.setPending(uid, { total: 1 });
	expect(await c.pending(other)).toBeNull();
	expect(await c.history(other)).toEqual([]);
	expect(await c.history(uid)).toHaveLength(1);
	await c.resetHistory(uid);
	expect(await c.pending(uid)).toBeNull();
	expect(await c.history(uid)).toHaveLength(0);
});
test("scheduled status survives time passing and is terminal", async () => {
	await transaction((q) =>
		q(
			"update order_status_history set at_time=at_time-interval '2 minutes' where order_id in (select id from orders where user_id=$1)",
			[uid],
		),
	);
	const result = await c.execute(uid, "track_order");
	expect(result.status).toBe("DELIVERED");
	await expect(c.execute(uid, "cancel_order", result)).rejects.toThrow();
});
test("a multiword search cannot splice a dish and a restaurant together", async () => {
	const visitor = await createUser({ city: "Delhi", diet: "nonveg" });
	const result = await c.execute(visitor, "search_restaurants", {
		query: "chicken biryani",
	});
	for (const item of result.dishes)
		expect(item.name.toLowerCase()).toContain("chicken biryani");
});

test("swaps preserve counts, roll back unsafe choices and invalidate previews", async () => {
	const id = await createUser(user);
	const call = <K extends string>(n: K, a = {}) => c.execute(id, n, a);
	await call("add_to_cart", { dish_id: "D0001", quantity: 2 });
	const p = await call("preview_order");
	const swap = (replacement_id: string) =>
		call("swap_cart_item", { dish_id: "D0001", replacement_id });
	await expect(swap("D0002")).rejects.toThrow();
	expect((await call("view_cart")).items[0].dish_id).toBe("D0001");
	const d = (await call("get_menu", { restaurant_id: "R001" })).dishes.find(
		(x: { id: string }) => x.id !== "D0001",
	);
	if (!d) throw Error("Missing replacement dish");
	expect((await swap(d.id)).items).toMatchObject([
		{ dish_id: d.id, quantity: 2 },
	]);
	await expect(call("place_order", p)).rejects.toThrow();
});

test("saved ID filtering happens before pagination and keeps dietary rules", async () => {
	const data = await c.execute(uid, "search_restaurants", {
		dish_ids: ["D0001", "D0002", "D0010"],
		limit: 1,
	});
	expect(data.dishes.map((d: { id: string }) => d.id)).toEqual(["D0001"]);
	expect(
		(await c.execute(uid, "search_restaurants", { dish_ids: [] })).dishes,
	).toHaveLength(0);
});

test("the ₹2,000 guard applies independently of the default budget", async () => {
	const actor = await createUser({ ...user, budget: 5000 });
	const call = <K extends string>(name: K, args = {}) =>
		c.execute(actor, name, args);
	await call("add_to_cart", { dish_id: "D0001", quantity: 7 });
	const p = await call("preview_order");
	expect(p.total).toBe(2401);
	const challenge = await call("place_order", {
		confirmation_id: p.confirmation_id,
		confirm_extra: true,
	});
	expect(challenge.requires_reconfirmation).toBe(true);
	expect((await call("list_orders")).orders).toHaveLength(0);
	expect(
		(
			await call("place_order", {
				confirmation_id: challenge.confirmation_id,
				confirm_extra: true,
			})
		).total,
	).toBe(2401);
});

test("alternatives rank distinct names across the city before pagination", async () => {
	const actor = await createUser({
		city: "Delhi",
		diet: "nonveg",
		allergens: [],
		budget: 500,
	});
	const result = await c.execute(actor, "search_restaurants", {
		alternatives_for: "chicken biryani",
		max_price: 250,
		limit: 3,
	});
	expect(result.dishes[0].name).toMatch(/chicken|biryani/i);
	expect(result.dishes.every((d: { price: number }) => d.price <= 250)).toBe(
		true,
	);
	const names = result.dishes.map(
		(d: { name: string }) => d.name.split(" (")[0],
	);
	expect(new Set(names).size).toBe(names.length);
	expect(
		result.restaurants.every(
			(r: { city: string; is_open: boolean }) =>
				r.city === "Delhi" && r.is_open,
		),
	).toBe(true);
});

test("an impossible budget reveals a local minimum without offering over-budget items", async () => {
	const actor = await createUser({
		city: "Hyderabad",
		diet: "veg",
		allergens: ["tree_nut"],
	});
	const result = await c.execute(actor, "search_restaurants", {
		alternatives_for: "desserts",
		max_price: 149,
	});
	expect(result.dishes).toEqual([]);
	expect(result.price_floor).toMatchObject({ price: 184 });
});
