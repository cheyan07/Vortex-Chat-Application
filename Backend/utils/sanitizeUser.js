export const MALE_DEFAULT_PHOTO = "/default_male.jpg";
export const FEMALE_DEFAULT_PHOTO = "/default_female.jpg";

export const getDefaultPhotoForGender = (gender) =>
  String(gender || "").toLowerCase() === "female"
    ? FEMALE_DEFAULT_PHOTO
    : MALE_DEFAULT_PHOTO;

const isLegacyDefaultPhoto = (url) =>
  typeof url === "string" &&
  (url.includes("tinyurl.com/mr473d5w") ||
    url.includes("tinyurl.com/3xcr7zdf") ||
    url.includes("default_male") ||
    url.includes("default_female"));

/**
 * Sanitizes a user object or Mongoose document for a given viewer,
 * masking private profile photos while preserving gender-appropriate local default avatars.
 */
export const sanitizeUserForViewer = (userDoc, requestingUserId) => {
  if (!userDoc) return userDoc;
  const raw =
    typeof userDoc.toObject === "function"
      ? userDoc.toObject()
      : { ...userDoc };
  const userIdStr = raw._id?.toString?.();
  const isOwner =
    Boolean(requestingUserId && userIdStr) &&
    userIdStr === requestingUserId.toString();

  const visibility = raw.profilePhotoVisibility || "PUBLIC";
  const showPhoto = isOwner || visibility === "PUBLIC";
  const defaultPhoto = getDefaultPhotoForGender(raw.gender);
  const resolvedPhoto =
    showPhoto && raw.profilePhoto && !isLegacyDefaultPhoto(raw.profilePhoto)
      ? raw.profilePhoto
      : defaultPhoto;

  delete raw.password;
  delete raw.profilePhotoPublicId;
  delete raw.tokenVersion;

  return {
    ...raw,
    profilePhoto: resolvedPhoto,
    profilePhotoVisibility: visibility,
    profileVisibility: raw.profileVisibility || "PUBLIC",
  };
};
