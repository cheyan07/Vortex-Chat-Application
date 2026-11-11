import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { updateAuthUserProfile } from "../redux/userSlice";

const ProfileSettingsModal = ({ isOpen, onClose }) => {
  const { authUser } = useSelector((store) => store.user);
  const dispatch = useDispatch();

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [visibility, setVisibility] = useState(
    authUser?.profilePhotoVisibility || "PRIVATE"
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setVisibility(authUser?.profilePhotoVisibility || "PRIVATE");
    if (!isOpen) {
      setSelectedFile(null);
      setPreviewUrl(null);
    }
  }, [authUser?.profilePhotoVisibility, isOpen]);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        return toast.error("File size cannot exceed 5MB");
      }
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleUploadPhoto = async () => {
    if (!selectedFile) return;
    const formData = new FormData();
    formData.append("image", selectedFile);

    setLoading(true);
    try {
      const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
      const res = await axios.post(`${apiUrl}/api/v1/user/profile-photo`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
        withCredentials: true,
      });

      if (res.data?.success) {
        toast.success(res.data.message || "Profile photo updated!");
        dispatch(
          updateAuthUserProfile({
            profilePhoto: res.data.profilePhoto,
            profilePhotoVisibility: res.data.profilePhotoVisibility,
          })
        );
        setSelectedFile(null);
        setPreviewUrl(null);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to upload photo");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPhoto = async () => {
    setLoading(true);
    try {
      const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
      const res = await axios.delete(`${apiUrl}/api/v1/user/profile-photo`, {
        withCredentials: true,
      });

      if (res.data?.success) {
        toast.success("Profile photo reset to default avatar");
        dispatch(
          updateAuthUserProfile({
            profilePhoto: res.data.profilePhoto,
            profilePhotoVisibility: res.data.profilePhotoVisibility,
          })
        );
        setSelectedFile(null);
        setPreviewUrl(null);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to reset photo");
    } finally {
      setLoading(false);
    }
  };

  const handleVisibilityChange = async (newVisibility) => {
    setVisibility(newVisibility);
    try {
      const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
      const res = await axios.put(
        `${apiUrl}/api/v1/user/profile-photo/visibility`,
        { visibility: newVisibility },
        { withCredentials: true }
      );

      if (res.data?.success) {
        toast.success(`Photo visibility set to ${newVisibility}`);
        dispatch(
          updateAuthUserProfile({
            profilePhotoVisibility: newVisibility,
          })
        );
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update visibility");
    }
  };

  const displayedPhoto =
    previewUrl || authUser?.profilePhoto || "https://tinyurl.com/3xcr7zdf";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-700 w-full max-w-md rounded-2xl shadow-2xl p-6 text-white flex flex-col gap-4 animate-fade-in">
        <div className="flex justify-between items-center pb-2 border-b border-zinc-800">
          <h2 className="text-xl font-bold text-purple-400">Profile Settings</h2>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white font-bold text-lg"
          >
            ✕
          </button>
        </div>

        {/* Current Avatar & Upload */}
        <div className="flex flex-col items-center gap-3">
          <div className="avatar">
            <div className="w-24 h-24 rounded-full border-2 border-purple-500 shadow-md">
              <img
                src={displayedPhoto}
                alt="Profile"
                onError={(e) => {
                  e.target.src = "https://tinyurl.com/3xcr7zdf";
                }}
              />
            </div>
          </div>

          <div className="text-center">
            <p className="font-bold text-base text-zinc-100">{authUser?.fullName}</p>
            <p className="text-xs text-zinc-400">@{authUser?.userName}</p>
          </div>

          {/* File Input */}
          <div className="flex flex-col items-center gap-2 mt-1">
            <label className="btn btn-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-600 cursor-pointer">
              Choose Photo
              <input
                type="file"
                accept="image/png, image/jpeg, image/webp"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>

            {selectedFile && (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleUploadPhoto}
                  className="btn btn-xs bg-purple-700 hover:bg-purple-600 text-white"
                >
                  {loading ? "Uploading..." : "Save Photo"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setPreviewUrl(null);
                  }}
                  className="btn btn-xs btn-ghost text-zinc-400"
                >
                  Cancel
                </button>
              </div>
            )}

            {!selectedFile && (
              <button
                type="button"
                onClick={handleResetPhoto}
                disabled={loading}
                className="text-xs text-zinc-400 hover:text-red-400 underline transition-colors"
              >
                Reset to default avatar
              </button>
            )}
          </div>
        </div>

        {/* Privacy Setting */}
        <div className="bg-zinc-800/60 p-3.5 rounded-xl border border-zinc-700/80 flex flex-col gap-2">
          <span className="text-xs font-bold text-zinc-200">
            Profile Photo Privacy (Cloudinary)
          </span>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleVisibilityChange("PRIVATE")}
              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold border transition-all ${
                visibility === "PRIVATE"
                  ? "bg-purple-900/70 border-purple-500 text-purple-200"
                  : "bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white"
              }`}
            >
              🔒 Private (Default)
            </button>
            <button
              type="button"
              onClick={() => handleVisibilityChange("PUBLIC")}
              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold border transition-all ${
                visibility === "PUBLIC"
                  ? "bg-purple-900/70 border-purple-500 text-purple-200"
                  : "bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white"
              }`}
            >
              🌐 Public
            </button>
          </div>

          <p className="text-[11px] text-zinc-400 leading-relaxed mt-1">
            {visibility === "PRIVATE"
              ? "🔒 Private: Only you can view your photo. Other users see a default avatar."
              : "🌐 Public: Other users can view your Cloudinary photo."}
          </p>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-sm btn-ghost text-zinc-400"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProfileSettingsModal;

