// One review per booking, written by the customer after the job is Completed.
import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    // unique:true = a booking can be reviewed only once (enforced by the database).
    booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true, unique: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    provider: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

export default mongoose.model("Review", reviewSchema);
