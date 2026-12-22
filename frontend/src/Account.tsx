import { useState } from "react";
import { ArrowRight, Soup, MapPin } from "lucide-react";
import { api, auth, sample, diets, message, type Profile } from "./api";
export function Brand() {
	return (
		<div className="brand">
			<span>
				<Soup size={27} />
			</span>
			Twiggy <em>Genie</em>
		</div>
	);
}
export function Login({ demo }: { demo: (t: string) => void }) {
	const [signup, mode] = useState(false),
		[busy, wait] = useState(false),
		[note, say] = useState("");
	async function login(data?: FormData) {
		wait(true);
		say("");
		try {
			if (data && auth) {
				const credentials = {
					email: String(data.get("email")),
					password: String(data.get("password")),
				};
				const result = await (signup
					? auth.signUp(credentials)
					: auth.signInWithPassword(credentials));
				if (result.error) throw result.error;
				if (!result.data.session)
					say("Check your email to confirm your account, then sign in.");
			} else {
				const { token } = await api("").json<{ token: string }>(
					"eval/token",
					sample,
				);
				sessionStorage.setItem("demo", token);
				demo(token);
			}
		} catch (error) {
			say(message(error));
		} finally {
			wait(false);
		}
	}
	return (
		<div className="welcome">
			<section>
				<Brand />
				<div className="login">
					<h1>
						{auth
							? signup
								? "Join Twiggy Genie"
								: "Welcome back"
							: "What are you craving?"}
					</h1>
					<p>
						{auth
							? "Find your next meal with Genie."
							: "Tell Genie your budget, tastes and dietary preferences. Explore menus and try a simulated order."}
					</p>
					{auth && (
						<form
							onSubmit={(e) => {
								e.preventDefault();
								void login(new FormData(e.currentTarget));
							}}
						>
							<label>
								Email
								<input
									name="email"
									type="email"
									autoComplete="email"
									required
								/>
							</label>
							<label>
								Password
								<input
									name="password"
									type="password"
									autoComplete={signup ? "new-password" : "current-password"}
									required
									minLength={8}
								/>
							</label>
							<button type="submit" className="primary" disabled={busy}>
								{signup ? "Create account" : "Sign in"} <ArrowRight />
							</button>
							<button
								type="button"
								onClick={() => {
									mode(!signup);
									say("");
								}}
							>
								{signup
									? "Already registered? Sign in"
									: "New here? Create account"}
							</button>
						</form>
					)}
					<button
						type="button"
						aria-label="Try demo"
						className={auth ? "bordered" : "primary"}
						disabled={busy}
						onClick={() => login()}
					>
						Try demo <ArrowRight />
					</button>
					{note && <p role="alert">{note}</p>}
					<small>
						Simulated orders only. In temporary demo mode, carts and orders
						reset on restart. Use a sample address.
					</small>
				</div>
				<small>
					Serving Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune
				</small>
			</section>
			<aside>
				<div>
					<p>“Find me something spicy under ₹300.”</p>
					<p>“Make it two!”</p>
				</div>
			</aside>
		</div>
	);
}
export function Settings({
	profile,
	save,
	busy,
}: {
	profile: Profile;
	save: (p: Profile) => void;
	busy: boolean;
}) {
	const [p, set] = useState(profile),
		[error, show] = useState("");
	return (
		<form
			className="settings"
			onSubmit={(e) => {
				e.preventDefault();
				if ((p.lat == null) !== (p.lng == null))
					return show("Provide both coordinates or leave both blank.");
				save(p);
			}}
		>
			<h1>Your preferences</h1>
			<label>
				Full name
				<input
					required
					value={p.name || ""}
					onChange={(e) => set({ ...p, name: e.target.value })}
				/>
			</label>
			<label>
				Delivery address
				<input
					required
					value={p.address || ""}
					onChange={(e) => set({ ...p, address: e.target.value })}
				/>
			</label>
			<div className="pair">
				<label>
					City
					<select
						value={p.city}
						onChange={(e) =>
							set({
								...p,
								city: e.target.value,
								lat: undefined,
								lng: undefined,
							})
						}
					>
						{[
							"Bengaluru",
							"Mumbai",
							"Delhi",
							"Hyderabad",
							"Chennai",
							"Pune",
						].map((city) => (
							<option key={city}>{city}</option>
						))}
					</select>
				</label>
				<label>
					Default budget (₹)
					<input
						type="number"
						required
						min={1}
						value={p.budget || ""}
						onChange={(e) => set({ ...p, budget: Number(e.target.value) })}
					/>
				</label>
			</div>
			<small>
				<MapPin /> For a more precise ETA, enter your delivery coordinates.
			</small>
			<div className="pair">
				{(["lat", "lng"] as const).map((key) => (
					<label key={key}>
						{key === "lat" ? "Latitude" : "Longitude"}
						<input
							type="number"
							min={key === "lat" ? -90 : -180}
							max={key === "lat" ? 90 : 180}
							step="any"
							value={p[key] ?? ""}
							onChange={(e) =>
								set({
									...p,
									[key]: e.target.value ? Number(e.target.value) : undefined,
								})
							}
						/>
					</label>
				))}
			</div>
			<label>
				Diet
				<select
					value={p.diet}
					onChange={(e) =>
						set({ ...p, diet: e.target.value as Profile["diet"] })
					}
				>
					{Object.entries(diets).map(([id, name]) => (
						<option key={id} value={id}>
							{name}
						</option>
					))}
				</select>
			</label>
			<strong>Allergens to exclude</strong>
			<div className="row wrap">
				{[
					"peanut",
					"tree_nut",
					"dairy",
					"gluten",
					"soy",
					"egg",
					"shellfish",
				].map((a) => (
					<button
						type="button"
						key={a}
						aria-pressed={p.allergens.includes(a)}
						className="chip"
						onClick={() =>
							set({
								...p,
								allergens: p.allergens.includes(a)
									? p.allergens.filter((v) => v !== a)
									: [...p.allergens, a],
							})
						}
					>
						{a.replace("_", " ")}
					</button>
				))}
			</div>
			{error && <p role="alert">{error}</p>}
			<button type="submit" className="primary" disabled={busy}>
				Save preferences
			</button>
		</form>
	);
}
