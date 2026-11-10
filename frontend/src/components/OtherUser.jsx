import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { setSelectedUser } from "../redux/userSlice.js";

const OtherUser = ({ user }) => {
  const dispatch = useDispatch();
  const { selectedUser, onlineUsers } = useSelector((store) => store.user);
  const isOnline = onlineUsers?.includes(user._id);
  const isSelected = selectedUser?._id === user?._id;

  const selectedUserHandler = (selected) => {
    dispatch(setSelectedUser(selected));
  };

  return (
    <>
      <div
        onClick={() => selectedUserHandler(user)}
        className={`flex gap-3 items-center text-white ${
          isSelected
            ? "bg-purple-600/50 border-l-4 border-purple-400 shadow-md backdrop-blur-md"
            : "hover:bg-white/10"
        } rounded-xl p-2.5 cursor-pointer transition-all duration-150`}
      >
        <div className={`avatar ${isOnline ? "online" : ""}`}>
          <div className="w-11 h-11 rounded-full border border-zinc-700">
            <img
              src={user?.profilePhoto || "https://tinyurl.com/3xcr7zdf"}
              alt="user-profile"
              onError={(e) => {
                e.target.src = "https://tinyurl.com/3xcr7zdf";
              }}
            />
          </div>
        </div>
        <div className="flex flex-col flex-1 overflow-hidden">
          <div className="flex justify-between items-center">
            <p className="font-semibold text-sm text-zinc-100 truncate">{user?.fullName}</p>
            {isOnline && (
              <span className="text-[10px] text-green-400 font-medium">online</span>
            )}
          </div>
          <p className="text-xs text-zinc-400 truncate">@{user?.userName}</p>
        </div>
      </div>

      <div className="divider my-0 py-0 h-1"></div>
    </>
  );
};

export default OtherUser;
