// Public tracking: no login. Returns LIMITED information only.
// Never exposed here: customer details, full address, price, payment info,
// internal notes, or user ids.
import { Booking } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const trackByToken = asyncHandler(async (req, res) => {
  const { token } = req.params;

  // The token is 32 hex characters. Anything else cannot match, so reject early
  // (this also stops odd objects or operators being passed into the query).
  if (!/^[a-f0-9]{32}$/.test(token)) throw new ApiError(404, "Tracking link not found");

  const booking = await Booking.findOne({ publicToken: token })
    .select("trackingNumber category area status scheduledAt provider statusHistory createdAt")
    .populate("provider", "name isVerified");
  if (!booking) throw new ApiError(404, "Tracking link not found");

  res.json({
    success: true,
    tracking: {
      trackingNumber: booking.trackingNumber,
      category: booking.category,
      area: booking.area, // area only, never the street address
      status: booking.status,
      scheduledAt: booking.scheduledAt,
      // First name only, plus the verified badge.
      provider: booking.provider && {
        firstName: booking.provider.name.split(" ")[0],
        isVerified: booking.provider.isVerified,
      },
      // Each step's status and time. Notes and who changed it are left out.
      timeline: booking.statusHistory.map((h) => ({ status: h.to, at: h.at })),
    },
  });
});
