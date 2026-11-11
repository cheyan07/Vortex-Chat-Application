import React, { useState } from "react";
import { useSelector } from "react-redux";
import { IoCheckmark, IoCheckmarkDone } from "react-icons/io5";
import { useSocket } from "../context/SocketContext";

const QUICK_REACTIONS = ["❤️", "😂", "👍", "😮", "😢", "🔥"];

const Message = ({ message }) => {
  const socket = useSocket();
  const { authUser, selectedUser } = useSelector((store) => store.user);
  const [showReactionMenu, setShowReactionMenu] = useState(false);

  const isSender =
    message?.senderId === authUser?._id ||
    message?.senderId?._id === authUser?._id;

  // Exact timestamp formatting in local time
  const formatTime = (isoString) => {
    if (!isoString) return "";
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const handleAddReaction = (emoji) => {
    if (socket && message?._id) {
      socket.emit("addReaction", { messageId: message._id, emoji });
    }
    setShowReactionMenu(false);
  };

  // Group reactions by emoji and count
  const reactionCounts = (message?.reactions || []).reduce((acc, curr) => {
    acc[curr.emoji] = (acc[curr.emoji] || 0) + 1;
    return acc;
  }, {});

  const userReactions = (message?.reactions || [])
    .filter((r) => (r.userId?._id || r.userId) === authUser?._id)
    .map((r) => r.emoji);

  // Status icon component
  const renderStatus = () => {
    if (!isSender) return null;

    if (message?.status === "READ") {
      return (
        <span title="Read" className="text-cyan-300 font-bold inline-flex items-center">
          <IoCheckmarkDone className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (message?.status === "DELIVERED") {
      return (
        <span title="Delivered" className="text-purple-100 font-bold inline-flex items-center">
          <IoCheckmarkDone className="w-3.5 h-3.5" />
        </span>
      );
    }
    return (
      <span title="Sent" className="text-purple-100/75 font-bold inline-flex items-center">
        <IoCheckmark className="w-3.5 h-3.5" />
      </span>
    );
  };

  const senderProfilePhoto = isSender
    ? authUser?.profilePhoto
    : message?.senderId?.profilePhoto || selectedUser?.profilePhoto;

  const senderName = isSender
    ? "You"
    : message?.senderId?.fullName || selectedUser?.fullName || "User";

  return (
    <div
      className={`relative group flex flex-col mb-3 ${
        isSender ? "items-end" : "items-start"
      }`}
      onMouseLeave={() => setShowReactionMenu(false)}
    >
      <div className={`chat ${isSender ? "chat-end" : "chat-start"} max-w-[85%]`}>
        <div className="chat-image avatar">
          <div className="w-8 h-8 rounded-full border border-zinc-600">
            <img
              alt="Avatar"
              src={senderProfilePhoto}
              onError={(e) => {
                e.target.src = "https://tinyurl.com/3xcr7zdf";
              }}
            />
          </div>
        </div>

        {/* Sender name for group chats */}
        {selectedUser?.type === "GROUP" && !isSender && (
          <div className="chat-header text-xs text-purple-300 font-medium mb-0.5">
            {senderName}
          </div>
        )}

        {/* Bubble */}
        <div
          onClick={() => setShowReactionMenu(!showReactionMenu)}
          className={`chat-bubble cursor-pointer break-words relative transition-all min-h-0 px-3.5 py-2 max-w-full ${
            isSender
              ? "bg-gradient-to-r from-purple-600/85 to-indigo-600/85 backdrop-blur-md text-white shadow-lg border border-purple-400/30 vortex-bubble-me"
              : "bg-black/40 backdrop-blur-md text-zinc-100 border border-white/15 shadow-md vortex-bubble-them"
          }`}
        >
          <div className="text-[14px] leading-snug whitespace-pre-wrap break-words">
            <span>{message?.message}</span>
            {/* Exact-width invisible inline metadata reserves bottom-right room like WhatsApp */}
            <span
              aria-hidden="true"
              className="invisible inline-flex items-center gap-1 whitespace-nowrap text-[10px] leading-none ml-2.5 select-none pointer-events-none"
            >
              <span>{formatTime(message?.createdAt)}</span>
              {isSender && <IoCheckmark className="w-3.5 h-3.5 inline-block" />}
            </span>
          </div>

          {/* WhatsApp-style Time & Delivery Status pinned at bottom-right of message */}
          <div
            className={`absolute right-3.5 bottom-1.5 inline-flex items-center gap-1 whitespace-nowrap text-[10px] leading-none pointer-events-none ${
              isSender ? "text-purple-100 opacity-85" : "text-zinc-300 opacity-80"
            }`}
          >
            <span>{formatTime(message?.createdAt)}</span>
            {renderStatus()}
          </div>
        </div>
      </div>

      {/* Floating Reaction Bar (Quick picker on hover / click) */}
      {showReactionMenu && (
        <div
          className={`absolute -top-7 ${
            isSender ? "right-10" : "left-10"
          } z-20 flex items-center gap-1 bg-black/75 backdrop-blur-2xl border border-white/20 rounded-full px-2 py-1 shadow-lg animate-fade-in`}
        >
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleAddReaction(emoji)}
              className="hover:scale-125 transition-transform text-base p-0.5"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Rendered Reaction Badges */}
      {Object.keys(reactionCounts).length > 0 && (
        <div
          className={`flex flex-wrap gap-1 mt-0.5 ${
            isSender ? "mr-10 justify-end" : "ml-10 justify-start"
          }`}
        >
          {Object.entries(reactionCounts).map(([emoji, count]) => {
            const hasUserReacted = userReactions.includes(emoji);
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => handleAddReaction(emoji)}
                className={`text-xs px-2 py-0.5 rounded-full flex items-center gap-1 border transition-all ${
                  hasUserReacted
                    ? "bg-purple-900/70 border-purple-400 text-white font-bold backdrop-blur-md"
                    : "bg-black/50 border-white/15 text-zinc-200 hover:bg-white/10 backdrop-blur-md"
                }`}
              >
                <span>{emoji}</span>
                <span>{count}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Message;
