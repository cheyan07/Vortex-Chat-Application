import request from "supertest";
import app from "../index.js";
import { connectTestDB, clearTestDB, closeTestDB } from "./setup.js";
import User from "../models/userModel.js";

beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

describe("Profile Photo Privacy & Visibility Enforcement", () => {
  let user1, user2, user1Cookie, user2Cookie;

  beforeEach(async () => {
    // User 1
    await request(app).post("/api/v1/user/register").send({
      fullName: "Private User",
      userName: "private_user",
      password: "Password123!",
      confirmPassword: "Password123!",
      gender: "male",
    });
    const login1 = await request(app).post("/api/v1/user/login").send({
      userName: "private_user",
      password: "Password123!",
    });
    user1 = login1.body;
    user1Cookie = login1.headers["set-cookie"];

    // Set custom private photo on user1 directly
    await User.findByIdAndUpdate(user1._id, {
      profilePhoto: "https://res.cloudinary.com/vortex/image/upload/v1234567/secret_avatar.jpg",
      profilePhotoPublicId: "vortex/secret_avatar",
      profilePhotoVisibility: "PRIVATE",
    });

    // User 2
    await request(app).post("/api/v1/user/register").send({
      fullName: "Viewer User",
      userName: "viewer_user",
      password: "Password123!",
      confirmPassword: "Password123!",
      gender: "female",
    });
    const login2 = await request(app).post("/api/v1/user/login").send({
      userName: "viewer_user",
      password: "Password123!",
    });
    user2 = login2.body;
    user2Cookie = login2.headers["set-cookie"];
  });

  test("User sees their own private photo on /profile", async () => {
    const res = await request(app)
      .get("/api/v1/user/profile")
      .set("Cookie", user1Cookie);

    expect(res.status).toBe(200);
    expect(res.body.profilePhoto).toBe(
      "https://res.cloudinary.com/vortex/image/upload/v1234567/secret_avatar.jpg"
    );
  });

  test("Other users see default placeholder when visibility is PRIVATE", async () => {
    const res = await request(app)
      .get("/api/v1/user")
      .set("Cookie", user2Cookie);

    expect(res.status).toBe(200);
    const targetUser = res.body.find((u) => u._id.toString() === user1._id.toString());
    expect(targetUser).toBeDefined();

    // The secret Cloudinary URL must NOT be exposed to other users!
    expect(targetUser.profilePhoto).not.toContain("secret_avatar");
    expect(targetUser.profilePhoto).toBe("https://tinyurl.com/3xcr7zdf"); // Male default
  });

  test("Other users see custom photo when visibility is updated to PUBLIC", async () => {
    // User 1 updates visibility to PUBLIC
    const updateRes = await request(app)
      .put("/api/v1/user/profile-photo/visibility")
      .set("Cookie", user1Cookie)
      .send({ visibility: "PUBLIC" });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.user.profilePhotoVisibility).toBe("PUBLIC");

    // Viewer queries users again
    const res = await request(app)
      .get("/api/v1/user")
      .set("Cookie", user2Cookie);

    expect(res.status).toBe(200);
    const targetUser = res.body.find((u) => u._id.toString() === user1._id.toString());
    expect(targetUser.profilePhoto).toBe(
      "https://res.cloudinary.com/vortex/image/upload/v1234567/secret_avatar.jpg"
    );
  });
});
