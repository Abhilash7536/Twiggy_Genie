import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
	root: fileURLToPath(new URL(".", import.meta.url)),
	envDir: fileURLToPath(new URL("../", import.meta.url)),
	plugins: [react(), tailwindcss()],
	build: {
		rollupOptions: {
			output: {
				manualChunks(id) {
					if (id.includes("/node_modules/@supabase/")) return "supabase";
				},
			},
		},
	},
	server: { proxy: { "/api": "http://127.0.0.1:3000" } },
});
