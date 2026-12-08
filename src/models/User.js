// A single User collection for all three roles. Role decides what the user can do.
import mongoose from "mongoose";
import bcrypt from "bcryptjs"; // pure JavaScript: no native build, works on Vercel; hashes are compatible with bcrypt
import { ROLES } from "../constants/index.js";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: { type: String, trim: true },
    // select:false keeps the hash out of every query unless explicitly requested.
    password: { type: String, required: true, minlength: 8, select: false },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.CUSTOMER,
    },
    language: { type: String, enum: ["en", "ur"], default: "en" },
    // Only meaningful for providers. Set to true by an admin on approval.
    isVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    // Rating summary for providers. Recomputed from the Review collection
    // every time a review is added, so it can never drift out of sync.
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

// Hash the password only when it was set or changed.
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

// Never leak the hash or internal version key in JSON responses.
userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model("User", userSchema);
