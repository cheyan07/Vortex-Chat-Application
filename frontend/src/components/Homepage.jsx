import React from "react";
import MessageContainer from "./MessageContainer.jsx";
import Sidebar from "./Sidebar.jsx";

const Homepage = () => {
  return (
    <div className="w-full max-w-5xl h-[88vh] rounded-2xl border border-zinc-800 shadow-2xl overflow-hidden flex bg-zinc-950/90 backdrop-filter backdrop-blur-xl">
      <Sidebar />
      <MessageContainer />
    </div>
  );
};

export default Homepage;
