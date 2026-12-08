// Vercel entry point: every request is sent here (see vercel.json).
// It makes sure MongoDB is connected, then hands the request to the Express app.
import app from "../src/app.js";
import { connectDB } from "../src/config/db.js";

export default async function handler(req, res) {
  try {
    await connectDB();
  } catch (err) {
    console.error("Database connection failed:", err.message);
    return res.status(503).json({ success: false, message: "Database unavailable. Check MONGO_URI and Atlas network access." });
  }
  return app(req, res);
}
