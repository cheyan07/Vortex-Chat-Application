import React, { useState, useRef, useEffect } from "react";
import { TbSendFilled } from "react-icons/tb";
import { BsEmojiSmile } from "react-icons/bs";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { addMessage } from "../redux/messageSlice.js";
import { useSocket } from "../context/SocketContext";
import EmojiPicker from "./EmojiPicker";

const SendInput = () => {
  const [message, setMessage] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const { selectedUser } = useSelector((store) => store.user);
  const dispatch = useDispatch();
  const socket = useSocket();
  const typingTimeoutRef = useRef(null);
  const inputRef = useRef(null);

  const isGroup = selectedUser?.type === "GROUP";

  // Clean up typing indicator on unmount or chat switch
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      if (socket && selectedUser?._id) {
        socket.emit("stopTyping", {
          conversationId: isGroup ? selectedUser._id : undefined,
          receiverId: !isGroup ? selectedUser._id : undefined,
        });
      }
    };
  }, [selectedUser?._id, isGroup, socket]);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setMessage(val);

    if (!socket || !selectedUser?._id) return;

    // Emit typing indicator with debounce
    socket.emit("typing", {
      conversationId: isGroup ? selectedUser._id : undefined,
      receiverId: !isGroup ? selectedUser._id : undefined,
    });

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit("stopTyping", {
        conversationId: isGroup ? selectedUser._id : undefined,
        receiverId: !isGroup ? selectedUser._id : undefined,
      });
    }, 2000);
  };

  const onSelectEmoji = (emoji) => {
    setMessage((prev) => prev + emoji);
    inputRef.current?.focus();
  };

  const onSubmitHandler = async (e) => {
    e.preventDefault();
    if (!message.trim() || !selectedUser?._id) return;

    // Immediately stop typing indicator
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    if (socket && selectedUser?._id) {
      socket.emit("stopTyping", {
        conversationId: isGroup ? selectedUser._id : undefined,
        receiverId: !isGroup ? selectedUser._id : undefined,
      });
    }

    const idempotencyKey = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    try {
      const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
      const res = await axios.post(
        `${apiUrl}/api/v1/message/send/${selectedUser._id}`,
        { message: message.trim(), idempotencyKey },
        {
          headers: { "Content-Type": "application/json" },
          withCredentials: true,
        }
      );

      if (res?.data?.newMessage) {
        dispatch(addMessage(res.data.newMessage));
      }
    } catch (error) {
      console.error("Failed to send message:", error);
    }
    setMessage("");
    setShowEmojiPicker(false);
  };

  return (
    <div className="relative px-4 my-2">
      <EmojiPicker
        isOpen={showEmojiPicker}
        onClose={() => setShowEmojiPicker(false)}
        onSelect={onSelectEmoji}
      />

      <form onSubmit={onSubmitHandler} className="relative flex items-center">
        {/* Emoji Button */}
        <button
          type="button"
          onClick={() => setShowEmojiPicker(!showEmojiPicker)}
          className="absolute left-3 text-zinc-400 hover:text-yellow-400 transition-colors z-10"
          title="Insert Emoji"
        >
          <BsEmojiSmile className="w-5 h-5" />
        </button>

        <input
          ref={inputRef}
          value={message}
          onChange={handleInputChange}
          type="text"
          placeholder="Send a message..."
          className="border text-sm rounded-xl block w-full pl-11 pr-12 py-3.5 border-white/20 bg-black/40 backdrop-blur-xl text-white placeholder-zinc-300 shadow-lg focus:outline-none focus:border-purple-400 transition-all"
        />

        <button
          type="submit"
          disabled={!message.trim()}
          className="absolute right-3 text-purple-400 hover:text-purple-300 disabled:opacity-40 transition-colors"
        >
          <TbSendFilled className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
};

export default SendInput;
