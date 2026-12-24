/// <reference types="vite/client" />
import { createClient } from "@supabase/supabase-js";
const { VITE_API_URL, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY } =
	import.meta.env;
// Read the flow before Supabase validates the link and clears the URL fragment.
// Recovery credentials belong only to this page, never to a saved shopping session.
export const recoveryLink =
	new URLSearchParams(location.hash.slice(1)).get("type") === "recovery";
export const auth =
	VITE_SUPABASE_URL && VITE_SUPABASE_PUBLISHABLE_KEY
		? createClient(VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, {
				auth: recoveryLink
					? { persistSession: false, autoRefreshToken: false }
					: {},
			}).auth
		: null;
export const diets = {
	veg: "Vegetarian",
	jain: "Jain",
	eggetarian: "Eggetarian",
	nonveg: "Non-vegetarian",
};
export type Profile = {
	name?: string;
	address?: string;
	city: string;
	diet: keyof typeof diets;
	budget: number;
	allergens: string[];
	lat?: number;
	lng?: number;
};
export const sample: Profile = {
	city: "Bengaluru",
	diet: "veg",
	allergens: [],
	budget: 500,
};
export type Dish = {
	suggested_quantity?: number;
	id: string;
	name: string;
	restaurant_name: string;
	restaurant_id: string;
	veg_type: string;
	jain_friendly: boolean;
	rating: number;
	price: number;
	allergens: string[];
	spice_level: number;
	eta_minutes: number;
};
export type Restaurant = {
	id: string;
	name: string;
	cuisine: string;
	rating: number;
	is_open: boolean;
};
export type Results = { restaurants?: Restaurant[]; dishes?: Dish[] };
export type Cart = {
	items: (Dish & { dish_id: string; quantity: number })[];
	total: number;
	eta_minutes: number;
};
export type Order = Cart & {
	order_id: string;
	status: string;
	created_at: string;
};
export type Preview = Cart & {
	confirmation_id: string;
	needs_extra_confirmation: boolean;
	expires_at: string;
	second?: boolean;
};
export type Turn = {
	role: "user" | "assistant";
	text: string;
	tools?: string[];
	dishes?: Dish[];
};
export type ChatEvent =
	| { type: "suggestions"; dishes: Dish[] }
	| { type: "profile"; city: string; lat: number; lng: number }
	| { type: "tool"; name: string; result: Results & { error?: string } }
	| { type: "text"; text: string }
	| { type: "error"; error: string }
	| { type: "done" };
export const message = (e: unknown) =>
	e instanceof Error ? e.message : "Request failed. Please try again.";
export function api(token: string) {
	async function request(
		path: string,
		body?: unknown,
		method = body === undefined ? "GET" : "POST",
		signal?: AbortSignal,
	) {
		const res = await fetch(
			(VITE_API_URL || "").replace(/\/$/, "") + "/api/" + path,
			{
				method,
				signal: signal || AbortSignal.timeout(60000),
				headers: {
					...(token ? { Authorization: "Bearer " + token } : {}),
					...(body !== undefined ? { "Content-Type": "application/json" } : {}),
				},
				body: JSON.stringify(body),
			},
		);
		if (!res.ok) {
			if (res.status === 401 && token.startsWith("tg_"))
				sessionStorage.removeItem("demo");
			const json = await res.json().catch(() => ({}));
			throw new Error(
				json.error || "Request failed (" + res.status + "). Please retry.",
			);
		}
		return res;
	}
	async function stream<T>(
		path: string,
		body: unknown,
		receive: (event: T) => void,
		signal: AbortSignal,
	) {
		const response = await request(path, body, undefined, signal);
		if (!response.body) throw new Error("No stream received");
		const reader = response.body
			.pipeThrough(new TextDecoderStream())
			.getReader();
		let buffer = "";
		try {
			for (;;) {
				const { done, value } = await reader.read();
				if (done) break;
				buffer += value;
				const frames = buffer.split(/\r?\n\r?\n/);
				buffer = frames.pop() || "";
				for (const frame of frames) {
					const data = frame
						.split(/\r?\n/)
						.filter((line) => line.startsWith("data:"))
						.map((line) => line.slice(5).trim())
						.join("\n");
					if (data) receive(JSON.parse(data));
				}
			}
		} finally {
			await reader.cancel();
		}
	}
	return {
		async json<T>(path: string, body?: unknown, method?: string): Promise<T> {
			const res = await request(path, body, method);
			return res.status === 204 ? (undefined as T) : res.json();
		},
		async tool<T>(name: string, args: object = {}): Promise<T> {
			return (await request("tools/" + name, args)).json();
		},
		stream,
	};
}
export type Api = ReturnType<typeof api>;
