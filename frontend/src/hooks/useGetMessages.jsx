import { useEffect } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { setMessages } from "../redux/messageSlice";
import { useSocket } from "../context/SocketContext";

const useGetMessages = () => {
  const { selectedUser } = useSelector((store) => store.user);
  const socket = useSocket();
  const dispatch = useDispatch();

  useEffect(() => {
    const fetchMessages = async () => {
      try {
        axios.defaults.withCredentials = true;
        const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
        const res = await axios.get(
          `${apiUrl}/api/v1/message/${selectedUser?._id}`
        );

        dispatch(setMessages(res.data));

        // If conversation is a group, join its room
        if (selectedUser?.type === "GROUP" && socket) {
          socket.emit("joinConversation", selectedUser._id);
        }
      } catch (error) {
        console.error("fetchMessages error:", error);
      }
    };

    if (selectedUser?._id) {
      dispatch(setMessages(null));
      fetchMessages();
    }

    return () => {
      if (selectedUser?.type === "GROUP" && socket) {
        socket.emit("leaveConversation", selectedUser._id);
      }
    };
  }, [selectedUser?._id, selectedUser?.type, socket, dispatch]);
};

export default useGetMessages;
