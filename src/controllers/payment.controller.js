import { Booking, Transaction } from "../models/index.js";
import { ROLES, TRANSACTION_TYPE } from "../constants/index.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { payForBooking, buildReceipt } from "../services/payment.service.js";
import { buildTrackingUrl, generateQrDataUrl } from "../utils/qr.js";

// POST /api/payments/bookings/:id/pay   (header: Idempotency-Key)
export const payBooking = asyncHandler(async (req, res) => {
  const { tx, booking, replayed } = await payForBooking({
    user: req.user,
    bookingId: req.params.id,
    key: req.idempotencyKey,
  });
  // 201 for a new payment, 200 when the same key is replayed.
  res.status(replayed ? 200 : 201).json({
    success: true,
    replayed,
    receipt: buildReceipt(tx, booking, req.user.name),
  });
});

// GET /api/payments/bookings/:id/receipt  - data for the receipt page
export const getReceipt = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate("customer", "name");
  if (!booking) throw new ApiError(404, "Booking not found");

  const isOwner = String(booking.customer._id) === String(req.user._id);
  if (!isOwner && req.user.role !== ROLES.ADMIN) throw new ApiError(403, "This is not your booking");

  const payment = await Transaction.findOne({
    booking: booking._id,
    type: TRANSACTION_TYPE.PAYMENT,
    status: "Success",
  });
  if (!payment) throw new ApiError(404, "No payment found for this booking");

  const refund = await Transaction.findOne({
    booking: booking._id,
    type: TRANSACTION_TYPE.REFUND,
    status: "Success",
  });

  // QR code on the receipt: scanning it opens the limited public tracking page.
  const trackingUrl = buildTrackingUrl(booking.publicToken);

  res.json({
    success: true,
    receipt: buildReceipt(payment, booking, booking.customer.name),
    trackingUrl,
    qrCode: await generateQrDataUrl(trackingUrl),
    refund: refund && { receiptNumber: refund.receiptNumber, amount: refund.amount, at: refund.updatedAt },
  });
});
