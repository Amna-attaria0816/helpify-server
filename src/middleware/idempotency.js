// Reads and validates the Idempotency-Key header. The client creates a new key
// (for example a UUID) per payment attempt and re-sends the SAME key on retries.
import { ApiError } from "../utils/ApiError.js";

export function requireIdempotencyKey(req, _res, next) {
  const key = (req.get("Idempotency-Key") || "").trim();
  if (!/^[A-Za-z0-9_.:-]{8,100}$/.test(key)) {
    return next(new ApiError(400, "A valid Idempotency-Key header (8-100 characters) is required"));
  }
  req.idempotencyKey = key;
  next();
}
