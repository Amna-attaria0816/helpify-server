// Persistent notifications stored in MongoDB with read/unread state.
import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: {
      type: String,
      enum: ["booking_status", "new_job", "provider_review", "payment", "system"],
      default: "system",
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking" },
    read: { type: Boolean, default: false },
    readAt: Date,
  },
  { timestamps: true }
);

// Fast unread count and list per user.
notificationSchema.index({ user: 1, read: 1, createdAt: -1 });

export default mongoose.model("Notification", notificationSchema);
