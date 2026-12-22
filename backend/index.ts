import { app } from "./server.ts";
import { init, close } from "./commerce.ts";
await init();
const port = Number(process.env.PORT || 3000);
const server = app.listen(port, "0.0.0.0", () =>
	console.log("Twiggy API listening on " + port),
);
for (const signal of ["SIGINT", "SIGTERM"])
	process.once(signal, () => {
		server.closeAllConnections();
		server.close(() => {
			void close();
		});
	});
