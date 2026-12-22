import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
	for (const width of [1440, 390]) {
		const page = await browser.newPage({ viewport: { width, height: 900 } });
		page.on("pageerror", (error) => console.error(error));
		page.setDefaultTimeout(45000);
		await page.route("https://fonts.*/**", (r) => r.abort());
		await page.route("https://images.unsplash.com/**", (r) => r.abort());
		await page.goto(process.env.UI_URL || "http://localhost:5173", {
			waitUntil: "domcontentloaded",
		});
		const click = (name) =>
			page.getByRole("button", { name, exact: true }).first().click();
		await click("Try demo");
		const checkWidth = async () =>
			assert(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= innerWidth,
				),
			);
		await page.getByPlaceholder("Ask Genie for a dish or cuisine…").waitFor();
		await checkWidth();
		if (width < 800) await click("Open navigation");
		await click("Explore");
		await page.locator("[data-restaurant]").first().click();
		await page.locator("[data-add]").first().click();
		if (width < 800) await click("Open cart");
		await click("Review order");
		await checkWidth();
		await click("Confirm order");
		await page.getByText("Track order", { exact: true }).first().waitFor();
		await checkWidth();
		console.log("Passed checkout", width);
		await page.close();
	}
} finally {
	await browser.close();
}
