export const MALE_DEFAULT_PHOTO = "https://tinyurl.com/mr473d5w";
export const FEMALE_DEFAULT_PHOTO = "https://tinyurl.com/3xcr7zdf";

export const getDefaultPhotoForGender = (gender) =>
  String(gender || "").toLowerCase() === "female"
    ? FEMALE_DEFAULT_PHOTO
    : MALE_DEFAULT_PHOTO;

/**
 * Sanitizes a user object or Mongoose document for a given viewer,
 * masking private profile photos while preserving gender-appropriate default avatars.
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

  delete raw.password;
  delete raw.profilePhotoPublicId;

  return {
    ...raw,
    profilePhoto:
      showPhoto && raw.profilePhoto ? raw.profilePhoto : defaultPhoto,
    profilePhotoVisibility: visibility,
    profileVisibility: raw.profileVisibility || "PUBLIC",
  };
};
