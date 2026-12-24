import { useState, useEffect } from "react";
import {
	Eye,
	EyeOff,
	Moon,
	Sun,
	ArrowRight,
	Soup,
	MapPin,
	Sparkles,
	ShieldCheck,
} from "lucide-react";
import {
	api,
	auth,
	recoveryLink,
	sample,
	diets,
	message,
	type Profile,
} from "./api";
document.documentElement.dataset.theme =
	localStorage.getItem("theme") || "light";
export function Theme() {
	const [dark, set] = useState(
		document.documentElement.dataset.theme === "dark",
	);
	return (
		<button
			type="button"
			className="navlink"
			aria-label="Toggle dark mode"
			onClick={() => {
				const next = dark ? "light" : "dark";
				document.documentElement.dataset.theme = next;
				localStorage.setItem("theme", next);
				set(!dark);
			}}
		>
			{dark ? <Sun /> : <Moon />}
			{dark ? "Light" : "Dark"} mode
		</button>
	);
}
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
const minPasswordLength = 8;
const resetRedirect =
	"https://twiggy-genie-production-7ae01097.up.railway.app/";
function PasswordField({
	signup,
	confirmation = false,
	mismatch = false,
}: {
	signup: boolean;
	confirmation?: boolean;
	mismatch?: boolean;
}) {
	const [visible, setVisible] = useState(false);
	const name = confirmation ? "confirmPassword" : "password";
	const field = confirmation ? "confirmation password" : "password";
	const action = visible ? "Hide" : "Show";
	return (
		<div>
			<label htmlFor={name}>
				{confirmation ? "Confirm password" : "Password"}
			</label>
			<div className="password-field">
				<input
					id={name}
					name={name}
					type={visible ? "text" : "password"}
					autoComplete={signup ? "new-password" : "current-password"}
					autoCapitalize="none"
					spellCheck={false}
					required
					onInput={(e) => e.currentTarget.setCustomValidity("")}
					minLength={signup && !confirmation ? minPasswordLength : undefined}
					aria-invalid={mismatch || undefined}
					aria-describedby={
						mismatch
							? "password-error"
							: signup && !confirmation
								? "password-help"
								: undefined
					}
				/>
				<button
					type="button"
					aria-label={`${action} ${field}`}
					title={`${action} ${field}`}
					aria-controls={name}
					onClick={() => setVisible(!visible)}
				>
					{visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
				</button>
			</div>
			{signup && !confirmation && (
				<small id="password-help" className="mt-1">
					Use at least {minPasswordLength} characters.
				</small>
			)}
			{mismatch && (
				<p id="password-error" role="alert">
					Passwords do not match. Please try again.
				</p>
			)}
		</div>
	);
}
function newPassword(
	form: HTMLFormElement,
	mismatch: (value: boolean) => void,
) {
	const fields = new FormData(form);
	const password = String(fields.get("password"));
	const input = form.querySelector<HTMLInputElement>("#password");
	if (!input) return;
	if (Array.from(password).length < minPasswordLength) {
		input.setCustomValidity("Use at least 8 characters.");
		input.reportValidity();
		return;
	}
	if (password !== fields.get("confirmPassword")) {
		mismatch(true);
		form.querySelector<HTMLInputElement>("#confirmPassword")?.focus();
		return;
	}
	return password;
}

function ResetPassword() {
	const [state, setState] = useState<
		"checking" | "invalid" | "ready" | "saving" | "done"
	>("checking");
	const [error, showError] = useState("");
	const [mismatch, setMismatch] = useState(false);
	useEffect(() => {
		// This client has no saved session. Only a validated recovery link can supply one.
		void auth
			?.getSession()
			.then(({ data }) => {
				history.replaceState(null, "", location.pathname);
				setState(data.session ? "ready" : "invalid");
			})
			.catch(() => setState("invalid"));
	}, []);
	async function save(form: HTMLFormElement) {
		if (!auth || state !== "ready") return;
		showError("");
		const password = newPassword(form, setMismatch);
		if (!password) return;
		setState("saving");
		try {
			const { error } = await auth.updateUser({ password });
			if (error) throw error;
			setState("done");
			void auth.signOut({ scope: "local" }).catch(() => {});
		} catch (e) {
			const { status, code } = (e || {}) as { status?: number; code?: string };
			if (
				status === 401 ||
				status === 403 ||
				code === "session_not_found" ||
				code === "bad_jwt"
			) {
				setState("invalid");
			} else {
				showError(message(e));
				setState("ready");
			}
		}
	}
	if (state === "checking")
		return <p role="status">Checking your reset link…</p>;
	if (state === "invalid")
		return (
			<>
				<h1>Reset link expired</h1>
				<p role="alert">
					This link is invalid or expired. Request a new one to reset your
					password.
				</p>
				<a className="primary" href="/?forgot=1">
					Request a new link
				</a>
			</>
		);
	if (state === "done")
		return (
			<>
				<h1>Password updated</h1>
				<p role="status">You can now sign in with your new password.</p>
				<a className="primary" href="/?signin=1">
					Sign in
				</a>
			</>
		);
	return (
		<>
			<h1>Set a new password</h1>
			<form
				onInput={() => {
					setMismatch(false);
					showError("");
				}}
				onSubmit={(event) => {
					event.preventDefault();
					void save(event.currentTarget);
				}}
			>
				<PasswordField signup />
				<PasswordField signup confirmation mismatch={mismatch} />
				{error && <p role="alert">{error}</p>}
				<button type="submit" className="primary" disabled={state === "saving"}>
					{state === "saving" ? "Saving…" : "Update password"}
				</button>
				<a href="/?signin=1" className="link">
					Back to sign in
				</a>
			</form>
		</>
	);
}
export function Login({ demo }: { demo: (t: string) => void }) {
	const [expired, clearExpired] = useState(() => {
		const params = new URLSearchParams(location.hash.slice(1));
		return params.has("error") || params.has("error_code");
	});
	const params = new URLSearchParams(location.search);
	const [form, showForm] = useState(
		expired || params.has("forgot") || params.has("signin"),
	);
	const [screen, mode] = useState<"signup" | "signin" | "forgot">(
		params.has("forgot") ? "forgot" : "signin",
	);
	const signup = screen === "signup";
	const forgot = screen === "forgot";
	const [sent, setSent] = useState(false);
	const [mismatch, setMismatch] = useState(false);
	const [busy, wait] = useState(false);
	const [note, say] = useState("");
	const [email, setEmail] = useState("");
	const [checkInbox, confirm] = useState(expired);
	const [now, tick] = useState(Date.now);
	const [deadlines, setDeadlines] = useState<Record<string, number>>({});
	const address = email.trim();
	const key = address.toLowerCase();
	const remaining = (action: string) =>
		Math.max(0, Math.ceil(((deadlines[action + key] || 0) - now) / 1000));
	const emailWait = remaining("email:");
	const submitWait = forgot
		? remaining("reset:")
		: signup
			? emailWait
			: remaining("login:");
	const counting = Boolean(emailWait || submitWait);
	useEffect(() => {
		if (!counting) return;
		const timer = window.setInterval(() => tick(Date.now()), 1000);
		return () => clearInterval(timer);
	}, [counting]);
	function pause(mail: boolean, seconds: number) {
		const start = Date.now();
		tick(start);
		setDeadlines((previous) => ({
			...previous,
			[(forgot ? "reset:" : mail ? "email:" : "login:") + key]:
				start + seconds * 1000,
		}));
	}
	function switchMode(next: typeof screen) {
		showForm(true);
		mode(next);
		clearExpired(false);
		setSent(false);
		setMismatch(false);
		say("");
		confirm(false);
		tick(Date.now());
	}
	const options = { emailRedirectTo: `${location.origin}/` };
	async function login(
		action: "demo" | typeof screen | "resend",
		password = "",
	) {
		const mail = action === "signup" || action === "resend";
		if (
			busy ||
			(mail && emailWait) ||
			((action === "signin" || action === "forgot") && submitWait)
		)
			return;
		wait(true);
		clearExpired(false);
		say("");
		try {
			if (action === "demo") {
				const { token } = await api("").json<{ token: string }>(
					"eval/token",
					sample,
				);
				sessionStorage.setItem("demo", token);
				demo(token);
				return;
			}
			if (!auth) return;
			if (action === "forgot") {
				const { error } = await auth.resetPasswordForEmail(address, {
					redirectTo: resetRedirect,
				});
				if (error) throw error;
				pause(true, 60);
				setSent(true);
				return;
			}
			if (action === "resend") {
				const result = await auth.resend({
					type: "signup",
					email: address,
					options,
				});
				if (result.error) throw result.error;
			} else {
				const credentials = { email: address, password };
				const result = await (action === "signup"
					? auth.signUp({ ...credentials, options })
					: auth.signInWithPassword(credentials));
				if (result.error) throw result.error;
				if (result.data.session) return;
			}
			pause(true, 60);
			mode("signin");
			confirm(true);
		} catch (error) {
			const { code, status } = (error || {}) as {
				code?: string;
				status?: number;
			};
			if (code === "email_not_confirmed") {
				confirm(true);
				say("Confirm your email first, then sign in.");
			} else if (status === 429 || code === "over_email_send_rate_limit") {
				const delay = message(error).match(/(\d+)\s*seconds?\b/i);
				pause(mail, delay ? Number(delay[1]) : 60);
				if (mail) {
					mode("signin");
					confirm(true);
				}
				say(
					mail || forgot
						? delay
							? "Please wait before requesting another email."
							: "Email limit reached. Your newest link may still work. If the limit continues, try again later."
						: "Too many sign-in attempts. Please wait.",
				);
			} else say(message(error));
		} finally {
			wait(false);
		}
	}
	return (
		<div className="welcome">
			<section>
				<div className="row justify-between">
					<Brand />
					<Theme />
				</div>
				<div className="login">
					{recoveryLink && auth ? (
						<ResetPassword />
					) : form && auth ? (
						<>
							<button
								type="button"
								className="link"
								disabled={busy}
								onClick={() => {
									if (forgot) {
										switchMode("signin");
										return;
									}
									showForm(false);
									confirm(false);
									say("");
								}}
							>
								{forgot ? "← Back to sign in" : "← Back"}
							</button>
							<h1>
								{expired
									? "Link expired"
									: forgot
										? sent
											? "Check your inbox"
											: "Reset your password"
										: signup
											? "Join Twiggy Genie"
											: checkInbox
												? "Check your inbox"
												: "Welcome back"}
							</h1>
							{forgot && (
								<p role="status">
									{sent
										? "If an account exists for this email, we’ve sent a reset link. Open the newest email to choose a new password."
										: "Enter your account email and we’ll send a password reset link."}
								</p>
							)}
							{checkInbox && !forgot && (
								<div className="confirmation">
									{expired ? (
										<>
											<p role="alert">
												This link is invalid or expired. For a password reset,
												request a new link. To confirm a new account, enter your
												email below and resend the confirmation.
											</p>
											<button
												className="link mb-3"
												type="button"
												onClick={() => switchMode("forgot")}
											>
												Request a new password reset link
											</button>
										</>
									) : (
										<p role="status">
											Open the newest confirmation email. In Gmail, expand “Show
											quoted text” if the link is hidden. After confirming, you
											can sign in here.
										</p>
									)}
									<button
										type="button"
										className="link"
										disabled={busy || emailWait > 0}
										onClick={() => {
											const field = document.getElementById(
												"account-email",
											) as HTMLInputElement;
											if (field.reportValidity()) void login("resend");
										}}
									>
										{emailWait
											? `Try again in ${emailWait}s`
											: "Resend confirmation email"}
									</button>
								</div>
							)}
							<form
								onInput={() => setMismatch(false)}
								onSubmit={(e) => {
									e.preventDefault();
									if (forgot) {
										void login("forgot");
										return;
									}
									const password = signup
										? newPassword(e.currentTarget, setMismatch)
										: String(new FormData(e.currentTarget).get("password"));
									if (password) void login(screen, password);
								}}
							>
								<label>
									Email
									<input
										id="account-email"
										name="email"
										type="email"
										autoComplete="email"
										required
										value={email}
										readOnly={busy}
										onChange={(event) => {
											setEmail(event.target.value);
											setSent(false);
											say("");
											tick(Date.now());
										}}
									/>
								</label>
								{!forgot && <PasswordField key={screen} signup={signup} />}
								{!signup && !forgot && !expired && (
									<button
										type="button"
										className="link self-end"
										disabled={busy}
										onClick={() => switchMode("forgot")}
									>
										Forgot password?
									</button>
								)}
								{signup && (
									<PasswordField signup confirmation mismatch={mismatch} />
								)}
								<button
									type="submit"
									className="primary"
									disabled={busy || submitWait > 0}
								>
									{submitWait
										? `Try again in ${submitWait}s`
										: forgot
											? sent
												? "Resend reset link"
												: "Send reset link"
											: signup
												? "Create account"
												: "Sign in"}{" "}
									<ArrowRight />
								</button>
								{!forgot && (
									<>
										{!signup && !checkInbox && (
											<button
												type="button"
												className="link"
												disabled={busy}
												onClick={() => {
													confirm(true);
													say("");
												}}
											>
												Need a confirmation email?
											</button>
										)}
										<button
											type="button"
											disabled={busy}
											onClick={() => switchMode(signup ? "signin" : "signup")}
										>
											{signup
												? "Already registered? Sign in"
												: "New here? Create account"}
										</button>
									</>
								)}
							</form>
						</>
					) : (
						<>
							<small className="eyebrow">
								<Sparkles /> Your personal food assistant
							</small>
							<h1>
								Good food, <br />
								<em>just ask.</em>
							</h1>
							<p>
								Tell Genie what you’re craving. Find nearby dishes that fit your
								diet, budget and schedule.
							</p>
							<div className="actions">
								<button
									type="button"
									aria-label="Try demo"
									className="primary"
									disabled={busy}
									onClick={() => login("demo")}
								>
									{busy ? "Opening…" : "Try demo"}
									<ArrowRight />
								</button>
								{auth && (
									<button
										type="button"
										className="bordered"
										disabled={busy}
										onClick={() => {
											switchMode("signin");
										}}
									>
										Sign in
									</button>
								)}
							</div>
							{auth && (
								<button
									type="button"
									className="link"
									onClick={() => {
										switchMode("signup");
									}}
								>
									Create account
								</button>
							)}
							<small>
								<ShieldCheck />
								Simulated orders · No payment needed
							</small>
						</>
					)}
					{note && <p role="alert">{note}</p>}
				</div>
				<small>
					<MapPin /> Bengaluru · Mumbai · Delhi · Hyderabad · Chennai · Pune
				</small>
			</section>
			<aside>
				<div className="exchange">
					<p>Something spicy under ₹300?</p>
					<p>
						<Sparkles className="accent" /> Let’s find a match near you.
					</p>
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
			<p>
				Genie uses these details to filter menus and estimate delivery. Use a
				sample address for simulated orders.
			</p>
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
			<small>
				Menu labels may be incomplete. Always verify ingredients and
				cross-contact with the restaurant.
			</small>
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
