import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import {
  updateGroupInState,
  removeGroupFromState,
  setSelectedUser,
} from "../redux/userSlice";
import { getUserAvatar, getDefaultAvatar } from "../utils/avatar.js";
import { API_URL } from "../utils/api";

const GroupInfoModal = ({ group, isOpen, onClose }) => {
  const { authUser, otherUsers } = useSelector((store) => store.user);
  const dispatch = useDispatch();

  const [isEditing, setIsEditing] = useState(false);
  const [groupName, setGroupName] = useState(group?.groupName || "");
  const [groupDescription, setGroupDescription] = useState(
    group?.groupDescription || "",
  );
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [newMembersToAdd, setNewMembersToAdd] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setGroupName(group?.groupName || "");
    setGroupDescription(group?.groupDescription || "");
    setIsEditing(false);
    setShowAddMembers(false);
    setNewMembersToAdd([]);
  }, [group?._id, group?.groupName, group?.groupDescription, isOpen]);

  if (!isOpen || !group) return null;

  const currentUserId = authUser?._id?.toString();
  const currentUserMeta = group.participantsMeta?.find(
    (p) => (p.user?._id || p.user)?.toString() === currentUserId,
  );
  const isCurrentUserAdmin = currentUserMeta?.role === "GROUP_ADMIN";

  // Non-members available to add
  const existingParticipantIds = (group.participants || []).map((p) =>
    (p._id || p)?.toString(),
  );
  const availableUsersToAdd = (otherUsers || []).filter(
    (u) => !existingParticipantIds.includes(u._id?.toString()),
  );

  const handleUpdateGroupInfo = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    try {
      const res = await axios.put(
        `${API_URL}/api/v1/group/${group._id}`,
        { groupName, groupDescription },
        { withCredentials: true },
      );
      if (res.data?.success) {
        toast.success("Group info updated");
        dispatch(updateGroupInState(res.data.group));
        setIsEditing(false);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update group");
    } finally {
      setLoading(false);
    }
  };

  const handleRoleToggle = async (userId, currentRole) => {
    if (loading) return;
    const targetRole =
      currentRole === "GROUP_ADMIN" ? "GROUP_MEMBER" : "GROUP_ADMIN";
    setLoading(true);
    try {
      const res = await axios.put(
        `${API_URL}/api/v1/group/${group._id}/members/${userId}/role`,
        { role: targetRole },
        { withCredentials: true },
      );
      if (res.data?.success) {
        toast.success(`Role updated to ${targetRole}`);
        dispatch(updateGroupInState(res.data.group));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update role");
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveMember = async (userId, name) => {
    if (loading) return;
    if (
      !window.confirm(`Are you sure you want to remove ${name} from the group?`)
    ) {
      return;
    }
    setLoading(true);
    try {
      const res = await axios.delete(
        `${API_URL}/api/v1/group/${group._id}/members/${userId}`,
        { withCredentials: true },
      );
      if (res.data?.success) {
        toast.success(`${name} removed from group`);
        dispatch(updateGroupInState(res.data.group));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to remove member");
    } finally {
      setLoading(false);
    }
  };

  const handleAddMembersSubmit = async () => {
    if (newMembersToAdd.length === 0) return;
    setLoading(true);
    try {
      const res = await axios.post(
        `${API_URL}/api/v1/group/${group._id}/members`,
        { members: newMembersToAdd },
        { withCredentials: true },
      );
      if (res.data?.success) {
        toast.success("Member(s) added!");
        dispatch(updateGroupInState(res.data.group));
        setShowAddMembers(false);
        setNewMembersToAdd([]);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add members");
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveGroup = async () => {
    if (loading) return;
    if (!window.confirm("Are you sure you want to leave this group?")) {
      return;
    }
    setLoading(true);
    try {
      const res = await axios.post(
        `${API_URL}/api/v1/group/${group._id}/leave`,
        {},
        { withCredentials: true },
      );
      if (res.data?.success) {
        toast.success("You have left the group");
        dispatch(removeGroupFromState(group._id));
        dispatch(setSelectedUser(null));
        onClose();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to leave group");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-700 w-full max-w-lg rounded-2xl shadow-2xl p-6 text-white max-h-[85vh] flex flex-col">
        <div className="flex justify-between items-center pb-3 border-b border-zinc-800">
          <h2 className="text-xl font-bold text-purple-400">
            Group Information
          </h2>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white font-bold text-lg"
          >
            ✕
          </button>
        </div>

        <div className="overflow-y-auto flex-1 py-4 flex flex-col gap-4">
          {!isEditing ? (
            <div className="flex flex-col gap-1 bg-zinc-800/40 p-3 rounded-xl border border-zinc-800">
              <div className="flex justify-between items-start">
                <h3 className="text-lg font-bold text-white">
                  {group.groupName}
                </h3>
                {isCurrentUserAdmin && (
                  <button
                    onClick={() => setIsEditing(true)}
                    className="text-xs text-purple-400 hover:underline"
                  >
                    Edit Info
                  </button>
                )}
              </div>
              <p className="text-xs text-zinc-400">
                {group.groupDescription || "No description provided"}
              </p>
              <span className="text-[10px] text-zinc-500 mt-1">
                {group.participants?.length || 0} members
              </span>
            </div>
          ) : (
            <form
              onSubmit={handleUpdateGroupInfo}
              className="flex flex-col gap-2 bg-zinc-800/60 p-3 rounded-xl border border-purple-500/50"
            >
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className="bg-zinc-900 border border-zinc-700 rounded p-1.5 text-sm"
                required
              />
              <textarea
                value={groupDescription}
                onChange={(e) => setGroupDescription(e.target.value)}
                className="bg-zinc-900 border border-zinc-700 rounded p-1.5 text-xs resize-none"
                rows={2}
              />
              <div className="flex justify-end gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="btn btn-xs btn-ghost text-zinc-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn btn-xs bg-purple-700 text-white"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-semibold text-zinc-300">
                Members ({group.participants?.length || 0})
              </span>
              {isCurrentUserAdmin && availableUsersToAdd.length > 0 && (
                <button
                  onClick={() => setShowAddMembers(!showAddMembers)}
                  className="text-xs text-purple-400 hover:underline"
                >
                  {showAddMembers ? "Done" : "+ Add Member"}
                </button>
              )}
            </div>

            {showAddMembers && (
              <div className="bg-zinc-800/80 p-3 rounded-xl border border-zinc-700 mb-3 flex flex-col gap-2">
                <span className="text-xs text-zinc-300 font-semibold">
                  Select users to add:
                </span>
                <div className="max-h-32 overflow-y-auto divide-y divide-zinc-700/50">
                  {availableUsersToAdd.map((u) => (
                    <label
                      key={u._id}
                      className="flex items-center gap-2 p-1.5 hover:bg-zinc-700/50 rounded cursor-pointer text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={newMembersToAdd.includes(u._id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setNewMembersToAdd([...newMembersToAdd, u._id]);
                          } else {
                            setNewMembersToAdd(
                              newMembersToAdd.filter((id) => id !== u._id),
                            );
                          }
                        }}
                        className="checkbox checkbox-primary checkbox-xs"
                      />
                      <span>{u.fullName}</span>
                      <span className="text-zinc-500">(@{u.userName})</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={newMembersToAdd.length === 0 || loading}
                  onClick={handleAddMembersSubmit}
                  className="btn btn-xs bg-purple-700 text-white self-end"
                >
                  Add Selected
                </button>
              </div>
            )}

            <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-xl overflow-hidden bg-zinc-950/40 max-h-56 overflow-y-auto">
              {(group.participants || []).map((participant) => {
                const pId = (participant._id || participant)?.toString();
                const meta = group.participantsMeta?.find(
                  (m) => (m.user?._id || m.user)?.toString() === pId,
                );
                const isAdmin = meta?.role === "GROUP_ADMIN";
                const isSelf = pId === currentUserId;

                return (
                  <div
                    key={pId}
                    className="flex items-center justify-between p-2.5 hover:bg-zinc-900/60 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src={getUserAvatar(participant)}
                        alt={participant.fullName}
                        className="w-8 h-8 rounded-full border border-zinc-700 object-cover"
                        onError={(e) => {
                          e.target.src = getDefaultAvatar(participant);
                        }}
                      />
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium text-zinc-200">
                            {participant.fullName}
                          </span>
                          {isSelf && (
                            <span className="text-[10px] text-zinc-500">
                              (You)
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-zinc-500">
                          @{participant.userName}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          isAdmin
                            ? "bg-purple-900/80 text-purple-300 border border-purple-500/50"
                            : "bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        {isAdmin ? "Admin" : "Member"}
                      </span>

                      {isCurrentUserAdmin && !isSelf && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleRoleToggle(pId, meta?.role)}
                            className="text-[10px] bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-1.5 py-0.5 rounded"
                            title={
                              isAdmin ? "Demote to Member" : "Promote to Admin"
                            }
                          >
                            {isAdmin ? "Demote" : "Promote"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveMember(pId, participant.fullName)
                            }
                            className="text-[10px] bg-red-900/50 hover:bg-red-800 text-red-200 px-1.5 py-0.5 rounded"
                            title="Remove Member"
                          >
                            ✕
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-zinc-800 flex justify-between items-center">
          <button
            type="button"
            onClick={handleLeaveGroup}
            className="btn btn-sm btn-outline btn-error text-xs"
          >
            Leave Group
          </button>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-sm btn-ghost text-zinc-400 text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default GroupInfoModal;
