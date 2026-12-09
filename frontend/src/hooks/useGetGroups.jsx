import { useEffect } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { setGroups } from "../redux/userSlice";
import { API_URL, isRequestCanceled } from "../utils/api";

const useGetGroups = () => {
  const dispatch = useDispatch();
  const { authUser, syncVersion } = useSelector((store) => store.user);

  useEffect(() => {
    if (!authUser?._id) {
      dispatch(setGroups([]));
      return;
    }

    const controller = new AbortController();

    const fetchGroups = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/v1/group/conversations`, {
          withCredentials: true,
          signal: controller.signal,
        });
        if (!controller.signal.aborted && res.data?.conversations) {
          const groupOnly = res.data.conversations.filter(
            (c) => c.type === "GROUP",
          );
          dispatch(setGroups(groupOnly));
        }
      } catch (error) {
        if (isRequestCanceled(error, controller.signal)) return;
        if (error.response?.status !== 401) {
          console.error("fetchGroups error:", error);
        }
      }
    };

    fetchGroups();

    return () => {
      controller.abort();
    };
  }, [authUser?._id, syncVersion, dispatch]);
};

export default useGetGroups;
