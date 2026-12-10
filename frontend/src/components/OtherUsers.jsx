import React, { useMemo, useState, useEffect } from "react";
import OtherUser from "./OtherUser";
import GroupItem from "./GroupItem";
import useGetOtherUsers from "../hooks/useGetOtherUsers";
import useGetGroups from "../hooks/useGetGroups";
import { useSelector } from "react-redux";
import axios from "axios";
import { API_URL, isRequestCanceled } from "../utils/api";

const OtherUsers = ({ activeTab, searchQuery = "" }) => {
  useGetOtherUsers();
  useGetGroups();

  const { authUser, otherUsers, groups } = useSelector((store) => store.user);
  const [searchResults, setSearchResults] = useState(null);
  const [isSearching, setIsSearching] = useState(false);

  // Clear search results immediately on account switch/logout
  useEffect(() => {
    if (!authUser?._id) {
      setSearchResults(null);
      setIsSearching(false);
    }
  }, [authUser?._id]);

  // Debounced backend user search when searching in direct tab
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed || activeTab !== "direct") {
      setSearchResults(null);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(
          `${API_URL}/api/v1/user/?search=${encodeURIComponent(trimmed)}&limit=20`,
          {
            signal: controller.signal,
            withCredentials: true,
          },
        );
        if (!controller.signal.aborted) {
          setSearchResults(res.data || []);
        }
      } catch (err) {
        if (!isRequestCanceled(err, controller.signal)) {
          console.error("Backend search failed:", err);
          setSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, activeTab]);

  // Sort direct users: most recent chat activity first, followed by remaining contacts alphabetically
  const sortedOtherUsers = useMemo(() => {
    if (!otherUsers || otherUsers.length === 0) return [];
    return [...otherUsers].sort((a, b) => {
      const timeA = a.lastMessageTime
        ? new Date(a.lastMessageTime).getTime()
        : 0;
      const timeB = b.lastMessageTime
        ? new Date(b.lastMessageTime).getTime()
        : 0;
      if (timeA !== timeB) {
        return timeB - timeA;
      }
      return (a.fullName || "").localeCompare(b.fullName || "");
    });
  }, [otherUsers]);

  // Filter and sort groups
  const displayedGroups = useMemo(() => {
    if (!groups || groups.length === 0) return [];
    const trimmed = searchQuery.trim().toLowerCase();
    const filtered = trimmed
      ? groups.filter((g) => g.groupName?.toLowerCase().includes(trimmed))
      : groups;

    return [...filtered].sort((a, b) => {
      const timeA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const timeB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return timeB - timeA;
    });
  }, [groups, searchQuery]);

  const displayedUsers =
    searchResults !== null ? searchResults : sortedOtherUsers;

  if (activeTab === "groups") {
    if (!displayedGroups || displayedGroups.length === 0) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-4 text-center text-zinc-500 text-xs">
          {searchQuery.trim() ? (
            <p>No groups matching "{searchQuery}" found.</p>
          ) : (
            <>
              <p>No groups joined yet.</p>
              <p className="mt-1">Click "+ New" above to create one!</p>
            </>
          )}
        </div>
      );
    }

    return (
      <div className="overflow-y-auto flex-1 pr-1">
        {displayedGroups.map((group) => (
          <GroupItem key={group._id} group={group} />
        ))}
      </div>
    );
  }

  if (isSearching) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-4 text-center text-zinc-400 text-xs gap-2">
        <span className="loading loading-spinner loading-sm text-purple-400"></span>
        <p>Searching registered users...</p>
      </div>
    );
  }

  if (!displayedUsers || displayedUsers.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-4 text-center text-zinc-500 text-xs">
        {searchQuery.trim() ? (
          <p>No users matching "{searchQuery}" found.</p>
        ) : (
          <p>No contacts found.</p>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-y-auto flex-1 pr-1">
      {displayedUsers.map((user) => (
        <OtherUser key={user._id} user={user} />
      ))}
    </div>
  );
};

export default OtherUsers;
