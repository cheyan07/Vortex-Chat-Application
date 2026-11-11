import { jest } from "@jest/globals";
import { PassThrough } from "stream";
import request from "supertest";
import app from "../index.js";
import { connectTestDB, clearTestDB, closeTestDB } from "./setup.js";
import User from "../models/userModel.js";
import { env } from "../config/env.js";
import cloudinary, { uploadToCloudinary } from "../config/cloudinary.js";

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

describe("Wallpaper Upload, Persistence & Validation Service", () => {
  const TINY_PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==",
    "base64"
  );

  let userCookie;
  let originalCloudName;

  beforeEach(async () => {
    originalCloudName = env.CLOUDINARY_CLOUD_NAME;
    // Keep Jest suite hermetic/offline-safe via built-in cloudinary.js fallback
    env.CLOUDINARY_CLOUD_NAME = "";

    await request(app).post("/api/v1/user/register").send({
      fullName: "Wallpaper Tester",
      userName: "wallpaper_tester",
      password: "Password123!",
      confirmPassword: "Password123!",
      gender: "male",
    });
    const loginRes = await request(app).post("/api/v1/user/login").send({
      userName: "wallpaper_tester",
      password: "Password123!",
    });
    userCookie = loginRes.headers["set-cookie"];
  });

  afterEach(() => {
    env.CLOUDINARY_CLOUD_NAME = originalCloudName;
    jest.restoreAllMocks();
  });

  test("Uploads wallpaper via multipart FormData, persists on /profile, and resets via DELETE", async () => {
    const uploadRes = await request(app)
      .post("/api/v1/user/wallpaper")
      .set("Cookie", userCookie)
      .attach("image", TINY_PNG, { filename: "wallpaper.png", contentType: "image/png" });

    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.success).toBe(true);
    expect(uploadRes.body.wallpaper).toBeTruthy();

    const profileRes = await request(app)
      .get("/api/v1/user/profile")
      .set("Cookie", userCookie);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.wallpaper).toBe(uploadRes.body.wallpaper);

    const resetRes = await request(app)
      .delete("/api/v1/user/wallpaper")
      .set("Cookie", userCookie);
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.success).toBe(true);
    expect(resetRes.body.wallpaper).toBe("");

    const afterResetProfile = await request(app)
      .get("/api/v1/user/profile")
      .set("Cookie", userCookie);
    expect(afterResetProfile.body.wallpaper).toBe("");
  });

  test("Rejects wallpaper request with missing file cleanly with 400", async () => {
    const res = await request(app)
      .post("/api/v1/user/wallpaper")
      .set("Cookie", userCookie);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/select an image file/i);
  });

  test("Rejects disallowed MIME types cleanly with 400", async () => {
    const res = await request(app)
      .post("/api/v1/user/wallpaper")
      .set("Cookie", userCookie)
      .attach("image", Buffer.from("not an image"), {
        filename: "payload.txt",
        contentType: "text/plain",
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Invalid file type/i);
  });

  test("Returns 400 instead of 500 when multipart Content-Type omits boundary", async () => {
    const res = await request(app)
      .post("/api/v1/user/wallpaper")
      .set("Cookie", userCookie)
      .set("Content-Type", "multipart/form-data")
      .send("--fake\r\nContent-Disposition: form-data; name=\"image\"\r\n\r\nhi\r\n--fake--");

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/multipart/i);
  });

  test("uploadToCloudinary rejects cleanly on stream error events", async () => {
    const origKey = env.CLOUDINARY_API_KEY;
    const origSecret = env.CLOUDINARY_API_SECRET;
    env.CLOUDINARY_CLOUD_NAME = "demo";
    env.CLOUDINARY_API_KEY = "key";
    env.CLOUDINARY_API_SECRET = "secret";

    jest.spyOn(cloudinary.uploader, "upload_stream").mockImplementation(() => {
      const stream = new PassThrough();
      queueMicrotask(() => stream.emit("error", new Error("Simulated stream failure")));
      return stream;
    });

    try {
      await expect(uploadToCloudinary(TINY_PNG, "vortex/wallpapers")).rejects.toThrow(
        "Simulated stream failure"
      );
    } finally {
      env.CLOUDINARY_API_KEY = origKey;
      env.CLOUDINARY_API_SECRET = origSecret;
    }
  });
});
