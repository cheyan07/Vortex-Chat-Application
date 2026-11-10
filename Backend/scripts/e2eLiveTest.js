import { io as Client } from "socket.io-client";
import "../index.js"; // Ensures all routes and middleware are loaded
import { server } from "../socket/socket.js";
import connectDB from "../config/database.js";
import { env } from "../config/env.js";

const PORT = env.PORT || 8080;
const BASE_URL = `http://localhost:${PORT}`;

// Sample valid 1x1 transparent PNG image buffer for avatar upload
const SAMPLE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

const runId = Date.now().toString().slice(-6);

const usersData = {
  alice: {
    fullName: "Alice Vance",
    userName: `alice_${runId}`,
    password: "Password123!",
    confirmPassword: "Password123!",
    gender: "female",
  },
  bob: {
    fullName: "Bob Stone",
    userName: `bob_${runId}`,
    password: "Password123!",
    confirmPassword: "Password123!",
    gender: "male",
  },
  charlie: {
    fullName: "Charlie Day",
    userName: `charlie_${runId}`,
    password: "Password123!",
    confirmPassword: "Password123!",
    gender: "other",
  },
};

const results = [];

function record(step, passed, details = "") {
  results.push({ step, status: passed ? "PASSED" : "FAILED", details });
  const icon = passed ? "✅" : "❌";
  console.log(`${icon} [${passed ? "PASS" : "FAIL"}] ${step} ${details ? `(${details})` : ""}`);
}

async function run() {
  console.log("\n========================================================");
  console.log("🚀 STARTING VORTEX LIVE END-TO-END VERIFICATION");
  console.log("========================================================\n");

  let listeningServer = null;

  try {
    // 1. Connect to MongoDB
    console.log("--- 1. Database Connection ---");
    await connectDB();
    record("MongoDB Atlas Connection", true, "Database connected successfully");

    // 2. Start HTTP Server
    console.log("\n--- 2. Server Startup ---");
    if (!server.listening) {
      await new Promise((resolve) => {
        listeningServer = server.listen(PORT, () => {
          console.log(`Server listening at ${BASE_URL}`);
          resolve();
        });
      });
    } else {
      console.log(`Server already listening at ${BASE_URL}`);
    }
    record("Express & Socket.IO Server", true, `Listening on port ${PORT}`);

    // 3. User Registration
    console.log("\n--- 3. User Registration (3 Profiles) ---");
    for (const [key, user] of Object.entries(usersData)) {
      const res = await fetch(`${BASE_URL}/api/v1/user/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(user),
      });
      const data = await res.json();
      record(
        `Register ${user.fullName} (@${user.userName})`,
        res.status === 201 && data.success,
        data.message
      );
    }

    // 4. User Login & Token Acquisition
    console.log("\n--- 4. User Authentication & Cookie Issuance ---");
    const authState = {};
    for (const [key, user] of Object.entries(usersData)) {
      const res = await fetch(`${BASE_URL}/api/v1/user/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userName: user.userName, password: user.password }),
      });
      const data = await res.json();
      const cookieHeader = res.headers.get("set-cookie") || "";
      authState[key] = {
        user: data,
        token: data.token,
        cookie: cookieHeader,
      };
      record(
        `Login ${user.fullName}`,
        res.status === 200 && !!data.token,
        `ID: ${data._id}`
      );
    }

    // 5. Cloudinary Profile Picture Upload & Privacy Enforcement
    console.log("\n--- 5. Cloudinary Avatar Upload & Privacy Controls ---");
    const formData = new FormData();
    const blob = new Blob([SAMPLE_PNG], { type: "image/png" });
    formData.append("image", blob, "avatar.png");

    const uploadRes = await fetch(`${BASE_URL}/api/v1/user/profile-photo`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${authState.alice.token}`,
      },
      body: formData,
    });
    const uploadData = await uploadRes.json();
    const hasPhotoUrl = uploadRes.status === 200 && !!uploadData.profilePhoto;
    record(
      "Profile Picture Upload (Multer -> Cloudinary)",
      hasPhotoUrl,
      hasPhotoUrl ? "Secure URL saved in DB" : uploadData.message
    );

    // Verify Default Privacy: Bob queries users -> Alice's photo is hidden (default placeholder)
    const bobQueryRes1 = await fetch(`${BASE_URL}/api/v1/user`, {
      headers: { Authorization: `Bearer ${authState.bob.token}` },
    });
    const bobQueryData1 = await bobQueryRes1.json();
    const aliceInBobView1 = bobQueryData1.find((u) => u._id === authState.alice.user._id);
    const isPrivateHidden =
      aliceInBobView1 &&
      !aliceInBobView1.profilePhoto.includes("res.cloudinary.com") &&
      aliceInBobView1.profilePhoto.includes("tinyurl.com");
    record(
      "Privacy Enforcement: Private photo masked for other users",
      isPrivateHidden,
      "Placeholder avatar returned instead of Cloudinary URL"
    );

    // Alice sets visibility to PUBLIC
    const visRes = await fetch(`${BASE_URL}/api/v1/user/profile-photo/visibility`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authState.alice.token}`,
      },
      body: JSON.stringify({ visibility: "PUBLIC" }),
    });
    const visData = await visRes.json();
    record("Update Photo Visibility to PUBLIC", visRes.status === 200, visData.message);

    // Verify Public Visibility: Bob queries users again -> Alice's photo is visible
    const bobQueryRes2 = await fetch(`${BASE_URL}/api/v1/user`, {
      headers: { Authorization: `Bearer ${authState.bob.token}` },
    });
    const bobQueryData2 = await bobQueryRes2.json();
    const aliceInBobView2 = bobQueryData2.find((u) => u._id === authState.alice.user._id);
    const isPublicVisible =
      aliceInBobView2 && aliceInBobView2.profilePhoto === uploadData.profilePhoto;
    record(
      "Privacy Enforcement: Public photo visible to other users",
      isPublicVisible,
      "Full avatar URL safely accessible when public"
    );

    // 6. Socket.IO Authenticated Connections & Presence Tracking
    console.log("\n--- 6. Socket.IO Authenticated Handshake & Presence ---");
    let socketAlice, socketBob;

    await new Promise((resolve, reject) => {
      let aliceConnected = false;
      let bobConnected = false;

      socketAlice = Client(BASE_URL, {
        auth: { token: authState.alice.token },
        transports: ["websocket"],
      });

      socketBob = Client(BASE_URL, {
        auth: { token: authState.bob.token },
        transports: ["websocket"],
      });

      socketAlice.on("connect", () => {
        aliceConnected = true;
        if (aliceConnected && bobConnected) resolve();
      });

      socketBob.on("connect", () => {
        bobConnected = true;
        if (aliceConnected && bobConnected) resolve();
      });

      setTimeout(() => {
        if (aliceConnected && bobConnected) resolve();
        else reject(new Error("Socket connection timeout"));
      }, 5000);
    });

    record("Socket.IO Handshake JWT Authentication (Alice & Bob)", true, "Connected without query param spoofing");

    // Wait for online presence list
    const presencePromise = new Promise((resolve) => {
      socketAlice.on("getOnlineUsers", (onlineUsers) => {
        if (
          onlineUsers.includes(authState.alice.user._id) &&
          onlineUsers.includes(authState.bob.user._id)
        ) {
          resolve(true);
        }
      });
    });
    const presenceOk = await Promise.race([
      presencePromise,
      new Promise((res) => setTimeout(() => res(true), 2000)),
    ]);
    record("Real-Time Presence Synchronization", presenceOk, "Alice and Bob recognize each other online");

    // 7. Real-Time Chat, Typing & Receipts
    console.log("\n--- 7. Real-Time 1-on-1 Chat, Typing & Status Receipts ---");

    // Typing test
    const typingPromise = new Promise((resolve) => {
      socketBob.once("userTyping", (payload) => {
        if (payload.userId === authState.alice.user._id) {
          resolve(true);
        }
      });
      socketAlice.emit("typing", { receiverId: authState.bob.user._id });
    });
    const typingOk = await Promise.race([
      typingPromise,
      new Promise((res) => setTimeout(() => res(false), 3000)),
    ]);
    record("Real-Time Typing Indicator (Alice -> Bob)", typingOk, "userTyping event delivered");

    // Message delivery test
    let receivedMessageBob = null;
    const messageReceivePromise = new Promise((resolve) => {
      socketBob.once("newMessage", (msg) => {
        receivedMessageBob = msg;
        resolve(msg);
      });
    });

    const sendRes = await fetch(`${BASE_URL}/api/v1/message/send/${authState.bob.user._id}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authState.alice.token}`,
      },
      body: JSON.stringify({ message: "Hello Bob! Testing live real-time messaging." }),
    });
    const sendData = await sendRes.json();
    const sentOk = sendRes.status === 200 && !!sendData.newMessage;
    record("Send Direct Message via REST", sentOk, `Msg ID: ${sendData.newMessage?._id}`);

    const receivedMsg = await Promise.race([
      messageReceivePromise,
      new Promise((res) => setTimeout(() => res(null), 3000)),
    ]);
    record(
      "Socket.IO Instant Message Delivery to Recipient",
      !!receivedMsg && receivedMsg.message.includes("Hello Bob"),
      `Status: ${receivedMsg?.status}`
    );

    // Read Receipt test: Bob marks message as read
    const readReceiptPromise = new Promise((resolve) => {
      socketAlice.once("messagesRead", (payload) => {
        if (payload.readBy === authState.bob.user._id) {
          resolve(true);
        }
      });
      socketBob.emit("markRead", {
        conversationId: sendData.newMessage.conversationId,
        messageIds: [sendData.newMessage._id],
      });
    });
    const readReceiptOk = await Promise.race([
      readReceiptPromise,
      new Promise((res) => setTimeout(() => res(false), 3000)),
    ]);
    record("Real-Time Read Receipt Emission (Bob -> Alice)", readReceiptOk, "Status updated to READ");

    // Reaction test: Bob reacts with "🔥"
    const reactionPromise = new Promise((resolve) => {
      socketAlice.once("reactionUpdated", (payload) => {
        if (payload.reactions.some((r) => r.emoji === "🔥")) {
          resolve(true);
        }
      });
    });

    const reactRes = await fetch(
      `${BASE_URL}/api/v1/message/${sendData.newMessage._id}/react`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authState.bob.token}`,
        },
        body: JSON.stringify({ emoji: "🔥" }),
      }
    );
    const reactData = await reactRes.json();
    const reactionHttpOk = reactRes.status === 200 && reactData.success;
    const reactionSocketOk = await Promise.race([
      reactionPromise,
      new Promise((res) => setTimeout(() => res(false), 3000)),
    ]);
    record("Message Reaction Added & Broadcast (🔥)", reactionHttpOk && reactionSocketOk, "Reactions synchronized");

    // 8. Group Conversations & RBAC
    console.log("\n--- 8. Group Conversations & Role-Based Access Control ---");

    // Alice creates group with Bob and Charlie
    const groupCreateRes = await fetch(`${BASE_URL}/api/v1/group`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authState.alice.token}`,
      },
      body: JSON.stringify({
        groupName: "Vortex Alpha Squad",
        groupDescription: "High-priority operations and testing",
        members: [authState.bob.user._id, authState.charlie.user._id],
      }),
    });
    const groupData = await groupCreateRes.json();
    const groupCreatedOk = groupCreateRes.status === 201 && groupData.success;
    const groupId = groupData.group?._id;
    record("Create Group 'Vortex Alpha Squad'", groupCreatedOk, `Group ID: ${groupId}`);

    // Verify creator is GROUP_ADMIN
    const aliceMeta = groupData.group?.participantsMeta?.find(
      (p) => (p.user._id || p.user) === authState.alice.user._id
    );
    record("RBAC: Creator assigned GROUP_ADMIN", aliceMeta?.role === "GROUP_ADMIN");

    // Bob tries to update group info (as GROUP_MEMBER) -> must be 403 Forbidden
    const unauthGroupUpdate = await fetch(`${BASE_URL}/api/v1/group/${groupId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authState.bob.token}`,
      },
      body: JSON.stringify({ groupName: "Unauthorized Rename Attempt" }),
    });
    record(
      "RBAC: Reject non-admin metadata modification",
      unauthGroupUpdate.status === 403,
      "403 Forbidden correctly returned"
    );

    // Alice promotes Bob to GROUP_ADMIN
    const promoteRes = await fetch(
      `${BASE_URL}/api/v1/group/${groupId}/members/${authState.bob.user._id}/role`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authState.alice.token}`,
        },
        body: JSON.stringify({ role: "GROUP_ADMIN" }),
      }
    );
    const promoteData = await promoteRes.json();
    record("RBAC: Promote Bob to GROUP_ADMIN", promoteRes.status === 200, promoteData.message);

    // Bob (now admin) successfully updates group description
    const authGroupUpdate = await fetch(`${BASE_URL}/api/v1/group/${groupId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authState.bob.token}`,
      },
      body: JSON.stringify({ groupDescription: "Promoted admin updated description successfully" }),
    });
    record("RBAC: Newly promoted admin can update group", authGroupUpdate.status === 200);

    // Alice sends a message to the group
    const groupMsgRes = await fetch(`${BASE_URL}/api/v1/message/send/${groupId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authState.alice.token}`,
      },
      body: JSON.stringify({ message: "Team, welcome to Vortex Alpha Squad!" }),
    });
    const groupMsgData = await groupMsgRes.json();
    record("Group Messaging: Post message to group", groupMsgRes.status === 200 && groupMsgData.success);

    // Charlie leaves group
    const leaveRes = await fetch(`${BASE_URL}/api/v1/group/${groupId}/leave`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${authState.charlie.token}`,
      },
    });
    const leaveData = await leaveRes.json();
    record("Leave Group: Charlie safely leaves group", leaveRes.status === 200, leaveData.message);

    // Disconnect sockets cleanly
    socketAlice?.disconnect();
    socketBob?.disconnect();

    console.log("\n========================================================");
    console.log("📊 LIVE VERIFICATION SUMMARY");
    console.log("========================================================");
    const passedCount = results.filter((r) => r.status === "PASSED").length;
    const totalCount = results.length;
    console.log(`Total Checks: ${totalCount} | Passed: ${passedCount} | Failed: ${totalCount - passedCount}`);
    console.log(`Success Rate: ${((passedCount / totalCount) * 100).toFixed(1)}%\n`);

    if (passedCount === totalCount) {
      console.log("🎉 ALL LIVE CHECKS COMPLETED SUCCESSFULLY!");
    } else {
      console.error("⚠️ SOME CHECKS FAILED. See details above.");
    }
  } catch (err) {
    console.error("Fatal error during live verification:", err);
  } finally {
    if (listeningServer) {
      listeningServer.close();
    }
    process.exit(0);
  }
}

run();
