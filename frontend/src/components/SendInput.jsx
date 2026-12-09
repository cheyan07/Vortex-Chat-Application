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
import { API_URL } from "../utils/api";
import EmojiPicker from "./EmojiPicker";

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
  const inputRef = useRef(null);

  // Idempotency & per-chat draft preservation
  const idempotencyKeyRef = useRef(null);
  const pendingTextRef = useRef("");
  const draftsRef = useRef(new Map());
  const prevChatIdRef = useRef(null);
  const messageRef = useRef("");
  messageRef.current = message;

  const isGroup = selectedUser?.type === "GROUP";

  // Preserve drafts per conversation and reset retry/typing state on chat switch
  useEffect(() => {
    const chatId = selectedUser?._id?.toString() || null;
    const chatIsGroup = selectedUser?.type === "GROUP";

    if (prevChatIdRef.current && prevChatIdRef.current !== chatId) {
      if (messageRef.current) {
        draftsRef.current.set(prevChatIdRef.current, messageRef.current);
      } else {
        draftsRef.current.delete(prevChatIdRef.current);
      }
      setMessage(chatId ? draftsRef.current.get(chatId) || "" : "");
    }
    prevChatIdRef.current = chatId;

    setSendError(null);
    idempotencyKeyRef.current = null;
    pendingTextRef.current = "";

    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      emitTypingEvent(socket, "stopTyping", chatId, chatIsGroup);
    };
  }, [selectedUser?._id, selectedUser?.type, socket]);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setMessage(val);
    if (sendError) setSendError(null);

    if (val !== pendingTextRef.current) {
      idempotencyKeyRef.current = null;
    }

    if (!socket || !selectedUser?._id) return;

    emitTypingEvent(socket, "typing", selectedUser._id, isGroup);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      emitTypingEvent(socket, "stopTyping", selectedUser._id, isGroup);
    }, 2000);
  };

  const onSelectEmoji = (emoji) => {
    setMessage((prev) => prev + emoji);
    inputRef.current?.focus();
  };

  const sendMessageAttempt = async (textToSend) => {
    if (!textToSend.trim() || !selectedUser?._id || isSending) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    emitTypingEvent(socket, "stopTyping", selectedUser._id, isGroup);

    // Reuse existing idempotency key when retrying identical text
    if (!idempotencyKeyRef.current || pendingTextRef.current !== textToSend) {
      idempotencyKeyRef.current = `${selectedUser._id}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      pendingTextRef.current = textToSend;
    }

    const currentKey = idempotencyKeyRef.current;
    setIsSending(true);
    setSendError(null);

    try {
      const res = await axios.post(
        `${API_URL}/api/v1/message/send/${selectedUser._id}`,
        { message: textToSend.trim(), idempotencyKey: currentKey },
        { withCredentials: true },
      );

      if (res?.data?.newMessage) {
        dispatch(addMessage(res.data.newMessage));
        if (isGroup) {
          dispatch(
            moveGroupToTop({
              groupId: selectedUser._id,
              lastMessageTime: res.data.newMessage.createdAt,
              lastMessage: res.data.newMessage,
              messageId: res.data.newMessage._id,
            }),
          );
        } else {
          dispatch(
            moveUserToTop({
              userId: selectedUser._id,
              lastMessageTime: res.data.newMessage.createdAt,
              lastMessage: res.data.newMessage.message,
              messageId: res.data.newMessage._id,
            }),
          );
        }

        draftsRef.current.delete(selectedUser._id?.toString());
        setMessage("");
        idempotencyKeyRef.current = null;
        pendingTextRef.current = "";
        setShowEmojiPicker(false);
      } else {
        throw new Error("Unexpected server response while delivering message");
      }
    } catch (error) {
      console.error("Failed to send message:", error);
      const errorMsg =
        error.response?.data?.message ||
        (error.message === "Network Error"
          ? "Network error. Check your connection."
          : "Failed to send message. Click to retry.");
      setSendError(errorMsg);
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
        {/* Emoji Button */}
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
