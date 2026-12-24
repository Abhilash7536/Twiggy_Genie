// Independent inventory evidence. It never changes the scorer or the source data.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = async (name) =>
	JSON.parse(
		await readFile(
			new URL("../data/" + name + ".json", import.meta.url),
			"utf8",
		),
	);
const [restaurants, dishes, intents] = await Promise.all(
	["restaurants", "dishes", "intents"].map(read),
);
assert.equal(restaurants.length, 120);
assert.equal(dishes.length, 3000);
const venues = new Map(restaurants.map((r) => [r.id, r]));
const dessertNames = new Set(
	dishes
		.filter((d) => venues.get(d.restaurant_id).cuisine === "Desserts")
		.map((d) => d.name.split(" (")[0]),
);
const rules = [
	[/paneer biryan/i, (d) => /paneer/i.test(d.name) && /biryan/i.test(d.name)],
	[/chicken biryan/i, (d) => /chicken/i.test(d.name) && /biryan/i.test(d.name)],
	[
		/dessert/i,
		(d) =>
			dessertNames.has(d.name.split(" (")[0]) ||
			/dessert|sweet|ice cream|cake|kulfi/i.test(d.name),
	],
];
console.log("Dessert names", [...dessertNames].join(", "));
for (const i of intents) {
	const rule = rules.find(([pattern]) => pattern.test(i.text));
	if (!rule) continue;
	const city = dishes.filter(
		(d) => venues.get(d.restaurant_id).city === i.profile.city,
	);
	const matches = city.filter(rule[1]);
	console.log(
		i.id,
		i.profile.city,
		city.length,
		"dishes,",
		matches.length,
		"matches before checking hours, diet, allergens and budget",
	);
}
