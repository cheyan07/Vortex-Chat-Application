import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { updateAuthUserProfile } from "../redux/userSlice";
import { IoColorPaletteOutline, IoImageOutline } from "react-icons/io5";

export const THEME_PRESETS = [
  {
    id: "default",
    name: "Your Name Anime",
    tagline: "Twilight sky & shooting stars",
    color: "from-purple-500 to-indigo-600",
    preview: "linear-gradient(135deg, #4f46e5, #9333ea, #db2777)",
  },
  {
    id: "cyberpunk",
    name: "Midnight Cyberpunk",
    tagline: "Neon violet & futuristic cyan",
    color: "from-fuchsia-600 to-cyan-500",
    preview: "linear-gradient(135deg, #c026d3, #2563eb, #06b6d4)",
  },
  {
    id: "ocean",
    name: "Deep Ocean",
    tagline: "Submerged marine & cyan glow",
    color: "from-blue-600 to-cyan-400",
    preview: "linear-gradient(135deg, #1e3a8a, #0284c7, #38bdf8)",
  },
  {
    id: "emerald",
    name: "Emerald Aurora",
    tagline: "Northern lights & mint glow",
    color: "from-emerald-600 to-teal-400",
    preview: "linear-gradient(135deg, #065f46, #059669, #2dd4bf)",
  },
  {
    id: "sunset",
    name: "Sunset Amber",
    tagline: "Warm dusk rose & golden embers",
    color: "from-rose-500 to-amber-500",
    preview: "linear-gradient(135deg, #e11d48, #ea580c, #f59e0b)",
  },
  {
    id: "light",
    name: "Frosted Crystal",
    tagline: "Clean, luminous bright frosted glass",
    color: "from-slate-200 to-zinc-400",
    preview: "linear-gradient(135deg, #e2e8f0, #cbd5e1, #94a3b8)",
  },
];

const ALLOWED_WALLPAPER_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_WALLPAPER_BYTES = 8 * 1024 * 1024;

const ThemeModal = ({ isOpen, onClose }) => {
  const { authUser } = useSelector((store) => store.user);
  const dispatch = useDispatch();

  const [currentTheme, setCurrentTheme] = useState(authUser?.theme || "default");
  const [selectedWallpaperFile, setSelectedWallpaperFile] = useState(null);
  const [wallpaperPreview, setWallpaperPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  useEffect(() => {
    setCurrentTheme(authUser?.theme || "default");
    if (!isOpen) {
      setSelectedWallpaperFile(null);
      setWallpaperPreview(null);
      setUploadError("");
      setLoading(false);
    }
  }, [authUser?.theme, isOpen]);

  useEffect(() => {
    return () => {
      if (wallpaperPreview) {
        URL.revokeObjectURL(wallpaperPreview);
      }
    };
  }, [wallpaperPreview]);

  if (!isOpen) return null;

  const getAuthConfig = (timeout = 30000) => ({
    withCredentials: true,
    timeout,
    ...(authUser?.token
      ? { headers: { Authorization: `Bearer ${authUser.token}` } }
      : {}),
  });

  const handleSelectTheme = async (themeId) => {
    setCurrentTheme(themeId);
    try {
      const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
      const res = await axios.put(
        `${apiUrl}/api/v1/user/theme`,
        { theme: themeId },
        getAuthConfig()
      );
      if (res.data?.success) {
        toast.success(`Theme updated to ${themeId}`);
        dispatch(updateAuthUserProfile({ theme: themeId }));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update theme");
    }
  };

  const handleWallpaperFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_WALLPAPER_TYPES.includes(file.type)) {
      const msg = "Invalid file type. Only JPEG, PNG, WEBP, and GIF images are allowed.";
      setUploadError(msg);
      return toast.error(msg);
    }

    if (file.size > MAX_WALLPAPER_BYTES) {
      const msg = "Wallpaper file size cannot exceed 8MB";
      setUploadError(msg);
      return toast.error(msg);
    }

    setUploadError("");
    setSelectedWallpaperFile(file);
    setWallpaperPreview(URL.createObjectURL(file));
  };

  const handleUploadWallpaper = async () => {
    if (!selectedWallpaperFile || loading) return;
    const formData = new FormData();
    formData.append("image", selectedWallpaperFile);

    setLoading(true);
    setUploadError("");
    try {
      const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
      // Let browser/Axios XHR set multipart/form-data Content-Type with its boundary automatically
      const res = await axios.post(
        `${apiUrl}/api/v1/user/wallpaper`,
        formData,
        getAuthConfig(60000)
      );

      if (res.data?.success && res.data?.wallpaper) {
        toast.success(res.data.message || "Custom wallpaper uploaded successfully!");
        dispatch(updateAuthUserProfile({ wallpaper: res.data.wallpaper }));
        setSelectedWallpaperFile(null);
        setWallpaperPreview(null);
      } else {
        const msg = res.data?.message || "Server did not return a wallpaper URL.";
        setUploadError(msg);
        toast.error(msg);
      }
    } catch (err) {
      const msg =
        err.code === "ECONNABORTED"
          ? "Wallpaper upload timed out. Try a smaller image or check your connection."
          : err.response?.data?.message || err.message || "Failed to upload wallpaper";
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResetWallpaper = async () => {
    if (loading) return;
    setLoading(true);
    setUploadError("");
    try {
      const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
      const res = await axios.delete(`${apiUrl}/api/v1/user/wallpaper`, getAuthConfig());

      if (res.data?.success) {
        toast.success("Wallpaper reset to default anime wallpaper");
        dispatch(updateAuthUserProfile({ wallpaper: "" }));
        setSelectedWallpaperFile(null);
        setWallpaperPreview(null);
      }
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to reset wallpaper";
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const isCustomWallpaper = Boolean(authUser?.wallpaper);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
      <div className="bg-zinc-950/90 border border-white/15 w-full max-w-lg rounded-3xl shadow-2xl p-6 text-white max-h-[90vh] flex flex-col gap-5 backdrop-blur-2xl animate-fade-in">
        {/* Header */}
        <div className="flex justify-between items-center pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <IoColorPaletteOutline className="w-6 h-6 text-purple-400" />
            <h2 className="text-xl font-bold bg-gradient-to-r from-purple-300 to-indigo-300 bg-clip-text text-transparent">
              Theme & Wallpaper Customization
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white font-bold text-lg p-1"
          >
            ✕
          </button>
        </div>

        <div className="overflow-y-auto flex-1 flex flex-col gap-6 pr-1">
          {/* Wallpaper Section */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-zinc-200 flex items-center gap-2">
                <IoImageOutline className="w-4 h-4 text-purple-400" />
                Background Wallpaper
              </span>
              {isCustomWallpaper && (
                <button
                  type="button"
                  onClick={handleResetWallpaper}
                  disabled={loading}
                  className="text-xs text-purple-400 hover:underline"
                >
                  Reset to "Your Name" Default
                </button>
              )}
            </div>

            {/* Current Wallpaper Preview Banner */}
            <div className="relative w-full h-28 rounded-2xl overflow-hidden border border-white/15 shadow-inner">
              <img
                src={wallpaperPreview || authUser?.wallpaper || "/yourname_bg.jpg"}
                alt="Wallpaper Preview"
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.target.src = "/yourname_bg.jpg";
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end p-3">
                <span className="text-xs font-semibold text-white drop-shadow">
                  {wallpaperPreview
                    ? "Preview ready — click Save to apply"
                    : isCustomWallpaper
                    ? "Custom Cloudinary Wallpaper"
                    : "Default: Your Name Anime Wallpaper"}
                </span>
              </div>
            </div>

            {/* Upload Buttons */}
            <div className="flex items-center gap-2">
              <label
                className={`btn btn-sm bg-purple-700/80 hover:bg-purple-600 text-white border-none cursor-pointer flex-1 ${
                  loading ? "opacity-60 pointer-events-none" : ""
                }`}
              >
                Upload Custom Wallpaper
                <input
                  type="file"
                  accept="image/png, image/jpeg, image/webp, image/gif"
                  disabled={loading}
                  className="hidden"
                  onChange={handleWallpaperFileChange}
                />
              </label>

              {selectedWallpaperFile && (
                <button
                  type="button"
                  onClick={handleUploadWallpaper}
                  disabled={loading}
                  className="btn btn-sm bg-green-600 hover:bg-green-500 text-white border-none"
                >
                  {loading ? "Saving..." : "Save"}
                </button>
              )}
            </div>
            {uploadError && (
              <p className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg px-3 py-2">
                {uploadError}
              </p>
            )}
            <p className="text-[11px] text-zinc-400">
              Upload any personal photo or illustration. Stored securely on Cloudinary and instantly synchronized.
            </p>
          </div>

          {/* Theme Presets */}
          <div className="flex flex-col gap-3">
            <span className="text-sm font-bold text-zinc-200 flex items-center gap-2">
              <IoColorPaletteOutline className="w-4 h-4 text-purple-400" />
              Theme Presets
            </span>

            <div className="grid grid-cols-2 gap-3">
              {THEME_PRESETS.map((t) => {
                const isActive = currentTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTheme(t.id)}
                    className={`flex flex-col p-3 rounded-2xl border text-left transition-all ${
                      isActive
                        ? "border-purple-400 bg-purple-900/30 shadow-lg ring-2 ring-purple-500/50"
                        : "border-white/10 bg-white/5 hover:bg-white/10"
                    }`}
                  >
                    <div
                      className="w-full h-8 rounded-lg mb-2 shadow"
                      style={{ background: t.preview }}
                    />
                    <span className="text-xs font-bold text-zinc-100">{t.name}</span>
                    <span className="text-[10px] text-zinc-400 mt-0.5 leading-tight">
                      {t.tagline}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-sm btn-ghost text-zinc-300"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default ThemeModal;

