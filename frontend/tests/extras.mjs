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
		page.on("pageerror", (e) => errors.push(e.message));
		await page.route("https://images.unsplash.com/**", (r) => r.abort());
		await page.route("https://fonts.googleapis.com/**", (r) => r.abort());
		await page.goto(url, { waitUntil: "domcontentloaded" });
		const click = async (name) =>
			page.getByRole("button", { name, exact: true }).first().click();
		await click("Try demo");
		const nav = (name) => click(width < 800 ? "Go to " + name : name);
		await nav("More");
		await click("MCP");
		await click("Tool schemas");
		await page.locator("pre").filter({ hasText: "swap_cart_item" }).waitFor();
		await click("Results");
		await page.getByText("Case 40", { exact: false }).first().waitFor();
		await click("Weather");
		await click("Suggest a dish");
		await page
			.locator(".extras [aria-live]")
			.filter({ hasText: /₹|No matches/ })
			.waitFor();
		await click("Group order");
		await click("Start or resume a group");
		await page.getByLabel("Group invite link").waitFor();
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
		await click("Saved");
		await page.locator(".favorite[aria-pressed=true]").first().waitFor();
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
		console.log("Extras, saved dish and chat passed", width);
		await page.close();
	}
	assert.deepEqual(errors, []);
} finally {
	await browser.close();
}
