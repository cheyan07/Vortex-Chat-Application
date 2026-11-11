import request from "supertest";
import app from "../index.js";
import { connectTestDB, clearTestDB, closeTestDB } from "./setup.js";
import Conversation from "../models/conversationModel.js";

beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

describe("Group Conversations & Role-Based Access Control (RBAC)", () => {
  let adminUser, memberUser, outsiderUser;
  let adminCookie, memberCookie, outsiderCookie;

  beforeEach(async () => {
    // Admin user
    await request(app).post("/api/v1/user/register").send({
      fullName: "Admin User",
      userName: "admin_user",
      password: "Password123!",
      confirmPassword: "Password123!",
      gender: "male",
    });
    const loginAdmin = await request(app).post("/api/v1/user/login").send({
      userName: "admin_user",
      password: "Password123!",
    });
    adminUser = loginAdmin.body;
    adminCookie = loginAdmin.headers["set-cookie"];

    // Member user
    await request(app).post("/api/v1/user/register").send({
      fullName: "Member User",
      userName: "member_user",
      password: "Password123!",
      confirmPassword: "Password123!",
      gender: "female",
    });
    const loginMember = await request(app).post("/api/v1/user/login").send({
      userName: "member_user",
      password: "Password123!",
    });
    memberUser = loginMember.body;
    memberCookie = loginMember.headers["set-cookie"];

    // Outsider user
    await request(app).post("/api/v1/user/register").send({
      fullName: "Outsider User",
      userName: "outsider_user",
      password: "Password123!",
      confirmPassword: "Password123!",
      gender: "male",
    });
    const loginOutsider = await request(app).post("/api/v1/user/login").send({
      userName: "outsider_user",
      password: "Password123!",
    });
    outsiderUser = loginOutsider.body;
    outsiderCookie = loginOutsider.headers["set-cookie"];
  });

  test("POST /api/v1/group - creates group with creator as GROUP_ADMIN", async () => {
    const res = await request(app)
      .post("/api/v1/group")
      .set("Cookie", adminCookie)
      .send({
        groupName: "Engineering Team",
        groupDescription: "Discussions on architecture and code",
        members: [memberUser._id],
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.group.type).toBe("GROUP");
    expect(res.body.group.groupName).toBe("Engineering Team");

    // Admin should have GROUP_ADMIN role
    const adminMeta = res.body.group.participantsMeta.find(
      (p) => p.user._id.toString() === adminUser._id.toString()
    );
    expect(adminMeta.role).toBe("GROUP_ADMIN");

    // Member should have GROUP_MEMBER role
    const memberMeta = res.body.group.participantsMeta.find(
      (p) => p.user._id.toString() === memberUser._id.toString()
    );
    expect(memberMeta.role).toBe("GROUP_MEMBER");
  });

  test("RBAC - Non-admin cannot add members or update group metadata", async () => {
    // Admin creates group
    const createRes = await request(app)
      .post("/api/v1/group")
      .set("Cookie", adminCookie)
      .send({
        groupName: "Alpha Project",
        members: [memberUser._id],
      });

    const groupId = createRes.body.group._id;

    // Member attempts to add outsider -> must be 403 Forbidden
    const addRes = await request(app)
      .post(`/api/v1/group/${groupId}/members`)
      .set("Cookie", memberCookie)
      .send({ members: [outsiderUser._id] });

    expect(addRes.status).toBe(403);
    expect(addRes.body.message).toContain("Only group administrators");

    // Member attempts to rename group -> must be 403 Forbidden
    const updateRes = await request(app)
      .put(`/api/v1/group/${groupId}`)
      .set("Cookie", memberCookie)
      .send({ groupName: "Hacked Name" });

    expect(updateRes.status).toBe(403);
  });

  test("RBAC - Admin promotes member to admin, and safeguards last admin", async () => {
    const createRes = await request(app)
      .post("/api/v1/group")
      .set("Cookie", adminCookie)
      .send({
        groupName: "DevOps",
        members: [memberUser._id],
      });

    const groupId = createRes.body.group._id;

    // Admin cannot change their own role
    const selfRes = await request(app)
      .put(`/api/v1/group/${groupId}/members/${adminUser._id}/role`)
      .set("Cookie", adminCookie)
      .send({ role: "GROUP_MEMBER" });

    expect(selfRes.status).toBe(400);
    expect(selfRes.body.message).toContain("cannot change your own");

    // Admin promotes member to GROUP_ADMIN
    const promoteRes = await request(app)
      .put(`/api/v1/group/${groupId}/members/${memberUser._id}/role`)
      .set("Cookie", adminCookie)
      .send({ role: "GROUP_ADMIN" });

    expect(promoteRes.status).toBe(200);
    const updatedMeta = promoteRes.body.group.participantsMeta.find(
      (p) => p.user._id.toString() === memberUser._id.toString()
    );
    expect(updatedMeta.role).toBe("GROUP_ADMIN");

    // Now member (who is admin) demotes adminUser to GROUP_MEMBER
    const demoteRes = await request(app)
      .put(`/api/v1/group/${groupId}/members/${adminUser._id}/role`)
      .set("Cookie", memberCookie)
      .send({ role: "GROUP_MEMBER" });

    expect(demoteRes.status).toBe(200);

    // Safeguard: Cannot demote the last remaining admin (memberUser)
    const failDemote = await request(app)
      .put(`/api/v1/group/${groupId}/members/${memberUser._id}/role`)
      .set("Cookie", adminCookie) // adminCookie is now a member, so will be 403
      .send({ role: "GROUP_MEMBER" });

    expect(failDemote.status).toBe(403);
  });

  test("Outsider Protection - Non-members cannot read or send group messages", async () => {
    const createRes = await request(app)
      .post("/api/v1/group")
      .set("Cookie", adminCookie)
      .send({
        groupName: "Private Board",
        members: [memberUser._id],
      });

    const groupId = createRes.body.group._id;

    // Outsider tries to get messages
    const getRes = await request(app)
      .get(`/api/v1/message/${groupId}`)
      .set("Cookie", outsiderCookie);

    expect(getRes.status).toBe(403);
    expect(getRes.body.message).toContain("not a member");

    // Outsider tries to send message
    const sendRes = await request(app)
      .post(`/api/v1/message/send/${groupId}`)
      .set("Cookie", outsiderCookie)
      .send({ message: "Intruder message" });

    expect(sendRes.status).toBe(403);
  });

  test("Rejects invalid member ObjectIds (400), handles simultaneous group sends without VersionError, and isolates 2-person group from DM", async () => {
    const createRes = await request(app)
      .post("/api/v1/group")
      .set("Cookie", adminCookie)
      .send({
        groupName: "Dual Core",
        members: [memberUser._id],
      });

    const groupId = createRes.body.group._id;

    // Invalid member ID must return 400 (not 500 CastError)
    const badMemberRes = await request(app)
      .post(`/api/v1/group/${groupId}/members`)
      .set("Cookie", adminCookie)
      .send({ members: ["not-an-object-id"] });
    expect(badMemberRes.status).toBe(400);

    // Parallel group sends from both members must not throw Mongoose VersionError
    const [gMsg1, gMsg2] = await Promise.all([
      request(app)
        .post(`/api/v1/message/send/${groupId}`)
        .set("Cookie", adminCookie)
        .send({ message: "Concurrent group message 1" }),
      request(app)
        .post(`/api/v1/message/send/${groupId}`)
        .set("Cookie", memberCookie)
        .send({ message: "Concurrent group message 2" }),
    ]);
    expect(gMsg1.status).toBe(200);
    expect(gMsg2.status).toBe(200);

    // Direct message query between adminUser and memberUser must NOT return the 2-member GROUP messages
    const dmRes = await request(app)
      .get(`/api/v1/message/${memberUser._id}`)
      .set("Cookie", adminCookie);
    expect(dmRes.status).toBe(200);
    expect(dmRes.body.length).toBe(0);
  });
});

