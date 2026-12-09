import toast from "react-hot-toast";

/**
 * Global deduplication wrapper for react-hot-toast.
 * Ensures that if identical toast messages are triggered repeatedly
 * (e.g. repeated button clicks, form validation errors, or selecting options),
 * the existing toast is updated in-place rather than stacking duplicate banners.
 */
const patchToastMethod = (originalFn) => {
  if (typeof originalFn !== "function") return originalFn;
  return (message, options = {}) => {
    const id =
      options?.id || (typeof message === "string" ? message : undefined);
    return originalFn(message, {
      id,
      ...options,
    });
  };
};

if (typeof toast.success === "function") {
  toast.success = patchToastMethod(toast.success);
}
if (typeof toast.error === "function") {
  toast.error = patchToastMethod(toast.error);
}
if (typeof toast.loading === "function") {
  toast.loading = patchToastMethod(toast.loading);
}
if (typeof toast.custom === "function") {
  toast.custom = patchToastMethod(toast.custom);
}

export default toast;
