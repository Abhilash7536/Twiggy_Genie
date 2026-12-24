import type { Dish } from "./contracts.ts";
import { z } from "zod";
import { transaction } from "./db.ts";
import { edit, profile, safe, type Profile } from "./commerce.ts";

const invite = z.string().uuid();
const actionSchema = z.discriminatedUnion("action", [
	z.object({ action: z.literal("create") }).strict(),
	z.object({ action: z.literal("view"), invite }).strict(),
	z.object({ action: z.literal("close"), invite }).strict(),
	z
		.object({
			action: z.literal("set"),
			invite,
			dish_id: z.string().min(1).max(40),
			quantity: z.number().int().min(0).max(10),
		})
		.strict(),
	z
		.object({
			action: z.literal("import"),
			invite,
			revision: z.string().uuid(),
		})
		.strict(),
]);

type Room = {
	host_id: string;
	invite: string;
	expires_at: Date;
	revision: string;
};
type Choice = Pick<Dish, "id" | "name" | "price" | "restaurant_name">;
export function groupOrder(uid: string, body: unknown) {
	const a = actionSchema.parse(body);
	return transaction(async (q) => {
		if (a.action === "create")
			await q(
				"delete from group_orders where host_id=$1 and expires_at<=now()",
				[uid],
			);
		// Serialize the review, contribution updates and one-time import on the invite.
		const [room] =
			a.action === "create"
				? await q<Room>(
						`insert into group_orders(host_id) select user_id from profiles where user_id=$1
 on conflict(host_id) do update set host_id=excluded.host_id
 returning *`,
						[uid],
					)
				: await q<Room>(
						"select * from group_orders where invite=$1 for update",
						[a.invite],
					);
		if (!room || new Date(room.expires_at).getTime() <= Date.now())
			throw Error("Invite closed or expired. Ask for a new link.");
		const { invite, host_id, expires_at, revision } = room;
		const host = uid === host_id;
		if (a.action === "close" || a.action === "import") {
			if (!host) throw Error("Only the host can do that.");
			if (a.action === "close") {
				await q("delete from group_orders where invite=$1", [invite]);
				return { closed: true };
			}
			if (a.revision !== revision)
				throw Error("Picks changed. Refresh to review them again.");
		}
		// Lock profiles in a stable order. Never return identities or preferences.
		const members = await q<
			Pick<Profile, "diet" | "allergens"> & { user_id: string }
		>(
			`select user_id,diet,allergens from profiles where user_id in ($1,$2)
 or user_id in (select user_id from group_picks where invite=$3)
 order by user_id for update`,
			[uid, host_id, invite],
		);
		if (!members.some((m) => m.user_id === uid))
			throw Error("Complete your profile first.");
		const owner = await profile(q, host_id);
		if (!owner) throw Error("Invite unavailable.");
		const catalogue = await q<
			Choice & Pick<Dish, "veg_type" | "jain_friendly" | "allergens">
		>(
			`select d.id,d.name,d.price,d.veg_type,d.jain_friendly,d.allergens,r.name restaurant_name
 from dishes d join restaurants r on r.id=d.restaurant_id
 where r.city=$1 and r.is_open order by d.rating desc,d.id` +
				(a.action === "import" ? " for share of d,r" : ""),
			[owner.city],
		);
		const menu = catalogue.filter((d) => members.every((m) => safe(m, d)));
		const allowed = new Set(menu.map((d) => d.id));
		if (a.action === "set") {
			const keys = [invite, uid, a.dish_id];
			if (a.quantity === 0)
				await q(
					"delete from group_picks where invite=$1 and user_id=$2 and dish_id=$3",
					keys,
				);
			else {
				if (!allowed.has(a.dish_id))
					throw Error("Dish unavailable for this group.");
				await q(
					`insert into group_picks values($1,$2,$3,$4) on conflict(invite,user_id,dish_id)
 do update set quantity=excluded.quantity`,
					[...keys, a.quantity],
				);
			}
		}
		const picks = await q<Choice & { quantity: number; mine: number }>(
			`select d.id,d.name,d.price,r.name restaurant_name,
 sum(p.quantity)::int quantity,coalesce(sum(p.quantity) filter(where p.user_id=$2),0)::int mine
 from group_picks p join dishes d on d.id=p.dish_id join restaurants r on r.id=d.restaurant_id
 where p.invite=$1 group by d.id,r.name order by d.id`,
			[invite, uid],
		);
		const eligible = picks.every((d) => allowed.has(d.id));
		if (a.action === "import") {
			if (!picks.length || !eligible)
				throw Error("Review unavailable picks before adding to cart.");
			const existing = await q<{ dish_id: string }>(
				"select dish_id from cart_items where user_id=$1",
				[uid],
			);
			if (existing.some((row) => !allowed.has(row.dish_id)))
				throw Error(
					"Your current cart contains items unavailable for this group. Review it before importing.",
				);
			for (const item of picks)
				await edit(q, uid, owner, "add_to_cart", {
					dish_id: item.id,
					quantity: item.quantity,
				});
			await q("delete from group_orders where invite=$1", [invite]);
			return { closed: true };
		}
		let version = revision;
		if (a.action === "set") {
			if (a.quantity > 0 && !eligible)
				throw Error(
					"Existing picks conflict with group preferences. Ask the host to review.",
				);
			if (picks.reduce((sum, d) => sum + d.quantity, 0) > 50)
				throw Error("A group can add up to 50 portions.");
			const [updated] = await q<{ revision: string }>(
				"update group_orders set revision=gen_random_uuid() where invite=$1 returning revision",
				[invite],
			);
			version = updated.revision;
		}
		return {
			host,
			invite,
			expires_at,
			revision: version,
			city: owner.city,
			menu,
			picks: picks
				.filter((d) => host || d.mine)
				.map((d) => ({
					...d,
					quantity: host ? d.quantity : d.mine,
					available: allowed.has(d.id),
				})),
		};
	}, uid);
}
