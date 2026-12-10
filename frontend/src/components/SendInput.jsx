import React, { useState, useRef, useEffect } from "react";
import { TbSendFilled } from "react-icons/tb";
import { BsEmojiSmile } from "react-icons/bs";
import { MdRefresh } from "react-icons/md";
import axios from "axios";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { addMessage } from "../redux/messageSlice.js";
import { moveUserToTop, moveGroupToTop } from "../redux/userSlice.js";
import { useSocket } from "../context/SocketContext";
import { API_URL, formatApiError } from "../utils/api";
import EmojiPicker from "./EmojiPicker";

const TYPING_THROTTLE_MS = 1500;

const createIdempotencyKey = () => {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
};

const emitTypingEvent = (socket, event, chatId, chatIsGroup) => {
  if (!socket || !chatId) return;
  socket.emit(event, {
    conversationId: chatIsGroup ? chatId : undefined,
    receiverId: !chatIsGroup ? chatId : undefined,
  });
};

const SendInput = () => {
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const { selectedUser } = useSelector((store) => store.user);
  const dispatch = useDispatch();
  const socket = useSocket();
  const typingTimeoutRef = useRef(null);
  const lastTypingEmitAtRef = useRef(0);
  const isTypingActiveRef = useRef(false);
  const inputRef = useRef(null);

  // Per-conversation idempotency & draft maps (survives conversation switches cleanly)
  const draftsRef = useRef(new Map());
  const retryStateRef = useRef(new Map());
  const prevChatIdRef = useRef(null);
  const activeChatIdRef = useRef(null);
  const messageRef = useRef("");
  messageRef.current = message;

  const isGroup = selectedUser?.type === "GROUP";

  // Preserve drafts & failed-retry idempotency state independently per conversation
  useEffect(() => {
    const chatId = selectedUser?._id?.toString() || null;
    const chatIsGroup = selectedUser?.type === "GROUP";
    activeChatIdRef.current = chatId;

    if (prevChatIdRef.current && prevChatIdRef.current !== chatId) {
      if (messageRef.current) {
        draftsRef.current.set(prevChatIdRef.current, messageRef.current);
      } else {
        draftsRef.current.delete(prevChatIdRef.current);
      }
      setMessage(chatId ? draftsRef.current.get(chatId) || "" : "");
    } else if (!chatId) {
      setMessage("");
    }
    prevChatIdRef.current = chatId;

    setSendError(null);
    lastTypingEmitAtRef.current = 0;
    isTypingActiveRef.current = false;

    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      if (isTypingActiveRef.current) {
        isTypingActiveRef.current = false;
        emitTypingEvent(socket, "stopTyping", chatId, chatIsGroup);
      }
    };
  }, [selectedUser?._id, selectedUser?.type, socket]);

  const stopTypingNow = (chatId, chatIsGroup) => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTypingActiveRef.current) {
      isTypingActiveRef.current = false;
      emitTypingEvent(socket, "stopTyping", chatId, chatIsGroup);
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setMessage(val);
    if (sendError) setSendError(null);

    const chatId = selectedUser?._id?.toString();
    if (!chatId) return;

    const retryEntry = retryStateRef.current.get(chatId);
    if (retryEntry && retryEntry.normalizedText !== val.trim()) {
      retryStateRef.current.delete(chatId);
    }

    if (!socket) return;

    const now = Date.now();
    if (
      !isTypingActiveRef.current ||
      now - lastTypingEmitAtRef.current >= TYPING_THROTTLE_MS
    ) {
      isTypingActiveRef.current = true;
      lastTypingEmitAtRef.current = now;
      emitTypingEvent(socket, "typing", chatId, isGroup);
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      stopTypingNow(chatId, isGroup);
    }, 2000);
  };

  const onSelectEmoji = (emoji) => {
    setMessage((prev) => prev + emoji);
    inputRef.current?.focus();
  };

  const sendMessageAttempt = async (rawText) => {
    const targetChatId = selectedUser?._id?.toString();
    const targetIsGroup = selectedUser?.type === "GROUP";
    const normalizedText = rawText.trim();
    if (!normalizedText || !targetChatId || isSending) return;

    stopTypingNow(targetChatId, targetIsGroup);

    // Reuse existing idempotency key when retrying identical normalized text in the same conversation
    let retryEntry = retryStateRef.current.get(targetChatId);
    if (!retryEntry || retryEntry.normalizedText !== normalizedText) {
      retryEntry = {
        key: createIdempotencyKey(),
        normalizedText,
      };
      retryStateRef.current.set(targetChatId, retryEntry);
    }

    setIsSending(true);
    setSendError(null);

    try {
      const res = await axios.post(
        `${API_URL}/api/v1/message/send/${targetChatId}`,
        { message: normalizedText, idempotencyKey: retryEntry.key },
        { withCredentials: true },
      );

      if (res?.data?.newMessage) {
        const createdMsg = res.data.newMessage;
        dispatch(addMessage({ chatId: targetChatId, message: createdMsg }));

        if (targetIsGroup) {
          dispatch(
            moveGroupToTop({
              groupId: targetChatId,
              lastMessageTime: createdMsg.createdAt,
              lastMessage: createdMsg,
              messageId: createdMsg._id,
            }),
          );
        } else {
          dispatch(
            moveUserToTop({
              userId: targetChatId,
              lastMessageTime: createdMsg.createdAt,
              lastMessage: createdMsg.message,
              messageId: createdMsg._id,
            }),
          );
        }

        draftsRef.current.delete(targetChatId);
        retryStateRef.current.delete(targetChatId);

        if (activeChatIdRef.current === targetChatId) {
          setMessage("");
          setShowEmojiPicker(false);
        }
      } else {
        throw new Error("Unexpected server response while delivering message");
      }
    } catch (error) {
      console.error("Failed to send message:", error);
      const errorMsg = formatApiError(
        error,
        "Failed to send message. Click to retry.",
      );
      if (activeChatIdRef.current === targetChatId) {
        setSendError(errorMsg);
      }
      toast.error(errorMsg);
    } finally {
      setIsSending(false);
    }
  };

  const onSubmitHandler = (e) => {
    e.preventDefault();
    sendMessageAttempt(message);
  };

  return (
    <div className="relative px-4 my-3">
      <EmojiPicker
        isOpen={showEmojiPicker}
        onClose={() => setShowEmojiPicker(false)}
        onSelect={onSelectEmoji}
      />

      {sendError && (
        <div className="flex items-center justify-between text-xs bg-red-900/60 border border-red-500/50 text-red-200 px-3 py-1.5 rounded-md mb-2">
          <span>{sendError}</span>
          <button
            type="button"
            onClick={() => sendMessageAttempt(message)}
            disabled={isSending}
            title="Retry sending"
            aria-label="Retry sending"
            className="flex items-center gap-1 font-semibold text-yellow-300 hover:text-yellow-200 underline ml-2 disabled:opacity-50"
          >
            <MdRefresh className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}

      <form onSubmit={onSubmitHandler} className="relative flex items-center">
        <button
          type="button"
          disabled={isSending}
          onClick={() => setShowEmojiPicker(!showEmojiPicker)}
          className="absolute left-3 text-zinc-300 hover:text-yellow-400 transition-colors z-10 disabled:opacity-40"
          title="Insert Emoji"
        >
          <BsEmojiSmile className="w-5 h-5" />
        </button>

        <input
          ref={inputRef}
          value={message}
          onChange={handleInputChange}
          disabled={isSending}
          type="text"
          placeholder={isSending ? "Sending message..." : "Send a message..."}
          className="border text-sm rounded-lg block w-full pl-11 pr-12 p-3 border-zinc-500 bg-gray-600 text-white placeholder-gray-300 focus:outline-none disabled:opacity-60"
        />

        <button
          type="submit"
          disabled={!message.trim() || isSending}
          className="absolute right-3 text-white hover:text-zinc-200 disabled:opacity-40 transition-opacity"
          title={isSending ? "Sending..." : "Send message"}
          aria-label="Send message"
        >
          {isSending ? (
            <span className="loading loading-spinner loading-xs text-white"></span>
          ) : (
            <TbSendFilled className="w-5 h-5" />
          )}
        </button>
      </form>
    </div>
  );
};

export default SendInput;
