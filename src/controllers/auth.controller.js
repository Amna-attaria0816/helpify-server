// Register, login and "who am I".
import crypto from "crypto";
import { User, Wallet } from "../models/index.js";
import { ROLES } from "../constants/index.js";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { signToken } from "../utils/token.js";

// Constant-time string compare so the invite code cannot be guessed by timing.
const safeEqual = (a, b) => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

export const register = asyncHandler(async (req, res) => {
  const { name, email, phone, password, role = ROLES.CUSTOMER, inviteCode, language } = req.body;

  if (!name || !email || !password) throw new ApiError(400, "Name, email and password are required");
  if (password.length < 8) throw new ApiError(400, "Password must be at least 8 characters");
  if (!Object.values(ROLES).includes(role)) throw new ApiError(400, "Invalid role");

  // Admin accounts can only be created with the secret invite code.
  if (role === ROLES.ADMIN && !(inviteCode && safeEqual(inviteCode, env.adminInviteCode))) {
    throw new ApiError(403, "A valid admin invite code is required");
  }

  const user = await User.create({ name, email, phone, password, role, language });
  // Every account gets a wallet with a zero balance.
  await Wallet.create({ user: user._id });

  res.status(201).json({ success: true, token: signToken(user), user });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new ApiError(400, "Email and password are required");

  const user = await User.findOne({ email: email.toLowerCase() }).select("+password");
  // Same message for wrong email or wrong password: avoids leaking which emails exist.
  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, "Invalid email or password");
  }
  if (!user.isActive) throw new ApiError(403, "Account disabled");

  res.json({ success: true, token: signToken(user), user });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
});
