import React from "react";

const TypingIndicator = () => {
  return (
    <div className="flex items-center gap-1.5 px-4 py-1 text-xs text-purple-400 font-medium">
      <span>typing</span>
      <span className="flex gap-0.5 items-center">
        <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
        <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
        <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce"></span>
      </span>
    </div>
  );
};

export default TypingIndicator;

