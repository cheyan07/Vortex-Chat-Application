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

describe("Authentication & Authorization REST API", () => {
  const testUser = {
    fullName: "Alice Smith",
    userName: "alice_smith",
    password: "Password123!",
    confirmPassword: "Password123!",
    gender: "female",
  };

  test("POST /api/v1/user/register - should register a new user successfully", async () => {
    const res = await request(app)
      .post("/api/v1/user/register")
      .send(testUser);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const savedUser = await User.findOne({ userName: "alice_smith" });
    expect(savedUser).not.toBeNull();
    expect(savedUser.profilePhotoVisibility).toBe("PRIVATE");
  });

  test("POST /api/v1/user/register - should reject duplicate username", async () => {
    await request(app).post("/api/v1/user/register").send(testUser);

    const duplicateRes = await request(app)
      .post("/api/v1/user/register")
      .send(testUser);

    expect(duplicateRes.status).toBe(400);
    expect(duplicateRes.body.message).toContain("Username already exists");
  });

  test("POST /api/v1/user/register - should reject mismatched passwords", async () => {
    const res = await request(app)
      .post("/api/v1/user/register")
      .send({ ...testUser, confirmPassword: "differentPassword" });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain("match");
  });

  test("POST /api/v1/user/login - should authenticate valid user and set cookie", async () => {
    await request(app).post("/api/v1/user/register").send(testUser);

    const loginRes = await request(app)
      .post("/api/v1/user/login")
      .send({
        userName: testUser.userName,
        password: testUser.password,
      });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.userName).toBe("alice_smith");
    expect(loginRes.headers["set-cookie"]).toBeDefined();
  });

  test("POST /api/v1/user/login - should reject invalid password", async () => {
    await request(app).post("/api/v1/user/register").send(testUser);

    const loginRes = await request(app)
      .post("/api/v1/user/login")
      .send({
        userName: testUser.userName,
        password: "WrongPassword999",
      });

    expect(loginRes.status).toBe(400);
    expect(loginRes.body.message).toContain("Incorrect username or password");
  });

  test("GET /api/v1/user/profile - should reject request without token", async () => {
    const res = await request(app).get("/api/v1/user/profile");
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test("GET /api/v1/user/profile - should return user profile with valid cookie", async () => {
    await request(app).post("/api/v1/user/register").send(testUser);

    const loginRes = await request(app)
      .post("/api/v1/user/login")
      .send({
        userName: testUser.userName,
        password: testUser.password,
      });

    const cookie = loginRes.headers["set-cookie"];

    const profileRes = await request(app)
      .get("/api/v1/user/profile")
      .set("Cookie", cookie);

    expect(profileRes.status).toBe(200);
    expect(profileRes.body.userName).toBe("alice_smith");
    expect(profileRes.body.password).toBeUndefined(); // Password must not be exposed!
    expect(profileRes.body.profilePhotoPublicId).toBeUndefined();
    expect(profileRes.body.wallpaperPublicId).toBeUndefined();
  });

  test("POST /api/v1/user/register - returns readable Zod v4 validation message", async () => {
    const res = await request(app).post("/api/v1/user/register").send({});
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Full name is required");
  });

  test("GET /api/v1/user - handles regex special characters in search safely without leaking private fields", async () => {
    await request(app).post("/api/v1/user/register").send(testUser);
    await request(app).post("/api/v1/user/register").send({
      fullName: "Bob Builder",
      userName: "bob_builder",
      password: "Password123!",
      confirmPassword: "Password123!",
      gender: "male",
    });

    const loginRes = await request(app).post("/api/v1/user/login").send({
      userName: testUser.userName,
      password: testUser.password,
    });

    // Special regex characters must not throw SyntaxError 500
    const badRegexSearch = await request(app)
      .get("/api/v1/user?search=[(")
      .set("Cookie", loginRes.headers["set-cookie"]);
    expect(badRegexSearch.status).toBe(200);
    expect(Array.isArray(badRegexSearch.body)).toBe(true);

    const normalList = await request(app)
      .get("/api/v1/user?search=Bob")
      .set("Cookie", loginRes.headers["set-cookie"]);
    expect(normalList.status).toBe(200);
    expect(normalList.body.length).toBe(1);
    expect(normalList.body[0].theme).toBeUndefined();
    expect(normalList.body[0].wallpaperPublicId).toBeUndefined();
  });

  test("PUT /api/v1/user/theme - validates theme values via Zod schema", async () => {
    await request(app).post("/api/v1/user/register").send(testUser);
    const loginRes = await request(app).post("/api/v1/user/login").send({
      userName: testUser.userName,
      password: testUser.password,
    });

    const invalidRes = await request(app)
      .put("/api/v1/user/theme")
      .set("Cookie", loginRes.headers["set-cookie"])
      .send({ theme: "invalid_theme" });
    expect(invalidRes.status).toBe(400);

    const validRes = await request(app)
      .put("/api/v1/user/theme")
      .set("Cookie", loginRes.headers["set-cookie"])
      .send({ theme: "cyberpunk" });
    expect(validRes.status).toBe(200);
    expect(validRes.body.theme).toBe("cyberpunk");
  });
});
