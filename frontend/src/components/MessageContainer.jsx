import React, { useState } from "react";
import Messages from "./Messages.jsx";
import SendInput from "./SendInput.jsx";
import TypingIndicator from "./TypingIndicator.jsx";
import GroupInfoModal from "./GroupInfoModal.jsx";
import { useDispatch, useSelector } from "react-redux";
import { setSelectedUser } from "../redux/userSlice";
import { HiUserGroup } from "react-icons/hi2";
import { IoArrowBack, IoInformationCircleOutline } from "react-icons/io5";
import { getUserAvatar, getDefaultAvatar } from "../utils/avatar.js";

const MessageContainer = () => {
  const dispatch = useDispatch();
  const { authUser, selectedUser, onlineUsers, typingUsers } = useSelector(
    (store) => store.user
  );
  const [showGroupInfo, setShowGroupInfo] = useState(false);

  const isGroup = selectedUser?.type === "GROUP";
  const isOnline = Boolean(
    !isGroup &&
    selectedUser?._id &&
    onlineUsers?.some((id) => id?.toString() === selectedUser._id.toString())
  );

  // Check if anyone is typing in the selected chat
  const isSomeoneTyping = Boolean(
    selectedUser?._id &&
    typingUsers &&
    typingUsers[selectedUser._id]?.length > 0
  );

  return (
    <>
      {selectedUser !== null ? (
        <div className="flex-1 min-w-0 flex flex-col h-full">
          {/* Conversation Header */}
          <div className="flex justify-between items-center bg-zinc-800 text-white px-4 py-2 mb-2">
            <div className="flex gap-3 items-center">
              <button
                type="button"
                onClick={() => dispatch(setSelectedUser(null))}
                className="md:hidden btn btn-ghost btn-circle btn-sm text-zinc-300 hover:text-white"
                aria-label="Back to conversations"
              >
                <IoArrowBack className="w-5 h-5" />
              </button>
              {isGroup ? (
                <div className="avatar placeholder">
                  <div className="bg-zinc-700 text-white rounded-full w-12 h-12 flex items-center justify-center border border-zinc-600">
                    {selectedUser.groupPhoto ? (
                      <img
                        src={selectedUser.groupPhoto}
                        alt={selectedUser.groupName}
                        className="rounded-full"
                      />
                    ) : (
                      <HiUserGroup className="w-6 h-6 text-zinc-200" />
                    )}
                  </div>
                </div>
              ) : (
                <div className="relative flex-shrink-0">
                  <div className="avatar">
                    <div className="w-12 rounded-full overflow-hidden">
                      <img
                        src={getUserAvatar(selectedUser)}
                        alt="user-profile"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.target.src = getDefaultAvatar(selectedUser);
                        }}
                      />
                    </div>
                  </div>
                  {isOnline && (
                    <span
                      className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-green-500 border-2 border-zinc-800 rounded-full"
                      title="Online"
                    />
                  )}
                </div>
              )}

              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-base text-white">
                    {isGroup ? selectedUser.groupName : selectedUser?.fullName}
                  </p>
                  {isGroup && (
                    <span className="text-[10px] bg-zinc-700 text-zinc-200 px-1.5 py-0.5 rounded">
                      Group
                    </span>
                  )}
                </div>
                <span className={`text-[11px] ${isOnline ? "text-green-400 font-medium" : "text-zinc-300"}`}>
                  {isGroup
                    ? `${selectedUser.participants?.length || 0} members`
                    : isOnline
                    ? "Online"
                    : "Offline"}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2">
              {isGroup && (
                <button
                  type="button"
                  onClick={() => setShowGroupInfo(true)}
                  className="btn btn-ghost btn-circle btn-sm text-zinc-300 hover:text-white"
                  title="Group Info & Settings"
                >
                  <IoInformationCircleOutline className="w-6 h-6" />
                </button>
              )}
            </div>
          </div>

          {/* Messages Feed */}
          <Messages />

          {/* Typing indicator */}
          {isSomeoneTyping && <TypingIndicator />}

          {/* Input Area */}
          <SendInput />

          {/* Group Info Modal */}
          {isGroup && (
            <GroupInfoModal
              group={selectedUser}
              isOpen={showGroupInfo}
              onClose={() => setShowGroupInfo(false)}
            />
          )}
        </div>
      ) : (
        <div className="hidden md:flex flex-1 min-w-0 flex-col justify-center items-center p-8 text-center">
          <h1 className="text-4xl text-white font-bold">
            Hi, {authUser?.fullName}!
          </h1>
          <h2 className="text-2xl text-white mt-1">Let&apos;s start the conversation.</h2>
        </div>
      )}
    </>
  );
};

export default MessageContainer;
