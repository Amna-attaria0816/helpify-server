// Saves an uploaded file buffer. Uses Cloudinary when configured, else local disk.
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { v2 as cloudinary } from "cloudinary";
import { env, cloudinaryEnabled } from "../config/env.js";
import { ApiError } from "./ApiError.js";

if (cloudinaryEnabled) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
  });
}

const uploadDir = path.resolve("uploads");

export async function saveFile(file) {
  if (cloudinaryEnabled) {
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: "helpify/providers", resource_type: "auto" }, (err, res) =>
          err ? reject(err) : resolve(res)
        )
        .end(file.buffer);
    });
    return {
      url: result.secure_url,
      storage: "cloudinary",
      publicId: result.public_id,
      originalName: file.originalname,
      mimeType: file.mimetype,
    };
  }

  // Vercel's file system is read-only, so documents cannot be stored on disk there.
  if (process.env.VERCEL) {
    throw new ApiError(500, "File storage is not configured. Set the CLOUDINARY_* environment variables.");
  }

  // Random file name: never trust the client's file name on disk.
  const ext = path.extname(file.originalname).toLowerCase();
  const name = `${crypto.randomBytes(16).toString("hex")}${ext}`;
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(path.join(uploadDir, name), file.buffer);
  return {
    url: `/uploads/${name}`,
    storage: "local",
    originalName: file.originalname,
    mimeType: file.mimetype,
  };
}
