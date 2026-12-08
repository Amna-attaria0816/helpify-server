import { Wallet, Transaction } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getPagination } from "../utils/parse.js";
import { topUpWallet, buildReceipt } from "../services/payment.service.js";

// Simulated top-up limits in paisa: PKR 100 to PKR 50,000.
const MIN_TOPUP = 10000;
const MAX_TOPUP = 5000000;

export const getWallet = asyncHandler(async (req, res) => {
  const wallet = await Wallet.findOne({ user: req.user._id });
  res.json({ success: true, balance: wallet?.balance ?? 0 });
});

export const topUp = asyncHandler(async (req, res) => {
  const amount = Number(req.body.amount);
  if (!Number.isInteger(amount) || amount < MIN_TOPUP || amount > MAX_TOPUP) {
    throw new ApiError(400, "Amount must be a whole number of paisa between 10000 and 5000000");
  }
  const { tx, replayed } = await topUpWallet({ user: req.user, amount, key: req.idempotencyKey });
  res.status(replayed ? 200 : 201).json({
    success: true,
    replayed,
    receipt: buildReceipt(tx, null, req.user.name),
  });
});

export const listTransactions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { user: req.user._id, status: "Success" };
  const [transactions, total] = await Promise.all([
    Transaction.find(filter).populate("booking", "trackingNumber category").sort({ createdAt: -1 }).skip(skip).limit(limit),
    Transaction.countDocuments(filter),
  ]);
  res.json({ success: true, total, page, transactions });
});
