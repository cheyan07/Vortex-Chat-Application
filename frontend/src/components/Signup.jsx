import React, { useState } from "react";
import { Link ,useNavigate} from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";

const Signup = () => {
  const [user, setUser] = useState({
    fullName: "",
    userName: "",
    password: "",
    confirmPassword: "",
    gender: "",
  });
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  const handleCheckbox = (gender) => {
    setUser({ ...user, gender });
  };

  const onSubmitHandler = async (e) => {
    e.preventDefault();
    if (!user.fullName.trim() || !user.userName.trim() || !user.password || !user.gender) {
      return toast.error("All fields are required");
    }
    if (user.password !== user.confirmPassword) {
      return toast.error("Passwords do not match");
    }

    setLoading(true);
    try {
      const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:8080';
      const res = await axios.post(
        `${apiUrl}/api/v1/user/register`,
        user,
        {
          headers: {
            "Content-Type": "application/json",
          },
          withCredentials: true,
        },
      );
      if (res.data?.success) {
        setUser({
          fullName: "",
          userName: "",
          password: "",
          confirmPassword: "",
          gender: "",
        });
        toast.success(res.data?.message || "Registered successfully!");
        navigate("/login");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto px-4 flex items-center justify-center min-h-screen overflow-y-auto py-6">
      <div className="w-full p-7 rounded-2xl shadow-2xl bg-black/50 backdrop-blur-2xl border border-white/15 text-white">
        <h1 className="text-3xl font-bold text-center mb-5 tracking-tight">Signup</h1>
        <form onSubmit={onSubmitHandler} action="">
          <div className="mb-3">
            <label className="Label block mb-1.5">
              <span className="text-sm font-semibold text-zinc-200">
                Full Name:
              </span>
            </label>
            <input
              value={user.fullName}
              onChange={(e) => setUser({ ...user, fullName: e.target.value })}
              className="w-full input input-bordered h-10 rounded-xl bg-white/10 border-white/20 text-white placeholder-zinc-400"
              type="text"
              placeholder="Full Name"
              autoComplete="name"
            />
          </div>

          <div className="mb-3">
            <label className="Label block mb-1.5">
              <span className="text-sm font-semibold text-zinc-200">
                User Name:
              </span>
            </label>
            <input
              value={user.userName}
              onChange={(e) => setUser({ ...user, userName: e.target.value })}
              className="w-full input input-bordered h-10 rounded-xl bg-white/10 border-white/20 text-white placeholder-zinc-400"
              type="text"
              placeholder="Username"
              autoComplete="username"
            />
          </div>

          <div className="mb-3">
            <label className="Label block mb-1.5">
              <span className="text-sm font-semibold text-zinc-200">Password:</span>
            </label>
            <input
              value={user.password}
              onChange={(e) => setUser({ ...user, password: e.target.value })}
              className="w-full input input-bordered h-10 rounded-xl bg-white/10 border-white/20 text-white placeholder-zinc-400"
              type="password"
              placeholder="Password"
              autoComplete="new-password"
            />
          </div>

          <div className="mb-3">
            <label className="Label block mb-1.5">
              <span className="text-sm font-semibold text-zinc-200">
                Confirm Password:
              </span>
            </label>
            <input
              value={user.confirmPassword}
              onChange={(e) =>
                setUser({ ...user, confirmPassword: e.target.value })
              }
              className="w-full input input-bordered h-10 rounded-xl bg-white/10 border-white/20 text-white placeholder-zinc-400"
              type="password"
              placeholder="Confirm Password"
              autoComplete="new-password"
            />
          </div>

          <div className="flex items-center gap-6 my-4 text-sm font-semibold text-zinc-200">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={user.gender === "male"}
                onChange={() => handleCheckbox("male")}
                className="checkbox checkbox-sm checkbox-primary border-white/30"
              />
              <span>Male</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={user.gender === "female"}
                onChange={() => handleCheckbox("female")}
                className="checkbox checkbox-sm checkbox-primary border-white/30"
              />
              <span>Female</span>
            </label>
          </div>

          <p className="text-center my-3 text-sm text-zinc-300">
            Already have an account?{" "}
            <Link to="/login" className="text-purple-400 hover:text-purple-300 font-semibold">
              Login
            </Link>
          </p>

          <div>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-block bg-purple-600 hover:bg-purple-500 text-white border-none rounded-xl"
            >
              {loading ? "Creating account..." : "Signup"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
export default Signup;
