import React, { useState } from "react";

const EMOJI_CATEGORIES = {
  Recent: ["❤️", "😂", "👍", "🔥", "🎉", "😍", "🙏", "✨", "😊", "🚀"],
  Smileys: [
    "😀",
    "😃",
    "😄",
    "😁",
    "😆",
    "😅",
    "😂",
    "🤣",
    "🥲",
    "🥹",
    "😊",
    "😇",
    "🙂",
    "🙃",
    "😉",
    "😌",
    "😍",
    "🥰",
    "😘",
    "😗",
    "😋",
    "😛",
    "😜",
    "🤪",
    "😝",
    "🤑",
    "🤗",
    "🫢",
    "🫣",
    "🤫",
    "🤔",
    "🫡",
    "🤐",
    "🤨",
    "😐",
    "😑",
    "😶",
    "🫥",
    "😏",
    "😒",
    "🙄",
    "😬",
    "🤥",
    "🫨",
    "😮‍💨",
    "😴",
    "😷",
    "🤒",
    "🤕",
    "🤢",
  ],
  Gestures: [
    "👋",
    "🤚",
    "🖐️",
    "✋",
    "🖖",
    "🫱",
    "🫲",
    "🫳",
    "🫴",
    "👌",
    "🤌",
    "🤏",
    "✌️",
    "🤞",
    "🫰",
    "🤟",
    "🤘",
    "🤙",
    "👈",
    "👉",
    "👆",
    "🖕",
    "👇",
    "☝️",
    "👍",
    "👎",
    "✊",
    "👊",
    "🤛",
    "🤜",
    "👏",
    "🙌",
    "🫶",
    "👐",
    "🤲",
    "🤝",
    "🙏",
    "💪",
    "🦾",
    "🦿",
  ],
  Hearts: [
    "❤️",
    "🩷",
    "🧡",
    "💛",
    "💚",
    "💙",
    "🩵",
    "💜",
    "🤎",
    "🖤",
    "🩶",
    "🤍",
    "💔",
    "❤️‍🔥",
    "❤️‍🩹",
    "❣️",
    "💕",
    "💞",
    "💓",
    "💗",
    "💖",
    "💘",
    "💝",
    "💟",
    "🔥",
    "✨",
    "⭐",
    "🌟",
    "💫",
    "💥",
  ],
  Objects: [
    "🎉",
    "🎊",
    "🎈",
    "🎂",
    "🎁",
    "☕",
    "🍕",
    "🍔",
    "🍻",
    "🥂",
    "💻",
    "📱",
    "📷",
    "💡",
    "📚",
    "🎮",
    "🎵",
    "🏆",
    "⚽",
    "🏀",
  ],
};

const EmojiPicker = ({ onSelect, isOpen, onClose }) => {
  const [activeCategory, setActiveCategory] = useState("Recent");

  if (!isOpen) return null;

  const currentEmojis = EMOJI_CATEGORIES[activeCategory] || [];

  return (
    <div className="absolute bottom-14 left-4 z-50 w-72 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl p-3 flex flex-col text-white">
      <div className="flex justify-between items-center pb-2 border-b border-zinc-800">
        <div className="flex gap-1 overflow-x-auto text-xs">
          {Object.keys(EMOJI_CATEGORIES).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-2 py-1 rounded transition-colors ${
                activeCategory === cat
                  ? "bg-purple-700 text-white font-semibold"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-zinc-400 hover:text-white text-sm font-bold ml-2"
        >
          ✕
        </button>
      </div>

      <div className="grid grid-cols-6 gap-2 max-h-48 overflow-y-auto p-2 mt-2">
        {currentEmojis.map((emoji, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => {
              onSelect(emoji);
            }}
            className="text-2xl p-1 hover:bg-zinc-800 rounded-lg transition-transform hover:scale-125"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
};

export default EmojiPicker;
