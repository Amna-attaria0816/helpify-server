// Booking lifecycle: create, list, view, change status.
import { Booking, ProviderApplication, User } from "../models/index.js";
import {
  BOOKING_STATUS,
  APPLICATION_STATUS,
  CATEGORIES,
  AREAS,
  CATEGORY_PRICES,
  ROLE_ALLOWED_STATUS,
  ROLES,
} from "../constants/index.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { nextTrackingNumber } from "../utils/trackingNumber.js";
import { notifyUser, notifyMany } from "../utils/notify.js";
import { getPagination } from "../utils/parse.js";
import { refundBooking } from "../services/payment.service.js";

const PEOPLE = [
  { path: "customer", select: "name phone" },
  { path: "provider", select: "name phone isVerified ratingAverage ratingCount" },
];

// Can this user see this booking? Used by every single-booking route.
function canView(booking, user) {
  if (user.role === ROLES.ADMIN) return true;
  if (user.role === ROLES.CUSTOMER) return String(booking.customer._id || booking.customer) === String(user._id);
  const providerId = booking.provider?._id || booking.provider;
  return String(providerId) === String(user._id);
}

// Customer creates a booking. Providers who match category + area get an alert.
export const createBooking = asyncHandler(async (req, res) => {
  const { category, area, address, description, scheduledAt } = req.body;

  if (!CATEGORIES.includes(category)) throw new ApiError(400, "Invalid category");
  if (!AREAS.includes(area)) throw new ApiError(400, "Invalid area");
  if (!address) throw new ApiError(400, "Address is required");

  const when = new Date(scheduledAt);
  if (Number.isNaN(when.getTime()) || when <= new Date()) {
    throw new ApiError(400, "Scheduled time must be a valid future date");
  }

  const booking = new Booking({
    trackingNumber: await nextTrackingNumber(),
    customer: req.user._id,
    category,
    area,
    address,
    description,
    scheduledAt: when,
    price: CATEGORY_PRICES[category],
  });
  // First history entry: null -> Requested.
  booking.addHistory({ to: BOOKING_STATUS.REQUESTED, changedBy: req.user._id, note: "Booking created" });
  await booking.save();

  // Find approved providers who serve this category and area.
  const matches = await ProviderApplication.find({
    status: APPLICATION_STATUS.APPROVED,
    categories: category,
    areas: area,
  }).select("user");
  if (matches.length) {
    await notifyMany(
      matches.map((m) => m.user),
      {
        type: "new_job",
        title: "New job available",
        message: `${category} request in ${area} (${booking.trackingNumber})`,
        booking: booking._id,
      }
    );
  }

  res.status(201).json({ success: true, booking });
});

// Role-scoped list: customer = own, provider = assigned to them, admin = all.
export const listBookings = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.user.role === ROLES.CUSTOMER) filter.customer = req.user._id;
  if (req.user.role === ROLES.PROVIDER) filter.provider = req.user._id;
  if (req.query.status) filter.status = req.query.status;

  const [bookings, total] = await Promise.all([
    Booking.find(filter).populate(PEOPLE).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Booking.countDocuments(filter),
  ]);
  res.json({ success: true, total, page, bookings });
});

// Provider: open jobs they could accept (matching their approved categories/areas).
export const listOpenJobs = asyncHandler(async (req, res) => {
  if (!req.user.isVerified) throw new ApiError(403, "Only verified providers can see open jobs");

  const application = await ProviderApplication.findOne({
    user: req.user._id,
    status: APPLICATION_STATUS.APPROVED,
  });
  if (!application) return res.json({ success: true, bookings: [] });

  const bookings = await Booking.find({
    status: BOOKING_STATUS.REQUESTED,
    provider: null,
    category: { $in: application.categories },
    area: { $in: application.areas },
  })
    .select("-publicToken") // providers must not get the public link before accepting
    .populate("customer", "name")
    .sort({ scheduledAt: 1 })
    .limit(50);
  res.json({ success: true, bookings });
});

export const getBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate(PEOPLE);
  if (!booking) throw new ApiError(404, "Booking not found");
  if (!canView(booking, req.user)) throw new ApiError(403, "This is not your booking");
  res.json({ success: true, booking });
});

// Change status. Three checks in order: role may request it, ownership, valid transition.
export const updateStatus = asyncHandler(async (req, res) => {
  const { status, note } = req.body;
  const role = req.user.role;

  if (!ROLE_ALLOWED_STATUS[role].includes(status)) {
    throw new ApiError(403, `${role} cannot set status to ${status}`);
  }

  let booking;

  if (status === BOOKING_STATUS.ACCEPTED) {
    // Accepting claims an unassigned booking. The filter makes the claim atomic,
    // so if two providers click at once only one of them matches.
    if (!req.user.isVerified) throw new ApiError(403, "Only verified providers can accept jobs");
    booking = await Booking.findOneAndUpdate(
      { _id: req.params.id, status: BOOKING_STATUS.REQUESTED, provider: null },
      { $set: { provider: req.user._id } },
      { new: true }
    );
    if (!booking) throw new ApiError(409, "This job is no longer available");
  } else {
    booking = await Booking.findById(req.params.id);
    if (!booking) throw new ApiError(404, "Booking not found");
    if (!canView(booking, req.user)) throw new ApiError(403, "This is not your booking");
  }

  // Customers may only cancel while the job has not started travelling.
  if (
    role === ROLES.CUSTOMER &&
    ![BOOKING_STATUS.REQUESTED, BOOKING_STATUS.ACCEPTED].includes(booking.status)
  ) {
    throw new ApiError(409, "You can no longer cancel this booking");
  }

  try {
    booking.addHistory({ to: status, changedBy: req.user._id, note });
    await booking.save();
  } catch (err) {
    // Undo the claim if the transition was rejected after it.
    if (status === BOOKING_STATUS.ACCEPTED) {
      await Booking.updateOne({ _id: booking._id }, { $set: { provider: null } });
    }
    throw new ApiError(409, err.message);
  }

  // A cancelled booking that was already paid returns the money to the wallet.
  if (status === BOOKING_STATUS.CANCELLED && (await refundBooking(booking))) {
    booking.paymentStatus = "Refunded"; // keep the response in sync with the database
  }

  // Tell the other side(s) about the change.
  const message = `Booking ${booking.trackingNumber} is now: ${status}`;
  const recipients = new Set([String(booking.customer), String(booking.provider || "")]);
  recipients.delete(String(req.user._id));
  recipients.delete("");
  await notifyMany([...recipients], {
    type: "booking_status",
    title: "Booking update",
    message,
    booking: booking._id,
  });

  res.json({ success: true, booking });
});
