// Admin dashboard: statistics, searchable lists, CSV export, user activation.
import { Booking, User, Transaction } from "../models/index.js";
import {
  BOOKING_STATUS,
  CATEGORIES,
  AREAS,
  ROLES,
  TRANSACTION_TYPE,
  PLATFORM_COMMISSION_RATE,
} from "../constants/index.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getPagination, escapeRegex, dateRange } from "../utils/parse.js";

// Turns [{_id:"Plumbing",count:3}] into {Plumbing:3} and fills missing keys with 0.
function toCountMap(rows, allKeys) {
  const map = Object.fromEntries(allKeys.map((k) => [k, 0]));
  rows.forEach((r) => (map[r._id] = r.count));
  return map;
}

// GET /api/admin/stats?from=&to=
export const getStats = asyncHandler(async (req, res) => {
  const range = dateRange(req.query);
  const match = range ? { createdAt: range } : {};

  // $facet runs several groupings over the same filtered bookings in one query.
  const [breakdown] = await Booking.aggregate([
    { $match: match },
    {
      $facet: {
        total: [{ $count: "count" }],
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        byCategory: [{ $group: { _id: "$category", count: { $sum: 1 } } }],
        byArea: [{ $group: { _id: "$area", count: { $sum: 1 } } }],
        // Money views are in paisa. "Paid" = money kept, "Refunded" = money returned.
        money: [
          { $match: { paymentStatus: { $in: ["Paid", "Refunded"] } } },
          { $group: { _id: "$paymentStatus", amount: { $sum: "$price" }, count: { $sum: 1 } } },
        ],
        revenueByCategory: [
          { $match: { paymentStatus: "Paid" } },
          { $group: { _id: "$category", amount: { $sum: "$price" } } },
          { $sort: { amount: -1 } },
        ],
        revenueByArea: [
          { $match: { paymentStatus: "Paid" } },
          { $group: { _id: "$area", amount: { $sum: "$price" } } },
          { $sort: { amount: -1 } },
        ],
      },
    },
  ]);

  const paid = breakdown.money.find((m) => m._id === "Paid") || { amount: 0, count: 0 };
  const refunded = breakdown.money.find((m) => m._id === "Refunded") || { amount: 0, count: 0 };
  const netRevenue = paid.amount;
  const commission = Math.round(netRevenue * PLATFORM_COMMISSION_RATE);

  // Daily payments for the last 14 days, grouped in Pakistan time.
  const since = new Date();
  since.setDate(since.getDate() - 13);
  since.setHours(0, 0, 0, 0);
  const daily = await Transaction.aggregate([
    { $match: { type: TRANSACTION_TYPE.PAYMENT, status: "Success", createdAt: { $gte: since } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Karachi" } },
        amount: { $sum: "$amount" },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const [customers, providers, verifiedProviders] = await Promise.all([
    User.countDocuments({ role: ROLES.CUSTOMER }),
    User.countDocuments({ role: ROLES.PROVIDER }),
    User.countDocuments({ role: ROLES.PROVIDER, isVerified: true }),
  ]);

  res.json({
    success: true,
    totals: { bookings: breakdown.total[0]?.count || 0, customers, providers, verifiedProviders },
    byStatus: toCountMap(breakdown.byStatus, Object.values(BOOKING_STATUS)),
    byCategory: toCountMap(breakdown.byCategory, CATEGORIES),
    byArea: toCountMap(breakdown.byArea, AREAS),
    revenue: {
      currency: "PKR (amounts in paisa, simulated)",
      grossCollected: paid.amount + refunded.amount,
      refunds: refunded.amount,
      netRevenue,
      platformCommission: commission,
      providerPayouts: netRevenue - commission,
      paidBookings: paid.count,
      byCategory: breakdown.revenueByCategory.map((r) => ({ category: r._id, amount: r.amount })),
      byArea: breakdown.revenueByArea.map((r) => ({ area: r._id, amount: r.amount })),
      dailyLast14Days: daily.map((d) => ({ date: d._id, amount: d.amount, payments: d.count })),
    },
  });
});

// Builds the Mongo filter for the bookings list and the CSV export.
async function buildBookingFilter(query) {
  const filter = {};
  if (Object.values(BOOKING_STATUS).includes(query.status)) filter.status = query.status;
  if (CATEGORIES.includes(query.category)) filter.category = query.category;
  if (AREAS.includes(query.area)) filter.area = query.area;
  if (["Unpaid", "Paid", "Refunded"].includes(query.paymentStatus)) filter.paymentStatus = query.paymentStatus;
  if (query.provider === "none") filter.provider = null;

  const range = dateRange(query);
  if (range) filter.createdAt = range;

  // Free-text search: tracking number, address, or the name of the customer/provider.
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q.trim()), "i");
    const people = await User.find({ name: rx }).select("_id").limit(100);
    const ids = people.map((p) => p._id);
    filter.$or = [
      { trackingNumber: rx },
      { address: rx },
      { customer: { $in: ids } },
      { provider: { $in: ids } },
    ];
  }
  return filter;
}

const SORTABLE = ["createdAt", "scheduledAt", "price", "trackingNumber"];

// GET /api/admin/bookings?q=&status=&category=&area=&paymentStatus=&from=&to=&sort=&order=&page=&limit=
export const searchBookings = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = await buildBookingFilter(req.query);
  const sortField = SORTABLE.includes(req.query.sort) ? req.query.sort : "createdAt";
  const sortOrder = req.query.order === "asc" ? 1 : -1;

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate("customer", "name email phone")
      .populate("provider", "name email isVerified")
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit),
    Booking.countDocuments(filter),
  ]);
  res.json({ success: true, total, page, pages: Math.ceil(total / limit), bookings });
});

// A cell that starts with = + - @ can run as a formula in Excel, so it gets a leading '.
const csvCell = (value) => {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

// GET /api/admin/bookings/export.csv  (same filters as the search, max 5000 rows)
export const exportBookingsCsv = asyncHandler(async (req, res) => {
  const filter = await buildBookingFilter(req.query);
  const bookings = await Booking.find(filter)
    .populate("customer", "name")
    .populate("provider", "name")
    .sort({ createdAt: -1 })
    .limit(5000);

  const header = ["Tracking", "Customer", "Provider", "Category", "Area", "Status", "Payment", "Price (PKR)", "Scheduled", "Created"];
  const rows = bookings.map((b) => [
    b.trackingNumber,
    b.customer?.name,
    b.provider?.name,
    b.category,
    b.area,
    b.status,
    b.paymentStatus,
    (b.price / 100).toFixed(2),
    b.scheduledAt.toISOString(),
    b.createdAt.toISOString(),
  ]);

  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="bookings.csv"');
  res.send(csv);
});

// GET /api/admin/users?role=&q=&isVerified=&isActive=
export const searchUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (Object.values(ROLES).includes(req.query.role)) filter.role = req.query.role;
  if (req.query.isVerified === "true" || req.query.isVerified === "false") {
    filter.isVerified = req.query.isVerified === "true";
  }
  if (req.query.isActive === "true" || req.query.isActive === "false") {
    filter.isActive = req.query.isActive === "true";
  }
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q.trim()), "i");
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);
  res.json({ success: true, total, page, users });
});

// PATCH /api/admin/users/:id/active  { isActive: true|false }
export const setUserActive = asyncHandler(async (req, res) => {
  if (typeof req.body.isActive !== "boolean") throw new ApiError(400, "isActive must be true or false");
  if (String(req.params.id) === String(req.user._id)) {
    throw new ApiError(400, "You cannot change your own active status");
  }
  const user = await User.findByIdAndUpdate(req.params.id, { isActive: req.body.isActive }, { new: true });
  if (!user) throw new ApiError(404, "User not found");
  res.json({ success: true, user });
});

// GET /api/admin/transactions?type=&status=&q=&from=&to=
export const searchTransactions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (Object.values(TRANSACTION_TYPE).includes(req.query.type)) filter.type = req.query.type;
  if (["Pending", "Success", "Failed"].includes(req.query.status)) filter.status = req.query.status;
  const range = dateRange(req.query);
  if (range) filter.createdAt = range;
  if (req.query.q) filter.receiptNumber = new RegExp(escapeRegex(req.query.q.trim()), "i");

  const [transactions, total] = await Promise.all([
    Transaction.find(filter)
      .populate("user", "name email")
      .populate("booking", "trackingNumber")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Transaction.countDocuments(filter),
  ]);
  res.json({ success: true, total, page, transactions });
});
