// A provider's onboarding request with uploaded documents. An admin reviews it.
import mongoose from "mongoose";
import { APPLICATION_STATUS, CATEGORIES, AREAS } from "../constants/index.js";

const documentSchema = new mongoose.Schema(
  {
    label: { type: String, default: "Document" }, // e.g. "CNIC front", "Trade certificate"
    url: { type: String, required: true },
    storage: { type: String, enum: ["local", "cloudinary"], required: true },
    publicId: String, // Cloudinary id, used if the file must be removed later
    originalName: String,
    mimeType: String,
  },
  { _id: false }
);

const providerApplicationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    categories: [{ type: String, enum: CATEGORIES }],
    areas: [{ type: String, enum: AREAS }],
    experienceYears: { type: Number, min: 0, max: 60, default: 0 },
    bio: { type: String, maxlength: 500 },
    documents: [documentSchema],
    status: {
      type: String,
      enum: Object.values(APPLICATION_STATUS),
      default: APPLICATION_STATUS.PENDING,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewNote: String,
    reviewedAt: Date,
  },
  { timestamps: true }
);

export default mongoose.model("ProviderApplication", providerApplicationSchema);
