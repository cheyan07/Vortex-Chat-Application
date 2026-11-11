import React, { useState } from "react";
import { LuUserRoundSearch } from "react-icons/lu";
import { IoSettingsOutline, IoColorPaletteOutline } from "react-icons/io5";
import { BiLogOut } from "react-icons/bi";
import OtherUsers from "./OtherUsers";
import GroupCreationModal from "./GroupCreationModal";
import ProfileSettingsModal from "./ProfileSettingsModal";
import ThemeModal from "./ThemeModal";
import axios from "axios";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { setAuthUser, setSelectedUser } from "../redux/userSlice";
import { setMessages } from "../redux/messageSlice";

const Sidebar = () => {
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("direct"); // "direct" | "groups"
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);

  const navigate = useNavigate();
  const { authUser, otherUsers, groups, selectedUser } = useSelector((store) => store.user);
  const dispatch = useDispatch();

  const logoutHandler = async () => {
    try {
      const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
      const res = await axios.post(
        `${apiUrl}/api/v1/user/logout`,
        {},
        { withCredentials: true }
      );
      toast.success(res.data?.message || "Logged out successfully");
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Failed to logout");
    }
    dispatch(setAuthUser(null));
    dispatch(setSelectedUser(null));
    dispatch(setMessages(null));
    navigate("/login");
  };

  const searchSubmitHandler = (e) => {
    e.preventDefault();
    if (!search.trim()) return;
    const query = search.toLowerCase().trim();

    if (activeTab === "groups") {
      const match = groups?.find((g) =>
        g.groupName?.toLowerCase().includes(query)
      );
      if (match) {
        dispatch(setSelectedUser(match));
        setSearch("");
      } else {
        toast.error("Group not found!");
      }
    } else {
      const match = otherUsers?.find(
        (user) =>
          user.fullName?.toLowerCase().includes(query) ||
          user.userName?.toLowerCase().includes(query)
      );
      if (match) {
        dispatch(setSelectedUser(match));
        setSearch("");
      } else {
        toast.error("User not found!");
      }
    }
  };

  return (
    <div
      className={`${
        selectedUser ? "hidden md:flex" : "flex"
      } w-full md:w-80 min-w-0 border-r md:border-r-0 border-white/10 p-4 flex-col bg-black/35 backdrop-blur-2xl text-white vortex-sidebar`}
    >
      {/* Header with User Info, Theme & Settings */}
      <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
        <div
          onClick={() => setShowSettingsModal(true)}
          className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer hover:opacity-85 transition-opacity"
          title="Open Profile Settings"
        >
          <div className="w-10 h-10 flex-shrink-0 rounded-full border-2 border-purple-400 overflow-hidden shadow-md">
            <img
              src={authUser?.profilePhoto || "https://tinyurl.com/3xcr7zdf"}
              alt="avatar"
              onError={(e) => {
                e.target.src = "https://tinyurl.com/3xcr7zdf";
              }}
            />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-sm font-bold text-zinc-100 truncate">
              {authUser?.fullName}
            </span>
            <span className="text-[11px] text-purple-300 font-medium truncate">@{authUser?.userName}</span>
          </div>
        </div>

        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => setShowThemeModal(true)}
            className="btn btn-ghost btn-circle btn-sm text-zinc-300 hover:text-purple-300 hover:bg-white/10"
            title="Theme & Wallpaper Settings"
          >
            <IoColorPaletteOutline className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="btn btn-ghost btn-circle btn-sm text-zinc-300 hover:text-white hover:bg-white/10"
            title="Profile & Privacy Settings"
          >
            <IoSettingsOutline className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={logoutHandler}
            className="btn btn-ghost btn-circle btn-sm text-zinc-300 hover:text-red-400 hover:bg-white/10"
            title="Logout"
          >
            <BiLogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Search Input */}
      <form onSubmit={searchSubmitHandler} className="flex items-center gap-2 mb-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input input-sm input-bordered bg-black/30 border-white/15 text-white placeholder-zinc-300 rounded-xl flex-1 text-xs focus:outline-none focus:border-purple-400 backdrop-blur-md"
          type="text"
          placeholder={activeTab === "groups" ? "Search groups..." : "Search users..."}
        />
        <button
          type="submit"
          className="btn btn-sm bg-purple-600/80 hover:bg-purple-600 text-white border-none rounded-xl"
        >
          <LuUserRoundSearch className="w-4 h-4" />
        </button>
      </form>

      {/* Navigation Tabs */}
      <div className="flex items-center justify-between mb-3 border-b border-white/10 pb-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("direct")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === "direct"
                ? "bg-purple-600/80 text-white shadow-md border border-purple-400/30"
                : "text-zinc-300 hover:text-white hover:bg-white/5"
            }`}
          >
            Direct ({otherUsers?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("groups")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === "groups"
                ? "bg-purple-600/80 text-white shadow-md border border-purple-400/30"
                : "text-zinc-300 hover:text-white hover:bg-white/5"
            }`}
          >
            Groups ({groups?.length || 0})
          </button>
        </div>

        {activeTab === "groups" && (
          <button
            type="button"
            onClick={() => setShowGroupModal(true)}
            className="text-xs text-purple-300 hover:text-purple-200 font-bold transition-colors bg-purple-900/40 px-2 py-1 rounded-lg border border-purple-500/30"
          >
            + New
          </button>
        )}
      </div>

      {/* Conversations List */}
      <OtherUsers activeTab={activeTab} />

      {/* Modals */}
      <GroupCreationModal
        isOpen={showGroupModal}
        onClose={() => setShowGroupModal(false)}
      />
      <ProfileSettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
      />
      <ThemeModal
        isOpen={showThemeModal}
        onClose={() => setShowThemeModal(false)}
      />
    </div>
  );
};

export default Sidebar;
