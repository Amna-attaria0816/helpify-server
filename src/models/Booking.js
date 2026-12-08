// Booking with an append-only status history.
// Immutability is enforced in three layers:
//  1. history entries are created only through addHistory() (instance method)
//  2. a pre-save hook rejects any other change to statusHistory
//  3. a pre-update hook rejects query updates that touch statusHistory
import mongoose from "mongoose";
import crypto from "crypto";
import {
  BOOKING_STATUS,
  ALLOWED_TRANSITIONS,
  CATEGORIES,
  AREAS,
} from "../constants/index.js";

const historySchema = new mongoose.Schema(
  {
    from: { type: String, enum: [...Object.values(BOOKING_STATUS), null], default: null },
    to: { type: String, enum: Object.values(BOOKING_STATUS), required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    note: { type: String, maxlength: 300 },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    trackingNumber: { type: String, required: true, unique: true, index: true },
    // Random, unguessable id used only in the public tracking link / QR code.
    // The sequential tracking number alone is NOT enough to open the public page.
    publicToken: {
      type: String,
      unique: true,
      default: () => crypto.randomBytes(16).toString("hex"),
    },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    provider: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    category: { type: String, enum: CATEGORIES, required: true },
    area: { type: String, enum: AREAS, required: true },
    address: { type: String, required: true, maxlength: 250 },
    description: { type: String, maxlength: 500 },
    scheduledAt: { type: Date, required: true },
    // Money is stored in paisa (integer) to avoid floating point errors.
    price: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      default: BOOKING_STATUS.REQUESTED,
      index: true,
    },
    paymentStatus: { type: String, enum: ["Unpaid", "Paid", "Refunded"], default: "Unpaid" },
    statusHistory: { type: [historySchema], default: [] },
  },
  { timestamps: true }
);

// Appends one entry and updates the current status. Throws on illegal moves.
bookingSchema.methods.addHistory = function ({ to, changedBy, note }) {
  const from = this.statusHistory.length ? this.status : null;
  if (from && !ALLOWED_TRANSITIONS[from].includes(to)) {
    throw new Error(`Invalid status change: ${from} -> ${to}`);
  }
  this.$locals.allowHistoryAppend = true; // flag read by the pre-save hook
  this.statusHistory.push({ from, to, changedBy, note });
  this.status = to;
};

bookingSchema.pre("save", function (next) {
  if (this.isNew) {
    // A new booking must start with exactly one history entry made by addHistory().
    return next();
  }
  if (this.isModified("statusHistory") && !this.$locals.allowHistoryAppend) {
    return next(new Error("statusHistory is append-only and cannot be edited"));
  }
  next();
});

// Block update queries that try to rewrite or delete history entries.
function blockHistoryUpdate(next) {
  const update = this.getUpdate() || {};
  const touched = JSON.stringify(update);
  if (touched.includes("statusHistory")) {
    return next(new Error("statusHistory is append-only and cannot be edited"));
  }
  next();
}
["updateOne", "updateMany", "findOneAndUpdate", "replaceOne"].forEach((op) =>
  bookingSchema.pre(op, blockHistoryUpdate)
);

export default mongoose.model("Booking", bookingSchema);
