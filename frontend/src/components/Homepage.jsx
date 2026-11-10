import React from "react";
import MessageContainer from "./MessageContainer.jsx";
import Sidebar from "./Sidebar.jsx";

const Homepage = () => {
  return (
    <div className="w-full h-full flex overflow-hidden bg-black/25 backdrop-blur-xl">
      <Sidebar />
      <MessageContainer />
    </div>
  );
};

export default Homepage;
