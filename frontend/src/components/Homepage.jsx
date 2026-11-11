import React from "react";
import MessageContainer from "./MessageContainer.jsx";
import Sidebar from "./Sidebar.jsx";

const Homepage = () => {
  return (
    <div className="w-full h-full flex overflow-hidden bg-black/25 backdrop-blur-xl vortex-shell">
      <Sidebar />
      <MessageContainer />
    </div>
  );
};

export default Homepage;
