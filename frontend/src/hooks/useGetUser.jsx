import axios from "axios";
import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { setAuthUser } from "../redux/userSlice";

const useGetUser = () => {
    const dispatch = useDispatch();
    useEffect(() => {
        const fetchUser = async () => {
            try {
                axios.defaults.withCredentials = true;
                const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:8080';
                const token = localStorage.getItem("vortex_token");
                const res = await axios.get(`${apiUrl}/api/v1/user/profile`, {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                });
                if (res.data?.token) {
                    localStorage.setItem("vortex_token", res.data.token);
                }
                dispatch(setAuthUser(res.data));
            } catch (error) {
                if (error.response?.status === 401) {
                    localStorage.removeItem("vortex_token");
                    dispatch(setAuthUser(null));
                } else {
                    console.error("Failed to fetch user profile:", error);
                }
            }
        };
        fetchUser();
    }, [dispatch]);
};

export default useGetUser;