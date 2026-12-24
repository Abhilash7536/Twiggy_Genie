import { useState, useEffect } from "react";
import { Copy, Users, RefreshCw, Plus, Minus } from "lucide-react";
import { message, type Api, type Dish } from "./api";
import { money } from "./Food";
import "./group.css";

type Choice = Pick<Dish, "id" | "name" | "price" | "restaurant_name">;
type Room = {
	invite: string;
	host: boolean;
	city: string;
	revision: string;
	expires_at: string;
	menu: (Choice & Pick<Dish, "veg_type" | "allergens" | "jain_friendly">)[];
	picks: (Choice & { mine: number; quantity: number; available: boolean })[];
};

function inviteURL(id?: string) {
	const url = new URL(location.href);
	if (id) url.searchParams.set("group", id);
	else url.searchParams.delete("group");
	return url;
}

export function Group({
	client,
	onImported,
}: {
	client: Api;
	onImported: () => Promise<void> | void;
}) {
	const [room, setRoom] = useState<Room>();
	const [busy, lock] = useState(false),
		[error, fail] = useState(""),
		[note, tell] = useState("");
	const [search, filter] = useState("");
	useEffect(() => {
		let active = true;
		const invite = new URLSearchParams(location.search).get("group");
		if (invite) {
			lock(true);
			client
				.json<Room>("group", { action: "view", invite })
				.then((r) => {
					if (active) setRoom(r);
				})
				.catch((e) => {
					if (active) fail(message(e));
				})
				.finally(() => {
					if (active) lock(false);
				});
		}
		return () => {
			active = false;
		};
	}, [client]);
	async function run(action: string, args: object = {}) {
		lock(true);
		fail("");
		tell("");
		try {
			const data = await client.json<Room | { closed: true }>("group", {
				action,
				...(room && action !== "create" ? { invite: room.invite } : {}),
				...args,
			});
			if ("closed" in data) {
				setRoom(undefined);
				history.replaceState(history.state, "", inviteURL());
				tell(
					action === "import"
						? "Picks added. Review the full cart before checkout."
						: "Invite closed.",
				);
				if (action === "import") await onImported();
			} else {
				setRoom(data);
				history.replaceState(history.state, "", inviteURL(data.invite));
				if (action === "set") tell("Picks saved.");
			}
		} catch (e) {
			if (message(e).startsWith("Invite closed")) {
				setRoom(undefined);
				history.replaceState(history.state, "", inviteURL());
			}
			fail(message(e));
		} finally {
			lock(false);
		}
	}
	function set(id: string, quantity: number) {
		void run("set", { dish_id: id, quantity });
	}
	const total =
		room?.picks.reduce((sum, p) => sum + p.quantity * p.price, 0) || 0;
	const menu =
		room?.menu.filter((d) =>
			`${d.name} ${d.restaurant_name}`
				.toLowerCase()
				.includes(search.trim().toLowerCase()),
		) || [];
	const link = room
		? `${location.origin + location.pathname}?group=${room.invite}`
		: "";
	return (
		<section className="group-order">
			<h1 className="row">
				<Users className="accent" />
				Group order
			</h1>
			{!room ? (
				<>
					<p>
						Invite friends to choose dishes together. You review the picks and
						check out from your cart.
					</p>
					<button
						type="button"
						disabled={busy}
						className="primary"
						onClick={() => run("create")}
					>
						{busy ? "Opening…" : "Start or resume a group"}
					</button>
				</>
			) : (
				<>
					<p>
						{room.city} · {room.host ? "You’re hosting" : "You’re a guest"} ·
						Link expires at{" "}
						{new Date(room.expires_at).toLocaleTimeString([], {
							hour: "2-digit",
							minute: "2-digit",
						})}
					</p>
					{room.host && (
						<>
							<p>
								Anyone signed in with this link can suggest dishes for up to two
								hours. Share it privately.
							</p>
							<div className="row">
								<input
									readOnly
									aria-label="Group invite link"
									onFocus={(e) => e.target.select()}
									value={link}
								/>
								<button
									type="button"
									className="bordered"
									onClick={async () => {
										try {
											await navigator.clipboard.writeText(link);
											tell("Link copied.");
										} catch {
											tell("Select and copy the link manually.");
										}
									}}
								>
									<Copy />
									Copy
								</button>
							</div>
						</>
					)}
					<div className="row justify-between">
						<h3>
							{room.host ? "Group picks" : "Your picks"} · {money(total)}
						</h3>
						<button
							type="button"
							className="chip"
							disabled={busy}
							onClick={() => run("view")}
						>
							<RefreshCw />
							Refresh
						</button>
					</div>
					{!room.picks.length && <p>No picks yet. Choose a dish below.</p>}
					{room.picks.map((d) => (
						<div className="group-line" key={d.id}>
							<div>
								<strong>
									{d.quantity} × {d.name}
								</strong>
								<small>
									{d.restaurant_name} · {money(d.price * d.quantity)}
								</small>
								{!d.available && <em>Unavailable for this group</em>}
							</div>
							{d.mine > 0 && (
								<div className="row">
									<button
										type="button"
										className="chip"
										disabled={busy}
										aria-label={`Remove one ${d.name}`}
										onClick={() => set(d.id, d.available ? d.mine - 1 : 0)}
									>
										<Minus />
									</button>
									{d.mine} yours
									<button
										type="button"
										className="chip"
										aria-label={`Add one ${d.name}`}
										disabled={busy || d.mine >= 10 || !d.available}
										onClick={() => set(d.id, d.mine + 1)}
									>
										<Plus />
									</button>
								</div>
							)}
						</div>
					))}
					{room.host ? (
						<div className="row wrap">
							<button
								type="button"
								className="primary"
								disabled={
									busy || !total || room.picks.some((d) => !d.available)
								}
								onClick={() => run("import", { revision: room.revision })}
							>
								Add picks to cart & close link
							</button>
							<button
								type="button"
								className="bordered"
								disabled={busy}
								onClick={() => {
									if (confirm("Discard all group picks and close this link?"))
										void run("close");
								}}
							>
								Discard group
							</button>
						</div>
					) : (
						<p>
							Your picks are saved for the host. Only the host can check out.
						</p>
					)}
				</>
			)}
			{error && <p role="alert">{error}</p>}
			{note && <small role="status">{note}</small>}
			{room && (
				<>
					<h3>Choose dishes</h3>
					<p>
						Filtered by the host’s, contributors’ and your dietary preferences.
						Check allergens with the restaurant.
					</p>
					<input
						type="search"
						aria-label="Search group menu"
						placeholder="Search dishes or restaurants"
						value={search}
						onChange={(e) => filter(e.target.value)}
					/>
					{!menu.length && <p>No matching dishes.</p>}
					<div className="group-menu">
						{menu.map((d) => {
							const mine = room.picks.find((p) => p.id === d.id)?.mine || 0;
							return (
								<div className="group-line" key={d.id}>
									<div>
										<strong>
											{d.name} · {money(d.price)}
										</strong>
										<small>
											{d.restaurant_name} ·{" "}
											{d.jain_friendly ? "Jain" : d.veg_type}
										</small>
										{d.allergens.length > 0 && (
											<small>Contains {d.allergens.join(", ")}</small>
										)}
									</div>
									<button
										type="button"
										className="chip"
										disabled={busy || mine >= 10}
										onClick={() => set(d.id, mine + 1)}
									>
										<Plus />
										{mine ? `${mine} yours` : "Add"}
									</button>
								</div>
							);
						})}
					</div>
				</>
			)}
		</section>
	);
}
