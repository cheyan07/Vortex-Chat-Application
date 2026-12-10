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
import { resetUserState, setSelectedUser } from "../redux/userSlice";
import { setMessages } from "../redux/messageSlice";
import { getUserAvatar, getDefaultAvatar } from "../utils/avatar.js";
import { API_URL, formatApiError, setCsrfToken } from "../utils/api.js";
import { resetPendingReceipts } from "../utils/receipts.js";

const Sidebar = () => {
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("direct"); // "direct" | "groups"
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const navigate = useNavigate();
  const { authUser, otherUsers, groups, selectedUser } = useSelector(
    (store) => store.user,
  );
  const dispatch = useDispatch();

  const totalDirectUnread =
    otherUsers?.reduce((sum, u) => sum + (u.unreadCount || 0), 0) || 0;
  const totalGroupUnread =
    groups?.reduce((sum, g) => sum + (g.unreadCount || 0), 0) || 0;

  const logoutHandler = async () => {
    try {
      const res = await axios.post(
        `${API_URL}/api/v1/user/logout`,
        {},
        { withCredentials: true },
      );
      toast.success(res.data?.message || "Logged out successfully");
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Failed to logout");
    }
    localStorage.removeItem("vortex_token");
    resetPendingReceipts();
    setCsrfToken(null);
    dispatch(resetUserState());
    dispatch(setMessages(null));
    navigate("/login");
  };

  const searchSubmitHandler = async (e) => {
    e.preventDefault();
    if (!search.trim()) return;
    const query = search.toLowerCase().trim();

    if (activeTab === "groups") {
      const match = groups?.find((g) =>
        g.groupName?.toLowerCase().includes(query),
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
          user.userName?.toLowerCase().includes(query),
      );
      if (match) {
        dispatch(setSelectedUser(match));
        setSearch("");
      } else {
        try {
          const res = await axios.get(
            `${API_URL}/api/v1/user/?search=${encodeURIComponent(query)}&limit=1`,
            { withCredentials: true },
          );
          if (res.data && res.data.length > 0) {
            dispatch(setSelectedUser(res.data[0]));
            setSearch("");
          } else {
            toast.error("User not found!");
          }
        } catch (err) {
          toast.error(
            err?.response?.status === 429
              ? formatApiError(err)
              : "User not found!",
          );
        }
      }
    }
  };

  return (
    <div
      className={`${
        selectedUser ? "hidden md:flex" : "flex"
      } w-full md:w-80 min-w-0 border-r md:border-r-0 border-slate-500 p-4 flex-col text-white vortex-sidebar`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 pb-3.5 mb-3.5 border-b border-slate-500">
        <div
          onClick={() => setShowSettingsModal(true)}
          className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer hover:opacity-85 transition-opacity"
          title="Open Profile Settings"
        >
          <div className="w-16 h-16 flex-shrink-0 rounded-full border-2 border-slate-400 overflow-hidden shadow-md">
            <img
              src={getUserAvatar(authUser)}
              alt="avatar"
              className="w-full h-full object-cover"
              onError={(e) => {
                e.target.src = getDefaultAvatar(authUser);
              }}
            />
          </div>
          <div className="flex flex-col min-w-0 flex-1 justify-center">
            <span className="text-lg md:text-xl font-bold text-white truncate leading-snug">
              {authUser?.fullName}
            </span>
            <span className="text-xs md:text-sm text-zinc-300 font-medium truncate mt-0.5">
              @{authUser?.userName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="btn btn-ghost btn-circle btn-sm text-zinc-200 hover:text-white"
            title="Profile & Privacy Settings"
          >
            <IoSettingsOutline className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={logoutHandler}
            className="btn btn-ghost btn-circle btn-sm text-zinc-200 hover:text-red-400"
            title="Logout"
          >
            <BiLogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      <form onSubmit={searchSubmitHandler} className="flex items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input input-bordered rounded-md flex-1 min-w-0 h-10 text-sm bg-zinc-900/75 text-white border-slate-500 placeholder-zinc-300"
          type="text"
          placeholder={activeTab === "groups" ? "Search groups..." : "Search.."}
        />
        <button
          type="submit"
          className="btn btn-sm h-10 bg-purple-800 hover:bg-purple-700 text-white border-none"
        >
          <LuUserRoundSearch className="w-5 h-5 outline-none" />
        </button>
      </form>

      <div className="divider px-3 my-2"></div>

      <div className="flex items-center justify-between gap-2 mb-3 border-b border-slate-500 pb-3">
        <div className="flex flex-1 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("direct")}
            className={`flex-1 py-2 px-4 rounded-lg text-sm md:text-base font-bold transition-all duration-150 text-center flex items-center justify-center gap-1.5 ${
              activeTab === "direct"
                ? "bg-blue-800 text-white shadow-md"
                : "bg-zinc-800/70 text-zinc-300 hover:bg-zinc-700 hover:text-white"
            }`}
          >
            <span>Direct ({otherUsers?.length || 0})</span>
            {totalDirectUnread > 0 && (
              <span
                className="w-2.5 h-2.5 rounded-full bg-green-500 shadow-sm animate-pulse"
                title={`${totalDirectUnread} unread message(s)`}
              ></span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("groups")}
            className={`flex-1 py-2 px-4 rounded-lg text-sm md:text-base font-bold transition-all duration-150 text-center flex items-center justify-center gap-1.5 ${
              activeTab === "groups"
                ? "bg-blue-800 text-white shadow-md"
                : "bg-zinc-800/70 text-zinc-300 hover:bg-zinc-700 hover:text-white"
            }`}
          >
            <span>Groups ({groups?.length || 0})</span>
            {totalGroupUnread > 0 && (
              <span
                className="w-2.5 h-2.5 rounded-full bg-green-500 shadow-sm animate-pulse"
                title={`${totalGroupUnread} unread message(s)`}
              ></span>
            )}
          </button>
        </div>

        {activeTab === "groups" && (
          <button
            type="button"
            onClick={() => setShowGroupModal(true)}
            className="text-sm text-white bg-purple-800 hover:bg-purple-700 font-bold px-3 py-2 rounded-lg transition-colors whitespace-nowrap shadow-sm"
            title="Create New Group"
          >
            + New
          </button>
        )}
      </div>

      <OtherUsers activeTab={activeTab} searchQuery={search} />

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
