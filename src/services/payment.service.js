// All money logic lives here so the rules are in one place.
//
// Safety rules:
//  1. Idempotency: every wallet movement needs a key. The unique index on
//     (user, idempotencyKey) makes a second insert with the same key fail,
//     so a retry can never create a second charge.
//  2. Atomic balance change: the debit is ONE update with the condition
//     "balance >= price", so the balance can never go negative, even with
//     parallel requests.
//  3. The booking is claimed (Unpaid -> Paid) atomically before the debit, so
//     two requests with DIFFERENT keys still cannot pay the same booking twice.
import { Booking, Wallet, Transaction } from "../models/index.js";
import { TRANSACTION_TYPE, BOOKING_STATUS } from "../constants/index.js";
import { ApiError } from "../utils/ApiError.js";
import { nextReceiptNumber } from "../utils/trackingNumber.js";
import { notifyUser } from "../utils/notify.js";

// Inserts the Pending transaction. If the key already exists, returns the old one.
async function beginTransaction({ user, type, amount, key, booking }) {
  try {
    const tx = await Transaction.create({
      user,
      type,
      amount,
      idempotencyKey: key,
      booking,
      status: "Pending",
    });
    return { tx, replay: false };
  } catch (err) {
    if (err.code !== 11000) throw err; // only the duplicate-key error means "already seen"
    const existing = await Transaction.findOne({ user, idempotencyKey: key });
    const sameRequest =
      existing &&
      existing.type === type &&
      existing.amount === amount &&
      String(existing.booking || "") === String(booking || "");
    if (!sameRequest) {
      throw new ApiError(422, "This Idempotency-Key was already used for a different request");
    }
    return { tx: existing, replay: true };
  }
}

// Turns an old transaction found by key into the answer the client should get again.
function resolveReplay(tx) {
  if (tx.status === "Success") return { tx, replayed: true };
  if (tx.status === "Pending") throw new ApiError(409, "This request is still being processed");
  throw new ApiError(402, tx.failureReason || "This request failed. Use a new Idempotency-Key to retry");
}

async function markFailed(tx, reason) {
  tx.status = "Failed";
  tx.failureReason = reason;
  await tx.save();
}

async function markSuccess(tx, balanceAfter) {
  tx.status = "Success";
  tx.balanceAfter = balanceAfter;
  tx.receiptNumber = await nextReceiptNumber();
  await tx.save();
}

// Quick lookup used before any other check, so a retry never hits "already paid".
async function findReplay({ user, type, amount, key, booking }) {
  const existing = await Transaction.findOne({ user, idempotencyKey: key });
  if (!existing) return null;
  const same =
    existing.type === type &&
    (amount === undefined || existing.amount === amount) &&
    String(existing.booking || "") === String(booking || "");
  if (!same) throw new ApiError(422, "This Idempotency-Key was already used for a different request");
  return resolveReplay(existing);
}

export async function topUpWallet({ user, amount, key }) {
  const replay = await findReplay({ user: user._id, type: TRANSACTION_TYPE.TOPUP, amount, key });
  if (replay) return replay;

  const { tx, replay: raced } = await beginTransaction({
    user: user._id,
    type: TRANSACTION_TYPE.TOPUP,
    amount,
    key,
  });
  if (raced) return resolveReplay(tx);

  const wallet = await Wallet.findOneAndUpdate(
    { user: user._id },
    { $inc: { balance: amount } },
    { new: true }
  );
  await markSuccess(tx, wallet.balance);
  return { tx, replayed: false };
}

export async function payForBooking({ user, bookingId, key }) {
  const booking = await Booking.findOne({ _id: bookingId, customer: user._id });
  if (!booking) throw new ApiError(404, "Booking not found");

  const replay = await findReplay({
    user: user._id,
    type: TRANSACTION_TYPE.PAYMENT,
    key,
    booking: booking._id,
  });
  if (replay) return { ...replay, booking };

  if (booking.status === BOOKING_STATUS.CANCELLED) throw new ApiError(409, "Booking is cancelled");
  if (booking.paymentStatus !== "Unpaid") throw new ApiError(409, "Booking is already paid");

  const { tx, replay: raced } = await beginTransaction({
    user: user._id,
    type: TRANSACTION_TYPE.PAYMENT,
    amount: booking.price,
    key,
    booking: booking._id,
  });
  if (raced) return { ...resolveReplay(tx), booking };

  // Step 1: claim the booking. Matches only if it is still Unpaid and not cancelled.
  const claimed = await Booking.findOneAndUpdate(
    { _id: booking._id, paymentStatus: "Unpaid", status: { $ne: BOOKING_STATUS.CANCELLED } },
    { paymentStatus: "Paid" },
    { new: true }
  );
  if (!claimed) {
    await markFailed(tx, "Booking is already paid or cancelled");
    throw new ApiError(409, "Booking is already paid or cancelled");
  }

  // Step 2: debit. The condition on balance is what prevents overdraft.
  const wallet = await Wallet.findOneAndUpdate(
    { user: user._id, balance: { $gte: booking.price } },
    { $inc: { balance: -booking.price } },
    { new: true }
  );
  if (!wallet) {
    await Booking.updateOne({ _id: booking._id }, { paymentStatus: "Unpaid" }); // undo the claim
    await markFailed(tx, "Insufficient wallet balance");
    throw new ApiError(402, "Insufficient wallet balance");
  }

  // Step 3: record success. If this fails, put everything back.
  try {
    await markSuccess(tx, wallet.balance);
  } catch (err) {
    await Wallet.updateOne({ user: user._id }, { $inc: { balance: booking.price } });
    await Booking.updateOne({ _id: booking._id }, { paymentStatus: "Unpaid" });
    await markFailed(tx, "Payment could not be recorded");
    throw err;
  }

  await notifyUser({
    user: user._id,
    type: "payment",
    title: "Payment received",
    message: `Receipt ${tx.receiptNumber} for booking ${booking.trackingNumber}`,
    booking: booking._id,
  });
  if (claimed.provider) {
    await notifyUser({
      user: claimed.provider,
      type: "payment",
      title: "Customer paid",
      message: `Booking ${booking.trackingNumber} has been paid`,
      booking: booking._id,
    });
  }

  return { tx, booking: claimed, replayed: false };
}

// Called when a paid booking is cancelled. The key "refund:<bookingId>" is fixed,
// so the same booking can never be refunded twice.
export async function refundBooking(booking) {
  if (booking.paymentStatus !== "Paid") return null;

  const payment = await Transaction.findOne({
    booking: booking._id,
    type: TRANSACTION_TYPE.PAYMENT,
    status: "Success",
  });
  if (!payment) return null;

  const { tx, replay } = await beginTransaction({
    user: booking.customer,
    type: TRANSACTION_TYPE.REFUND,
    amount: payment.amount,
    key: `refund:${booking._id}`,
    booking: booking._id,
  });
  if (replay) return tx;

  const wallet = await Wallet.findOneAndUpdate(
    { user: booking.customer },
    { $inc: { balance: payment.amount } },
    { new: true }
  );
  await markSuccess(tx, wallet.balance);
  await Booking.updateOne({ _id: booking._id }, { paymentStatus: "Refunded" });

  await notifyUser({
    user: booking.customer,
    type: "payment",
    title: "Refund issued",
    message: `Booking ${booking.trackingNumber} was cancelled and the amount was returned to your wallet`,
    booking: booking._id,
  });
  return tx;
}

// Shapes the receipt returned to the receipt page.
export function buildReceipt(tx, booking, customerName) {
  return {
    receiptNumber: tx.receiptNumber,
    transactionType: tx.type,
    amount: tx.amount,
    balanceAfter: tx.balanceAfter,
    paidAt: tx.updatedAt,
    customerName,
    booking: booking && {
      id: booking._id,
      trackingNumber: booking.trackingNumber,
      category: booking.category,
      area: booking.area,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
    },
  };
}
