import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { execute } from "./commerce.ts";

const number = z.number(),
	str = z.string(),
	id = str.min(1).max(128);
const dish_id = id,
	quantity = number.int().min(1).max(100);
const restaurant = z
	.object({
		id,
		name: str,
		city: str,
		cuisine: str,
		rating: number,
		is_open: z.boolean(),
	})
	.passthrough();
const dish = z
	.object({
		id,
		restaurant_id: id,
		name: str,
		price: number,
		veg_type: str,
		allergens: z.array(str),
		spice_level: number,
		eta_minutes: number,
	})
	.passthrough();
const line = z
	.object({ dish_id, name: str, quantity, price: number })
	.passthrough();
const cart = { items: z.array(line), total: number, eta_minutes: number };
const order = { ...cart, order_id: id, status: str, created_at: str };
const extra = {
	confirmation_id: id,
	needs_extra_confirmation: z.boolean(),
	expires_at: str,
};
const optional = <T extends z.ZodRawShape>(s: T) => z.object(s).partial().shape;
function tool(
	description: string,
	input: z.ZodRawShape,
	output: z.ZodRawShape,
) {
	return {
		description,
		inputSchema: z.object(input).strict(),
		outputSchema: z.object(output).passthrough(),
	};
}
export const registry: Record<string, ReturnType<typeof tool>> = {
	search_restaurants: tool(
		"Find open restaurants and matching dishes in the current city. Prices in rupees, ETA in minutes, spice 0-5. Use individual keywords.",
		optional({
			query: str.max(120),
			alternatives_for: str
				.trim()
				.min(1)
				.max(120)
				.describe(
					"After an unsuccessful search only. Rank distinct alternatives by shared dish words and rating.",
				),
			dish_ids: z.array(id).max(100),
			cuisine: str.max(80),
			max_price: number.positive(),
			min_rating: number.min(0).max(5),
			max_eta: number.positive(),
			min_spice: number.min(0).max(5),
			max_spice: number.min(0).max(5),
			diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
			allergens: z.array(str.max(64)).max(20),
			limit: number.int().min(1).max(100),
			offset: number.int().min(0),
		}),
		{
			restaurants: z.array(restaurant),
			dishes: z.array(dish),
			price_floor: z.object({ name: str, price: number }).optional(),
		},
	),
	get_menu: tool(
		"Read a restaurant menu by original ID, for example R001.",
		{ restaurant_id: id },
		{ restaurant, dishes: z.array(dish) },
	),
	add_to_cart: tool(
		"Add a dish by original ID. Quantity defaults to one.",
		{ dish_id, quantity: quantity.optional() },
		cart,
	),
	swap_cart_item: tool(
		"Replace a cart item with another dish from the same restaurant, keeping quantity.",
		{ dish_id, replacement_id: id },
		cart,
	),
	update_cart: tool(
		"Set absolute quantity. Zero removes the item.",
		{ dish_id, quantity: number.int().min(0).max(100) },
		cart,
	),
	clear_cart: tool("Remove every item and invalidate checkout.", {}, cart),
	view_cart: tool("Show current items and total.", {}, cart),
	preview_order: tool(
		"Create an expiring checkout preview. Show the total and wait for explicit approval.",
		{},
		{ ...cart, ...extra },
	),
	place_order: tool(
		"Only after user approval, submit the preview ID. If requires_reconfirmation is returned, ask again and use the new ID with confirm_extra true only after a second yes.",
		{ confirmation_id: id, confirm_extra: z.boolean().optional() },
		{
			...optional(order),
			total: number,
			requires_reconfirmation: z.boolean().optional(),
			confirmation_id: id.optional(),
		},
	),
	track_order: tool(
		"Track an order, defaulting to the most recent.",
		{ order_id: id.optional() },
		order,
	),
	list_orders: tool(
		"Read past orders, including items and prices.",
		{},
		{ orders: z.array(z.object(order).passthrough()) },
	),
	cancel_order: tool(
		"Cancel an eligible order by ID after a cancellation request.",
		{ order_id: id },
		order,
	),
};
export async function invoke(uid: string, name: string, input: unknown) {
	if (!Object.hasOwn(registry, name)) throw Error("Unknown tool");
	const spec = registry[name];
	const args = spec.inputSchema.parse(input);
	const result = await execute(uid, name, args);
	const checked = spec.outputSchema.safeParse(result);
	if (!checked.success) {
		console.error(
			name,
			checked.error.issues.map((i) => [i.path, i.message]),
		);
		throw Error("Unexpected commerce response");
	}
	return result as Record<string, unknown>;
}
export function safeError(error: unknown) {
	if (error instanceof z.ZodError)
		return error.issues
			.map((i) => `${i.path.join(".")} ${i.message}`)
			.join(", ");
	if (
		error instanceof Error &&
		!("code" in error) &&
		!/postgres|select .* from|password|https?:|token=|api.key|stack trace/i.test(
			error.message,
		)
	)
		return error.message.slice(0, 240);
	return "Request failed. Please check your details and retry.";
}
export function makeMcp(uid: string) {
	const server = new McpServer({ name: "twiggy-genie", version: "1.0.0" });
	for (const [name, spec] of Object.entries(registry)) {
		server.registerTool(
			name,
			{
				description: spec.description,
				inputSchema: spec.inputSchema.shape,
				outputSchema: spec.outputSchema.shape,
			},
			async (args) => {
				try {
					const result = await invoke(uid, name, args);
					return {
						content: [{ type: "text" as const, text: JSON.stringify(result) }],
						structuredContent: result,
					};
				} catch (e) {
					return {
						isError: true,
						content: [{ type: "text" as const, text: safeError(e) }],
					};
				}
			},
		);
	}
	return server;
}
