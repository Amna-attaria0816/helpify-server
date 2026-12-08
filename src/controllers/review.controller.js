// Reviews and rating aggregation.
import mongoose from "mongoose";
import { Booking, Review, User } from "../models/index.js";
import { BOOKING_STATUS, ROLES } from "../constants/index.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getPagination } from "../utils/parse.js";
import { notifyUser } from "../utils/notify.js";

// Recalculates the average and count from ALL reviews of the provider.
// Recomputing (instead of incrementing) is safe even if two reviews arrive together.
async function refreshProviderRating(providerId) {
  const [row] = await Review.aggregate([
    { $match: { provider: new mongoose.Types.ObjectId(providerId) } },
    { $group: { _id: "$provider", average: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);
  await User.findByIdAndUpdate(providerId, {
    ratingAverage: row ? Math.round(row.average * 10) / 10 : 0, // one decimal, e.g. 4.3
    ratingCount: row ? row.count : 0,
  });
}

// POST /api/reviews/bookings/:bookingId   { rating, comment }
export const createReview = asyncHandler(async (req, res) => {
  const rating = Number(req.body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new ApiError(400, "Rating must be a whole number from 1 to 5");
  }

  // Ownership: the booking must belong to this customer.
  const booking = await Booking.findOne({ _id: req.params.bookingId, customer: req.user._id });
  if (!booking) throw new ApiError(404, "Booking not found");
  if (booking.status !== BOOKING_STATUS.COMPLETED) {
    throw new ApiError(409, "You can review a booking only after it is completed");
  }

  // Duplicate reviews hit the unique index on "booking" and become a 409 in the error handler.
  const review = await Review.create({
    booking: booking._id,
    customer: req.user._id,
    provider: booking.provider,
    rating,
    comment: req.body.comment,
  });

  await refreshProviderRating(booking.provider);
  await notifyUser({
    user: booking.provider,
    type: "system",
    title: "New review",
    message: `You received ${rating} star${rating === 1 ? "" : "s"} for booking ${booking.trackingNumber}`,
    booking: booking._id,
  });

  res.status(201).json({ success: true, review });
});

// GET /api/reviews/bookings/:bookingId  - the review for one booking (or null)
export const getBookingReview = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking) throw new ApiError(404, "Booking not found");

  const isParty =
    String(booking.customer) === String(req.user._id) ||
    String(booking.provider) === String(req.user._id);
  if (!isParty && req.user.role !== ROLES.ADMIN) throw new ApiError(403, "This is not your booking");

  const review = await Review.findOne({ booking: booking._id });
  res.json({ success: true, review });
});

// GET /api/reviews/providers/:providerId  - summary, star distribution and review list
export const getProviderReviews = asyncHandler(async (req, res) => {
  const provider = await User.findOne({ _id: req.params.providerId, role: ROLES.PROVIDER }).select(
    "name isVerified ratingAverage ratingCount"
  );
  if (!provider) throw new ApiError(404, "Provider not found");

  const { page, limit, skip } = getPagination(req.query);
  const [reviews, total, distributionRows] = await Promise.all([
    Review.find({ provider: provider._id })
      .populate("customer", "name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Review.countDocuments({ provider: provider._id }),
    Review.aggregate([
      { $match: { provider: provider._id } },
      { $group: { _id: "$rating", count: { $sum: 1 } } },
    ]),
  ]);

  // {1:0, 2:0, 3:0, 4:0, 5:0} filled with real counts.
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  distributionRows.forEach((r) => (distribution[r._id] = r.count));

  res.json({
    success: true,
    provider: {
      id: provider._id,
      name: provider.name,
      isVerified: provider.isVerified,
      ratingAverage: provider.ratingAverage,
      ratingCount: provider.ratingCount,
    },
    distribution,
    total,
    page,
    // Customers appear by first name only.
    reviews: reviews.map((r) => ({
      id: r._id,
      rating: r.rating,
      comment: r.comment,
      customerFirstName: r.customer?.name?.split(" ")[0],
      createdAt: r.createdAt,
    })),
  });
});
