import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { updateAuthUserProfile } from "../redux/userSlice";
import { getUserAvatar, getDefaultAvatar } from "../utils/avatar.js";
import { API_URL } from "../utils/api";
import {
  LuCamera,
  LuUpload,
  LuTrash2,
  LuGlobe,
  LuLock,
  LuShieldCheck,
} from "react-icons/lu";
import { IoClose } from "react-icons/io5";

const ALLOWED_AVATAR_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

const VISIBILITY_OPTIONS = [
  {
    value: "PUBLIC",
    label: "Public",
    Icon: LuGlobe,
    description:
      "Visible to everyone, including new users and people you haven't chatted with yet.",
  },
  {
    value: "PRIVATE",
    label: "Private",
    Icon: LuLock,
    description:
      "Only users you have had a conversation with can see you. Hidden from strangers and new users.",
  },
];

const ProfileSettingsModal = ({ isOpen, onClose }) => {
  const { authUser } = useSelector((store) => store.user);
  const dispatch = useDispatch();

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [visibility, setVisibility] = useState(
    authUser?.profileVisibility || authUser?.profilePhotoVisibility || "PUBLIC",
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setVisibility(
      authUser?.profileVisibility ||
        authUser?.profilePhotoVisibility ||
        "PUBLIC",
    );
    if (!isOpen) {
      setSelectedFile(null);
      setPreviewUrl(null);
      setLoading(false);
    }
  }, [authUser?.profileVisibility, authUser?.profilePhotoVisibility, isOpen]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const getAuthConfig = (timeout = 30000) => ({
    withCredentials: true,
    timeout,
  });

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      return toast.error(
        "Invalid file type. Only JPEG, PNG, WEBP, and GIF images are allowed.",
      );
    }
    if (file.size > MAX_AVATAR_BYTES) {
      return toast.error("File size cannot exceed 5MB");
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const applyAvatarUpdate = (data) => {
    dispatch(
      updateAuthUserProfile({
        profilePhoto: data.profilePhoto,
        profilePhotoVisibility: data.profilePhotoVisibility,
      }),
    );
    setSelectedFile(null);
    setPreviewUrl(null);
  };

  const handleUploadPhoto = async () => {
    if (!selectedFile || loading) return;
    const formData = new FormData();
    formData.append("image", selectedFile);

    setLoading(true);
    try {
      const res = await axios.post(
        `${API_URL}/api/v1/user/profile-photo`,
        formData,
        getAuthConfig(60000),
      );

      if (res.data?.success) {
        toast.success(res.data.message || "Profile photo updated!");
        applyAvatarUpdate(res.data);
      }
    } catch (err) {
      const msg =
        err.code === "ECONNABORTED"
          ? "Profile photo upload timed out. Please try again."
          : err.response?.data?.message ||
            err.message ||
            "Failed to upload photo";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPhoto = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const res = await axios.delete(
        `${API_URL}/api/v1/user/profile-photo`,
        getAuthConfig(),
      );

      if (res.data?.success) {
        toast.success("Profile photo reset to default avatar");
        applyAvatarUpdate(res.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to reset photo");
    } finally {
      setLoading(false);
    }
  };

  const handleVisibilityChange = async (newVisibility) => {
    if (!newVisibility || newVisibility === visibility || loading) return;
    const previousVisibility = visibility;
    setVisibility(newVisibility);
    try {
      const res = await axios.put(
        `${API_URL}/api/v1/user/profile-visibility`,
        { visibility: newVisibility },
        { withCredentials: true },
      );

      if (res.data?.success) {
        toast.success(
          `Profile visibility set to ${newVisibility.toLowerCase()}`,
        );
        dispatch(
          updateAuthUserProfile({
            profileVisibility: newVisibility,
            profilePhotoVisibility: newVisibility,
          }),
        );
      }
    } catch (err) {
      setVisibility(previousVisibility);
      toast.error(err.response?.data?.message || "Failed to update visibility");
    }
  };

  const displayedPhoto = previewUrl || getUserAvatar(authUser);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in">
      <div className="bg-zinc-900 border border-zinc-800 w-full max-w-lg rounded-2xl shadow-2xl text-white flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-900/80">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Profile Settings
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Manage your personal avatar and privacy preferences
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            title="Close"
          >
            <IoClose className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {/* Avatar & Profile Card */}
          <div className="bg-zinc-950/40 border border-zinc-800/80 rounded-xl p-4">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
              {/* Avatar Preview with Camera hover overlay */}
              <div className="relative group flex-shrink-0">
                <div className="w-20 h-20 rounded-full border-2 border-zinc-700/80 overflow-hidden bg-zinc-800 shadow-inner">
                  <img
                    src={displayedPhoto}
                    alt="Profile"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.target.src = getDefaultAvatar(authUser);
                    }}
                  />
                </div>
                <label
                  htmlFor="avatar-upload"
                  className="absolute inset-0 bg-black/60 rounded-full flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity text-white text-[10px] font-medium"
                  title="Change photo"
                >
                  <LuCamera className="w-5 h-5 mb-0.5" />
                  <span>Edit</span>
                </label>
                <input
                  id="avatar-upload"
                  type="file"
                  accept="image/png, image/jpeg, image/webp, image/gif"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>

              {/* Details & Actions */}
              <div className="flex-1 min-w-0 text-center sm:text-left">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <h3 className="text-sm font-semibold text-zinc-100 truncate">
                    {authUser?.fullName}
                  </h3>
                  {authUser?.gender && (
                    <span className="text-[10px] font-medium px-2 py-0.5 bg-zinc-800 text-zinc-300 rounded-full border border-zinc-700 uppercase tracking-wider">
                      {authUser.gender}
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-400 truncate mt-0.5">
                  @{authUser?.userName}
                </p>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-3">
                  <label
                    htmlFor="avatar-upload"
                    className="btn btn-xs h-8 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700 font-medium normal-case gap-1.5 cursor-pointer shadow-sm"
                  >
                    <LuUpload className="w-3.5 h-3.5" />
                    <span>Upload New</span>
                  </label>

                  {!selectedFile && (
                    <button
                      type="button"
                      onClick={handleResetPhoto}
                      disabled={loading}
                      className="btn btn-xs h-8 px-3 btn-ghost text-zinc-400 hover:text-red-400 hover:bg-red-950/20 font-normal normal-case gap-1.5 transition-colors"
                    >
                      <LuTrash2 className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-zinc-500 mt-2">
                  Supports JPEG, PNG, WEBP, or GIF (Max 5MB)
                </p>
              </div>
            </div>

            {/* Selected File Confirmation Bar */}
            {selectedFile && (
              <div className="mt-3.5 pt-3.5 border-t border-zinc-800/80 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 text-left">
                  <p className="text-xs text-emerald-400 font-medium truncate">
                    New photo:{" "}
                    <span className="text-zinc-200">{selectedFile.name}</span>
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    {(selectedFile.size / 1024).toFixed(0)} KB
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setPreviewUrl(null);
                    }}
                    className="btn btn-xs h-7 px-2.5 btn-ghost text-zinc-400 hover:text-white normal-case"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleUploadPhoto}
                    className="btn btn-xs h-7 px-3 bg-blue-600 hover:bg-blue-500 text-white border-none font-medium normal-case shadow-sm"
                  >
                    {loading ? "Saving..." : "Save Photo"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Profile Visibility Section */}
          <div className="space-y-3">
            <div>
              <h4 className="text-xs font-semibold text-zinc-200 uppercase tracking-wider flex items-center gap-1.5">
                <LuShieldCheck className="w-4 h-4 text-zinc-400" />
                Profile Visibility
              </h4>
              <p className="text-xs text-zinc-400 mt-0.5">
                Control whether users with whom you have never had a
                conversation can see you.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {VISIBILITY_OPTIONS.map(({ value, label, Icon, description }) => {
                const isActive = visibility === value;
                return (
                  <div
                    key={value}
                    onClick={() => handleVisibilityChange(value)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                      isActive
                        ? "bg-blue-950/30 border-blue-500/80 shadow-sm"
                        : "bg-zinc-950/40 border-zinc-800/80 hover:border-zinc-700 hover:bg-zinc-800/30 text-zinc-400"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                        <Icon
                          className={`w-4 h-4 ${
                            isActive ? "text-blue-400" : "text-zinc-500"
                          }`}
                        />
                        {label}
                      </span>
                      <span
                        className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                          isActive
                            ? "border-blue-400 bg-blue-500"
                            : "border-zinc-600"
                        }`}
                      >
                        {isActive && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-normal">
                      {description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-zinc-950/60 border-t border-zinc-800 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-sm h-9 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700 text-xs font-medium normal-case shadow-sm"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProfileSettingsModal;
