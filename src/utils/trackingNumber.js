// Generates HP-2026-0001 style numbers. The counter is incremented atomically
// in MongoDB ($inc + upsert), so two simultaneous bookings never get the same number.
import Counter from "../models/Counter.js";

export async function nextTrackingNumber() {
  const year = new Date().getFullYear();
  const counter = await Counter.findOneAndUpdate(
    { key: `booking-${year}` },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `HP-${year}-${String(counter.seq).padStart(4, "0")}`;
}

// Receipt numbers use their own counter: RC-2026-000001.
export async function nextReceiptNumber() {
  const year = new Date().getFullYear();
  const counter = await Counter.findOneAndUpdate(
    { key: `receipt-${year}` },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `RC-${year}-${String(counter.seq).padStart(6, "0")}`;
}
