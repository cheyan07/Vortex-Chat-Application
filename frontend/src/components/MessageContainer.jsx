import React, { useState } from "react";
import Messages from "./Messages.jsx";
import SendInput from "./SendInput.jsx";
import TypingIndicator from "./TypingIndicator.jsx";
import GroupInfoModal from "./GroupInfoModal.jsx";
import { useSelector } from "react-redux";
import { HiUserGroup } from "react-icons/hi2";
import { IoInformationCircleOutline } from "react-icons/io5";

const MessageContainer = () => {
  const { authUser, selectedUser, onlineUsers, typingUsers } = useSelector(
    (store) => store.user
  );
  const [showGroupInfo, setShowGroupInfo] = useState(false);

  const isGroup = selectedUser?.type === "GROUP";
  const isOnline = !isGroup && onlineUsers?.includes(selectedUser?._id);

  // Check if anyone is typing in the selected chat
  const isSomeoneTyping =
    selectedUser?._id &&
    typingUsers[selectedUser._id] &&
    typingUsers[selectedUser._id].length > 0;

  return (
    <>
      {selectedUser !== null ? (
        <div className="flex-1 flex flex-col h-full bg-zinc-950/60 backdrop-blur-md">
          {/* Conversation Header */}
          <div className="flex justify-between items-center bg-zinc-900/90 border-b border-zinc-800 px-4 py-2.5">
            <div className="flex gap-3 items-center">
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
        <div className="flex-1 flex flex-col justify-center items-center p-8 bg-zinc-950/40 text-center">
          <div className="w-20 h-20 rounded-full bg-purple-900/30 flex items-center justify-center mb-4 border border-purple-500/30">
            <span className="text-4xl">💬</span>
          </div>
          <h1 className="text-2xl text-white font-bold mb-1">
            Welcome to Vortex, {authUser?.fullName}!
          </h1>
          <p className="text-sm text-zinc-400 max-w-sm">
            Select a direct contact or group from the sidebar to start real-time messaging.
          </p>
        </div>
      )}
    </>
  );
};

export default MessageContainer;
