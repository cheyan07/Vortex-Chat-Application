import React, { useState } from "react";
import { LuUserRoundSearch } from "react-icons/lu";
import { IoSettingsOutline } from "react-icons/io5";
import { BiLogOut } from "react-icons/bi";
import OtherUsers from "./OtherUsers";
import GroupCreationModal from "./GroupCreationModal";
import ProfileSettingsModal from "./ProfileSettingsModal";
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

  const navigate = useNavigate();
  const { authUser, otherUsers, groups } = useSelector((store) => store.user);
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
    <div className="w-80 border-r border-zinc-800 p-4 flex flex-col bg-zinc-950/80 backdrop-blur-md">
      {/* Header with User Info & Settings */}
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-800">
        <div
          onClick={() => setShowSettingsModal(true)}
          className="flex items-center gap-2.5 cursor-pointer hover:opacity-80 transition-opacity"
          title="Open Profile Settings"
        >
          <div className="w-10 h-10 rounded-full border border-purple-500 overflow-hidden">
            <img
              src={authUser?.profilePhoto || "https://tinyurl.com/3xcr7zdf"}
              alt="avatar"
              onError={(e) => {
                e.target.src = "https://tinyurl.com/3xcr7zdf";
              }}
            />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-bold text-zinc-100 truncate max-w-[130px]">
              {authUser?.fullName}
            </span>
            <span className="text-[11px] text-purple-400">@{authUser?.userName}</span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="btn btn-ghost btn-circle btn-sm text-zinc-400 hover:text-white"
            title="Profile & Privacy Settings"
          >
            <IoSettingsOutline className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={logoutHandler}
            className="btn btn-ghost btn-circle btn-sm text-zinc-400 hover:text-red-400"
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
          className="input input-sm input-bordered bg-zinc-900 border-zinc-700 text-white rounded-lg flex-1 text-xs focus:outline-none focus:border-purple-600"
          type="text"
          placeholder={activeTab === "groups" ? "Search groups..." : "Search users..."}
        />
        <button
          type="submit"
          className="btn btn-sm bg-purple-700 hover:bg-purple-600 text-white border-none"
        >
          <LuUserRoundSearch className="w-4 h-4" />
        </button>
      </form>

      {/* Navigation Tabs */}
      <div className="flex items-center justify-between mb-3 border-b border-zinc-800 pb-2">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setActiveTab("direct")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
              activeTab === "direct"
                ? "bg-purple-900/80 text-purple-200 border border-purple-500/50"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Direct ({otherUsers?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("groups")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
              activeTab === "groups"
                ? "bg-purple-900/80 text-purple-200 border border-purple-500/50"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Groups ({groups?.length || 0})
          </button>
        </div>

        {activeTab === "groups" && (
          <button
            type="button"
            onClick={() => setShowGroupModal(true)}
            className="text-xs text-purple-400 hover:text-purple-300 font-bold transition-colors"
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
    </div>
  );
};

export default Sidebar;
