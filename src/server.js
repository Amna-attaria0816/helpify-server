// Entry point: connect DB, create HTTP server, start listening.
import http from "http";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import app from "./app.js";

async function start() {
  await connectDB();
  const server = http.createServer(app);
  server.listen(env.port, () => console.log(`Server running on port ${env.port}`));
}

start().catch((err) => {
  console.error("Failed to start server:", err.message);
  process.exit(1);
});
