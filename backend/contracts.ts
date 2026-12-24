// Shared by commerce, the agent and the protocol tests. Zod checks MCP data at runtime.
export type Restaurant = Omit<
	typeof import("../data/restaurants.json")[number],
	"description"
>;
export type Dish = typeof import("../data/dishes.json")[number] & {
	restaurant_name: string;
	eta_minutes: number;
};
export type Line = Dish & { dish_id: string; quantity: number };
export type Cart = { items: Line[]; total: number; eta_minutes: number };
export type Order = Cart & {
	order_id: string;
	status: string;
	created_at: string;
};
export type Preview = Cart & {
	confirmation_id: string;
	expires_at: string;
	needs_extra_confirmation: boolean;
};
export type SearchResults = {
	restaurants: Restaurant[];
	dishes: Dish[];
	price_floor?: { name: string; price: number };
};
type Outputs = {
	search_restaurants: SearchResults;
	get_menu: { restaurant: Restaurant; dishes: Dish[] };
	preview_order: Preview;
	place_order: {
		total: number;
		requires_reconfirmation?: boolean;
		confirmation_id?: string;
		order_id?: string;
		eta_minutes?: number;
	};
	list_orders: { orders: Order[] };
	track_order: Order;
	cancel_order: Order;
} & Record<
	"view_cart" | "clear_cart" | "swap_cart_item" | "add_to_cart" | "update_cart",
	Cart
>;
export type ToolResult<K extends string> = K extends keyof Outputs
	? Outputs[K]
	: Record<string, unknown>;
export type ToolArgs = Record<string, unknown> & {
	max_price?: number;
	max_eta?: number;
	min_rating?: number;
	min_spice?: number;
	max_spice?: number;
	cuisine?: string;
	alternatives_for?: string;
	dish_ids?: string[];
	limit?: number;
	offset?: number;
	order_id?: string;
};
