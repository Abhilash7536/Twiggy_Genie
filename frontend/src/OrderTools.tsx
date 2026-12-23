import { useState, useEffect } from "react";
import { Copy, Clock } from "lucide-react";
import type { Cart, Order, Profile, Preview } from "./api";
import { money } from "./Food";

export function CopySummary({ cart }: { cart: Cart }) {
	const [status, set] = useState("Copy summary");
	const text = [
		...cart.items.map(
			(i) => i.quantity + " × " + i.name + " · " + money(i.quantity * i.price),
		),
		"Total " + money(cart.total) + " · " + cart.eta_minutes + " min",
	].join("\n");
	return (
		<button
			type="button"
			className="chip"
			onClick={async () => {
				try {
					await navigator.clipboard.writeText(text);
					set("Copied!");
					setTimeout(() => set("Copy summary"), 1800);
				} catch {
					window.prompt("Copy this summary", text);
				}
			}}
		>
			<Copy />
			{status}
		</button>
	);
}
export function Budget({ cart, profile }: { cart: Cart; profile: Profile }) {
	const diff = profile.budget - cart.total;
	return (
		<div className={diff < 0 ? "accent" : "veg"}>
			<div className="row justify-between text-sm">
				<b>
					{money(Math.abs(diff))} {diff < 0 ? "over" : "left"}
				</b>
				<small>{money(profile.budget)} budget</small>
			</div>
			<progress
				value={cart.total}
				max={profile.budget}
				aria-label="Budget used"
			/>
		</div>
	);
}
export function Progress({ order }: { order: Order }) {
	const steps = [
		"PLACED",
		"ACCEPTED",
		"PREPARING",
		"OUT_FOR_DELIVERY",
		"DELIVERED",
	];
	const index = steps.indexOf(order.status);
	return index >= 0 ? (
		<>
			<div className="route" aria-hidden="true">
				{steps.map((step, i) => (
					<span
						key={step}
						className={
							i < index || index === 4 ? "past" : i === index ? "moving" : ""
						}
					/>
				))}
			</div>
			<small>
				{index === 4
					? "Delivered"
					: "Estimated delivery in " +
						order.eta_minutes +
						" min from placement"}
			</small>
		</>
	) : null;
}
export function Expiry({
	preview,
	expire,
}: {
	preview: Preview;
	expire: () => void;
}) {
	const [now, set] = useState(Date.now);
	const left = Math.ceil((Date.parse(preview.expires_at) - now) / 1000);
	useEffect(() => {
		if (left <= 0) {
			expire();
			return;
		}
		const timer = setTimeout(() => set(Date.now()), 1000);
		return () => clearTimeout(timer);
	}, [left, expire]);
	return (
		<small>
			<Clock />
			Review expires in {Math.floor(left / 60)}:
			{String(left % 60).padStart(2, "0")}
		</small>
	);
}
