import { Clock, Star, Plus, Heart, ChevronRight, Search } from "lucide-react";
import { WeatherPick } from "./Extras";
import { useState, useEffect } from "react";
import {
	message,
	type Api,
	type Profile,
	type Order,
	type Dish,
	type Results,
	type Restaurant,
} from "./api";
export const money = (value: number) => "₹" + value.toLocaleString("en-IN");
const photos: [RegExp, string][] = [
	[/biryani/i, "1589302168068-964664d93dc0"],
	[/fried rice|lemon rice|jeera/i, "1512058564366-18510be2db19"],
	[/salad|sprouts|healthy/i, "1546069901-ba9599a7e63c"],
	[/idli|dosa|south indian|upma|medu/i, "1589301760014-d929f3979dbc"],
	[/paneer/i, "1567188040759-fb8a883dc6d8"],
	[/chicken/i, "1603894584373-5ac82b2ae398"],
	[/chaat|puri|vada|street|snacks/i, "1601050690597-df0568f70950"],
	[/chinese|hakka|schezwan/i, "1603133872878-684f208fb84b"],
	[/thali|paratha|chole/i, "1546833999-b9f581a1996d"],
	[/brownie|dessert|sweet|fruit|jamun|rasmalai/i, "1551024506-0bccd828d307"],
];
export function Photo({ name }: { name: string }) {
	const id =
		photos.find(([re]) => re.test(name))?.[1] || "1585937421612-70a008356fbe";
	return (
		<div className="photo" title="Illustrative food photograph">
			<span aria-hidden="true">
				{["🍛", "🍚", "🥗", "🥞", "🍲", "🍗", "🥟", "🍜", "🫓", "🍩"][
					photos.findIndex(([re]) => re.test(name))
				] || "🍛"}
			</span>
			<img
				key={id}
				alt=""
				loading="lazy"
				onError={(e) => (e.currentTarget.hidden = true)}
				src={
					"https://images.unsplash.com/photo-" +
					id +
					"?w=500&h=400&fit=crop&q=78"
				}
			/>
		</div>
	);
}
export type AddProps = {
	add: (id: string) => void;
	busy: boolean;
	profile: Profile;
	orders: Order[];
	saved: string[];
	favorite: (dish: string) => void;
};
export function Cards({
	items,
	add,
	busy,
	profile,
	orders,
	saved,
	favorite,
}: { items: Dish[] } & AddProps) {
	return (
		<div className="cards">
			{items.map((d) => (
				<article className="dish" key={d.id}>
					<Photo name={d.name} />
					<button
						type="button"
						className="icon favorite"
						aria-label={"Save " + d.name}
						aria-pressed={saved.includes(d.id)}
						onClick={() => favorite(d.id)}
					>
						<Heart fill={saved.includes(d.id) ? "currentColor" : "none"} />
					</button>
					<div className="details">
						<small>
							<span className={d.veg_type === "veg" ? "veg" : "meat"}>
								{d.jain_friendly && d.veg_type === "veg" ? "Jain" : d.veg_type}
							</span>
							<Star className="star" />
							{d.rating} <Clock />
							{d.eta_minutes} min
						</small>
						<h3>{d.name}</h3>
						<p>{d.restaurant_name}</p>
						<small>Spice {d.spice_level}/5</small>
						<small>
							Listed allergens ·{" "}
							{d.allergens?.map((x) => x.replace("_", " ")).join(", ") ||
								"none listed"}
						</small>
						<details>
							<summary>Why this dish?</summary>
							<p>
								{orders.some(
									(o) =>
										o.status !== "CANCELLED" &&
										o.items.some((i) => i.dish_id === d.id),
								)
									? "You’ve ordered this before. "
									: ""}
								{d.price <= profile.budget
									? "Within your budget"
									: money(d.price - profile.budget) + " above budget"}{" "}
								for one.{" "}
								{d.jain_friendly && d.veg_type === "veg"
									? "Jain-friendly"
									: d.veg_type}{" "}
								· {d.rating}/5. Check ingredients and cross-contact with the
								restaurant.
							</p>
						</details>
						<div className="row justify-between mt-auto pt-3">
							<strong>{money(d.price * (d.suggested_quantity ?? 1))}</strong>
							<button
								type="button"
								data-add
								className="chip"
								disabled={busy}
								onClick={() => add(d.id)}
							>
								<Plus /> Add
								{d.suggested_quantity ? ` ${d.suggested_quantity}` : ""}
							</button>
						</div>
					</div>
				</article>
			))}
		</div>
	);
}
export function Explore({
	client,
	viewer,
	favourites,
	browse,
	...props
}: {
	client: Api;
	viewer: string;
	favourites: boolean;
	browse: () => void;
} & AddProps) {
	const [filter, choose] = useState(favourites ? "Saved" : "All");
	const viewedKey = "viewed:" + viewer + ":" + props.profile.city;
	const [viewed, remember] = useState<string[]>(() => {
		try {
			return JSON.parse(sessionStorage.getItem(viewedKey) || "[]");
		} catch {
			return [];
		}
	});
	function visit(r: Restaurant) {
		const next = [r.id, ...viewed.filter((id) => id !== r.id)].slice(0, 6);
		remember(next);
		try {
			sessionStorage.setItem(viewedKey, JSON.stringify(next));
		} catch {
			/* Keep tab memory */
		}
		open(r);
	}
	const [query, setQuery] = useState(""),
		[menu, open] = useState<Restaurant>(),
		[data, set] = useState<Results>(),
		[error, fail] = useState(""),
		[retry, again] = useState(200);
	useEffect(() => {
		if (filter === "Saved" && !props.saved.length) return;
		let active = true;
		set(undefined);
		fail("");
		const timer = setTimeout(() => {
			void client
				.tool<Results>(
					menu ? "get_menu" : "search_restaurants",
					menu
						? { restaurant_id: menu.id }
						: {
								query: query.trim() || undefined,
								limit: 100,
								dish_ids:
									filter === "Saved"
										? props.saved.slice(0, 100)
										: filter === "Recent"
											? [
													...new Set(
														props.orders
															.filter((o) => o.status !== "CANCELLED")
															.flatMap((o) => o.items.map((d) => d.dish_id)),
													),
												].slice(0, 100)
											: undefined,
								max_price:
									filter === "In budget" ? props.profile.budget : undefined,
								max_eta: filter === "≤ 30 min" ? 30 : undefined,
							},
				)
				.then((r) => {
					if (active) set(r);
				})
				.catch((e) => {
					if (active) fail(message(e));
				});
		}, retry);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}, [
		client,
		query,
		menu,
		retry,
		filter,
		props.profile.budget,
		props.saved,
		props.orders,
	]);
	const recent = props.orders
		.filter((o) => o.status !== "CANCELLED")
		.flatMap((o) => o.items.map((i) => i.dish_id));
	const ids =
		filter === "Saved" ? props.saved : filter === "Recent" ? recent : null;
	const dishes =
		ids && !menu
			? data?.dishes
					?.filter((d) => ids.includes(d.id))
					.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
			: data?.dishes;
	if (favourites && !props.saved.length)
		return (
			<div className="saved-empty">
				<Heart className="accent" />
				<h1>Save your favourites</h1>
				<p>Tap the heart on a dish to find it here next time.</p>
				<button className="primary" type="button" onClick={browse}>
					Explore restaurants <ChevronRight />
				</button>
			</div>
		);
	return (
		<>
			{menu && (
				<button type="button" className="link" onClick={() => open(undefined)}>
					← Back to restaurants
				</button>
			)}
			<h1>
				{menu?.name || (favourites ? "Your favourites" : "Explore restaurants")}
			</h1>
			{!menu && (
				<div className="search">
					<Search />
					<input
						aria-label="Search the catalogue"
						placeholder={
							favourites
								? "Search your favourites"
								: "Search by restaurant, dish or cuisine"
						}
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
				</div>
			)}
			{!menu && !favourites && (
				<div className="row wrap mt-4">
					{["All", "In budget", "≤ 30 min", "Recent"].map((label) => (
						<button
							type="button"
							className="chip"
							key={label}
							aria-pressed={filter === label}
							onClick={() => choose(label)}
						>
							{label}
						</button>
					))}
				</div>
			)}
			{!menu && !query && filter === "All" && (
				<WeatherPick
					client={client}
					profile={props.profile}
					add={props.add}
					busy={props.busy}
				/>
			)}
			{error ? (
				<button type="button" onClick={() => again(retry === 200 ? 0 : 200)}>
					{error} · Retry
				</button>
			) : !data ? (
				<div className="skeleton" />
			) : (
				<>
					{!menu && (query.trim() || filter !== "All") && !!dishes?.length && (
						<>
							{!favourites && <h2>Matching dishes</h2>}
							<Cards items={ids ? dishes : dishes.slice(0, 8)} {...props} />
						</>
					)}
					{!menu && !ids && (
						<>
							{!query && filter === "All" && viewed.length > 0 && (
								<div className="row wrap my-3">
									<small>Recently viewed</small>
									{viewed
										.map((id) => data.restaurants?.find((r) => r.id === id))
										.map(
											(r) =>
												r && (
													<button
														key={r.id}
														type="button"
														className="chip"
														onClick={() => visit(r)}
													>
														{r.name}
													</button>
												),
										)}
								</div>
							)}
							<div className="places">
								{data.restaurants?.map((r) => (
									<button
										type="button"
										key={r.id}
										disabled={!r.is_open}
										data-restaurant
										onClick={() => visit(r)}
									>
										<Photo name={r.cuisine} />
										<div>
											<h3>{r.name}</h3>
											<small>
												{r.cuisine} · <Star className="star" />
												{r.rating} {!r.is_open && "Closed"}
											</small>
										</div>
										<ChevronRight className="ml-auto" />
									</button>
								))}
							</div>
						</>
					)}
					{menu && <Cards items={data.dishes || []} {...props} />}
					{!dishes?.length && (ids || !data.restaurants?.length || menu) && (
						<p>
							{filter === "Saved"
								? "No saved dishes match this search and your current preferences."
								: filter === "Recent"
									? "Your recently ordered dishes appear here."
									: "No matches for your preferences."}{" "}
							Try another search or filter.
						</p>
					)}
				</>
			)}
		</>
	);
}
