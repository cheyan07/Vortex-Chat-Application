import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { useDispatch } from "react-redux";
import { setAuthUser } from "../redux/userSlice";

const Login = () => {
  const navigate = useNavigate();

  const [user, setUser] = useState({
    userName: "",
    password: "",
  });
  const [loading, setLoading] = useState(false);

  const dispatch = useDispatch();

  const onSubmitHandler = async (e) => {
    e.preventDefault();
    if (!user.userName.trim() || !user.password) {
      return toast.error("Username and password are required");
    }

    setLoading(true);
    try {
      const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:8080';
      const res = await axios.post(
        `${apiUrl}/api/v1/user/login`,
        user,
        {
          headers: {
            "Content-Type": "application/json",
          },
          withCredentials: true,
        },
      );

      if (res.data?.token) {
        localStorage.setItem("vortex_token", res.data.token);
      }
      dispatch(setAuthUser(res.data));
      setUser({
        userName: "",
        password: "",
      });
      navigate("/");
    } catch (error) {
      toast.error(error.response?.data?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md sm:min-w-96 mx-auto my-auto">
      <div className="w-full p-6 rounded-lg shadow-md bg-gray-400 bg-clip-padding backdrop-filter backdrop-blur-md bg-opacity-10 border border-gray-100">
        <h1 className="text-3xl font-bold text-center mb-6 text-white">Login</h1>
        <form onSubmit={onSubmitHandler} action="">
          <div className="mb-4">
            <label className="Label block mb-4">
              <span className="text-base label-text font-bold text-zinc-100">
                User Name:{" "}
              </span>
            </label>
            <input
              value={user.userName}
              onChange={(e) => setUser({ ...user, userName: e.target.value })}
              className="w-full input input-bordered h-10 rounded-lg"
              type="text"
              placeholder=" Username"
              autoComplete="username"
            />
          </div>
          <div className="mb-4">
            <label className="Label block mb-4">
              <span className="text-base label-text font-bold text-zinc-100">Password: </span>
            </label>
            <input
              value={user.password}
              onChange={(e) => setUser({ ...user, password: e.target.value })}
              className="w-full input input-bordered h-10 rounded-lg"
              type="password"
              placeholder=" Password"
              autoComplete="current-password"
            />
          </div>

          <p className="text-center my-2 text-black font-medium">
            Don&apos;t have an account?{" "}
            <Link to="/register" className="text-blue-500 font-semibold">
              {"  "}
              Signup{" "}
            </Link>
          </p>
          <div>
            <button type="submit" disabled={loading} className="btn btn-block btn-info">
              {loading ? "Logging in..." : "Login"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
export default Login;
