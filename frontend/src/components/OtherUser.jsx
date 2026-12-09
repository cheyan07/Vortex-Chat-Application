import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { setSelectedUser } from "../redux/userSlice.js";
import { getUserAvatar, getDefaultAvatar } from "../utils/avatar.js";
import { formatChatTime } from "../utils/dateTime.js";

const OtherUser = ({ user }) => {
  const dispatch = useDispatch();
  const { selectedUser, onlineUsers } = useSelector((store) => store.user);
  const isOnline = Boolean(
    user?._id &&
    onlineUsers?.some((id) => id?.toString() === user._id.toString()),
  );
  const isSelected = selectedUser?._id?.toString() === user?._id?.toString();
  const unreadCount = user?.unreadCount || 0;
  const hasUnread = unreadCount > 0 && !isSelected;

  const formattedTime = formatChatTime(user?.lastMessageTime);

  return (
    <>
      <div
        onClick={() => dispatch(setSelectedUser(user))}
        className={`flex gap-3 items-center text-white ${
          isSelected ? "bg-blue-800" : "hover:bg-zinc-700"
        } rounded-md p-2 cursor-pointer transition-colors duration-150`}
      >
        <div className="relative flex-shrink-0">
          <div className="avatar">
            <div className="w-12 rounded-full overflow-hidden">
              <img
                src={getUserAvatar(user)}
                alt="user-profile"
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.target.src = getDefaultAvatar(user);
                }}
              />
            </div>
          </div>
          {isOnline && (
            <span
              className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-green-500 border-2 border-zinc-900 rounded-full"
              title="Online"
            />
          )}
        </div>
        <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
          <div className="flex justify-between items-center gap-2">
            <p
              className={`font-medium text-sm truncate ${hasUnread ? "text-white font-bold" : "text-white"}`}
            >
              {user?.fullName}
            </p>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {isOnline && (
                <span className="text-[10px] text-green-400 font-medium">
                  online
                </span>
              )}
              {formattedTime && (
                <span
                  className={`text-[10px] ${hasUnread ? "text-green-400 font-semibold" : "text-zinc-300 font-normal"}`}
                >
                  {formattedTime}
                </span>
              )}
            </div>
          </div>
          <div className="flex justify-between items-center gap-2 mt-0.5">
            <p
              className={`text-xs truncate ${hasUnread ? "text-white font-medium" : "text-zinc-300"}`}
            >
              {user?.lastMessage ? user.lastMessage : `@${user?.userName}`}
            </p>
            {hasUnread && (
              <span
                className="flex items-center gap-1 bg-green-500 text-zinc-950 font-bold text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0 shadow-sm"
                title={`${unreadCount} unread message${unreadCount > 1 ? "s" : ""}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-950"></span>
                <span>
                  {unreadCount === 1
                    ? "1 new message"
                    : `${unreadCount} new messages`}
                </span>
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="divider my-0 py-0 h-1"></div>
    </>
  );
};

export default OtherUser;
