export const MALE_DEFAULT_AVATAR = "/default_male.jpg";
export const FEMALE_DEFAULT_AVATAR = "/default_female.jpg";

export const getDefaultAvatar = (userOrGender) => {
  const gender =
    typeof userOrGender === "string" ? userOrGender : userOrGender?.gender;

  if (gender && String(gender).toLowerCase() === "female") {
    return FEMALE_DEFAULT_AVATAR;
  }
  return MALE_DEFAULT_AVATAR;
};

/**
 * Returns the user's active profile photo, or the gender-appropriate default avatar.
 * Safely corrects any legacy swapped default URLs to the proper gender silhouette.
 */
export const getUserAvatar = (user) => {
  if (!user) return MALE_DEFAULT_AVATAR;
  const isFemale = String(user.gender || "").toLowerCase() === "female";

  // If user has a custom uploaded photo (e.g. Cloudinary or data URI), use it
  if (
    user.profilePhoto &&
    !user.profilePhoto.includes("tinyurl.com") &&
    !user.profilePhoto.includes("default_male") &&
    !user.profilePhoto.includes("default_female")
  ) {
    return user.profilePhoto;
  }

  return isFemale ? FEMALE_DEFAULT_AVATAR : MALE_DEFAULT_AVATAR;
};
