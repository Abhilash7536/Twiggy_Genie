import { expect, test } from "vitest";
import { storageMode } from "../backend/storage.ts";
test("only explicitly enabled demonstrations use temporary storage in production", () => {
	const env = { NODE_ENV: "production" };
	expect(() => storageMode(env)).toThrow("DATABASE_URL");
	expect(storageMode({ ...env, TEMPORARY_DEMO: "1" })).toBe("temporary");
	expect(
		storageMode({ ...env, TEMPORARY_DEMO: "1", DATABASE_URL: "configured" }),
	).toBe("postgres");
	expect(storageMode({})).toBe("local");
});
