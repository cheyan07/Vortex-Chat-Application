import React, { useState } from "react";
import { useSelector } from "react-redux";
import { IoCheckmark, IoCheckmarkDone } from "react-icons/io5";
import { useSocket } from "../context/SocketContext";
import { getUserAvatar, getDefaultAvatar } from "../utils/avatar.js";
import { formatMessageTime } from "../utils/dateTime.js";

const QUICK_REACTIONS = ["❤️", "😂", "👍", "😮", "😢", "🔥"];

const Message = ({ message }) => {
  const socket = useSocket();
  const { authUser, selectedUser } = useSelector((store) => store.user);
  const [showReactionMenu, setShowReactionMenu] = useState(false);

  const isSender = Boolean(
    authUser?._id &&
    (message?.senderId?._id || message?.senderId)?.toString() ===
      authUser._id.toString(),
  );

  const handleAddReaction = (emoji) => {
    if (socket && message?._id) {
      socket.emit("addReaction", { messageId: message._id, emoji });
    }
    setShowReactionMenu(false);
  };

  const reactionCounts = (message?.reactions || []).reduce((acc, curr) => {
    acc[curr.emoji] = (acc[curr.emoji] || 0) + 1;
    return acc;
  }, {});

  const hasReactions = Object.keys(reactionCounts).length > 0;

  const userReactions = (message?.reactions || [])
    .filter(
      (r) =>
        authUser?._id &&
        (r.userId?._id || r.userId)?.toString() === authUser._id.toString(),
    )
    .map((r) => r.emoji);

  const renderStatus = () => {
    if (!isSender) return null;

    if (message?.status === "READ") {
      return (
        <span
          title="Read"
          className="text-sky-400 font-bold inline-flex items-center"
        >
          <IoCheckmarkDone className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (message?.status === "DELIVERED") {
      return (
        <span
          title="Delivered"
          className="text-zinc-300 font-bold inline-flex items-center"
        >
          <IoCheckmarkDone className="w-3.5 h-3.5" />
        </span>
      );
    }
    return (
      <span
        title="Sent"
        className="text-zinc-300/80 font-bold inline-flex items-center"
      >
        <IoCheckmark className="w-3.5 h-3.5" />
      </span>
    );
  };

  const targetUserForAvatar = isSender
    ? authUser
    : message?.senderId?._id
      ? message.senderId
      : selectedUser;

  const senderProfilePhoto = getUserAvatar(targetUserForAvatar);

  const senderName = isSender
    ? "You"
    : message?.senderId?.fullName || selectedUser?.fullName || "User";

  return (
    <div
      className={`relative group flex flex-col ${
        hasReactions ? "mb-4" : "mb-2.5"
      } ${isSender ? "items-end" : "items-start"}`}
      onMouseLeave={() => setShowReactionMenu(false)}
    >
      <div
        className={`chat ${isSender ? "chat-end" : "chat-start"} max-w-[85%]`}
      >
        <div className="chat-image avatar">
          <div className="w-8 h-8 rounded-full border border-zinc-600 overflow-hidden">
            <img
              alt="Avatar"
              src={senderProfilePhoto}
              className="w-full h-full object-cover"
              onError={(e) => {
                e.target.src = getDefaultAvatar(targetUserForAvatar);
              }}
            />
          </div>
        </div>

        {selectedUser?.type === "GROUP" && !isSender && (
          <div className="chat-header text-xs text-zinc-200 font-medium mb-0.5">
            {senderName}
          </div>
        )}

        <div
          onClick={() => setShowReactionMenu(!showReactionMenu)}
          className={`chat-bubble cursor-pointer break-words relative overflow-visible transition-all min-h-0 px-3.5 py-2 max-w-full ${
            isSender ? "text-white" : "bg-gray-200 text-black"
          }`}
        >
          <div className="text-[14px] leading-snug whitespace-pre-wrap break-words">
            <span>{message?.message}</span>
            {/* Invisible inline spacer reserves bottom-right room for the pinned timestamp */}
            <span
              aria-hidden="true"
              className="invisible inline-flex items-center gap-1 whitespace-nowrap text-[10px] leading-none ml-2.5 select-none pointer-events-none"
            >
              <span>{formatMessageTime(message?.createdAt)}</span>
              {isSender && <IoCheckmark className="w-3.5 h-3.5 inline-block" />}
            </span>
          </div>

          <div
            className={`absolute right-3.5 bottom-1.5 inline-flex items-center gap-1 whitespace-nowrap text-[10px] leading-none pointer-events-none ${
              isSender ? "text-zinc-300 opacity-85" : "text-zinc-600 opacity-90"
            }`}
          >
            <span>{formatMessageTime(message?.createdAt)}</span>
            {renderStatus()}
          </div>

          {hasReactions && (
            <div
              className={`absolute -bottom-2.5 ${
                isSender ? "right-3" : "left-3"
              } z-10 flex items-center gap-1`}
              onClick={(e) => e.stopPropagation()}
            >
              {Object.entries(reactionCounts).map(([emoji, count]) => {
                const hasUserReacted = userReactions.includes(emoji);
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddReaction(emoji);
                    }}
                    className={`text-[11px] leading-none px-2 py-0.5 rounded-full flex items-center gap-1 border shadow-md transition-all hover:scale-110 active:scale-95 ${
                      hasUserReacted
                        ? "bg-blue-600 border-blue-400 text-white font-bold"
                        : "bg-zinc-800 border-zinc-600 text-zinc-100 hover:bg-zinc-700"
                    }`}
                    title={`${count} reaction${count > 1 ? "s" : ""}`}
                  >
                    <span>{emoji}</span>
                    <span className="text-[11px] font-semibold">{count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {showReactionMenu && (
        <div
          className={`absolute -top-7 ${
            isSender ? "right-10" : "left-10"
          } z-20 flex items-center gap-1 bg-zinc-800 border border-zinc-600 rounded-full px-2 py-1 shadow-lg animate-fade-in`}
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
    </div>
  );
};

export default Message;
