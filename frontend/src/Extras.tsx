import { useState } from "react";
import { CloudSun, Plus } from "lucide-react";
import {
	message,
	type Api,
	type Profile,
	type Dish,
	type Results,
} from "./api";
import "./extras.css";

export function WeatherPick({
	client,
	profile,
	add,
	busy,
}: {
	client: Api;
	profile: Profile;
	add: (id: string) => void;
	busy: boolean;
}) {
	const [dish, choose] = useState<Dish>();
	const [info, set] = useState("");
	const [loading, load] = useState(false);
	async function suggest() {
		load(true);
		try {
			const { current: w } = await client.json<{
				current: null | { temperature_2m: number; precipitation: number };
			}>("weather");
			const hour = Number(
				new Intl.DateTimeFormat("en-IN", {
					hourCycle: "h23",
					hour: "numeric",
					timeZone: "Asia/Kolkata",
				}).format(new Date()),
			);
			const query =
				w?.precipitation || (w && w.temperature_2m < 18)
					? "soup"
					: w && w.temperature_2m >= 32
						? "salad"
						: hour < 11
							? "dosa"
							: hour < 16
								? "rice"
								: hour < 18
									? "chaat"
									: "biryani";
			const search = (query: string) =>
				client.tool<Results>("search_restaurants", {
					query,
					max_price: profile.budget,
					limit: 1,
				});
			const dish =
				(await search(query)).dishes?.[0] ?? (await search("")).dishes?.[0];
			choose(dish);
			const weather = w
				? Math.round(w.temperature_2m) +
					"°C" +
					(w.precipitation ? " · Rain" : "")
				: "Based on local time";
			set(dish ? weather : "No matches in budget.");
		} catch (e) {
			set(message(e));
		} finally {
			load(false);
		}
	}
	return (
		<section className="weather-pick">
			<CloudSun className="accent" />
			<div aria-live="polite">
				<strong>{dish ? dish.name : `A pick for ${profile.city}`}</strong>
				<p>
					{dish
						? `${dish.restaurant_name} · ₹${dish.price} · ${dish.eta_minutes} min`
						: info || "Based on local weather, time and your preferences."}
				</p>
				{dish && (
					<small>
						{info} ·{" "}
						<a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
							Open-Meteo
						</a>
					</small>
				)}
			</div>
			{dish ? (
				<button
					type="button"
					className="chip"
					onClick={() => add(dish.id)}
					disabled={busy}
				>
					<Plus />
					Add
				</button>
			) : (
				<button
					type="button"
					className="chip"
					disabled={loading}
					onClick={suggest}
				>
					{loading ? "Finding a match…" : "Suggest a dish"}
				</button>
			)}
		</section>
	);
}
