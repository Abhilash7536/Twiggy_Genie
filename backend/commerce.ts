import type {
	Dish,
	Restaurant,
	Order,
	ToolArgs,
	ToolResult,
} from "./contracts.ts";
import { z } from "zod";
import { createHash, randomUUID, randomBytes } from "node:crypto";
import { transaction, type Query } from "./db.js";
export { init, close } from "./db.js";
export const centers = {
	Bengaluru: [12.9716, 77.5946],
	Mumbai: [19.076, 72.8777],
	Delhi: [28.6139, 77.209],
	Hyderabad: [17.385, 78.4867],
	Chennai: [13.0827, 80.2707],
	Pune: [18.5204, 73.8567],
};
const aliases: Record<string, string> = {
	peanuts: "peanut",
	groundnut: "peanut",
	milk: "dairy",
	tree_nuts: "tree_nut",
	treenut: "tree_nut",
	eggs: "egg",
	soya: "soy",
	wheat: "gluten",
	prawn: "shellfish",
	shrimp: "shellfish",
};
const allergies = z
	.array(
		z
			.string()
			.transform((s) => s.trim().toLowerCase().replace(/[ -]+/g, "_"))
			.transform((s) => aliases[s] ?? s)
			.pipe(
				z.enum([
					"peanut",
					"dairy",
					"tree_nut",
					"soy",
					"egg",
					"gluten",
					"shellfish",
				]),
			),
	)
	.max(30)
	.default([]);
const diet = z.enum(["veg", "nonveg", "jain", "eggetarian"]);
export const profileSchema = z
	.object({
		name: z.string().trim().max(100).default(""),
		address: z.string().trim().max(350).default(""),
		city: z.enum([
			"Bengaluru",
			"Mumbai",
			"Delhi",
			"Hyderabad",
			"Chennai",
			"Pune",
		]),
		lat: z.number().min(-90).max(90).optional(),
		lng: z.number().min(-180).max(180).optional(),
		diet,
		allergens: allergies,
		budget: z.number().int().positive().max(10000000).default(500),
	})
	.refine(
		(x) => (x.lat === undefined) === (x.lng === undefined),
		"Provide both coordinates",
	)
	.transform((x) => ({
		...x,
		lat: x.lat ?? centers[x.city][0],
		lng: x.lng ?? centers[x.city][1],
	}));
export type Profile = z.infer<typeof profileSchema>;
const profileCols =
	"full_name as name,address,city,lat,lng,diet,allergens,budget";
export async function profile(
	q: Query,
	u: string,
	lock = false,
): Promise<Profile | null> {
	const [p] = await q(
		"select " +
			profileCols +
			" from profiles where user_id=$1" +
			(lock ? " for update" : ""),
		[u],
	);
	return p ? profileSchema.parse(p) : null;
}
export const getProfile = (u: string) => transaction((q) => profile(q, u), u);
async function revise(q: Query, u: string) {
	await q(
		"update carts set version=version+1,updated_at=now() where user_id=$1",
		[u],
	);
	await q("update conversations set pending=null where user_id=$1", [u]);
}
async function save(q: Query, u: string, input: unknown) {
	const p = profileSchema.parse(input);
	await q(
		`insert into profiles (user_id,full_name,address,city,lat,lng,diet,allergens,budget) values($1,$2,$3,$4,$5,$6,$7,$8,$9)
 on conflict(user_id) do update set full_name=$2,address=$3,city=$4,lat=$5,lng=$6,diet=$7,allergens=$8,budget=$9,updated_at=now()`,
		[u, p.name, p.address, p.city, p.lat, p.lng, p.diet, p.allergens, p.budget],
	);
	await q("insert into carts(user_id) values($1) on conflict do nothing", [u]);
	await q(
		"insert into conversations(user_id) values($1) on conflict do nothing",
		[u],
	);
	await revise(q, u);
	return p;
}
export const saveProfile = (u: string, input: unknown) =>
	transaction((q) => save(q, u, input), u);

// Location changes use the same profile lock and preview invalidation as checkout.
export function chatCity(text: string) {
	const input = text.trim().replace(/’/g, "'");
	const command =
		/^(?:please\s+)?(?:set|switch|change|update|move)(?:\s+my)?(?:\s+(?:delivery )?(?:location|city))?\s+(?:to|as|in)\s+([a-z]+)\b/i.exec(
			input,
		);
	const statement =
		/^(?:i(?:'m| am| live)(?: (?:currently|now|staying|(?:a )?(?:vegetarian|vegan|jain|veg)))?|(?:find|show|search|suggest|recommend|deliver)\b[^.!?]{0,100}?)\s+(?:in|to)\s+([a-z]+)\b/i.exec(
			input,
		);
	const target = command ?? statement;
	if (
		!target ||
		/\b(?:or|instead of)\b/i.test(
			input.slice(target[0].length).split(/[.,!]/)[0],
		)
	)
		return;
	const city = Object.keys(centers).find(
		(c) =>
			c.toLowerCase() ===
			target[1].toLowerCase().replace(/^bangalore$/, "bengaluru"),
	);
	if (!city && !command?.[0].match(/\b(location|city)\b/i)) return;
	return {
		city,
		only: !!command && /^[.! ]*$/.test(input.slice(target[0].length)),
	};
}
export const changeChatCity = (u: string, city: string) =>
	transaction(async (q) => {
		const current = await profile(q, u, true);
		if (!current) throw Error("Complete your profile first.");
		if (current.city === city) return current;
		if (
			(await q("select 1 from cart_items where user_id=$1 limit 1", [u])).length
		)
			return null;
		return save(q, u, {
			...current,
			city,
			lat: undefined,
			lng: undefined,
		});
	}, u);
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const createEval = (input: unknown) =>
	transaction(async (q) => {
		const token = `tg_${randomBytes(32).toString("hex")}`,
			u = randomUUID();
		await q(
			"delete from profiles where user_id in(select user_id from evaluation_sessions where expires_at<now())",
		);
		await save(q, u, input);
		await q(
			"insert into evaluation_sessions values($1,$2,now()+interval '4 hours')",
			[u, hash(token)],
		);
		return token;
	});
export const resolveEval = (token: string): Promise<string | undefined> =>
	transaction(
		async (q) =>
			(
				await q<{ user_id: string }>(
					"select user_id from evaluation_sessions where token_hash=$1 and expires_at>now()",
					[hash(token)],
				)
			)[0]?.user_id,
	);
export const pending = (u: string) =>
	transaction(
		async (q) =>
			(
				await q<{ pending: Record<string, unknown> | null }>(
					"select pending from conversations where user_id=$1",
					[u],
				)
			)[0]?.pending ?? null,
		u,
	);
export const setPending = (u: string, o: unknown) =>
	transaction(async (q) => {
		await q("update conversations set pending=$2 where user_id=$1", [
			u,
			JSON.stringify(o),
		]);
	}, u);
export const history = (u: string) =>
	transaction(
		async (q) =>
			(
				await q(
					"select role, body as text from messages where user_id=$1 order by id desc limit 50",
					[u],
				)
			).reverse() as { role: "user" | "assistant"; text: string }[],
		u,
	);
export const append = (u: string, role: string, text: string) =>
	transaction(async (q) => {
		await q("insert into messages(user_id,role,body) values($1,$2,$3)", [
			u,
			role,
			text,
		]);
	}, u);
export const resetHistory = (u: string) =>
	transaction(async (q) => {
		await q("delete from messages where user_id=$1", [u]);
		await revise(q, u);
	}, u);

type Point = { lat: number; lng: number };
export function eta(
	a: Point,
	b: Point,
	prep: number,
	speed = Number(process.env.TRAVEL_KMH) || 25,
) {
	const rad = Math.PI / 180;
	const h =
		Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
		Math.cos(a.lat * rad) *
			Math.cos(b.lat * rad) *
			Math.sin(((a.lng - b.lng) * rad) / 2) ** 2;
	return (
		prep +
		Math.ceil(
			(2 * 6371 * Math.asin(Math.sqrt(Math.min(1, h))) * 60) /
				(speed > 0 ? speed : 25),
		)
	);
}
type MenuRow = typeof import("../data/dishes.json")[number] & { r: Restaurant };
export function safe(
	p: { diet: Profile["diet"]; allergens: string[] },
	d: Pick<Dish, "name" | "veg_type" | "allergens" | "jain_friendly">,
) {
	if (
		!Array.isArray(d.allergens) ||
		!["veg", "egg", "nonveg"].includes(d.veg_type)
	)
		return false;
	if (p.diet === "jain" && !d.jain_friendly) return false;
	if (
		d.veg_type !== "veg" &&
		p.diet !== "nonveg" &&
		!(p.diet === "eggetarian" && d.veg_type === "egg")
	)
		return false;
	const implicit: Record<string, RegExp> = {
		egg: /\begg\b/i,
		shellfish: /prawn|crab|shrimp/i,
		peanut: /peanut/i,
		dairy: /paneer|butter|rasmalai/i,
	};
	return !p.allergens.some(
		(a) => d.allergens.includes(a) || implicit[a]?.test(d.name),
	);
}
const selection =
	"select d.*,to_jsonb(r)-'description' as r from dishes d join restaurants r on r.id=d.restaurant_id ";
function enrich({ r, ...d }: MenuRow, p: Profile): Dish {
	return {
		...d,
		restaurant_name: r.name,
		eta_minutes: eta(p, r, d.prep_minutes),
	};
}
async function search(q: Query, p: Profile, a: ToolArgs, menu: boolean) {
	const [r] = menu
		? await q<{ data: Restaurant }>(
				"select to_jsonb(r)-'description' as data from restaurants r where id=$1 and city=$2",
				[a.restaurant_id, p.city],
			)
		: [];
	if (menu && !r) throw Error("Unknown restaurant in this city");
	const rows = await q<MenuRow>(
		selection +
			"where r.city=$1 and r.is_open " +
			(menu ? "and r.id=$2 " : "") +
			"order by d.rating desc,d.id",
		menu ? [p.city, a.restaurant_id] : [p.city],
	);
	const words = String(a.query || "")
		.trim()
		.toLowerCase()
		.split(/\s+/);
	const filters = {
		diet: diet.parse(a.diet ?? p.diet),
		allergens: allergies.parse(a.allergens),
	};
	let matches = rows.filter((x) => {
		const fields: string[] = [x.name, x.r.name, x.r.cuisine, x.id, x.r.id];
		return (
			safe(p, x) &&
			safe(filters, x) &&
			(!a.dish_ids || a.dish_ids.includes(x.id)) &&
			fields.some((field) =>
				words.every((w) => field.toLowerCase().includes(w)),
			) &&
			(!a.cuisine ||
				x.r.cuisine.toLowerCase().includes(a.cuisine.toLowerCase())) &&
			(a.alternatives_for || x.price <= (a.max_price ?? Infinity)) &&
			x.r.rating >= (a.min_rating ?? 0) &&
			x.spice_level >= (a.min_spice ?? 0) &&
			x.spice_level <= (a.max_spice ?? 5) &&
			eta(p, x.r, x.prep_minutes) <= (a.max_eta ?? Infinity)
		);
	});
	if (menu)
		return { restaurant: r.data, dishes: matches.map((x) => enrich(x, p)) };
	if (a.alternatives_for) {
		// Use the full filtered city catalogue before pagination. Price examples never enter dishes.
		const terms = new Set<string>(
			a.alternatives_for.toLowerCase().split(/\s+/),
		);
		const baseName = (d: MenuRow) => d.name.split(" (")[0].toLowerCase();
		const score = (d: MenuRow) =>
			baseName(d)
				.split(/\s+/)
				.filter((word: string) => terms.has(word)).length;
		const affordable = matches.filter(
			(d) => d.price <= (a.max_price ?? Infinity),
		);
		if (!affordable.length && matches.length) {
			const { name, price } = matches.reduce((best, d) =>
				d.price < best.price ? d : best,
			);
			return { restaurants: [], dishes: [], price_floor: { name, price } };
		}
		const distinct = new Set<string>();
		matches = affordable
			.sort(
				(x, y) =>
					score(y) - score(x) ||
					y.rating - x.rating ||
					x.price - y.price ||
					x.id.localeCompare(y.id),
			)
			.filter((d) => {
				const name = baseName(d);
				if (distinct.has(name)) return false;
				distinct.add(name);
				return true;
			});
	}
	const page = matches.slice(a.offset ?? 0, (a.offset ?? 0) + (a.limit ?? 20));
	return {
		restaurants: [...new Map(page.map((x) => [x.r.id, x.r])).values()],
		dishes: page.map((x) => enrich(x, p)),
	};
}
async function cart(q: Query, u: string, p: Profile) {
	const rows = await q<MenuRow>(
		selection +
			"join cart_items i on i.dish_id=d.id where i.user_id=$1 order by d.id for share of d,r",
		[u],
	);
	const quantities = await q<{ dish_id: string; quantity: number }>(
		"select dish_id,quantity from cart_items where user_id=$1",
		[u],
	);
	const items = rows.map((x) => {
		if (!safe(p, x) || x.r.city !== p.city || !x.r.is_open)
			throw Error(
				"Cart contains unavailable or restricted items. Clear it to continue.",
			);
		const line = quantities.find((y) => y.dish_id === x.id);
		if (!line) throw Error("Cart changed. Please review it again.");
		return {
			...enrich(x, p),
			dish_id: x.id,
			quantity: line.quantity,
		};
	});
	return {
		items,
		total: items.reduce((s, x) => s + x.price * x.quantity, 0),
		eta_minutes: Math.max(0, ...items.map((x) => x.eta_minutes)),
	};
}
export async function edit(
	q: Query,
	u: string,
	p: Profile,
	name: string,
	a: ToolArgs,
) {
	if (name === "clear_cart")
		await q("delete from cart_items where user_id=$1", [u]);
	else {
		const add = name === "add_to_cart";
		const quantity = z
			.number()
			.int()
			.min(add ? 1 : 0)
			.max(100)
			.parse(add && a.quantity === undefined ? 1 : a.quantity);
		const [d] = await q<MenuRow>(`${selection}where d.id=$1 for share of d,r`, [
			a.dish_id,
		]);
		if (!d?.r.is_open || d.r.city !== p.city)
			throw Error("Dish unavailable or restaurant closed");
		if (!safe(p, d)) throw Error("Diet or allergen conflict");
		const [old] = await q<{ quantity: number }>(
			"select quantity from cart_items where user_id=$1 and dish_id=$2",
			[u, a.dish_id],
		);
		if (!add && !old) throw Error("Item is not in this cart");
		const n = quantity + (add && old ? old.quantity : 0);
		if (n > 100) throw Error("Maximum quantity is 100");
		if (n === 0)
			await q("delete from cart_items where user_id=$1 and dish_id=$2", [
				u,
				a.dish_id,
			]);
		else
			await q(
				"insert into cart_items values($1,$2,$3) on conflict(user_id,dish_id) do update set quantity=$3",
				[u, a.dish_id, n],
			);
	}
	await revise(q, u);
	return cart(q, u, p);
}
const projection = `select o.id as order_id,o.total,o.created_at::text as created_at,o.eta_minutes,
 (select status from order_status_history where order_id=o.id and at_time<=clock_timestamp() order by at_time desc limit 1) as status,
 (select jsonb_agg((to_jsonb(d)||to_jsonb(i)||jsonb_build_object('restaurant_name',r.name,'eta_minutes',o.eta_minutes))-'order_id' order by d.id)
 from order_items i join dishes d on i.dish_id=d.id join restaurants r on d.restaurant_id=r.id where i.order_id=o.id) as items
 from orders o where user_id=$1`;
async function order(q: Query, u: string, id?: string): Promise<Order> {
	const [o] = await q<Order>(
		projection +
			(id ? " and o.id=$2" : "") +
			" order by o.created_at desc limit 1",
		id ? [u, id] : [u],
	);
	if (!o) throw Error("Order not found");
	return o;
}
async function checkout(
	q: Query,
	u: string,
	p: Profile,
	preview: boolean,
	a: ToolArgs,
) {
	const c = await cart(q, u, p);
	if (!c.items.length) throw Error("Empty cart");
	const [{ version }] = await q("select version from carts where user_id=$1", [
		u,
	]);
	const snapshot = JSON.stringify({ c, p });
	const extra = c.total > 2000 || c.total > p.budget;
	if (preview) {
		const [row] = await q(
			`insert into order_confirmations(user_id,version,snapshot,expires_at)
    values($1,$2,$3,clock_timestamp()+interval '5 minutes') on conflict(user_id) do update set
    id=excluded.id,version=$2,snapshot=$3,expires_at=excluded.expires_at,challenged=false,consumed=false
    returning id as confirmation_id,expires_at::text as expires_at`,
			[u, version, snapshot],
		);
		return { ...c, ...row, needs_extra_confirmation: extra };
	}
	const id = z.string().uuid().parse(a.confirmation_id);
	const [v] = await q(
		`select challenged from order_confirmations where user_id=$1 and id=$2 and version=$3
   and snapshot=$4::jsonb and not consumed and expires_at>clock_timestamp() for update`,
		[u, id, version, snapshot],
	);
	if (!v) throw Error("Invalid or expired confirmation. Preview again.");
	if (extra && !v.challenged) {
		const [next] = await q(
			"update order_confirmations set id=gen_random_uuid(),challenged=true where user_id=$1 returning id as confirmation_id",
			[u],
		);
		return { ...next, total: c.total, requires_reconfirmation: true };
	}
	if (extra && a.confirm_extra !== true)
		throw Error("Additional approval required");
	await q("update order_confirmations set consumed=true where user_id=$1", [u]);
	const [placed] = await q<{ id: string }>(
		"insert into orders(user_id,total,delivery,eta_minutes) values($1,$2,$3,$4) returning id",
		[
			u,
			c.total,
			JSON.stringify({
				address: p.address,
				city: p.city,
				lat: p.lat,
				lng: p.lng,
			}),
			c.eta_minutes,
		],
	);
	await q(
		"insert into order_items select $1,i.dish_id,d.name,d.price,i.quantity from cart_items i join dishes d on i.dish_id=d.id where i.user_id=$2",
		[placed.id, u],
	);
	await q(
		`insert into order_status_history select id,s,created_at+(n-1)*interval '15 seconds'
 from orders cross join unnest(array['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED']) with ordinality as stages(s,n)
 where id=$1`,
		[placed.id],
	);
	await edit(q, u, p, "clear_cart", {});
	return order(q, u, placed.id);
}
// Serialize a user's writes on the profile row, including edits and checkout.
export function execute<K extends string>(
	u: string,
	name: K,
	a?: ToolArgs,
): Promise<ToolResult<K>>;
export function execute(
	u: string,
	name: string,
	a: ToolArgs = {},
): Promise<Record<string, unknown>> {
	return transaction(async (q) => {
		const p = await profile(q, u, true);
		if (!p) throw Error("Complete your profile first");
		switch (name) {
			case "search_restaurants":
			case "get_menu":
				return search(q, p, a, name === "get_menu");
			case "swap_cart_item": {
				const before = await cart(q, u, p);
				const item = before.items.find((x) => x.dish_id === a.dish_id);
				if (!item || a.replacement_id === a.dish_id)
					throw Error("Select a different dish for this cart item");
				const [replacement] = await q(
					"select restaurant_id from dishes where id=$1 for share",
					[a.replacement_id],
				);
				if (replacement?.restaurant_id !== item.restaurant_id)
					throw Error("Choose a replacement from the same restaurant");
				await edit(q, u, p, "update_cart", { dish_id: a.dish_id, quantity: 0 });
				return edit(q, u, p, "add_to_cart", {
					dish_id: a.replacement_id,
					quantity: item.quantity,
				});
			}
			case "view_cart":
				return cart(q, u, p);
			case "add_to_cart":
			case "update_cart":
			case "clear_cart":
				return edit(q, u, p, name, a);
			case "preview_order":
			case "place_order":
				return checkout(q, u, p, name === "preview_order", a);
			case "list_orders":
				return {
					orders: await q(`${projection} order by o.created_at desc`, [u]),
				};
			case "track_order":
				return order(q, u, a.order_id);
			case "cancel_order": {
				const id = z.string().uuid().parse(a.order_id);
				const current = await order(q, u, id);
				if (!["PLACED", "ACCEPTED", "PREPARING"].includes(current.status))
					throw Error("Order cannot be cancelled");
				const [cancelled] = await q(
					"update orders set cancelled_at=clock_timestamp() where user_id=$1 and id=$2 and cancelled_at is null and created_at+interval '45 seconds'>clock_timestamp() returning id",
					[u, id],
				);
				if (!cancelled) throw Error("Order can no longer be cancelled");
				await q(
					"delete from order_status_history where order_id=$1 and at_time>(select cancelled_at from orders where id=$1)",
					[id],
				);
				await q(
					"insert into order_status_history select id,'CANCELLED',cancelled_at from orders where id=$1",
					[id],
				);
				return order(q, u, id);
			}
			default:
				throw Error("Unknown tool");
		}
	}, u);
}
