import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM_PATH || undefined,
});
const url = process.env.UI_URL || "http://127.0.0.1:3000";
try {
	const errors = [];
	for (const width of [1360, 390]) {
		const page = await browser.newPage({ viewport: { width, height: 850 } });
		page.setDefaultTimeout(60000);
		page.on("request", (req) => {
			if (new URL(req.url()).pathname === "/api/lab")
				errors.push("Retired playground requested");
		});
		const layout = async () =>
			assert(
				await page.evaluate(
					() =>
						document.documentElement.scrollWidth <= innerWidth &&
						[
							...document.querySelectorAll("main, .scroller, header, nav"),
						].every((e) => e.scrollWidth <= e.clientWidth + 1),
				),
			);
		page.on("pageerror", (e) => errors.push(e.message));
		await page.route("https://images.unsplash.com/**", (r) => r.abort());
		await page.route("https://fonts.googleapis.com/**", (r) => r.abort());
		await page.goto(url, { waitUntil: "domcontentloaded" });
		const click = async (name) =>
			page.getByRole("button", { name, exact: true }).first().click();
		await click("Try demo");
		const shortLabels = {
			Favourites: "Saved",
			"Group order": "Group",
			"My orders": "Orders",
		};
		const nav = (name) =>
			click(width <= 1050 ? `Go to ${shortLabels[name] ?? name}` : name);
		await page.locator(".composer").waitFor();
		const mobile = width <= 1050;
		const navigation = page.getByRole("navigation", {
			name: mobile ? "Quick navigation" : "Main navigation",
		});
		assert.equal(
			await navigation
				.getByRole("button", {
					name: /^(Go to )?(Explore|Ask Genie|My orders|Group order|Favourites|Saved|Group|Orders)$/,
				})
				.count(),
			5,
		);
		assert.doesNotMatch(
			await page.locator("body").textContent(),
			/MCP playground|Evaluation report|Copy test token|Tool schemas|More from Genie/,
		);
		await layout();
		if (mobile) await click("Open navigation");
		await click("Toggle dark mode");
		await click("Toggle dark mode");
		await click("Preferences");
		await page.getByRole("heading", { name: "Your preferences" }).waitFor();
		await nav("My orders");
		await page.getByRole("heading", { name: "My orders" }).waitFor();
		await nav("Favourites");
		await page.getByRole("heading", { name: "Save your favourites" }).waitFor();
		await click("Explore restaurants");
		await layout();
		await click("Suggest a dish");
		await page
			.locator(".weather-pick [aria-live]")
			.filter({ hasText: /₹|No matches/ })
			.waitFor();
		await layout();
		await nav("Group order");
		await click("Start or resume a group");
		await page.getByLabel("Group invite link").waitFor();
		await layout();
		const invite = await page.getByLabel("Group invite link").inputValue();
		await page.reload({ waitUntil: "domcontentloaded" });
		await page.getByLabel("Group invite link").waitFor();
		assert.equal(
			await page.getByLabel("Group invite link").inputValue(),
			invite,
		);
		assert(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		);
		await nav("Explore");
		await page.locator("[data-restaurant]").first().click();
		const heart = page.locator(".favorite").first();
		await heart.click();
		await page.getByText("Back to restaurants", { exact: false }).click();
		await nav("Favourites");
		await page.locator(".favorite[aria-pressed=true]").first().waitFor();
		await layout();
		await nav("Ask Genie");
		await page
			.getByPlaceholder("Ask Genie for a dish or cuisine…")
			.fill(
				"Order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian",
			);
		await page
			.getByPlaceholder("Ask Genie for a dish or cuisine…")
			.press("Enter");
		await page
			.getByText("Reply yes to place this order.", { exact: false })
			.first()
			.waitFor();
		await page.locator(".dish").first().waitFor();
		await page
			.getByText("Prepared preview", { exact: false })
			.first()
			.waitFor();
		await layout();
		if (mobile) {
			await click("Open cart");
			await page.getByRole("button", { name: "Review order" }).waitFor();
			await page.keyboard.press("Escape");
			await click("Open navigation");
			await page.setViewportSize({ width: 1200, height: 850 });
			await page.locator("main:not([inert])").waitFor();
		}
		console.log(
			"Navigation, group link, favourites, weather, tool trace and chat passed",
			width,
		);
		await page.close();
	}
	assert.deepEqual(errors, []);
} finally {
	await browser.close();
}
