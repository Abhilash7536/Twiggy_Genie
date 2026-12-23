import request from "supertest";
import { test, expect, beforeAll, afterAll } from "vitest";
import { app } from "../backend/server.ts";
import { init, close, transaction } from "../backend/db.ts";

beforeAll(init, 120000);
afterAll(close);
const signup = async (diet = "veg") =>
	(
		await request(app)
			.post("/api/eval/token")
			.send({
				city: "Bengaluru",
				diet,
				name: "PrivateName",
				address: "PrivateAddress",
			})
			.expect(200)
	).body.token;
const post = (token: string, body: object, path = "group") =>
	request(app)
		.post(`/api/${path}`)
		.set("Authorization", `Bearer ${token}`)
		.send(body);
test("authenticated picks are private and only the host imports a reviewed revision once", async () => {
	await request(app).post("/api/group").send({ action: "create" }).expect(401);
	const host = await signup(),
		guest = await signup("nonveg"),
		other = await signup();
	const room = (await post(host, { action: "create" }).expect(200)).body;
	const { invite, revision, menu } = room;
	expect(menu.length).toBeGreaterThan(1);
	const view = { invite, action: "view" };
	const guestRoom = await post(guest, view).expect(200);
	expect(guestRoom.text).not.toMatch(
		/PrivateName|PrivateAddress|host_id|user_id|address|budget|\blat\b/,
	);
	const pick = { invite, action: "set", dish_id: menu[0].id, quantity: 2 };
	await post(guest, { ...pick, quantity: 11 }).expect(400);
	await post(guest, { ...pick, user_id: "forged" }).expect(400);
	await post(guest, pick).expect(200);
	expect((await post(other, view)).body.picks).toEqual([]);
	await post(other, { ...pick, quantity: 0 }).expect(200);
	const reviewed = (await post(host, view)).body;
	expect(reviewed.picks[0]).toMatchObject({ quantity: 2, mine: 0 });
	const submit = { action: "import", invite, revision: reviewed.revision };
	await post(guest, submit).expect(400);
	await post(guest, { invite, action: "close" }).expect(400);
	await post(host, { ...submit, revision }).expect(400);
	await post(host, submit).expect(200);
	await post(host, submit).expect(400);
	expect((await post(host, {}, "tools/view_cart")).body.items[0].quantity).toBe(
		2,
	);
	expect((await post(guest, {}, "tools/view_cart")).body.items).toEqual([]);
	expect((await post(host, {}, "tools/list_orders")).body.orders).toEqual([]);
});
test("checks both diets and rechecks changed profiles before import, expires links", async () => {
	const host = await signup("nonveg"),
		guest = await signup();
	const { invite, menu } = (await post(host, { action: "create" })).body;
	const meat = menu.find((d: { veg_type: string }) => d.veg_type === "nonveg");
	const add = { invite, action: "set", dish_id: meat.id, quantity: 1 };
	await post(guest, add).expect(400);
	const chef = await signup("nonveg");
	const { revision } = (await post(chef, add).expect(200)).body;
	await request(app)
		.put("/api/profile")
		.set("Authorization", `Bearer ${chef}`)
		.send({ city: "Bengaluru", diet: "veg" })
		.expect(200);
	await post(host, { action: "import", invite, revision }).expect(400);
	await transaction((q) =>
		q(
			"update group_orders set expires_at=now()-interval '1 minute' where invite=$1",
			[invite],
		),
	);
	await post(chef, add).expect(400);
	expect(
		(await post(host, { action: "create" }).expect(200)).body.invite,
	).not.toBe(invite);
});
test("host allergen filters block guest picks and existing host items must also suit participants", async () => {
	const host = await signup("nonveg"),
		guest = await signup("nonveg");
	const { invite, menu } = (await post(host, { action: "create" })).body;
	const dairy = menu.find((d: { allergens: string[] }) =>
		d.allergens.includes("dairy"),
	);
	const preference = async (token: string, allergens: string[]) =>
		request(app)
			.put("/api/profile")
			.set("Authorization", `Bearer ${token}`)
			.send({ city: "Bengaluru", diet: "nonveg", allergens })
			.expect(200);
	await preference(host, ["dairy"]);
	await post(guest, {
		action: "set",
		invite,
		dish_id: dairy.id,
		quantity: 1,
	}).expect(400);
	await preference(host, []);
	await preference(guest, ["dairy"]);
	await post(
		host,
		{ dish_id: dairy.id, quantity: 1 },
		"tools/add_to_cart",
	).expect(200);
	const dish = (await post(guest, { action: "view", invite })).body.menu[0];
	const { revision } = (
		await post(guest, { action: "set", invite, dish_id: dish.id, quantity: 1 })
	).body;
	await post(host, { action: "import", invite, revision }).expect(400);
	expect((await post(host, {}, "tools/view_cart")).body.items).toHaveLength(1);
	await post(host, {}, "tools/clear_cart").expect(200);
	await post(host, { action: "import", invite, revision }).expect(200);
});
