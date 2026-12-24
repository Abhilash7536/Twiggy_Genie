// Run against a local build with Supabase configured. Never send real mail.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const origin = process.env.UI_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
	const page = await browser.newPage({
		viewport: { width: Number(process.env.TEST_WIDTH || 390), height: 844 },
	});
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
			if (path === "recover") {
				assert.equal(req.method(), "POST");
				assert.equal(req.postDataJSON().email, "test@example.com");
				assert.equal(
					url.searchParams.get("redirect_to"),
					"https://twiggy-genie-production-7ae01097.up.railway.app/",
				);
				assert(!Object.hasOwn(req.postDataJSON(), "password"));
				if (calls.filter((c) => c === "recover").length === 2)
					return route.fulfill({
						status: 429,
						json: {
							error_code: "over_email_send_rate_limit",
							msg: "Please retry after 14 seconds.",
						},
					});
				return route.fulfill({ json: {} });
			}
			if (path === "user") {
				assert.equal(
					req.headers().authorization,
					"Bearer recovery.mock.access",
				);
				if (req.method() === "PUT") {
					assert.equal(req.postDataJSON().password, "12345678");
					assert(!Object.hasOwn(req.postDataJSON(), "confirmPassword"));
				} else assert.equal(req.method(), "GET");
				return route.fulfill({
					json: { id: "recovering", email: "test@example.com" },
				});
			}
			if (path === "logout") return route.fulfill({ status: 204 });
			if (path === "signup") {
				assert.equal(req.postDataJSON().password, "example-password");
				assert(!Object.hasOwn(req.postDataJSON(), "confirmPassword"));
			}
			if (path === "signup" || path === "resend") {
				assert.equal(
					url.searchParams.get("redirect_to"),
					`${new URL(origin).origin}/`,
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
	const button = (name) => page.getByRole("button", { name, exact: true });
	await button("Request a new password reset link").click();
	await button("← Back to sign in").click();
	await button("Forgot password?").click();
	assert.equal(await page.locator("input[type=password]").count(), 0);
	await page.getByLabel("Email", { exact: true }).fill("test@example.com");
	await button("Send reset link").click();
	await page.getByText(/if an account exists/i).waitFor();
	const cooldown = page.getByRole("button", { name: /Try again in \d+s/i });
	assert(await cooldown.isDisabled());
	await page.clock.fastForward(61000);
	await button("Resend reset link").click();
	await page.getByText(/please wait before requesting/i).waitFor();
	assert.match(await cooldown.innerText(), /1[34]s/);
	assert.deepEqual(calls, ["recover", "recover"]);
	await button("← Back to sign in").click();
	assert(await button("Sign in").isEnabled());
	await page.goto(new URL("/?bad=1#type=recovery", origin).href);
	await page.getByRole("heading", { name: "Reset link expired" }).waitFor();
	assert.equal(await page.locator("input[type=password]").count(), 0);
	await page.getByRole("link", { name: "Request a new link" }).click();
	await button("Send reset link").waitFor();
	await page.goto(
		new URL(
			"/#access_token=recovery.mock.access&refresh_token=mock-refresh&expires_in=3600&token_type=bearer&type=recovery",
			origin,
		).href,
	);
	await page.getByRole("heading", { name: "Set a new password" }).waitFor();
	assert.equal(new URL(page.url()).hash, "");
	assert(
		!(await page.evaluate(() =>
			JSON.stringify(localStorage).includes("recovery.mock.access"),
		)),
	);
	const first = page.getByLabel("Password", { exact: true });
	const second = page.getByLabel("Confirm password", { exact: true });
	await page.getByText(/use at least 8 characters/i).waitFor();
	await first.fill("1234567");
	await second.fill("1234567");
	await button("Update password").click();
	assert(await first.evaluate((el) => !el.validity.valid));
	await first.fill("12345678");
	await second.fill("12345679");
	await button("Update password").click();
	await page.getByText(/passwords do not match/i).waitFor();
	assert.deepEqual(calls, ["recover", "recover", "user"]);
	await second.fill("12345678");
	await button("Update password").click();
	await page.getByRole("heading", { name: "Password updated" }).waitFor();
	await page.waitForFunction(() => !document.querySelector("input"));
	await page.getByRole("link", { name: "Sign in" }).click();
	await button("Forgot password?").waitFor();
	assert.deepEqual(calls, ["recover", "recover", "user", "user", "logout"]);
	console.log(
		"Reset request, Railway redirect, retry timer, invalid link, validated session, length, mismatch, save and sign-in passed",
	);
	calls.length = 0;
	await page.getByRole("button", { name: /Back/ }).click();
	await button("Create account").click();
	await page.getByLabel("Email", { exact: true }).fill("test@example.com");
	const password = page.getByLabel("Password", { exact: true });
	const confirmation = page.getByLabel("Confirm password", { exact: true });
	await page.getByText(/use at least 8 characters/i).waitFor();
	await password.fill("1234567");
	await confirmation.fill("1234567");
	await button("Create account").click();
	assert(await password.evaluate((el) => !el.validity.valid));
	assert.deepEqual(calls, []);
	await password.fill("example-password");
	await confirmation.fill("example-password ");
	assert.equal(await password.getAttribute("type"), "password");
	assert.equal(await confirmation.getAttribute("type"), "password");
	await button("Show password").click();
	assert.equal(await password.getAttribute("type"), "text");
	assert.equal(await confirmation.getAttribute("type"), "password");
	await button("Show confirmation password").click();
	await button("Hide password").click();
	assert.equal(await password.getAttribute("type"), "password");
	assert.equal(await confirmation.getAttribute("type"), "text");
	assert.equal(await password.inputValue(), "example-password");
	await button("Create account").click();
	await page.getByText(/passwords do not match/i).waitFor();
	assert.deepEqual(calls, []);
	assert(await confirmation.evaluate((el) => el === document.activeElement));
	await confirmation.fill("example-password");
	assert.equal(await page.getByText(/passwords do not match/i).count(), 0);
	await button("Show password").click();
	await button("Create account").click();
	const wait = page.getByRole("button", { name: /Try again in \d+s/i });
	await wait.waitFor();
	assert(await wait.isDisabled());
	assert(await button("Sign in").isEnabled());
	assert.equal(await confirmation.count(), 0);
	assert.equal(await password.getAttribute("type"), "password");
	await password.fill("example-password");
	await button("Show password").click();
	assert.equal(await password.getAttribute("type"), "text");
	await button("Hide password").click();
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
		"Password confirmation, visibility, signup, redirect, countdown, resend, unconfirmed login and profile passed",
	);
} finally {
	await browser.close();
}
