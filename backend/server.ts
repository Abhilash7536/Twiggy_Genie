import { weatherRoute } from "./extras.ts";
import { groupOrder } from "./group.ts";
import { storageMode } from "./storage.ts";
import express, { type Response, type ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { setTimeout as pause } from "node:timers/promises";
import {
	getProfile,
	chatCity,
	changeChatCity,
	saveProfile,
	createEval,
	resolveEval,
	append,
	history,
	resetHistory,
	pending,
	setPending,
} from "./commerce.ts";
import { invoke, makeMcp, safeError } from "./tools.ts";
import { runAgent } from "./agent.ts";

export const app = express();
const url = process.env.VITE_SUPABASE_URL,
	key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const auth =
	url && key
		? createClient(url, key, {
				auth: { persistSession: false, autoRefreshToken: false },
			}).auth
		: null;
const origins = (process.env.WEB_ORIGIN || "http://localhost:5173")
	.split(",")
	.map((x) => x.trim());
if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
app.use(
	helmet({
		contentSecurityPolicy: {
			directives: {
				"connect-src": ["'self'", ...(url ? [url] : [])],
				"img-src": ["'self'", "https:", "data:"],
			},
		},
	}),
);
app.use((req, res, next) => {
	const origin = req.get("origin");
	if (
		origin &&
		!origins.includes(origin) &&
		origin !== "http://localhost:3000" &&
		origin !== "http://127.0.0.1:3000"
	)
		return void res.sendStatus(403);
	next();
});
app.use(
	cors({ origin: true, exposedHeaders: ["mcp-session-id"] }),
	express.json({ limit: "64kb" }),
);
app.get("/health", (_, res) => {
	res.json({
		ok: true,
		storage: storageMode(process.env),
		model: process.env.GEMINI_API_KEY ? "gemini" : "local",
	});
});
app.use(express.static("frontend/dist"));
app.use(["/api", "/mcp"], (_, res, next) => {
	res.set("Cache-Control", "no-store");
	next();
});
app.post(
	"/api/eval/token",
	rateLimit({ windowMs: 60000, limit: 100 }),
	async (req, res) => {
		res.json({ token: await createEval(req.body) });
	},
);
app.use(["/api", "/mcp"], async (req, res, next) => {
	const token = req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
	let uid: string | undefined;
	if (token?.startsWith("tg_")) uid = await resolveEval(token);
	else if (token && auth && token.split(".").length === 3)
		uid = (await auth.getUser(token)).data.user?.id;
	if (!uid)
		return void res
			.status(401)
			.set("WWW-Authenticate", "Bearer")
			.json({ error: "Sign in again." });
	res.locals = { uid, token };
	next();
});
app.post(
	"/api/group",
	rateLimit({ windowMs: 60000, limit: 120 }),
	async (req, res) => {
		res.json(await groupOrder(res.locals.uid, req.body));
	},
);
weatherRoute(app);
app.get("/api/profile", async (_, res) => {
	res.json({ profile: await getProfile(res.locals.uid) });
});
app.put("/api/profile", async (req, res) => {
	res.json({ profile: await saveProfile(res.locals.uid, req.body) });
});
app.get("/api/history", async (_, res) => {
	res.json({ messages: await history(res.locals.uid) });
});
app.delete("/api/history", async (_, res) => {
	await resetHistory(res.locals.uid);
	res.json({ messages: [] });
});
app.post("/api/tools/:name", async (req, res) => {
	res.json(await invoke(res.locals.uid, req.params.name, req.body ?? {}));
});
app.post("/mcp", async (req, res) => {
	const server = makeMcp(res.locals.uid);
	const transport = new StreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true,
	});
	res.once("close", () => {
		void server.close();
	});
	await server.connect(transport);
	await transport.handleRequest(req, res, req.body);
});
app.all("/mcp", (_, res) => {
	res.set("Allow", "POST").sendStatus(405);
});
export async function connect(token: string) {
	const client = new Client({ name: "genie-web", version: "1.0.0" });
	const target = new URL(
		"http://127.0.0.1:" + (process.env.PORT || 3000) + "/mcp",
	);
	await client.connect(
		new StreamableHTTPClientTransport(target, {
			requestInit: { headers: { Authorization: "Bearer " + token } },
		}),
	);
	return client;
}
function stream(res: Response) {
	res.set({
		"Content-Type": "text/event-stream",
		"X-Accel-Buffering": "no",
		"Cache-Control": "no-cache, no-transform",
	});
	res.flushHeaders();
	return (obj: unknown) => {
		if (!res.destroyed) res.write("data: " + JSON.stringify(obj) + "\n\n");
	};
}
app.get("/api/tracking", async (_, res) => {
	const send = stream(res);
	let last = "";
	for (let i = 0; i < 300 && !res.destroyed; i++) {
		const orders = await invoke(res.locals.uid, "list_orders", {});
		const current = (orders.orders as Record<string, unknown>[])[0];
		if (current && JSON.stringify(current) !== last) {
			send(current);
			last = JSON.stringify(current);
		} else if (i % 5 === 0) res.write(": keepalive\n\n");
		await pause(3000);
	}
	res.end();
});
const busy = new Set<string>();
app.post(
	"/api/chat",
	rateLimit({ windowMs: 60000, limit: 90 }),
	async (req, res) => {
		const message = z.string().trim().min(1).max(2000).parse(req.body?.message);
		const { uid, token } = res.locals;
		let profile = await getProfile(uid);
		if (!profile) throw Error("Complete your profile first.");
		if (busy.has(uid))
			return void res
				.status(409)
				.json({ error: "Wait for the previous message." });
		busy.add(uid);
		const send = stream(res);
		let client: Client | undefined;
		try {
			const target = chatCity(message);
			if (target) {
				const reply = async (text: string) => {
					await append(uid, "user", message);
					await append(uid, "assistant", text);
					send({ type: "text", text });
					send({
						type: "done",
						provider: "control",
						model: "control",
						toolCalls: 0,
						inputTokens: 0,
						outputTokens: 0,
						costUsd: 0,
					});
				};
				if (!target.city)
					return await reply(
						"Choose Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune.",
					);
				const updated = await changeChatCity(uid, target.city);
				if (!updated)
					return await reply(
						"Your cart still has items from " +
							profile.city +
							". Clear it or finish checkout before switching to " +
							target.city +
							".",
					);
				profile = updated;
				send({
					type: "profile",
					city: profile.city,
					lat: profile.lat,
					lng: profile.lng,
				});
				if (target.only)
					return await reply(
						"Your delivery city is " +
							profile.city +
							". What would you like to find?",
					);
			}
			const c = await connect(token);
			client = c;
			const tools = (await c.listTools()).tools;
			const previous = await history(uid);
			const prior = await pending(uid);
			await append(uid, "user", message);
			let answer = "";
			const metrics = await runAgent({
				message,
				profile,
				history: previous,
				pending: prior,
				tools,
				async call(name, args) {
					if (res.destroyed) throw Error("Chat disconnected");
					const response = await c.callTool({ name, arguments: args });
					if (response.isError || !response.structuredContent) {
						const error = String(
							(response.content as { text?: string }[])?.[0]?.text ||
								"Tool failed",
						).slice(0, 240);
						send({ type: "tool", name, args, result: { error } });
						throw Error(error);
					}
					const result = response.structuredContent as Record<string, unknown>;
					if (name === "preview_order" || name === "place_order")
						await setPending(uid, result.confirmation_id ? result : null);
					send({ type: "tool", name, args, result });
					return result;
				},
				suggest(dishes) {
					send({ type: "suggestions", dishes });
				},
				emit(event) {
					answer += event.text;
					send(event);
				},
			});
			if (answer) await append(uid, "assistant", answer);
			send({ type: "done", ...metrics });
		} catch (e) {
			send({ type: "error", error: safeError(e) });
		} finally {
			busy.delete(uid);
			res.end();
			await client?.close();
		}
	},
);
app.use(((err, _req, res, _next) => {
	if (res.headersSent) return res.end();
	res.status(400).json({ error: safeError(err) });
}) as ErrorRequestHandler);
