import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { API_URL, formatApiError } from "../utils/api";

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
    if (loading) return;
    if (
      !user.fullName.trim() ||
      !user.userName.trim() ||
      !user.password ||
      !user.gender
    ) {
      return toast.error("All fields are required");
    }
    if (user.password.length < 8) {
      return toast.error("Password must be at least 8 characters");
    }
    if (new TextEncoder().encode(user.password).length > 72) {
      return toast.error("Password must not exceed 72 bytes");
    }
    if (user.password !== user.confirmPassword) {
      return toast.error("Passwords do not match");
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API_URL}/api/v1/user/register`, user, {
        headers: {
          "Content-Type": "application/json",
        },
        withCredentials: true,
      });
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
      toast.error(formatApiError(error, "Something went wrong"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md sm:min-w-96 mx-auto my-auto">
      <div className="w-full p-6 rounded-lg shadow-md bg-gray-400 bg-clip-padding backdrop-filter backdrop-blur-md bg-opacity-10 border border-gray-100">
        <h1 className="text-3xl font-bold text-center mb-6 text-white">
          Signup
        </h1>
        <form onSubmit={onSubmitHandler} action="">
          <div className="mb-4">
            <label className="Label block mb-4">
              <span className="text-base label-text font-bold text-zinc-100">
                Full Name:{" "}
              </span>
            </label>
            <input
              value={user.fullName}
              onChange={(e) => setUser({ ...user, fullName: e.target.value })}
              className="w-full input input-bordered h-10 rounded-lg"
              type="text"
              placeholder=" Full Name"
              autoComplete="name"
            />
          </div>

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
              <span className="text-base label-text font-bold text-zinc-100">
                Password:{" "}
              </span>
            </label>
            <input
              value={user.password}
              onChange={(e) => setUser({ ...user, password: e.target.value })}
              className="w-full input input-bordered h-10 rounded-lg"
              type="password"
              placeholder=" Password"
              autoComplete="new-password"
            />
          </div>

          <div className="mb-4">
            <label className="Label block mb-4">
              <span className="text-base label-text font-bold text-zinc-100">
                Confirm Password:{" "}
              </span>
            </label>
            <input
              value={user.confirmPassword}
              onChange={(e) =>
                setUser({ ...user, confirmPassword: e.target.value })
              }
              className="w-full input input-bordered h-10 rounded-lg"
              type="password"
              placeholder=" Confirm Password"
              autoComplete="new-password"
            />
          </div>

          <div className="flex items-center my-4 text-zinc-100">
            <div className="flex items-center">
              <p>Male</p>
              <input
                type="checkbox"
                checked={user.gender === "male"}
                onChange={() => handleCheckbox("male")}
                className="checkbox mx-2"
              />
            </div>
            <div className="flex items-center">
              <p>Female</p>
              <input
                type="checkbox"
                checked={user.gender === "female"}
                onChange={() => handleCheckbox("female")}
                className="checkbox mx-2"
              />
            </div>
          </div>

          <p className="text-center my-2 text-black font-medium">
            Already have an account?{" "}
            <Link to="/login" className="text-blue-500 font-semibold">
              {"  "}
              Login{" "}
            </Link>
          </p>

          <div>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-block btn-info"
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
