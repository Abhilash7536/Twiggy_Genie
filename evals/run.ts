import { readFile, writeFile } from "node:fs/promises";
import { score } from "./score.js";
type Row = Record<string, any>;
const base = (process.env.EVAL_BASE_URL || "http://localhost:3000").replace(
	/\/$/,
	"",
);
const intents: Row[] = JSON.parse(await readFile("data/intents.json", "utf8"));
const results: Row[] = [];
async function post(path: string, body: Row, token?: string) {
	const res = await fetch(base + path, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			...(token ? { Authorization: "Bearer " + token } : {}),
		},
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(120000),
	});
	if (!res.ok) throw Error(path + " HTTP " + res.status);
	return res;
}
for (const intent of intents) {
	const result: Row = {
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
		const events: Row[] = stream
			.split(/\r?\n/)
			.filter((x) => x.startsWith("data:"))
			.map((x) => JSON.parse(x.slice(5)));
		const done = events.find((x) => x.type === "done");
		result.tools = events.filter((x) => x.type === "tool").map((x) => x.name);
		result.provider = done?.provider;
		result.model = done?.model;
		result.costUsd = done?.costUsd ?? null;
		const cart = await (await post("/api/tools/view_cart", {}, token)).json();
		const { orders } = await (
			await post("/api/tools/list_orders", {}, token)
		).json();
		Object.assign(result, score(intent, events, cart, orders), {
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
	evaluation:
		real >= 25 && results.every((x) => x.provider !== "local")
			? "Gemini run"
			: "Diagnostic only. Real-agent requirement pending.",
	passed,
	taskSuccessPercent: (100 * passed) / results.length,
	violations: results.reduce((n, x) => n + x.violations.length, 0),
	measuredTurns: times.length,
	averageToolCalls: mean(
		results.filter((x) => x.tools).map((x) => x.tools.length),
	),
	averageLatencyMs: mean(times),
	p95LatencyMs: times[Math.ceil(0.95 * times.length) - 1] ?? null,
	estimatedCostUsd: results.every((x) => x.costUsd != null)
		? results.reduce((n, x) => n + x.costUsd, 0)
		: null,
};
const md = [
	"# Evaluation results",
	"",
	...Object.entries(summary).map(
		([k, v]) => "- " + k + " = " + (v ?? "unavailable"),
	),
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
	"evals/eval-results.json",
	JSON.stringify({ summary, results }, null, 2),
);
await writeFile("evals/eval-results.md", md + "\n");
console.log(summary);
if (
	passed !== results.length ||
	real < 25 ||
	results.some((x) => x.provider === "local")
)
	process.exitCode = 1;
