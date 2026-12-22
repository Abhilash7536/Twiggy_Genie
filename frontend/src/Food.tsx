import {
	Clock,
	Star,
	Plus,
	Utensils,
	ChevronRight,
	Search,
} from "lucide-react";
import { useState, useEffect } from "react";
import {
	message,
	type Api,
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
			<Utensils />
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
export type AddProps = { add: (id: string) => void; busy: boolean };
export function Cards({ items, add, busy }: { items: Dish[] } & AddProps) {
	return (
		<div className="cards">
			{items.map((d) => (
				<article className="dish" key={d.id}>
					<Photo name={d.name} />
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
						<div className="row justify-between mt-auto pt-3">
							<strong>{money(d.price)}</strong>
							<button
								type="button"
								data-add
								className="chip"
								disabled={busy}
								onClick={() => add(d.id)}
							>
								<Plus /> Add
							</button>
						</div>
					</div>
				</article>
			))}
		</div>
	);
}
export function Explore({ client, ...props }: { client: Api } & AddProps) {
	const [query, setQuery] = useState(""),
		[menu, open] = useState<Restaurant>(),
		[data, set] = useState<Results>(),
		[error, fail] = useState(""),
		[retry, again] = useState(200);
	useEffect(() => {
		let active = true;
		set(undefined);
		fail("");
		const timer = setTimeout(() => {
			void client
				.tool<Results>(
					menu ? "get_menu" : "search_restaurants",
					menu
						? { restaurant_id: menu.id }
						: { query: query.trim() || undefined, limit: 100 },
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
	}, [client, query, menu, retry]);
	return (
		<>
			{menu && (
				<button type="button" className="link" onClick={() => open(undefined)}>
					← Back to restaurants
				</button>
			)}
			<h1>{menu?.name || "Explore restaurants"}</h1>
			{!menu && (
				<div className="search">
					<Search />
					<input
						aria-label="Search the catalogue"
						placeholder="Search by restaurant, dish or cuisine"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
				</div>
			)}
			{error ? (
				<button type="button" onClick={() => again(retry === 200 ? 0 : 200)}>
					{error} · Retry
				</button>
			) : !data ? (
				<div className="skeleton" />
			) : (
				<>
					{!menu && query.trim() && !!data.dishes?.length && (
						<>
							<h2>Matching dishes</h2>
							<Cards items={data.dishes.slice(0, 8)} {...props} />
						</>
					)}
					{!menu && (
						<div className="places">
							{data.restaurants?.map((r) => (
								<button
									type="button"
									key={r.id}
									disabled={!r.is_open}
									data-restaurant
									onClick={() => open(r)}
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
					)}
					{menu && <Cards items={data.dishes || []} {...props} />}
					{!data.dishes?.length && (!data.restaurants?.length || menu) && (
						<p>No matches for your preferences.</p>
					)}
				</>
			)}
		</>
	);
}
