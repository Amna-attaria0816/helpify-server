// Multer keeps the upload in memory; the controller then sends it to Cloudinary
// (if configured) or writes it to server/uploads. Only images and PDFs, max 5 MB.
import multer from "multer";
import { ApiError } from "../utils/ApiError.js";

const ALLOWED = ["image/jpeg", "image/png", "application/pdf"];

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) =>
    ALLOWED.includes(file.mimetype)
      ? cb(null, true)
      : cb(new ApiError(400, "Only JPG, PNG or PDF files are allowed")),
});
