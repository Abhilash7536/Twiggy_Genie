// Exercise the real chat and cart in two browser layouts with a fresh test identity each time.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const origin = process.env.UI_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
	for (const width of [390, 1360]) {
		const page = await browser.newPage({ viewport: { width, height: 850 } });
		page.setDefaultTimeout(60000);
		const res = await fetch(origin + "/api/eval/token", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				city: "Delhi",
				diet: "nonveg",
				allergens: [],
				budget: 500,
			}),
		});
		assert(res.ok);
		const { token } = await res.json();
		const read = async (name) =>
			(
				await fetch(origin + "/api/tools/" + name, {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						Authorization: "Bearer " + token,
					},
					body: "{}",
				})
			).json();
		await page.addInitScript(
			(value) => sessionStorage.setItem("demo", value),
			token,
		);
		await page.route("https://images.unsplash.com/**", (r) => r.abort());
		await page.route("https://fonts.googleapis.com/**", (r) => r.abort());
		await page.goto(origin, { waitUntil: "domcontentloaded" });
		const ask = page.getByPlaceholder("Ask Genie for a dish or cuisine…");
		await ask.fill("chicken biryani for two");
		await ask.press("Enter");
		const reason = page
			.getByText(/chicken biryani is not available in Delhi/i)
			.first();
		await reason.waitFor();
		const buttons = page.getByRole("button", { name: "Add 2", exact: true });
		await buttons.first().waitFor();
		assert.equal(await buttons.count(), 3);
		assert.equal((await read("view_cart")).total, 0);
		assert(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		);
		const first = page.locator(".assistant .dish").first();
		const name = await first.locator("h3").innerText();
		const price = await first.locator("strong").innerText();
		await buttons.first().click();
		await page
			.getByText(/Reply yes to place this order/)
			.first()
			.waitFor();
		const cart = await read("view_cart");
		assert.equal(cart.items[0].name, name);
		assert.equal(cart.items[0].quantity, 2);
		assert.equal(price, "₹" + cart.total);
		assert.equal((await read("list_orders")).orders.length, 0);
		console.log(
			"Verified 3 alternatives, selection and approval boundary",
			width,
			name,
			price,
		);
		await page.close();
	}
} finally {
	await browser.close();
}
