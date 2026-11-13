import React, { useCallback, useEffect, useRef, useState } from "react";
import MessageContainer from "./MessageContainer.jsx";
import Sidebar from "./Sidebar.jsx";
import useGetRealTimeMessage from "../hooks/useGetRealTimeMessage.jsx";

const MIN_SIDEBAR_WIDTH = 240;
const DEFAULT_SIDEBAR_WIDTH = 320;
const STORAGE_KEY = "vortex_sidebar_width";

const readInitialWidth = () => {
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    if (Number.isFinite(saved) && saved >= MIN_SIDEBAR_WIDTH) {
      return Math.min(560, saved);
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_SIDEBAR_WIDTH;
};

const Homepage = () => {
  useGetRealTimeMessage();
  const shellRef = useRef(null);
  const [sidebarWidth, setSidebarWidth] = useState(readInitialWidth);
  const [isResizing, setIsResizing] = useState(false);

  const clampWidth = useCallback((rawWidth) => {
    const containerWidth = shellRef.current?.clientWidth || window.innerWidth;
    const maxWidth = Math.max(
      MIN_SIDEBAR_WIDTH,
      Math.min(560, Math.floor(containerWidth * 0.6))
    );
    return Math.max(MIN_SIDEBAR_WIDTH, Math.min(maxWidth, Math.round(rawWidth)));
  }, []);

  useEffect(() => {
    if (!isResizing) return;

    const handlePointerMove = (e) => {
      const containerLeft = shellRef.current?.getBoundingClientRect().left || 0;
      setSidebarWidth(clampWidth(e.clientX - containerLeft));
    };

    const handlePointerUp = () => {
      setIsResizing(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [isResizing, clampWidth]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(sidebarWidth));
    } catch {
      // Ignore storage write errors
    }
  }, [sidebarWidth]);

  useEffect(() => {
    const handleWindowResize = () => {
      setSidebarWidth((prev) => clampWidth(prev));
    };
    window.addEventListener("resize", handleWindowResize);
    return () => window.removeEventListener("resize", handleWindowResize);
  }, [clampWidth]);

  const handleDividerKeyDown = (e) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSidebarWidth((prev) => clampWidth(prev - 16));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSidebarWidth((prev) => clampWidth(prev + 16));
    } else if (e.key === "Home") {
      e.preventDefault();
      setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
    }
  };

  return (
    <div
      ref={shellRef}
      style={{ "--vortex-sidebar-width": `${sidebarWidth}px` }}
      className={`w-full h-full flex overflow-hidden bg-gray-400 bg-clip-padding backdrop-filter backdrop-blur-lg bg-opacity-0 ${
        isResizing ? "select-none cursor-col-resize" : ""
      }`}
    >
      <Sidebar />

      {/* Movable Desktop Split Divider */}
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Resize sidebar and conversation panels"
        aria-valuemin={MIN_SIDEBAR_WIDTH}
        aria-valuenow={sidebarWidth}
        title="Drag to resize panels (double-click to reset)"
        onPointerDown={(e) => {
          e.preventDefault();
          setIsResizing(true);
        }}
        onDoubleClick={() => setSidebarWidth(clampWidth(DEFAULT_SIDEBAR_WIDTH))}
        onKeyDown={handleDividerKeyDown}
        className="hidden md:flex items-center justify-center w-2 -mx-1 z-20 cursor-col-resize group relative flex-shrink-0 focus:outline-none"
      >
        <div
          className={`w-[1px] h-full transition-colors duration-150 ${
            isResizing
              ? "bg-blue-400"
              : "bg-slate-500 group-hover:bg-blue-400"
          }`}
        />
        <div
          className={`absolute w-1 h-10 rounded-full transition-all duration-150 ${
            isResizing
              ? "bg-blue-300 opacity-100 scale-y-110"
              : "bg-slate-300/60 group-hover:bg-blue-300 opacity-40 group-hover:opacity-100"
          }`}
        />
      </div>

      <MessageContainer />
    </div>
  );
};

export default Homepage;
