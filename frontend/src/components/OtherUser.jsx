import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { setSelectedUser } from "../redux/userSlice.js";
import { getUserAvatar, getDefaultAvatar } from "../utils/avatar.js";

const OtherUser = ({ user }) => {
  const dispatch = useDispatch();
  const { selectedUser, onlineUsers } = useSelector((store) => store.user);
  const isOnline = Boolean(
    user?._id &&
    onlineUsers?.some((id) => id?.toString() === user._id.toString())
  );
  const isSelected = selectedUser?._id?.toString() === user?._id?.toString();

  const selectedUserHandler = (selected) => {
    dispatch(setSelectedUser(selected));
  };

  return (
    <>
      <div
        onClick={() => selectedUserHandler(user)}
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
        <div className="flex flex-col flex-1 overflow-hidden">
          <div className="flex justify-between items-center gap-2">
            <p className="font-medium text-sm text-white truncate">{user?.fullName}</p>
            {isOnline && (
              <span className="text-[10px] text-green-400 font-medium">online</span>
            )}
          </div>
          <p className="text-xs text-zinc-300 truncate">@{user?.userName}</p>
        </div>
      </div>

      <div className="divider my-0 py-0 h-1"></div>
    </>
  );
};

export default OtherUser;
