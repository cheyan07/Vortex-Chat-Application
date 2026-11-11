import request from "supertest";
import app from "../index.js";
import { connectTestDB, clearTestDB, closeTestDB } from "./setup.js";
import User from "../models/userModel.js";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";

beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

describe("Messaging REST API & Race Condition Hardening", () => {
  let user1, user2, user1Cookie, user2Cookie;

  beforeEach(async () => {
    // Register user 1
    const res1 = await request(app).post("/api/v1/user/register").send({
      fullName: "User One",
      userName: "user_one",
      password: "Password123!",
      confirmPassword: "Password123!",
      gender: "male",
    });

    const login1 = await request(app).post("/api/v1/user/login").send({
      userName: "user_one",
      password: "Password123!",
    });
    user1 = login1.body;
    user1Cookie = login1.headers["set-cookie"];

    // Register user 2
    const res2 = await request(app).post("/api/v1/user/register").send({
      fullName: "User Two",
      userName: "user_two",
      password: "Password123!",
      confirmPassword: "Password123!",
      gender: "female",
    });

    const login2 = await request(app).post("/api/v1/user/login").send({
      userName: "user_two",
      password: "Password123!",
    });
    user2 = login2.body;
    user2Cookie = login2.headers["set-cookie"];
  });

  test("POST /api/v1/message/send/:id - should send a message and create direct conversation", async () => {
    const res = await request(app)
      .post(`/api/v1/message/send/${user2._id}`)
      .set("Cookie", user1Cookie)
      .send({ message: "Hello User Two!" });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.newMessage.message).toBe("Hello User Two!");
    expect(res.body.newMessage.senderId._id.toString()).toBe(user1._id.toString());

    // Conversation should exist with directKey
    const conv = await Conversation.findById(res.body.newMessage.conversationId);
    expect(conv).not.toBeNull();
    expect(conv.type).toBe("DIRECT");
    expect(conv.directKey).toBe(Conversation.getDirectKey(user1._id, user2._id));
  });

  test("Concurrency Race Condition Prevention - simultaneous sends create only 1 conversation", async () => {
    // Send two messages simultaneously from user1 to user2
    const [resA, resB] = await Promise.all([
      request(app)
        .post(`/api/v1/message/send/${user2._id}`)
        .set("Cookie", user1Cookie)
        .send({ message: "Message A simultaneous" }),
      request(app)
        .post(`/api/v1/message/send/${user2._id}`)
        .set("Cookie", user1Cookie)
        .send({ message: "Message B simultaneous" }),
    ]);

    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);

    // Exactly one conversation document should exist between user1 and user2
    const conversations = await Conversation.find({
      directKey: Conversation.getDirectKey(user1._id, user2._id),
    });
    expect(conversations.length).toBe(1);
    expect(resA.body.newMessage.conversationId.toString()).toBe(conversations[0]._id.toString());
    expect(resB.body.newMessage.conversationId.toString()).toBe(conversations[0]._id.toString());
  });

  test("Idempotency Key - duplicate send with same idempotencyKey returns existing message", async () => {
    const idempotencyKey = "unique-client-key-12345";

    const res1 = await request(app)
      .post(`/api/v1/message/send/${user2._id}`)
      .set("Cookie", user1Cookie)
      .send({ message: "Idempotent message", idempotencyKey });

    expect(res1.status).toBe(200);
    const firstMsgId = res1.body.newMessage._id;

    // Retry with same key
    const res2 = await request(app)
      .post(`/api/v1/message/send/${user2._id}`)
      .set("Cookie", user1Cookie)
      .send({ message: "Idempotent message", idempotencyKey });

    expect(res2.status).toBe(200);
    expect(res2.body.newMessage._id).toBe(firstMsgId);
    expect(res2.body.isDuplicate).toBe(true);

    // Only one message saved in DB
    const count = await Message.countDocuments({ idempotencyKey });
    expect(count).toBe(1);
  });

  test("GET /api/v1/message/:id - should fetch messages and mark unread as READ", async () => {
    // user1 sends message to user2
    const sendRes = await request(app)
      .post(`/api/v1/message/send/${user2._id}`)
      .set("Cookie", user1Cookie)
      .send({ message: "Checking read receipt" });

    const messageId = sendRes.body.newMessage._id;

    // user2 opens conversation by calling getMessage
    const getRes = await request(app)
      .get(`/api/v1/message/${user1._id}`)
      .set("Cookie", user2Cookie);

    expect(getRes.status).toBe(200);
    expect(Array.isArray(getRes.body)).toBe(true);
    expect(getRes.body.length).toBe(1);

    // Verify status in DB was updated to READ
    const updatedMsg = await Message.findById(messageId);
    expect(updatedMsg.status).toBe("READ");
    expect(updatedMsg.readMetadata.some((r) => r.userId.toString() === user2._id.toString())).toBe(true);
  });

  test("Message Reactions - adding, updating, and removing reactions", async () => {
    const sendRes = await request(app)
      .post(`/api/v1/message/send/${user2._id}`)
      .set("Cookie", user1Cookie)
      .send({ message: "React to this!" });

    const messageId = sendRes.body.newMessage._id;

    // user2 adds ❤️ reaction
    const reactRes1 = await request(app)
      .post(`/api/v1/message/${messageId}/react`)
      .set("Cookie", user2Cookie)
      .send({ emoji: "❤️" });

    expect(reactRes1.status).toBe(200);
    expect(reactRes1.body.reactions.length).toBe(1);
    expect(reactRes1.body.reactions[0].emoji).toBe("❤️");

    // user2 changes reaction to 👍
    const reactRes2 = await request(app)
      .post(`/api/v1/message/${messageId}/react`)
      .set("Cookie", user2Cookie)
      .send({ emoji: "👍" });

    expect(reactRes2.status).toBe(200);
    expect(reactRes2.body.reactions.length).toBe(1);
    expect(reactRes2.body.reactions[0].emoji).toBe("👍");

    // user2 removes reaction
    const removeRes = await request(app)
      .delete(`/api/v1/message/${messageId}/react`)
      .set("Cookie", user2Cookie);

    expect(removeRes.status).toBe(200);
    expect(removeRes.body.reactions.length).toBe(0);
  });

  test("Rejects self-messaging (400) and nonexistent recipient IDs (404)", async () => {
    const selfRes = await request(app)
      .post(`/api/v1/message/send/${user1._id}`)
      .set("Cookie", user1Cookie)
      .send({ message: "Talking to myself" });
    expect(selfRes.status).toBe(400);

    const fakeId = "64b1f2c3a4d5e6f7a8b9c0d1";
    const missingRes = await request(app)
      .post(`/api/v1/message/send/${fakeId}`)
      .set("Cookie", user1Cookie)
      .send({ message: "Hello nobody" });
    expect(missingRes.status).toBe(404);
  });

  test("Rejects removeReaction from non-participant (403)", async () => {
    const sendRes = await request(app)
      .post(`/api/v1/message/send/${user2._id}`)
      .set("Cookie", user1Cookie)
      .send({ message: "Private DM" });

    await request(app).post("/api/v1/user/register").send({
      fullName: "Intruder Three",
      userName: "intruder_three",
      password: "Password123!",
      confirmPassword: "Password123!",
      gender: "other",
    });
    const login3 = await request(app).post("/api/v1/user/login").send({
      userName: "intruder_three",
      password: "Password123!",
    });

    const delRes = await request(app)
      .delete(`/api/v1/message/${sendRes.body.newMessage._id}/react`)
      .set("Cookie", login3.headers["set-cookie"]);
    expect(delRes.status).toBe(403);
  });
});

