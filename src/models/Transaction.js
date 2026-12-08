// Ledger of every wallet movement. Also the idempotency record:
// the unique index on (user, idempotencyKey) means a retried request
// with the same key cannot create a second charge.
import mongoose from "mongoose";
import { TRANSACTION_TYPE } from "../constants/index.js";

const transactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking" },
    type: { type: String, enum: Object.values(TRANSACTION_TYPE), required: true },
    amount: { type: Number, required: true, min: 1 }, // paisa
    balanceAfter: { type: Number }, // filled in when the transaction succeeds
    idempotencyKey: { type: String, required: true },
    receiptNumber: { type: String, unique: true, sparse: true },
    status: { type: String, enum: ["Pending", "Success", "Failed"], default: "Pending" },
    failureReason: String,
  },
  { timestamps: true }
);

transactionSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true });

export default mongoose.model("Transaction", transactionSchema);
