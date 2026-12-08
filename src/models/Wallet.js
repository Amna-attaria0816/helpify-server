// One wallet per user. Balance is in paisa (integer).
import mongoose from "mongoose";

const walletSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    balance: { type: Number, default: 0, min: 0 }, // min:0 stops overdraft at schema level
  },
  { timestamps: true }
);

export default mongoose.model("Wallet", walletSchema);
