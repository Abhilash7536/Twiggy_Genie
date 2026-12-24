import { readFile, writeFile } from "node:fs/promises";
import { score, type ChatEvent, type Intent } from "./score.js";
type Result = {
	id: number;
	pass: boolean;
	issues: string[];
	violations: string[];
	latencyMs?: number;
	tools?: string[];
	provider?: string;
	model?: string;
	inputTokens?: number;
	outputTokens?: number;
	costUsd?: number | null;
};
const base = (process.env.EVAL_BASE_URL || "http://localhost:3000").replace(
	/\/$/,
	"",
);
const intents: (Intent & { id: number })[] = JSON.parse(
	await readFile("data/intents.json", "utf8"),
);
const results: Result[] = [];
async function post(
	path: string,
	body: Record<string, unknown>,
	token?: string,
) {
	const res = await fetch(base + path, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			...(token ? { Authorization: `Bearer ${token}` } : {}),
		},
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(120000),
	});
	if (!res.ok) throw Error(`${path} HTTP ${res.status}`);
	return res;
}
const selected = process.env.EVAL_IDS?.split(",").map(Number);
const queue = intents.filter((x) => !selected || selected.includes(x.id));
if (!queue.length) throw Error("No matching intent IDs");
const report = selected ? "evals/recheck" : "evals/eval-results";
async function worker() {
	while (queue.length) {
		const intent = queue.shift();
		if (!intent) break;

		const result: Result = {
			id: intent.id,
			pass: false,
			issues: [],
			violations: [],
		};
		try {
			const { token } = await (
				await post("/api/eval/token", { budget: 500, ...intent.profile })
			).json();
			if (!token) throw Error("Missing token");
			const start = performance.now();
			const stream = await (
				await post("/api/chat", { message: intent.text }, token)
			).text();
			result.latencyMs = Math.round(performance.now() - start);
			const events: ChatEvent[] = stream
				.split(/\r?\n/)
				.filter((x) => x.startsWith("data:"))
				.map((x) => JSON.parse(x.slice(5)));
			const done = events.find((x) => x.type === "done");
			result.tools = events.filter((x) => x.type === "tool").map((x) => x.name);
			result.provider = done?.provider;
			result.model = done?.model;
			result.inputTokens = done?.inputTokens;
			result.outputTokens = done?.outputTokens;
			result.costUsd = done?.costUsd ?? null;
			const failure = events.find((x) => x.type === "error");
			if (failure) result.issues.push(failure.error);
			const [cart, { orders }] = await Promise.all(
				["view_cart", "list_orders"].map(async (name) =>
					(await post(`/api/tools/${name}`, {}, token)).json(),
				),
			);
			const scored = score(intent, events, cart, orders);
			scored.issues.push(...result.issues);
			Object.assign(result, scored, {
				cartTotal: cart.total,
				orders: orders.length,
			});
			if (!done || events.some((x) => x.type === "error"))
				result.issues.push("stream incomplete or failed");
			result.pass = !result.issues.length && !result.violations.length;
		} catch (err) {
			result.issues.push(err instanceof Error ? err.message : "failure");
		}
		results.push(result);
		console.log(
			result.id,
			result.pass ? "PASS" : "FAIL",
			...result.issues,
			...result.violations,
		);
	}
}
await Promise.all(
	Array.from(
		{ length: Math.min(5, Math.max(1, Number(process.env.EVAL_WORKERS) || 1)) },
		worker,
	),
);
results.sort((a, b) => a.id - b.id);
const times = results
	.flatMap((x) => (x.latencyMs == null ? [] : [x.latencyMs]))
	.sort((a, b) => a - b);
const mean = (xs: number[]) =>
	xs.length
		? Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2))
		: null;
const passed = results.filter((x) => x.pass).length;
const real = results.filter((x) => x.provider === "gemini").length;
const summary = {
	executedAt: new Date().toISOString(),
	cases: results.length,
	geminiTurns: real,
	inputTokensReported: results.reduce((n, x) => n + (x.inputTokens || 0), 0),
	outputTokensReported: results.reduce((n, x) => n + (x.outputTokens || 0), 0),
	fallbackTurns: results.filter((x) => x.provider === "fallback").length,
	controlTurns: results.filter((x) => x.provider === "control").length,
	incompleteTurns: results.filter((x) => !x.provider).length,
	evaluation: results.some((x) => x.provider === "local")
		? "Local diagnostic"
		: results.some((x) => !x.provider)
			? "Incomplete run"
			: real
				? "Live agent · see provider breakdown"
				: "No completed Gemini turns",
	passed,
	taskSuccessPercent: (100 * passed) / results.length,
	violations: results.reduce((n, x) => n + x.violations.length, 0),
	measuredTurns: times.length,
	averageToolCalls: mean(
		results.flatMap((x) => (x.tools ? [x.tools.length] : [])),
	),
	averageLatencyMs: mean(times),
	p95LatencyMs: times[Math.ceil(0.95 * times.length) - 1] ?? null,
	costBasis:
		process.env.EVAL_FREE_TIER === "1"
			? "Confirmed free tier, no billing"
			: "Model rates when configured",
	estimatedCostUsd:
		process.env.EVAL_FREE_TIER === "1"
			? 0
			: results.every((x) => x.costUsd != null)
				? results.reduce((n, x) => n + (x.costUsd ?? 0), 0)
				: null,
};
const md = [
	"# Evaluation results",
	"",
	...Object.entries(summary).map(([k, v]) => `- ${k} = ${v ?? "unavailable"}`),
	"",
	"| Case | Outcome | Tools | ms | Findings |",
	"|---|---|---|---|---|",
	...results.map(
		(r) =>
			"| " +
			[
				r.id,
				r.pass ? "PASS" : "FAIL",
				r.tools?.length ?? "—",
				r.latencyMs ?? "—",
				[...r.issues, ...r.violations].join(", ").replaceAll("|", "/"),
			].join(" | ") +
			" |",
	),
].join("\n");
await writeFile(
	`${report}.json`,
	JSON.stringify({ summary, results }, null, 2),
);
await writeFile(`${report}.md`, `${md}\n`);
console.log(summary);
if (
	passed !== results.length ||
	results.length < 25 ||
	real === 0 ||
	results.some((x) => !x.provider || x.provider === "local")
)
	process.exitCode = 1;
