// Creates persistent notifications. Clients read them through the notification
// endpoints (polling), so nothing here depends on a live connection.
import { Notification } from "../models/index.js";

export const notifyUser = ({ user, type, title, message, booking }) =>
  Notification.create({ user, type, title, message, booking });

// One notification per user id in a single database round trip.
export const notifyMany = (userIds, { type, title, message, booking }) =>
  Notification.insertMany(userIds.map((user) => ({ user, type, title, message, booking })));
