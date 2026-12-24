import { useState } from "react";
import { CloudSun, Terminal, Users, ChartNoAxesColumn } from "lucide-react";
import {
	api,
	sample,
	message,
	type Api,
	type Profile,
	type Results,
} from "./api";
import { Group } from "./Group";
import report from "../../evals/eval-results.json";
import "./extras.css";
type Props = { client: Api; profile: Profile; refresh: () => Promise<void> };
const endpoint =
	(import.meta.env.VITE_API_URL || location.origin).replace(/\/$/, "") + "/mcp";
function Playground() {
	const [token, setToken] = useState(""),
		[out, show] = useState(""),
		[busy, setBusy] = useState(false);
	async function run(method: string) {
		setBusy(true);
		try {
			const key =
				token ||
				(await api("").json<{ token: string }>("eval/token", sample)).token;
			setToken(key);
			show(JSON.stringify(await api(key).json("lab", { method }), null, 2));
		} catch (e) {
			setToken("");
			show(message(e));
		} finally {
			setBusy(false);
		}
	}
	return (
		<section>
			<h2>MCP playground</h2>
			<p>
				Explore the running server with a separate vegetarian Bengaluru profile.
				These samples only read data.
			</p>
			<code>{endpoint}</code>
			<div className="extra-actions">
				{[
					["list", "Tool schemas"],
					["search_restaurants", "Under ₹300"],
					["get_menu", "R001 menu"],
					["view_cart", "Test cart"],
				].map(([m, title]) => (
					<button type="button" key={m} disabled={busy} onClick={() => run(m)}>
						{title}
					</button>
				))}
			</div>
			{busy ? (
				<p role="status">Calling the MCP server…</p>
			) : (
				out && <pre>{out}</pre>
			)}
			<details>
				<summary>MCP Inspector setup</summary>
				<p>
					Run a sample, copy the instructions and paste the test token into the
					bearer field in Inspector. Use Streamable HTTP. The temporary token
					grants access to this test profile. Keep it private.
				</p>
				<button
					type="button"
					onClick={() =>
						navigator.clipboard
							.writeText(
								"Streamable HTTP • " +
									endpoint +
									" • Set Authentication to Bearer, connect, then select List Tools.",
							)
							.then(() => show("Setup copied"))
							.catch(() => show("Copy the endpoint above manually."))
					}
				>
					Copy setup
				</button>
				<button
					type="button"
					disabled={!token}
					onClick={() =>
						navigator.clipboard
							.writeText(token)
							.then(() => show("Test token copied"))
							.catch(() =>
								show("Clipboard blocked. Use the README token command."),
							)
					}
				>
					Copy test token
				</button>
			</details>
		</section>
	);
}
function Audit() {
	const s = report.summary;
	return (
		<section>
			<h2>Evaluation report</h2>
			<p>
				Latest published snapshot ·{" "}
				{new Date(s.executedAt).toLocaleString("en-IN", {
					timeZone: "Asia/Kolkata",
				})}{" "}
				IST
			</p>
			<div className="extra-grid">
				{Object.entries({
					"Tasks passed": s.passed + " / " + s.cases,
					"Gemini turns": s.geminiTurns,
					"Catalogue fallback": s.fallbackTurns,
					"Dialogue rules": s.controlTurns,
					"Violations detected": s.violations,
					"Mean tools": s.averageToolCalls,
					"Mean latency": s.averageLatencyMs + " ms",
					"Estimated cost":
						s.estimatedCostUsd == null
							? "Unavailable"
							: "$" + s.estimatedCostUsd,
				}).map(([label, value]) => (
					<div key={label}>
						<small>{label}</small>
						<strong>{value}</strong>
					</div>
				))}
			</div>
			<p>
				{s.inputTokensReported.toLocaleString("en-IN")} input and{" "}
				{s.outputTokensReported.toLocaleString("en-IN")} output tokens reported.
				{" "}{s.costBasis}.
			</p>
			{report.results.map((r) => (
				<details key={r.id}>
					<summary>
						Case {r.id} · {r.pass ? "Pass" : "Fail"} ·{" "}
						{r.provider || "Incomplete"}
					</summary>
					<p>{[...r.issues, ...r.violations].join(" · ") || "Checks passed"}</p>
					<small>
						{r.tools?.join(" → ") || "No recorded calls"} · {r.latencyMs ?? "—"}{" "}
						ms
					</small>
				</details>
			))}
		</section>
	);
}
function Weather({ client, profile }: Props) {
	const [info, set] = useState(""),
		[loading, busy] = useState(false);
	async function suggest() {
		busy(true);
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
			set(
				(w
					? Math.round(w.temperature_2m) +
						"°C" +
						(w.precipitation ? " · Rain" : "")
					: "Weather unavailable · Using local time") +
					" · " +
					(dish
						? dish.name +
							" at " +
							dish.restaurant_name +
							" · ₹" +
							dish.price +
							" · " +
							dish.eta_minutes +
							" min"
						: "No matches in budget."),
			);
		} catch (e) {
			set(message(e));
		} finally {
			busy(false);
		}
	}
	return (
		<section>
			<h2>For right now in {profile.city}</h2>
			<p>
				Get a menu pick based on the weather, local time and your preferences.
				Only city coordinates go to{" "}
				<a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
					Open-Meteo
				</a>
				.
			</p>
			<button type="button" disabled={loading} onClick={suggest}>
				{loading ? "Finding a match…" : "Suggest a dish"}
			</button>
			<p aria-live="polite">{info}</p>
		</section>
	);
}
export function Extras(props: Props) {
	const tabs = ["Group order", "Weather", "MCP", "Results"];
	const [tab, select] = useState(0);
	return (
		<div className="extras">
			<h1>More from Genie</h1>
			<nav className="extra-actions">
				{[Users, CloudSun, Terminal, ChartNoAxesColumn].map((Icon, i) => (
					<button
						type="button"
						key={tabs[i]}
						aria-pressed={tab === i}
						onClick={() => select(i)}
					>
						<Icon size={16} />
						{tabs[i]}
					</button>
				))}
			</nav>
			{tab === 0 ? (
				<Group client={props.client} onImported={props.refresh} />
			) : tab === 1 ? (
				<Weather {...props} />
			) : tab === 2 ? (
				<Playground />
			) : (
				<Audit />
			)}
		</div>
	);
}
