// Central place for fixed values so controllers and schemas never disagree.

export const ROLES = Object.freeze({
  CUSTOMER: "Customer",
  PROVIDER: "Provider",
  ADMIN: "Admin",
});

// Booking statuses exactly as required by the brief.
export const BOOKING_STATUS = Object.freeze({
  REQUESTED: "Requested",
  ACCEPTED: "Accepted",
  ON_THE_WAY: "On the way",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
});

// State machine: key = current status, value = statuses it may move to.
// Completed and Cancelled are terminal (empty array).
export const ALLOWED_TRANSITIONS = Object.freeze({
  [BOOKING_STATUS.REQUESTED]: [BOOKING_STATUS.ACCEPTED, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.ACCEPTED]: [BOOKING_STATUS.ON_THE_WAY, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.ON_THE_WAY]: [BOOKING_STATUS.IN_PROGRESS, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.IN_PROGRESS]: [BOOKING_STATUS.COMPLETED],
  [BOOKING_STATUS.COMPLETED]: [],
  [BOOKING_STATUS.CANCELLED]: [],
});

export const APPLICATION_STATUS = Object.freeze({
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
});

export const CATEGORIES = [
  "Plumbing",
  "Electrician",
  "AC Repair",
  "Cleaning",
  "Appointments",
  "Bill Payment Help",
];

export const AREAS = [
  "Gulshan-e-Iqbal",
  "Gulistan-e-Johar",
  "North Nazimabad",
  "Saddar",
  "Clifton",
  "DHA",
  "Malir",
  "Korangi",
];

export const TRANSACTION_TYPE = Object.freeze({
  TOPUP: "Topup",
  PAYMENT: "Payment",
  REFUND: "Refund",
});

// Simulated fixed prices in paisa (1 PKR = 100 paisa). Set on the server so a
// customer can never send their own price.
export const CATEGORY_PRICES = Object.freeze({
  Plumbing: 150000,
  Electrician: 120000,
  "AC Repair": 250000,
  Cleaning: 180000,
  Appointments: 50000,
  "Bill Payment Help": 30000,
});

// Which booking statuses each role is allowed to request through the API.
// Ownership (is this MY booking?) is checked separately in the controller.
export const ROLE_ALLOWED_STATUS = Object.freeze({
  [ROLES.CUSTOMER]: [BOOKING_STATUS.CANCELLED],
  [ROLES.PROVIDER]: [
    BOOKING_STATUS.ACCEPTED,
    BOOKING_STATUS.ON_THE_WAY,
    BOOKING_STATUS.IN_PROGRESS,
    BOOKING_STATUS.COMPLETED,
    BOOKING_STATUS.CANCELLED,
  ],
  [ROLES.ADMIN]: [BOOKING_STATUS.CANCELLED],
});

// Simulated platform commission on net revenue (10%). Used only for the dashboard.
export const PLATFORM_COMMISSION_RATE = 0.1;
