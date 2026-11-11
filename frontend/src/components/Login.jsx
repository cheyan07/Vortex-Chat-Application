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
    <div className="w-full max-w-md mx-auto px-4 flex items-center justify-center min-h-screen">
      <div className="w-full p-7 rounded-2xl shadow-2xl bg-black/50 backdrop-blur-2xl border border-white/15 text-white">
        <h1 className="text-3xl font-bold text-center mb-6 tracking-tight">Login</h1>
        <form onSubmit={onSubmitHandler} action="">
          <div className="mb-4">
            <label className="Label block mb-2">
              <span className="text-sm font-semibold text-zinc-200">
                User Name:
              </span>
            </label>
            <input
              value={user.userName}
              onChange={(e) => setUser({ ...user, userName: e.target.value })}
              className="w-full input input-bordered h-11 rounded-xl bg-white/10 border-white/20 text-white placeholder-zinc-400"
              type="text"
              placeholder="Username"
              autoComplete="username"
            />
          </div>
          <div className="mb-4">
            <label className="Label block mb-2">
              <span className="text-sm font-semibold text-zinc-200">Password:</span>
            </label>
            <input
              value={user.password}
              onChange={(e) => setUser({ ...user, password: e.target.value })}
              className="w-full input input-bordered h-11 rounded-xl bg-white/10 border-white/20 text-white placeholder-zinc-400"
              type="password"
              placeholder="Password"
              autoComplete="current-password"
            />
          </div>

          <p className="text-center my-3 text-sm text-zinc-300">
            Don't have an account?{" "}
            <Link to="/register" className="text-purple-400 hover:text-purple-300 font-semibold">
              Signup
            </Link>
          </p>
          <div>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-block bg-purple-600 hover:bg-purple-500 text-white border-none rounded-xl"
            >
              {loading ? "Logging in..." : "Login"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
export default Login;
