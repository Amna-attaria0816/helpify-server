// Connects Mongoose to MongoDB Atlas.
// The connection is cached: on Vercel the same function instance serves many requests,
// and opening a new connection for each one would exhaust the Atlas connection limit.
import mongoose from "mongoose";
import { env } from "./env.js";

let connecting = null;

export async function connectDB() {
  if (mongoose.connection.readyState === 1) return;
  if (!connecting) {
    mongoose.set("strictQuery", true);
    connecting = mongoose
      .connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 })
      .then(() => console.log(`MongoDB connected: ${mongoose.connection.host}`))
      .catch((err) => {
        connecting = null; // allow the next request to try again
        throw err;
      });
  }
  await connecting;
}
