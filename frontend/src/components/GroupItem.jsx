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
          isSelected ? "bg-blue-800" : "hover:bg-zinc-700"
        } rounded-md p-2 cursor-pointer transition-colors duration-150`}
      >
        <div className="avatar placeholder">
          <div className="bg-zinc-700 text-white rounded-full w-12 h-12 flex items-center justify-center border border-slate-500">
            {group.groupPhoto ? (
              <img src={group.groupPhoto} alt={group.groupName} className="rounded-full" />
            ) : (
              <HiUserGroup className="w-6 h-6 text-zinc-200" />
            )}
          </div>
        </div>

        <div className="flex flex-col flex-1 overflow-hidden">
          <div className="flex justify-between items-center gap-2">
            <p className="font-medium text-sm text-white truncate">
              {group.groupName}
            </p>
            <span className="text-[10px] bg-zinc-700 text-zinc-200 px-1.5 py-0.5 rounded">
              Group
            </span>
          </div>
          <p className="text-xs text-zinc-300 truncate">
            {group.participants?.length || 0} members
          </p>
        </div>
      </div>
      <div className="divider my-0 py-0 h-1"></div>
    </>
  );
};

export default GroupItem;

