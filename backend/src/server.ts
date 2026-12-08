import "dotenv/config";

const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("Invalid PORT configuration");
}

console.log(
  `[startup] Entrypoint loaded | Node ${process.version} | PORT ${port}`
);

async function startServer() {
  console.log("[startup] Importing Express application...");

  const { default: app } = await import("./app.js");

  console.log("[startup] Express application loaded.");
  console.log(`[startup] Binding HTTP listener to 0.0.0.0:${port}...`);

  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`[startup] HTTP listener active on 0.0.0.0:${port}`);
  });

  server.on("error", (error) => {
    console.error("[startup] HTTP listener failed:", error);
    process.exit(1);
  });
}

startServer().catch((error) => {
  console.error("[startup] Application startup failed:", error);
  process.exit(1);
});
