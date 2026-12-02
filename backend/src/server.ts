import "dotenv/config";
import app from "./app.js";

const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("Invalid PORT configuration");
}

app.listen(port, "0.0.0.0", () => {
  console.log(`Backend server running on port ${port}`);
});
