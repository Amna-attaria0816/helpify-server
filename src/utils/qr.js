// Builds the public tracking link and turns it into a QR code image.
import QRCode from "qrcode";
import { env } from "../config/env.js";

// The frontend route /track/:token shows the public tracking page.
export const buildTrackingUrl = (publicToken) => `${env.clientUrl}/track/${publicToken}`;

// Returns a "data:image/png;base64,..." string that an <img src> can show directly.
export const generateQrDataUrl = (url) =>
  QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 240 });
