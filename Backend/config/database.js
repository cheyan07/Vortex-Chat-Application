import mongoose from "mongoose";
import { env } from "./env.js";

let listenersRegistered = false;

const registerConnectionListeners = () => {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on("connected", () => {
    console.log("Database connection successful");
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("Database disconnected");
  });

  mongoose.connection.on("error", (err) => {
    console.error("Database connection error:", err.message);
  });
};

export const isDatabaseConnected = () => mongoose.connection.readyState === 1;

export const getDatabaseState = () => mongoose.connection.readyState;

export const supportsTransactions = () => {
  if (!isDatabaseConnected()) return false;
  const topologyType =
    mongoose.connection?.client?.topology?.description?.type || "";
  return (
    topologyType === "ReplicaSetWithPrimary" ||
    topologyType === "ReplicaSetNoPrimary" ||
    topologyType === "Sharded"
  );
};

export const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

const connectDB = async () => {
  registerConnectionListeners();

  if (
    mongoose.connection.readyState === 1 ||
    mongoose.connection.readyState === 2
  ) {
    return mongoose.connection;
  }

  try {
    await mongoose.connect(env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
    });
    return mongoose.connection;
  } catch (error) {
    console.error("Failed to connect to MongoDB:", error.message);
    if (error.name === "MongooseServerSelectionError") {
      console.error(
        "Check that MongoDB is reachable and your current IP address is whitelisted in MongoDB Atlas Network Access.",
      );
    }
    throw error;
  }
};

export default connectDB;
