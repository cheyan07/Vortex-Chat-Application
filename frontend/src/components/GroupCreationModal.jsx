import React, { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { addGroup, setSelectedUser } from "../redux/userSlice";
import { getUserAvatar, getDefaultAvatar } from "../utils/avatar.js";

const GroupCreationModal = ({ isOpen, onClose }) => {
  const [groupName, setGroupName] = useState("");
  const [groupDescription, setGroupDescription] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [loading, setLoading] = useState(false);

  const { otherUsers } = useSelector((store) => store.user);
  const dispatch = useDispatch();

  if (!isOpen) return null;

  const handleMemberToggle = (id) => {
    if (selectedMemberIds.includes(id)) {
      setSelectedMemberIds(selectedMemberIds.filter((mId) => mId !== id));
    } else {
      setSelectedMemberIds([...selectedMemberIds, id]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!groupName.trim()) {
      return toast.error("Group name is required");
    }
    if (selectedMemberIds.length === 0) {
      return toast.error("Please select at least one member");
    }

    setLoading(true);
    try {
      const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
      const res = await axios.post(
        `${apiUrl}/api/v1/group`,
        {
          groupName: groupName.trim(),
          groupDescription: groupDescription.trim(),
          members: selectedMemberIds,
        },
        { withCredentials: true }
      );

      if (res.data?.success) {
        toast.success(res.data.message || "Group created!");
        dispatch(addGroup(res.data.group));
        dispatch(setSelectedUser(res.data.group));
        onClose();
        setGroupName("");
        setGroupDescription("");
        setSelectedMemberIds([]);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to create group");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-700 w-full max-w-md rounded-2xl shadow-2xl p-6 text-white animate-fade-in">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-purple-400">Create New Group</h2>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white font-bold text-lg"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="text-xs font-semibold text-zinc-300 mb-1 block">
              Group Name *
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Project Vortex Team"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg p-2.5 text-sm focus:outline-none focus:border-purple-500"
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-zinc-300 mb-1 block">
              Description (Optional)
            </label>
            <textarea
              value={groupDescription}
              onChange={(e) => setGroupDescription(e.target.value)}
              placeholder="What is this group about?"
              rows={2}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg p-2.5 text-sm focus:outline-none focus:border-purple-500 resize-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-zinc-300 mb-1 block">
              Select Members ({selectedMemberIds.length} selected)
            </label>
            <div className="max-h-44 overflow-y-auto border border-zinc-800 rounded-lg divide-y divide-zinc-800/80 p-1 bg-zinc-950/40">
              {otherUsers && otherUsers.length > 0 ? (
                otherUsers.map((user) => (
                  <label
                    key={user._id}
                    className="flex items-center gap-3 p-2 hover:bg-zinc-800/70 rounded-md cursor-pointer transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={selectedMemberIds.includes(user._id)}
                      onChange={() => handleMemberToggle(user._id)}
                      className="checkbox checkbox-primary checkbox-sm"
                    />
                    <img
                      src={getUserAvatar(user)}
                      alt={user.fullName}
                      className="w-8 h-8 rounded-full border border-zinc-700 object-cover"
                      onError={(e) => {
                        e.target.src = getDefaultAvatar(user);
                      }}
                    />
                    <div className="flex flex-col text-xs">
                      <span className="font-medium text-zinc-200">
                        {user.fullName}
                      </span>
                      <span className="text-zinc-500">@{user.userName}</span>
                    </div>
                  </label>
                ))
              ) : (
                <div className="p-4 text-center text-xs text-zinc-500">
                  No other registered users found
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 mt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-sm btn-ghost text-zinc-400"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-sm bg-purple-700 hover:bg-purple-600 text-white border-none"
            >
              {loading ? "Creating..." : "Create Group"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default GroupCreationModal;

