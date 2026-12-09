import multer from "multer";
import path from "path";

const storage = multer.memoryStorage();

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

/**
 * Validates magic bytes / file signature directly from binary buffer
 */
export const validateImageMagicBytes = (buffer) => {
  if (!buffer || buffer.length < 16) return null;

  // Reject SVG / XML / HTML payloads masquerading with padded bytes
  const headText = buffer
    .subarray(0, Math.min(buffer.length, 64))
    .toString("utf8")
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith("<svg") ||
    headText.startsWith("<?xml") ||
    headText.startsWith("<!doctype") ||
    headText.startsWith("<html")
  ) {
    return null;
  }

  // JPEG: FF D8 FF followed by valid JPEG marker byte (0xC0-0xFF)
  if (
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff &&
    buffer[3] >= 0xc0
  ) {
    return "image/jpeg";
  }

  // PNG: full 8-byte signature 89 50 4E 47 0D 0A 1A 0A + IHDR first chunk
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a &&
    buffer[12] === 0x49 &&
    buffer[13] === 0x48 &&
    buffer[14] === 0x44 &&
    buffer[15] === 0x52
  ) {
    return "image/png";
  }

  // GIF: GIF87a or GIF89a (6 bytes)
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return "image/gif";
  }

  // WEBP: RIFF (52 49 46 46) .... WEBP (57 45 42 50) + VP8 chunk header (56 50 38)
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50 &&
    buffer[12] === 0x56 &&
    buffer[13] === 0x50 &&
    buffer[14] === 0x38
  ) {
    return "image/webp";
  }

  return null;
};

const badRequestError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || "").toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return cb(
      badRequestError(
        `Invalid file extension '${ext}'. Only JPG, PNG, WEBP, and GIF files are allowed!`,
      ),
      false,
    );
  }

  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(
      badRequestError(
        `Invalid MIME type '${file.mimetype}'. Only JPEG, PNG, WEBP, and GIF images are allowed!`,
      ),
      false,
    );
  }

  cb(null, true);
};

export const uploadImage = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter,
});

/**
 * Express middleware to verify buffer signatures after Multer memory upload
 */
export const verifyImageSignature = (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "No image file provided for upload",
    });
  }

  const detectedMime = validateImageMagicBytes(req.file.buffer);
  if (!detectedMime) {
    return res.status(400).json({
      success: false,
      message:
        "File signature verification failed. The uploaded file is corrupt or not a genuine JPEG, PNG, WEBP, or GIF image.",
    });
  }

  if (detectedMime !== req.file.mimetype) {
    return res.status(400).json({
      success: false,
      message:
        "File signature mismatch. The uploaded image content does not match its declared MIME type.",
    });
  }

  req.file.verifiedMimeType = detectedMime;
  next();
};
