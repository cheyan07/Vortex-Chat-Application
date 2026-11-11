import { useEffect } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { setOtherUsers } from "../redux/userSlice";

const useGetOtherUsers = () => {
  const dispatch = useDispatch();
  const { authUser } = useSelector((store) => store.user);

  useEffect(() => {
    if (!authUser?._id) {
      dispatch(setOtherUsers([]));
      return;
    }

    const fetchOtherUsers = async () => {
      try {
        axios.defaults.withCredentials = true;
        const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:8080';
        const res = await axios.get(`${apiUrl}/api/v1/user/`);
        
        dispatch(setOtherUsers(res.data));
      } catch (error) {
        if (error.response?.status !== 401) {
          console.error("Failed to fetch users:", error);
        }
      }
    };
    fetchOtherUsers();
  }, [authUser?._id, dispatch]);
};

export default useGetOtherUsers;
