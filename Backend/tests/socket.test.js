import request from "supertest";
import { io as Client } from "socket.io-client";
import http from "http";
import app from "../index.js";
import { server, io, userSocketMap } from "../socket/socket.js";
import { connectTestDB, clearTestDB, closeTestDB } from "./setup.js";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

let testServer;
let serverPort;

beforeAll(async () => {
  await connectTestDB();
  await new Promise((resolve) => {
    testServer = server.listen(0, () => {
      serverPort = testServer.address().port;
      resolve();
    });
  });
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  if (testServer) {
    await new Promise((resolve) => testServer.close(resolve));
  }
  await closeTestDB();
});

describe("Socket.IO Handshake Authentication & Real-Time Presence", () => {
  test("Reject unauthenticated socket connection (missing JWT)", (done) => {
    const socket = Client(`http://localhost:${serverPort}`, {
      transports: ["websocket"],
      reconnection: false,
    });

    socket.on("connect_error", (err) => {
      expect(err.message).toContain("Authentication error");
      socket.disconnect();
      done();
    });

    socket.on("connect", () => {
      socket.disconnect();
      done(new Error("Should not connect without authentication token"));
    });
  });

  test("Authenticate socket connection with valid JWT in auth token", (done) => {
    const fakeUserId = "60c72b2f9b1d8b2bad5e0a11";
    const token = jwt.sign({ userId: fakeUserId }, env.JWT_SECRET_KEY, {
      expiresIn: "1h",
    });

    const socket = Client(`http://localhost:${serverPort}`, {
      transports: ["websocket"],
      auth: { token },
      reconnection: false,
    });

    socket.on("connect", () => {
      expect(socket.connected).toBe(true);
      expect(userSocketMap.has(fakeUserId)).toBe(true);
      socket.disconnect();
      done();
    });

    socket.on("connect_error", (err) => {
      done(err);
    });
  });

  test("Multiple tabs/devices support - user stays online until all sockets disconnect", (done) => {
    const userId = "60c72b2f9b1d8b2bad5e0a22";
    const token = jwt.sign({ userId }, env.JWT_SECRET_KEY, {
      expiresIn: "1h",
    });

    // Tab 1 connects
    const socket1 = Client(`http://localhost:${serverPort}`, {
      transports: ["websocket"],
      auth: { token },
      reconnection: false,
    });

    socket1.on("connect", () => {
      // Tab 2 connects
      const socket2 = Client(`http://localhost:${serverPort}`, {
        transports: ["websocket"],
        auth: { token },
        reconnection: false,
      });

      socket2.on("connect", () => {
        // Both sockets active
        expect(userSocketMap.get(userId).size).toBe(2);

        // Disconnect Tab 1
        socket1.disconnect();

        setTimeout(() => {
          // User should STILL be online because Tab 2 is active!
          expect(userSocketMap.has(userId)).toBe(true);
          expect(userSocketMap.get(userId).size).toBe(1);

          // Disconnect Tab 2
          socket2.disconnect();

          setTimeout(() => {
            // Now user is offline
            expect(userSocketMap.has(userId)).toBe(false);
            done();
          }, 50);
        }, 50);
      });
    });
  });
});

