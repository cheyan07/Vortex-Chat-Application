import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import Message from "./Message.jsx";
import useGetMessages from "../hooks/useGetMessages.jsx";
import { useDispatch, useSelector } from "react-redux";
import { useSocket } from "../context/SocketContext";
import { acknowledgeReadIds } from "../utils/receipts.js";
import { formatMessageDate } from "../utils/dateTime.js";

const toId = (val) => (val?._id || val)?.toString() || "";

const Messages = () => {
  const { loadOlderMessages, hasMore, isLoadingInitial, isLoadingOlder } =
    useGetMessages();

  const { messages, activeConversationId } = useSelector(
    (store) => store.message,
  );
  const { selectedUser, authUser } = useSelector((store) => store.user);
  const socket = useSocket();
  const dispatch = useDispatch();

  const containerRef = useRef(null);
  const bottomRef = useRef(null);
  const scrollRestoreRef = useRef(null);
  const prevChatIdRef = useRef(null);
  const prevTailIdRef = useRef(null);
  const selectedId = selectedUser?._id?.toString() || null;
  const authUserId = authUser?._id?.toString() || null;

  const markVisibleTailUnread = useCallback(() => {
    if (
      !selectedId ||
      !authUserId ||
      !Array.isArray(messages) ||
      messages.length === 0 ||
      document.visibilityState !== "visible"
    ) {
      return;
    }

    const el = containerRef.current;
    const isNearBottom =
      !el || el.scrollHeight - el.scrollTop - el.clientHeight < 350;
    if (!isNearBottom) {
      return;
    }

    const tailMsgs = messages.slice(-200);
    const unreadIds = tailMsgs
      .filter((m) => {
        const senderStr = toId(m?.senderId);
        if (!senderStr || senderStr === authUserId) return false;
        return !m.readMetadata?.some((r) => toId(r?.userId) === authUserId);
      })
      .map((m) => m._id.toString())
      .filter(Boolean);

    if (unreadIds.length === 0) return;

    const isGroup = selectedUser?.type === "GROUP";
    const resolvedConvId =
      activeConversationId ||
      toId(tailMsgs[0]?.conversationId) ||
      (isGroup ? selectedId : null);

    acknowledgeReadIds({
      socket,
      dispatch,
      authUserId,
      selectedUserId: selectedId,
      isGroup,
      conversationId: resolvedConvId,
      messageIds: unreadIds,
    });
  }, [
    activeConversationId,
    authUserId,
    dispatch,
    messages,
    selectedId,
    selectedUser?.type,
    socket,
  ]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        markVisibleTailUnread();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [markVisibleTailUnread]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const msgList = messages || [];
    const headId = msgList.length > 0 ? msgList[0]._id?.toString() : null;
    const tailId =
      msgList.length > 0 ? msgList[msgList.length - 1]._id?.toString() : null;
    const isChatChanged = prevChatIdRef.current !== selectedId;

    if (isChatChanged) {
      scrollRestoreRef.current = null;
      prevChatIdRef.current = selectedId;
      prevTailIdRef.current = null;
    } else if (scrollRestoreRef.current && container) {
      if (headId && headId !== scrollRestoreRef.current.prevHeadId) {
        const { prevScrollHeight, prevScrollTop } = scrollRestoreRef.current;
        container.scrollTop =
          container.scrollHeight - prevScrollHeight + prevScrollTop;
        scrollRestoreRef.current = null;
        prevTailIdRef.current = tailId;
        return;
      }
      // Keep scrollRestoreRef intact if a bottom update raced before prepended messages arrived
      prevTailIdRef.current = tailId;
      return;
    }

    if (
      msgList.length > 0 &&
      (isChatChanged || tailId !== prevTailIdRef.current)
    ) {
      if (prevTailIdRef.current === null && container) {
        container.scrollTop = container.scrollHeight;
      } else {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }
      prevTailIdRef.current = tailId;
    }
  }, [messages, selectedId]);

  const handleScroll = async (e) => {
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
      markVisibleTailUnread();
    }
    if (
      el.scrollTop <= 80 &&
      hasMore &&
      !isLoadingOlder &&
      !isLoadingInitial &&
      !scrollRestoreRef.current
    ) {
      scrollRestoreRef.current = {
        prevScrollHeight: el.scrollHeight,
        prevScrollTop: el.scrollTop,
        prevHeadId: messages?.[0]?._id?.toString() || null,
      };
      const loaded = await loadOlderMessages();
      if (!loaded) {
        scrollRestoreRef.current = null;
      }
    }
  };

  if (isLoadingInitial && (!messages || messages.length === 0)) {
    return (
      <div className="px-4 flex-1 flex flex-col justify-center items-center text-zinc-300 gap-2">
        <span className="loading loading-spinner loading-md text-purple-400"></span>
        <p className="text-xs">Loading messages...</p>
      </div>
    );
  }

  if (!messages || messages.length === 0) {
    return (
      <div className="px-4 flex-1 flex flex-col justify-center items-center text-zinc-200">
        <p className="text-sm">
          No messages yet. Send a message to start the conversation!
        </p>
      </div>
    );
  }

  let lastDateLabel = "";

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="px-4 flex-1 overflow-y-auto"
    >
      {isLoadingOlder && (
        <div className="flex justify-center items-center py-2 text-xs text-zinc-300 gap-2">
          <span className="loading loading-spinner loading-xs text-purple-400"></span>
          <span>Loading older messages...</span>
        </div>
      )}

      {!hasMore && messages.length >= 50 && (
        <div className="flex justify-center py-2">
          <span className="text-[11px] text-zinc-400 bg-zinc-900/50 px-3 py-0.5 rounded-full">
            Beginning of conversation
          </span>
        </div>
      )}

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
                <span className="text-[11px] font-medium bg-zinc-800/90 text-zinc-200 px-3 py-0.5 rounded-full border border-zinc-600/60 shadow-sm">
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
