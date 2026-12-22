export function storageMode(env: Record<string, string | undefined>) {
	if (env.VITEST) return "temporary";
	if (env.DATABASE_URL) return "postgres";
	if (env.TEMPORARY_DEMO === "1") return "temporary";
	if (env.NODE_ENV === "production")
		throw Error("DATABASE_URL is required in production");
	return "local";
}
