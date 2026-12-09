import { useEffect } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { setOtherUsers } from "../redux/userSlice";
import { API_URL, isRequestCanceled } from "../utils/api";

const useGetOtherUsers = () => {
  const dispatch = useDispatch();
  const { authUser, syncVersion } = useSelector((store) => store.user);

  useEffect(() => {
    if (!authUser?._id) {
      dispatch(setOtherUsers([]));
      return;
    }

    const controller = new AbortController();

    const fetchOtherUsers = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/v1/user/`, {
          withCredentials: true,
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          dispatch(setOtherUsers(res.data));
        }
      } catch (error) {
        if (isRequestCanceled(error, controller.signal)) return;
        if (error.response?.status !== 401) {
          console.error("Failed to fetch users:", error);
        }
      }
    };
    fetchOtherUsers();

    return () => {
      controller.abort();
    };
  }, [authUser?._id, syncVersion, dispatch]);
};

export default useGetOtherUsers;
