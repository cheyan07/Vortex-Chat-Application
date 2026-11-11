import React, { useState } from "react";
import Messages from "./Messages.jsx";
import SendInput from "./SendInput.jsx";
import TypingIndicator from "./TypingIndicator.jsx";
import GroupInfoModal from "./GroupInfoModal.jsx";
import { useDispatch, useSelector } from "react-redux";
import { setSelectedUser } from "../redux/userSlice";
import { HiUserGroup } from "react-icons/hi2";
import { IoArrowBack, IoInformationCircleOutline } from "react-icons/io5";

const MessageContainer = () => {
  const dispatch = useDispatch();
  const { authUser, selectedUser, onlineUsers, typingUsers } = useSelector(
    (store) => store.user
  );
  const [showGroupInfo, setShowGroupInfo] = useState(false);

  const isGroup = selectedUser?.type === "GROUP";
  const isOnline = !isGroup && onlineUsers?.includes(selectedUser?._id);

  // Check if anyone is typing in the selected chat
  const isSomeoneTyping = Boolean(
    selectedUser?._id &&
    typingUsers?.[selectedUser._id]?.length > 0
  );

  return (
    <>
      {selectedUser !== null ? (
        <div className="flex-1 min-w-0 flex flex-col h-full bg-black/20 backdrop-blur-xl vortex-chat">
          {/* Conversation Header */}
          <div className="flex justify-between items-center bg-black/35 backdrop-blur-2xl border-b border-white/10 px-4 md:px-5 py-3 vortex-header">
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
                  <div className="bg-purple-800 text-white rounded-full w-10 h-10 flex items-center justify-center border border-purple-600">
                    {selectedUser.groupPhoto ? (
                      <img
                        src={selectedUser.groupPhoto}
                        alt={selectedUser.groupName}
                        className="rounded-full"
                      />
                    ) : (
                      <HiUserGroup className="w-5 h-5 text-purple-200" />
                    )}
                  </div>
                </div>
              ) : (
                <div className={`avatar ${isOnline ? "online" : ""}`}>
                  <div className="w-10 h-10 rounded-full border border-zinc-700">
                    <img
                      src={selectedUser?.profilePhoto || "https://tinyurl.com/3xcr7zdf"}
                      alt="user-profile"
                      onError={(e) => {
                        e.target.src = "https://tinyurl.com/3xcr7zdf";
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <p className="font-bold text-sm text-zinc-100">
                    {isGroup ? selectedUser.groupName : selectedUser?.fullName}
                  </p>
                  {isGroup && (
                    <span className="text-[10px] bg-purple-950 text-purple-300 px-1.5 py-0.2 rounded border border-purple-800">
                      Group
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-zinc-400">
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
                  className="btn btn-ghost btn-circle btn-sm text-zinc-400 hover:text-purple-300"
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
        <div className="hidden md:flex flex-1 min-w-0 flex-col justify-center items-center p-8 bg-black/15 backdrop-blur-md text-center vortex-empty">
          <div className="w-24 h-24 rounded-3xl bg-white/10 backdrop-blur-xl flex items-center justify-center mb-5 border border-white/20 shadow-2xl animate-pulse">
            <span className="text-5xl">💬</span>
          </div>
          <h1 className="text-3xl text-white font-extrabold mb-2 tracking-tight drop-shadow">
            Welcome to Vortex, {authUser?.fullName}!
          </h1>
          <p className="text-sm text-zinc-300 max-w-md leading-relaxed drop-shadow">
            Select a direct contact or group from the sidebar to start real-time messaging, or customize your theme & wallpaper!
          </p>
        </div>
      )}
    </>
  );
};

export default MessageContainer;
