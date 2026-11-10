import React, { useEffect } from "react";
import "./App.css";
import Signup from "./components/Signup.jsx";
import Login from "./components/Login.jsx";
import HomePage from "./components/Homepage.jsx";
import ErrorPage from "./components/ErrorPage.jsx";
import useGetUser from "./hooks/useGetUser.jsx";
import { createBrowserRouter, RouterProvider, Navigate } from "react-router-dom";
import { useSelector } from "react-redux";

const ProtectedRoute = ({ children }) => {
  const { authUser } = useSelector((store) => store.user);
  if (!authUser) {
    return <Navigate to="/login" />;
  }
  return children;
};

const PublicRoute = ({ children }) => {
  const { authUser } = useSelector((store) => store.user);
  if (authUser) {
    return <Navigate to="/" />;
  }
  return children;
};

const router = createBrowserRouter([
  {
    path: "/",
    element: (
      <ProtectedRoute>
        <HomePage />
      </ProtectedRoute>
    ),
  },
  {
    path: "/register",
    element: (
      <PublicRoute>
        <div className="w-full h-full flex items-center justify-center p-4">
          <Signup />
        </div>
      </PublicRoute>
    ),
  },
  {
    path: "/login",
    element: (
      <PublicRoute>
        <div className="w-full h-full flex items-center justify-center p-4">
          <Login />
        </div>
      </PublicRoute>
    ),
  },
  {
    path: "*",
    element: <ErrorPage />,
  },
]);

function App() {
  useGetUser();
  const { authUser } = useSelector((store) => store.user);

  // Dynamic wallpaper: custom Cloudinary upload OR default "Your Name" wallpaper
  const activeWallpaper = authUser?.wallpaper || "/yourname_bg.jpg";

  useEffect(() => {
    document.body.style.backgroundImage = `url("${activeWallpaper}")`;
    document.body.style.backgroundSize = "cover";
    document.body.style.backgroundPosition = "center";
    document.body.style.backgroundRepeat = "no-repeat";
    document.body.style.backgroundAttachment = "fixed";
  }, [activeWallpaper]);

  return (
    <div
      className={`w-screen h-screen overflow-hidden flex relative theme-${authUser?.theme || "default"}`}
    >
      <RouterProvider router={router} />
    </div>
  );
}

export default App;
