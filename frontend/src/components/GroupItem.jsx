import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { setSelectedUser } from "../redux/userSlice";
import { HiUserGroup } from "react-icons/hi2";

const GroupItem = ({ group }) => {
  const dispatch = useDispatch();
  const { selectedUser } = useSelector((store) => store.user);
  const isSelected = selectedUser?._id === group._id;

  const handleSelectGroup = () => {
    dispatch(setSelectedUser(group));
  };

  return (
    <>
      <div
        onClick={handleSelectGroup}
        className={`flex gap-3 items-center text-white ${
          isSelected
            ? "bg-purple-600/50 border-l-4 border-purple-400 shadow-md backdrop-blur-md"
            : "hover:bg-white/10"
        } rounded-xl p-2.5 cursor-pointer transition-all duration-150`}
      >
        <div className="avatar placeholder">
          <div className="bg-purple-800 text-white rounded-full w-11 h-11 flex items-center justify-center border border-purple-600">
            {group.groupPhoto ? (
              <img src={group.groupPhoto} alt={group.groupName} className="rounded-full" />
            ) : (
              <HiUserGroup className="w-6 h-6 text-purple-200" />
            )}
          </div>
        </div>

        <div className="flex flex-col flex-1 overflow-hidden">
          <div className="flex justify-between items-center">
            <p className="font-semibold text-sm text-zinc-100 truncate">
              {group.groupName}
            </p>
            <span className="text-[10px] bg-purple-950 text-purple-300 px-1.5 py-0.5 rounded border border-purple-800/60">
              Group
            </span>
          </div>
          <p className="text-xs text-zinc-400 truncate">
            {group.participants?.length || 0} members
          </p>
        </div>
      </div>
      <div className="divider my-0 py-0 h-1"></div>
    </>
  );
};

export default GroupItem;

