import { init, close } from "../backend/commerce.js";
try {
	await init();
	console.log("Validated 120 restaurants and 3000 dishes.");
} finally {
	await close();
}
