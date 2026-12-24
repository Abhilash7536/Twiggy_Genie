// Run against a local build with Supabase configured. Never send real mail.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const origin = process.env.UI_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
	const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
	page.setDefaultTimeout(14000);
	const calls = [];
	let attempt = 0;
	await page.clock.install();
	await page.route("**/*", async (route) => {
		const req = route.request(),
			url = new URL(req.url());
		if (url.pathname.startsWith("/auth/v1/")) {
			const path = url.pathname.split("/").at(-1);
			calls.push(path);
			if (path === "signup" || path === "resend") {
				assert.equal(
					url.searchParams.get("redirect_to"),
					new URL(origin).origin + "/",
				);
				if (path === "resend") {
					assert.equal(req.postDataJSON().type, "signup");
					return route.fulfill({
						status: 429,
						json: {
							error_code: "over_email_send_rate_limit",
							msg: "For security purposes, you can only request this after 16 seconds.",
						},
					});
				}
				return route.fulfill({
					json: { id: "test", email: "test@example.com", identities: [{}] },
				});
			}
			if (path === "token") {
				if (++attempt === 1)
					return route.fulfill({
						status: 400,
						json: {
							error_code: "email_not_confirmed",
							msg: "Email not confirmed",
						},
					});
				return route.fulfill({
					json: {
						access_token: "test.mock.access",
						refresh_token: "test-refresh",
						expires_in: 3600,
						token_type: "bearer",
						user: { id: "test", email: "test@example.com" },
					},
				});
			}
			return route.abort();
		}
		if (url.pathname === "/api/profile")
			return route.fulfill({ json: { profile: null } });
		if (url.origin === new URL(origin).origin) return route.continue();
		return route.abort();
	});
	await page.goto(
		new URL("/#error=access_denied&error_code=otp_expired", origin).href,
	);
	await page.getByText(/invalid or expired/i).waitFor();
	await page
		.getByRole("button", { name: "Resend confirmation email" })
		.waitFor();
	await page.getByRole("button", { name: /Back/ }).click();
	const button = (name) => page.getByRole("button", { name, exact: true });
	await button("Create account").click();
	await page.getByLabel("Email", { exact: true }).fill("test@example.com");
	await page.getByLabel("Password", { exact: true }).fill("example-password");
	await button("Create account").click();
	const wait = page.getByRole("button", { name: /Try again in \d+s/i });
	await wait.waitFor();
	assert(await wait.isDisabled());
	assert(await button("Sign in").isEnabled());
	await button("Sign in").click();
	await page.getByText(/confirm your email first/i).waitFor();
	await page.clock.fastForward(61000);
	await button("Resend confirmation email").click();
	await wait.waitFor();
	assert.match(await wait.innerText(), /1[56]s/);
	await page.clock.fastForward(17000);
	await button("Resend confirmation email").waitFor();
	assert.deepEqual(calls, ["signup", "token", "resend"]);
	assert(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	);
	await button("Sign in").click();
	await page.getByRole("heading", { name: "Your preferences" }).waitFor();
	assert.deepEqual(calls, ["signup", "token", "resend", "token"]);
	console.log(
		"Mobile signup, redirect, countdown, resend, unconfirmed login and profile passed",
	);
} finally {
	await browser.close();
}
