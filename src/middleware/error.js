// 404 handler and the one central error handler for the whole API.
import { ApiError } from "../utils/ApiError.js";

export const notFound = (req, _res, next) =>
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));

export const errorHandler = (err, _req, res, _next) => {
  let status = err.statusCode || 500;
  let message = err.message || "Server error";

  if (err.name === "ValidationError") {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join(", ");
  } else if (err.code === 11000) {
    status = 409;
    message = "Duplicate value: this record already exists";
  } else if (err.name === "CastError") {
    status = 400;
    message = "Invalid id";
  } else if (err.name === "MulterError") {
    status = 400;
  }

  if (status === 500) console.error(err);
  res.status(status).json({ success: false, message });
};
