import React, { useEffect, useRef } from "react";
import Message from "./Message.jsx";
import useGetMessages from "../hooks/useGetMessages.jsx";
import { useSelector } from "react-redux";
import useGetRealTimeMessage from "../hooks/useGetRealTimeMessage.jsx";

const formatMessageDate = (dateString) => {
  if (!dateString) return "";
  const date = new Date(dateString);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return "Today";
  } else if (date.toDateString() === yesterday.toDateString()) {
    return "Yesterday";
  } else {
    return date.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: date.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
    });
  }
};

const Messages = () => {
  useGetMessages();
  useGetRealTimeMessage();

  const { messages } = useSelector((store) => store.message);
  const { selectedUser } = useSelector((store) => store.user);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages?.length, selectedUser?._id]);

  if (!messages || messages.length === 0) {
    return (
      <div className="px-4 flex-1 flex flex-col justify-center items-center text-zinc-500">
        <p className="text-sm">No messages yet. Send a message to start the conversation!</p>
      </div>
    );
  }

  let lastDateLabel = "";

  return (
    <div className="px-4 flex-1 overflow-y-auto">
      {messages.map((message) => {
        const dateLabel = formatMessageDate(message.createdAt);
        const showDateSeparator = dateLabel && dateLabel !== lastDateLabel;
        if (showDateSeparator) {
          lastDateLabel = dateLabel;
        }

        return (
          <React.Fragment key={message._id}>
            {showDateSeparator && (
              <div className="flex justify-center my-3">
                <span className="text-[11px] font-medium bg-zinc-900/80 text-zinc-400 px-3 py-0.5 rounded-full border border-zinc-700/60 shadow-sm">
                  {dateLabel}
                </span>
              </div>
            )}
            <Message message={message} />
          </React.Fragment>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
};

export default Messages;
