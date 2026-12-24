import { useCallback, useState, useEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
	Compass,
	Heart,
	Users,
	ChevronDown,
	RotateCcw,
	LogOut,
	MapPin,
	Menu,
	MessageCircle,
	Minus,
	Plus,
	ReceiptText,
	ShoppingBag,
	SlidersHorizontal,
	SquarePen,
	Trash2,
	Truck,
	X,
	ArrowRight,
	Clock,
} from "lucide-react";
import {
	api,
	auth,
	recoveryLink,
	diets,
	message,
	sample,
	type Turn,
	type Profile,
	type Cart,
	type Order,
	type Preview,
	type ChatEvent,
} from "./api";
import { Login, Brand, Settings } from "./Account";
import { Photo, Explore, money } from "./Food";
import { Chat } from "./Chat";
import { Group } from "./Group";
import { Theme } from "./Account";
import { CopySummary, Progress, Expiry, Budget } from "./OrderTools";

import "./styles.css";

function App() {
	const [session, login] = useState({
		token: recoveryLink ? "" : sessionStorage.getItem("demo") || "",
		id: "demo",
		email: "",
	});
	useEffect(() => {
		if (recoveryLink) return;
		const sub = auth?.onAuthStateChange((_, s) => {
			if (s)
				login({
					token: s.access_token,
					id: s.user.id,
					email: s.user.email || "",
				});
			else if (!sessionStorage.getItem("demo"))
				login({ token: "", id: "", email: "" });
		});
		return () => sub?.data.subscription.unsubscribe();
	}, []);
	function exit() {
		sessionStorage.removeItem("demo");
		login({ token: "", id: "", email: "" });
		if (auth && session.email) void auth.signOut();
	}
	return session.token ? (
		<Workspace key={session.id} {...session} exit={exit} />
	) : (
		<Login demo={(token) => login({ token, id: "demo", email: "" })} />
	);
}
const nav = {
	"Ask Genie": MessageCircle,
	Explore: Compass,
	Favourites: Heart,
	"My orders": ReceiptText,
	"Group order": Users,
	Preferences: SlidersHorizontal,
};
type Page = keyof typeof nav;
const destinations = Object.keys(nav) as Page[];
const shortLabels: Partial<Record<Page, string>> = {
	Favourites: "Saved",
	"My orders": "Orders",
	"Group order": "Group",
};
const empty: Cart = { items: [], total: 0, eta_minutes: 0 };
const statusText = (s: string) => s.replaceAll("_", " ").toLowerCase();
const firstPage: Page = new URLSearchParams(location.search).has("group")
	? "Group order"
	: "Ask Genie";
function Workspace({
	id,
	token,
	email,
	exit,
}: {
	token: string;
	email: string;
	exit: () => void;
	id: string;
}) {
	const client = useMemo(() => api(token), [token]);
	const [page, show] = useState<Page>(firstPage),
		[drawer, toggle] = useState(""),
		[error, fail] = useState("");
	const [profile, save] = useState<Profile | null>(),
		[turns, change] = useState<Turn[]>([]),
		[busy, lock] = useState(false);
	const [cart, setCart] = useState<Cart>(empty),
		[preview, review] = useState<Preview>(),
		[orders, update] = useState<Order[]>([]);
	const [notice, notify] = useState("");
	useEffect(() => {
		if (!notice) return;
		const timer = setTimeout(() => notify(""), 2500);
		return () => clearTimeout(timer);
	}, [notice]);
	const storageKey = "saved:" + id;
	const [saved, remember] = useState<string[]>(() => {
		try {
			return JSON.parse(localStorage.getItem(storageKey) || "[]");
		} catch {
			return [];
		}
	});
	function favorite(dish: string) {
		const next = saved.includes(dish)
			? saved.filter((x) => x !== dish)
			: [dish, ...saved];
		remember(next);
		try {
			localStorage.setItem(storageKey, JSON.stringify(next));
		} catch {
			notify("Saved for this session only");
		}
	}
	const dialog = useRef<HTMLDialogElement>(null);
	const menuTrigger = useRef<HTMLButtonElement>(null);
	const cartTrigger = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		const desktop = matchMedia("(min-width: 1051px)");
		const reset = () => toggle("");
		desktop.addEventListener("change", reset);
		return () => desktop.removeEventListener("change", reset);
	}, []);
	useEffect(() => {
		if (!drawer) return;
		const trigger =
			drawer === "basket" ? cartTrigger.current : menuTrigger.current;
		document
			.querySelector<HTMLButtonElement>(
				drawer === "basket" ? ".cart .panel-close" : ".sidebar .panel-close",
			)
			?.focus();
		return () => trigger?.focus();
	}, [drawer]);
	function go(p: Page) {
		show(p);
		toggle("");
	}
	async function act(work: () => Promise<void>) {
		if (busy) return;
		fail("");
		lock(true);
		try {
			await work();
		} catch (e) {
			fail(message(e));
			review(undefined);
		} finally {
			lock(false);
		}
	}
	const refresh = useCallback(async () => {
		const [basket, previous] = await Promise.all([
			client.tool<Cart>("view_cart").catch((e) => {
				setCart(empty);
				throw e;
			}),
			client.tool<{ orders: Order[] }>("list_orders"),
		]);
		setCart(basket);
		update(previous.orders);
	}, [client]);
	useEffect(() => {
		let active = true;
		void client
			.json<{ profile: Profile | null }>("profile")
			.then(async (r) => {
				if (!active) return;
				save(r.profile);
				if (!r.profile) return show("Preferences");
				const h = await client.json<{ messages: Turn[] }>("history");
				if (active) {
					change(h.messages);
					await refresh();
				}
			})
			.catch((e) => {
				if (active) fail(message(e));
			});
		return () => {
			active = false;
		};
	}, [client, refresh]);
	useEffect(() => {
		if (!profile) return;
		const controller = new AbortController();
		let timer: number;
		async function listen() {
			try {
				await client.stream<Order>(
					"tracking",
					undefined,
					(o) => {
						if (o?.order_id)
							update((list) => [
								o,
								...list.filter((item) => item.order_id !== o.order_id),
							]);
					},
					controller.signal,
				);
			} catch {
				/* Reconnect after an interrupted stream. */
			}
			if (!controller.signal.aborted) timer = window.setTimeout(listen, 5000);
		}
		void listen();
		return () => {
			controller.abort();
			clearTimeout(timer);
		};
	}, [client, profile]);
	useEffect(() => {
		if (preview) dialog.current?.showModal();
		else dialog.current?.close();
	}, [preview]);
	useEffect(() => {
		const hide = (e: KeyboardEvent) => {
			if (e.key === "Escape") toggle("");
			if (
				!dialog.current?.open &&
				e.key === "k" &&
				(e.ctrlKey || e.metaKey) &&
				profile
			) {
				e.preventDefault();
				show("Ask Genie");
				toggle("");
				requestAnimationFrame(() =>
					document.querySelector<HTMLInputElement>(".composer input")?.focus(),
				);
			}
		};
		window.addEventListener("keydown", hide);
		return () => window.removeEventListener("keydown", hide);
	}, [profile]);
	function send(text: string) {
		void act(async () => {
			const history: Turn[] = [...turns, { role: "user", text }];
			const answer: Turn = { role: "assistant", text: "" };
			const render = () => change([...history, { ...answer }]);
			render();
			try {
				await client.stream<ChatEvent>(
					"chat",
					{ message: text },
					(e) => {
						if (e.type === "error") throw new Error(e.error);
						if (e.type === "profile") {
							save((p) =>
								p ? { ...p, city: e.city, lat: e.lat, lng: e.lng } : p,
							);
							review(undefined);
						}
						if (e.type === "text") answer.text += e.text;
						if (e.type === "suggestions") answer.dishes = e.dishes;
						if (e.type === "tool") {
							answer.tools = [
								...(answer.tools || []),
								e.result?.error ? e.name + " failed" : e.name,
							];
						}
						render();
					},
					AbortSignal.timeout(120000),
				);
				if (!answer.text)
					throw new Error(
						"No response received. Check the cart before retrying.",
					);
			} catch (e) {
				answer.text = message(e);
				render();
			} finally {
				await refresh();
			}
		});
	}
	function mutate(tool: string, args: object = {}) {
		void act(async () => setCart(await client.tool<Cart>(tool, args)));
	}
	const add = (dish_id: string) =>
		void act(async () => {
			const basket = await client.tool<Cart>("add_to_cart", { dish_id });
			setCart(basket);
			notify("Added to cart · " + money(basket.total));
		});
	function reorder(order: Order) {
		void act(async () => {
			if (
				cart.items.length &&
				!confirm("Add these items to your existing cart?")
			)
				return;
			let added = 0;
			try {
				for (const item of order.items) {
					setCart(
						await client.tool<Cart>("add_to_cart", {
							dish_id: item.dish_id,
							quantity: item.quantity,
						}),
					);
					added++;
				}
				notify("Added to your cart for review");
				if (matchMedia("(max-width:1050px)").matches) toggle("basket");
			} catch (e) {
				throw Error(
					added + " of " + order.items.length + " lines added. " + message(e),
				);
			}
		});
	}
	function place(p: Preview) {
		void act(async () => {
			const result = await client.tool<
				Order | { requires_reconfirmation: true; confirmation_id: string }
			>("place_order", {
				confirmation_id: p.confirmation_id,
				confirm_extra: p.second,
			});
			if (
				"requires_reconfirmation" in result &&
				result.requires_reconfirmation
			) {
				review({ ...p, confirmation_id: result.confirmation_id, second: true });
				return;
			}
			review(undefined);
			setCart(empty);
			go("My orders");
			notify("Order confirmed");
			await refresh();
		});
	}
	if (profile === undefined)
		return (
			<div className="inner">
				<Brand />
				{error ? (
					<>
						<p role="alert">{error}</p>
						<button type="button" onClick={() => location.reload()}>
							Retry
						</button>
						<button type="button" onClick={exit}>
							Sign out
						</button>
					</>
				) : (
					<div className="skeleton" />
				)}
			</div>
		);
	const current = profile || sample;
	const active = orders.find(
		(o) => !["DELIVERED", "CANCELLED"].includes(o.status),
	);
	const count = cart.items.reduce((n, d) => n + d.quantity, 0);
	function navItem(label: Page, compact = false) {
		const Icon = nav[label];
		const selected = page === label;
		const countSaved = label === "Favourites" && saved.length;
		const title = compact ? (shortLabels[label] ?? label) : label;
		return (
			<button
				type="button"
				key={label}
				className={compact ? "destination" : "navlink"}
				aria-label={compact ? `Go to ${title}` : title}
				aria-current={selected ? "page" : undefined}
				disabled={!profile && label !== "Preferences"}
				onClick={() => go(label)}
			>
				<span className="nav-glyph">
					<Icon strokeWidth={selected ? 2.4 : 1.85} />
				</span>
				{title}
				{!compact && !!countSaved && (
					<span className="saved-count">{countSaved}</span>
				)}
				{label === "My orders" && active && (
					<span className="order-indicator" title="Order in progress" />
				)}
			</button>
		);
	}
	const close = (
		<button
			type="button"
			aria-label="Close panel"
			className="icon mobile panel-close"
			onClick={() => toggle("")}
		>
			<X />
		</button>
	);
	return (
		<div className={"shell " + drawer}>
			{!drawer && profile && (
				<nav className="quicknav mobile" aria-label="Quick navigation">
					{destinations
						.filter((label) => label !== "Preferences")
						.map((label) => navItem(label, true))}
				</nav>
			)}
			{drawer && (
				<button
					type="button"
					aria-label="Dismiss panel"
					tabIndex={-1}
					className="scrim"
					onClick={() => toggle("")}
				/>
			)}
			<nav
				className="sidebar"
				inert={drawer === "basket"}
				aria-label="Main navigation"
			>
				<div className="row justify-between">
					<Brand />
					{close}
				</div>
				<button
					type="button"
					className="primary"
					disabled={!profile || busy}
					onClick={() =>
						act(async () => {
							if (
								turns.length &&
								!window.confirm(
									"Clear this conversation and start again? Your cart will stay.",
								)
							)
								return;
							await client.json("history", undefined, "DELETE");
							change([]);
							go("Ask Genie");
						})
					}
				>
					<SquarePen /> New chat
				</button>
				<div className="nav-set">
					{destinations
						.filter((label) => label !== "Preferences")
						.map((label) => navItem(label))}
				</div>
				<div className="nav-bottom">
					{navItem("Preferences")}
					<Theme />
				</div>
				<div className="row account">
					<span className="avatar">
						{(current.name || email || "D")[0].toUpperCase()}
					</span>
					<button
						type="button"
						className="min-w-0 text-left"
						onClick={() => go("Preferences")}
					>
						<strong className="truncate">
							{current.name || email || "Demo guest"}
						</strong>
						<small>
							{diets[current.diet]} · {money(current.budget)}
						</small>
					</button>
					<button
						type="button"
						className="icon ml-auto"
						aria-label="Sign out"
						onClick={exit}
					>
						<LogOut />
					</button>
				</div>
			</nav>
			<main inert={!!drawer}>
				<header className="row">
					<button
						type="button"
						aria-label="Open navigation"
						ref={menuTrigger}
						aria-expanded={drawer === "navigation"}
						className="icon mobile"
						onClick={() => toggle("navigation")}
					>
						<Menu />
					</button>
					<strong className="page-title">{page}</strong>
					<button
						type="button"
						className="row ml-auto city-selector"
						title="Change delivery preferences"
						onClick={() => go("Preferences")}
					>
						<MapPin className="accent" />
						{current.city} <ChevronDown size={15} />
					</button>
					<button
						type="button"
						aria-label="Open cart"
						ref={cartTrigger}
						aria-expanded={drawer === "basket"}
						className="row mobile cart-trigger"
						onClick={() => toggle("basket")}
					>
						<ShoppingBag /> <b>{count}</b>
					</button>
				</header>
				{notice && (
					<div className="toast" role="status">
						{notice}
					</div>
				)}
				{error && (
					<div role="alert" className="row justify-between">
						{error}
						{error.includes("Clear it") && (
							<button type="button" onClick={() => mutate("clear_cart")}>
								Clear cart
							</button>
						)}
						<button
							type="button"
							className="icon"
							aria-label="Dismiss error"
							onClick={() => fail("")}
						>
							<X />
						</button>
					</div>
				)}
				{page === "Ask Genie" ? (
					<Chat
						turns={turns}
						saved={saved}
						favorite={favorite}
						orders={orders}
						onTrack={() => go("My orders")}
						profile={current}
						busy={busy}
						send={send}
						add={add}
						tracking={
							active
								? "Order " +
									active.order_id.slice(0, 8) +
									" · " +
									statusText(active.status)
								: undefined
						}
					/>
				) : (
					<div className="scroller" key={page}>
						<div className="inner">
							{page === "Group order" ? (
								<Group
									client={client}
									onImported={async () => {
										review(undefined);
										await refresh();
										if (matchMedia("(max-width:1050px)").matches)
											toggle("basket");
									}}
								/>
							) : page === "Preferences" ? (
								<Settings
									busy={busy}
									profile={current}
									save={(p) =>
										act(async () => {
											const r = await client.json<{ profile: Profile }>(
												"profile",
												p,
												"PUT",
											);
											save(r.profile);
											notify("Preferences saved");
											go(profile ? "Ask Genie" : firstPage);
											await refresh();
										})
									}
								/>
							) : page === "Explore" || page === "Favourites" ? (
								<Explore
									favourites={page === "Favourites"}
									browse={() => go("Explore")}
									viewer={id}
									profile={current}
									saved={saved}
									favorite={favorite}
									orders={orders}
									client={client}
									add={add}
									busy={busy}
								/>
							) : (
								<>
									<h1>My orders</h1>
									{!orders.length && (
										<>
											<p>
												No orders yet. Your delivery updates will appear here.
											</p>
											<button
												type="button"
												className="link"
												onClick={() => go("Explore")}
											>
												Find your first meal <ArrowRight />
											</button>
										</>
									)}
									{orders.map((o) => (
										<article key={o.order_id} className="order">
											<div className="row justify-between">
												<strong>#{o.order_id.slice(0, 8)}</strong>
												<small>
													{new Date(o.created_at).toLocaleString("en-IN")}
												</small>
											</div>
											<div className="row tracking">
												<Truck />
												<strong>Track order</strong> · {statusText(o.status)}
											</div>
											<Progress order={o} />
											<Summary cart={o} />
											<div className="row wrap my-3">
												<button
													type="button"
													className="chip"
													disabled={busy}
													onClick={() => reorder(o)}
												>
													<RotateCcw />
													Reorder
												</button>
												<CopySummary cart={o} />
											</div>
											{["PLACED", "ACCEPTED", "PREPARING"].includes(
												o.status,
											) && (
												<button
													type="button"
													className="link"
													disabled={busy}
													onClick={() =>
														act(async () => {
															if (!window.confirm("Cancel this order?")) return;
															await client.tool("cancel_order", {
																order_id: o.order_id,
															});
															await refresh();
														})
													}
												>
													Cancel order
												</button>
											)}
										</article>
									))}
								</>
							)}
						</div>
					</div>
				)}
			</main>
			<aside inert={drawer === "navigation"} className="cart">
				<header className="row">
					<ShoppingBag />
					<strong>Your cart</strong>
					<span>{count}</span>
					{close}
				</header>
				<div className="cartbody">
					{active && (
						<button
							type="button"
							className="tracking row"
							onClick={() => go("My orders")}
						>
							<Truck />
							Order · {statusText(active.status)}
						</button>
					)}
					{!cart.items.length ? (
						<div className="empty">
							<span>
								<ShoppingBag size={38} />
							</span>
							<h3>Your cart is empty</h3>
							<p>Ask Genie for ideas or explore restaurants nearby.</p>
							<button
								type="button"
								className="link"
								onClick={() => go("Explore")}
								disabled={!profile}
							>
								Browse menus <ArrowRight />
							</button>
						</div>
					) : (
						cart.items.map((item) => (
							<div className="line" key={item.dish_id}>
								<div className="row">
									<Photo name={item.name} />
									<div>
										<strong>{item.name}</strong>
										<small>{item.restaurant_name}</small>
										<small>
											{item.veg_type} · {money(item.price)} each
										</small>
									</div>
								</div>
								<div className="row justify-between">
									<div className="stepper row">
										{[-1, 1].map((n) => (
											<button
												type="button"
												key={n}
												aria-label={
													(n > 0 ? "Increase " : "Decrease ") + item.name
												}
												disabled={busy}
												onClick={() =>
													mutate("update_cart", {
														dish_id: item.dish_id,
														quantity: item.quantity + n,
													})
												}
											>
												{n > 0 ? (
													<Plus />
												) : item.quantity === 1 ? (
													<Trash2 />
												) : (
													<Minus />
												)}
											</button>
										))}
										<b>{item.quantity}</b>
									</div>
									<strong>{money(item.price * item.quantity)}</strong>
								</div>
							</div>
						))
					)}
				</div>
				{!!cart.items.length && (
					<div className="bottom">
						<Budget cart={cart} profile={current} />
						<div className="row justify-between">
							<CopySummary cart={cart} />
							<button
								type="button"
								className="link"
								disabled={busy}
								onClick={() => mutate("clear_cart")}
							>
								Clear cart
							</button>
						</div>
						<small>
							<Clock /> Estimated {cart.eta_minutes} min
						</small>
						<div className="row justify-between">
							<h3>Total</h3>
							<h3>{money(cart.total)}</h3>
						</div>
						<button
							type="button"
							className="primary"
							disabled={busy}
							onClick={() =>
								act(async () =>
									review(await client.tool<Preview>("preview_order")),
								)
							}
						>
							Review order <ArrowRight />
						</button>
					</div>
				)}
				<button
					type="button"
					className="preferences"
					onClick={() => go("Preferences")}
				>
					<small>
						<SlidersHorizontal /> {diets[current.diet]} ·{" "}
						{money(current.budget)} budget
					</small>
					{!!current.allergens.length && (
						<small>Excluding {current.allergens.join(", ")}</small>
					)}
				</button>
			</aside>
			<dialog
				ref={dialog}
				onCancel={() => review(undefined)}
				aria-label="Order confirmation"
			>
				{preview && (
					<>
						<h2>{preview.second ? "Confirm again" : "Review your order"}</h2>
						<p>
							{current.address} {current.city} · ~{preview.eta_minutes} min
						</p>
						<Summary cart={preview} />
						<Expiry
							preview={preview}
							expire={() => {
								review(undefined);
								fail("Your preview expired. Review your cart to continue.");
							}}
						/>
						{preview.total > current.budget && (
							<p>
								Above your {money(current.budget)} budget. Confirm only if you
								approve the higher total.
							</p>
						)}
						{preview.total > 2000 && (
							<p>Orders over ₹2,000 require two approvals.</p>
						)}
						<small>Simulated order · No payment will be taken.</small>
						<div className="row">
							<button
								type="button"
								disabled={busy}
								className="bordered"
								onClick={() => review(undefined)}
							>
								Back
							</button>
							<button
								type="button"
								className="primary"
								disabled={busy}
								onClick={() => place(preview)}
							>
								{preview.second ? "Confirm again" : "Confirm order"}
							</button>
						</div>
					</>
				)}
			</dialog>
		</div>
	);
}
function Summary({ cart }: { cart: Cart }) {
	return (
		<div className="summary">
			{cart.items.map((d) => (
				<div key={d.dish_id || d.id} className="row justify-between">
					<span>
						{d.quantity} × {d.name}
					</span>
					<b>{money(d.price * d.quantity)}</b>
				</div>
			))}
			<h3 className="row justify-between">
				Total <span>{money(cart.total)}</span>
			</h3>
		</div>
	);
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
