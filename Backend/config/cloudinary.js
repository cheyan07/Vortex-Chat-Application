import { v2 as cloudinary } from "cloudinary";
import { env } from "./env.js";

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

const hasCloudinaryConfig = () =>
  Boolean(
    env.CLOUDINARY_CLOUD_NAME &&
    env.CLOUDINARY_API_KEY &&
    env.CLOUDINARY_API_SECRET,
  );

export const uploadToCloudinary = (
  fileBuffer,
  folder = "vortex/avatars",
  mimeType = "image/jpeg",
) => {
  return new Promise((resolve, reject) => {
    if (!hasCloudinaryConfig()) {
      console.warn(
        "⚠️ Cloudinary credentials not configured; using data URI fallback",
      );
      const safeMime = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
      ].includes(mimeType)
        ? mimeType
        : "image/jpeg";
      const base64Data = `data:${safeMime};base64,${fileBuffer.toString("base64")}`;
      return resolve({
        secure_url: base64Data,
        public_id: `mock_${Date.now()}`,
      });
    }

    const transformation = [
      { width: 400, height: 400, crop: "fill", gravity: "face" },
      { quality: "auto", fetch_format: "auto" },
    ];

    let settled = false;
    const finishReject = (err) => {
      if (settled) return;
      settled = true;
      reject(
        err instanceof Error
          ? err
          : new Error(err?.message || "Cloudinary upload failed"),
      );
    };

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        transformation,
        timeout: 60000,
      },
      (error, result) => {
        if (error) return finishReject(error);
        if (!result?.secure_url) {
          return finishReject(
            new Error("Cloudinary returned an incomplete upload response"),
          );
        }
        if (settled) return;
        settled = true;
        resolve(result);
      },
    );

    uploadStream.on("error", finishReject);
    uploadStream.end(fileBuffer);
  });
};

export const deleteFromCloudinary = async (publicId) => {
  if (!publicId || publicId.startsWith("mock_") || !hasCloudinaryConfig()) {
    return true;
  }

  try {
    const result = await cloudinary.uploader.destroy(publicId);
    return result.result === "ok";
  } catch (error) {
    console.error("Cloudinary delete error:", error);
    return false;
  }
};

export default cloudinary;
