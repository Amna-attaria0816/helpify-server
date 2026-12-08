// One document per counter key (e.g. "booking-2026"). Used for sequential numbers.
import mongoose from "mongoose";

const counterSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

export default mongoose.model("Counter", counterSchema);
