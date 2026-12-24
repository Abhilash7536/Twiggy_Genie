import { useEffect, useRef, useState } from "react";
import {
	ArrowUp,
	Mic,
	Sparkles,
	Volume2,
	LoaderCircle,
	ChevronRight,
	Check,
	ArrowUpRight,
} from "lucide-react";
import { motion } from "framer-motion";
import { diets, type Turn, type Profile } from "./api";
import { Cards, money, Photo, type AddProps } from "./Food";
type Recognition = {
	lang: string;
	start: () => void;
	abort: () => void;
	onresult: (evt: { results: { transcript: string }[][] }) => void;
	onerror: () => void;
	onend: () => void;
};
type RecCtor = new () => Recognition;
const voice = window as Window & {
	SpeechRecognition?: RecCtor;
	webkitSpeechRecognition?: RecCtor;
};
const activity: Record<string, string> = {
	search_restaurants: "Searched nearby menus",
	get_menu: "Checked menu",
	view_cart: "Checked cart",
	list_orders: "Checked order history",
	add_to_cart: "Added to cart",
	update_cart: "Updated cart",
	swap_cart_item: "Swapped dish",
	clear_cart: "Cleared cart",
	preview_order: "Prepared preview",
	place_order: "Checked order submission",
	track_order: "Checked delivery",
	cancel_order: "Cancelled order",
};
function describe(name: string) {
	return activity[name] || name.replaceAll("_", " ");
}
const RecognitionAPI = voice.SpeechRecognition || voice.webkitSpeechRecognition;
export function Chat({
	turns,
	profile,
	send,
	add,
	busy,
	tracking,
	onTrack,
	...prefs
}: {
	turns: Turn[];
	profile: Profile;
	send: (s: string) => void;
	tracking?: string;
	onTrack: () => void;
} & AddProps) {
	const [hindi, setHindi] = useState(false);
	const [draft, edit] = useState(""),
		[listening, record] = useState(false),
		[warning, explain] = useState("");
	const offer = useRef<HTMLDivElement>(null);
	const tail = useRef<HTMLDivElement>(null),
		rec = useRef<Recognition | null>(null);
	useEffect(() => {
		if (offer.current) offer.current.scrollIntoView({ block: "start" });
		else if (turns.length || tracking)
			tail.current?.scrollIntoView({ block: "nearest" });
	}, [turns, tracking]);
	useEffect(
		() => () => {
			rec.current?.abort();
			window.speechSynthesis?.cancel();
		},
		[],
	);
	function speak() {
		if (!RecognitionAPI)
			return explain(
				"Voice input isn’t available in this browser. Type in English or Hinglish instead.",
			);
		if (listening) {
			rec.current?.abort();
			return;
		}
		const r = new RecognitionAPI();
		rec.current = r;
		r.lang = hindi ? "hi-IN" : "en-IN";
		r.onresult = (e) => edit(e.results[0][0].transcript);
		r.onerror = () =>
			explain("Could not hear you. Check microphone access or type below.");
		r.onend = () => record(false);
		try {
			explain("");
			r.start();
			record(true);
		} catch {
			explain("Voice input unavailable. Type below.");
		}
	}
	const hour = Number(
		new Intl.DateTimeFormat("en-IN", {
			timeZone: "Asia/Kolkata",
			hour: "numeric",
			hourCycle: "h23",
		}).format(new Date()),
	);
	const meal =
		hour < 11
			? "breakfast"
			: hour < 16
				? "lunch"
				: hour < 18
					? "snack"
					: "dinner";
	const cap = money(Math.min(profile.budget, 300));
	const ideas = [
		["Spicy picks", "Find me a spicy dish under " + cap, "paneer"],
		["Light & fresh", "Show me salads for " + meal, "salad"],
		["Comfort food", "Find biryani within my budget", "biryani"],
	];
	return (
		<>
			<div className="scroller">
				<div className="inner">
					{!turns.length && (
						<motion.div
							initial={{ opacity: 0, y: 6 }}
							animate={{ opacity: 1, y: 0 }}
							className="intro"
						>
							<div className="row greeting">
								<Sparkles /> Hello, {profile.name?.split(" ")[0] || "foodie"}!
							</div>
							<h1>
								What are you <em>craving?</em>
							</h1>
							<p>
								Let’s find {meal} in {profile.city}. {diets[profile.diet]} ·{" "}
								{money(profile.budget)} budget
								{profile.allergens.length > 0
									? " · Excluding " +
										profile.allergens.join(", ").replaceAll("_", " ")
									: ""}
							</p>
							<div className="ideas">
								{ideas.map(([title, text, photo]) => (
									<button
										type="button"
										key={title}
										disabled={busy}
										onClick={() => send(text)}
									>
										<Photo name={photo} />
										<div>
											<strong>
												{title} <ArrowUpRight />
											</strong>
											<p>{text}</p>
										</div>
									</button>
								))}
							</div>
							<div className="row wrap">
								{[
									prefs.orders.length
										? "Show me my usual"
										: "Mujhe " + profile.budget + " ke andar khana chahiye",
									"What can arrive in 30 minutes?",
									"Something sweet under ₹150",
								].map((t) => (
									<button
										type="button"
										key={t}
										disabled={busy}
										className="chip"
										onClick={() => send(t)}
									>
										{t}
										<ChevronRight />
									</button>
								))}
							</div>
						</motion.div>
					)}
					{turns.map((t, i) => (
						<div
							key={t.role + "-" + String(i)}
							className={t.role}
							ref={
								i === turns.length - 1 && t.dishes?.[0]?.suggested_quantity
									? offer
									: undefined
							}
						>
							{t.role === "assistant" && (
								<div className="row">
									<Sparkles className="accent" />
									<strong>Genie</strong>
									{"speechSynthesis" in window && t.text && (
										<button
											type="button"
											className="icon"
											aria-label="Read aloud"
											onClick={() => {
												speechSynthesis.cancel();
												const utterance = new SpeechSynthesisUtterance(t.text);
												utterance.lang = hindi ? "hi-IN" : "en-IN";
												speechSynthesis.speak(utterance);
											}}
										>
											<Volume2 />
										</button>
									)}
								</div>
							)}
							{t.tools?.map((x, k) => (
								<small key={x + String(k)}>
									{x.endsWith(" failed") ? "×" : <Check className="veg" />}{" "}
									{describe(x)}
								</small>
							))}
							<div className="text">
								{t.text ? (
									t.role === "assistant" ? (
										t.text
											.split(/(\*\*[^*\n]+\*\*)/g)
											.map((part, i) =>
												i % 2 ? (
													<strong key={String(i) + part}>
														{part.slice(2, -2)}
													</strong>
												) : (
													part
												),
											)
									) : (
										t.text
									)
								) : (
									<LoaderCircle className="animate-spin" />
								)}
							</div>
							{!!t.dishes?.length && (
								<Cards
									{...prefs}
									profile={profile}
									items={t.dishes}
									add={(id) => {
										const qty = t.dishes?.find(
											(d) => d.id === id,
										)?.suggested_quantity;
										if (qty) send(`add ${qty} ${id}`);
										else add(id);
									}}
									busy={
										busy ||
										(i !== turns.length - 1 &&
											!!t.dishes[0]?.suggested_quantity)
									}
								/>
							)}
						</div>
					))}
					{tracking && (
						<button type="button" className="tracking row" onClick={onTrack}>
							{tracking}
							<ChevronRight />
						</button>
					)}
					<div ref={tail} />
				</div>
			</div>
			<footer>
				{turns.length > 0 && (
					<div className="row quick">
						{[
							"Less spicy",
							"Within my budget",
							"Make it two",
							"Show my cart",
							"Track my order",
						].map((t) => (
							<button
								key={t}
								className="chip"
								type="button"
								disabled={busy}
								onClick={() => send(t)}
							>
								{t}
							</button>
						))}
					</div>
				)}
				{warning && <p role="status">{warning}</p>}
				<form
					className="composer"
					onSubmit={(e) => {
						e.preventDefault();
						if (draft.trim() && !busy) {
							send(draft.trim());
							edit("");
						}
					}}
				>
					<input
						aria-label="Message Genie"
						placeholder="Ask Genie for a dish or cuisine…"
						value={draft}
						onChange={(e) => edit(e.target.value)}
						maxLength={1500}
					/>
					<button
						className="language"
						type="button"
						title="Switch voice language"
						aria-label="Hindi voice"
						aria-pressed={hindi}
						onClick={() => setHindi(!hindi)}
					>
						{hindi ? "हि" : "EN"}
					</button>
					{
						<button
							type="button"
							className="icon"
							aria-label="Voice input"
							aria-pressed={listening}
							onClick={speak}
						>
							<Mic />
						</button>
					}
					<button
						type="submit"
						className="primary"
						aria-label="Send message"
						disabled={!draft.trim() || busy}
					>
						{busy ? <LoaderCircle className="animate-spin" /> : <ArrowUp />}
					</button>
				</form>
				<small>
					{listening ? "Listening…" : "English or Hinglish · Simulated orders"}
				</small>
			</footer>
		</>
	);
}
