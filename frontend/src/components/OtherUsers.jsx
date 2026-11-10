import React from "react";
import OtherUser from "./OtherUser";
import GroupItem from "./GroupItem";
import useGetOtherUsers from "../hooks/useGetOtherUsers";
import useGetGroups from "../hooks/useGetGroups";
import { useSelector } from "react-redux";

const OtherUsers = ({ activeTab }) => {
  useGetOtherUsers();
  useGetGroups();

  const { otherUsers, groups } = useSelector((store) => store.user);

  if (activeTab === "groups") {
    if (!groups || groups.length === 0) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-4 text-center text-zinc-500 text-xs">
          <p>No groups joined yet.</p>
          <p className="mt-1">Click "+ New Group" above to create one!</p>
        </div>
      );
    }

    return (
      <div className="overflow-y-auto flex-1 pr-1">
        {groups.map((group) => (
          <GroupItem key={group._id} group={group} />
        ))}
      </div>
    );
  }

  if (!otherUsers || otherUsers.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-4 text-center text-zinc-500 text-xs">
        <p>No users found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-y-auto flex-1 pr-1">
      {otherUsers.map((user) => (
        <OtherUser key={user._id} user={user} />
      ))}
    </div>
  );
};

export default OtherUsers;
