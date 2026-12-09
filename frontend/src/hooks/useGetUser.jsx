import axios from "axios";
import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { setAuthUser, resetUserState } from "../redux/userSlice";
import { setMessages } from "../redux/messageSlice";
import { API_URL, isRequestCanceled, setCsrfToken } from "../utils/api";

const useGetUser = () => {
  const dispatch = useDispatch();
  useEffect(() => {
    const controller = new AbortController();

    const fetchUser = async () => {
      try {
        // Purge any legacy token from localStorage to prevent XSS exposure
        localStorage.removeItem("vortex_token");

        const res = await axios.get(`${API_URL}/api/v1/user/profile`, {
          withCredentials: true,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (res.data?.csrfToken) {
          setCsrfToken(res.data.csrfToken);
        }
        dispatch(setAuthUser(res.data));
      } catch (error) {
        if (isRequestCanceled(error, controller.signal)) return;
        if (error.response?.status === 401) {
          localStorage.removeItem("vortex_token");
          setCsrfToken(null);
          dispatch(resetUserState());
          dispatch(setMessages(null));
        } else {
          console.error("Failed to fetch user profile:", error);
        }
      }
    };
    fetchUser();

    return () => {
      controller.abort();
    };
  }, [dispatch]);
};

export default useGetUser;
