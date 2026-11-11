import { useEffect } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { setGroups } from "../redux/userSlice";

const useGetGroups = () => {
  const dispatch = useDispatch();
  const { authUser } = useSelector((store) => store.user);

  useEffect(() => {
    const fetchGroups = async () => {
      try {
        axios.defaults.withCredentials = true;
        const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:8080";
        const res = await axios.get(`${apiUrl}/api/v1/group/conversations`);
        if (res.data?.conversations) {
          const groupOnly = res.data.conversations.filter((c) => c.type === "GROUP");
          dispatch(setGroups(groupOnly));
        }
      } catch (error) {
        console.error("fetchGroups error:", error);
      }
    };

    if (authUser?._id) {
      fetchGroups();
    } else {
      dispatch(setGroups([]));
    }
  }, [authUser?._id, dispatch]);
};

export default useGetGroups;

