import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { setSelectedUser } from "../redux/userSlice";
import { HiUserGroup } from "react-icons/hi2";
import { formatChatTime } from "../utils/dateTime.js";

const GroupItem = ({ group }) => {
  const dispatch = useDispatch();
  const { selectedUser } = useSelector((store) => store.user);
  const isSelected = Boolean(
    selectedUser?._id &&
    group?._id &&
    selectedUser._id.toString() === group._id.toString(),
  );
  const unreadCount = group?.unreadCount || 0;
  const hasUnread = unreadCount > 0 && !isSelected;

  const groupTime = formatChatTime(
    group.lastMessage?.createdAt || group.updatedAt,
  );

  return (
    <>
      <div
        onClick={() => dispatch(setSelectedUser(group))}
        className={`flex gap-3 items-center text-white ${
          isSelected ? "bg-blue-800" : "hover:bg-zinc-700"
        } rounded-md p-2 cursor-pointer transition-colors duration-150`}
      >
        <div className="avatar placeholder">
          <div className="bg-zinc-700 text-white rounded-full w-12 h-12 flex items-center justify-center border border-slate-500">
            {group.groupPhoto ? (
              <img
                src={group.groupPhoto}
                alt={group.groupName}
                className="rounded-full"
              />
            ) : (
              <HiUserGroup className="w-6 h-6 text-zinc-200" />
            )}
          </div>
        </div>

        <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
          <div className="flex justify-between items-center gap-2">
            <p
              className={`font-medium text-sm truncate ${hasUnread ? "text-white font-bold" : "text-white"}`}
            >
              {group.groupName}
            </p>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <span className="text-[10px] bg-zinc-700 text-zinc-200 px-1.5 py-0.5 rounded">
                Group
              </span>
              {groupTime && (
                <span
                  className={`text-[10px] ${hasUnread ? "text-green-400 font-semibold" : "text-zinc-300 font-normal"}`}
                >
                  {groupTime}
                </span>
              )}
            </div>
          </div>
          <div className="flex justify-between items-center gap-2 mt-0.5">
            <p
              className={`text-xs truncate ${hasUnread ? "text-white font-medium" : "text-zinc-300"}`}
            >
              {group.lastMessage?.message
                ? group.lastMessage.message
                : `${group.participants?.length || 0} members`}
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

export default GroupItem;
