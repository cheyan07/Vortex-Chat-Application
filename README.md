# Vortex 💬 — Upgraded Real-Time Messaging Platform

Vortex is a hardened, production-ready, real-time messaging platform built on the MERN stack with Socket.IO, Redux Toolkit, and Tailwind CSS. It features JWT cookie authentication, role-based group conversations, 3-state delivery and read receipts, message reactions, typing indicators, Cloudinary avatar storage with private-by-default visibility, and concurrency-safe conversation creation.

[![Tests](https://img.shields.io/badge/Tests-22%20Passed%20%2F%20100%25-brightgreen?style=for-the-badge)](https://github.com/cheyan07/Vortex)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Socket.IO](https://img.shields.io/badge/Socket.IO-010101?style=for-the-badge&logo=socket.io&logoColor=white)

---

## 🚀 Key Features & Architectural Upgrades

### 1. 🔐 Cryptographic Socket.IO Handshake Authentication
- Replaced insecure query-parameter user ID passing with server-side JWT verification during the Socket.IO handshake (`io.use`).
- Parses HTTP-only cookies directly from handshake headers (or `auth.token` fallback). Connections lacking a valid, verified JWT are rejected immediately.
- Eliminates user impersonation vulnerabilities.

### 2. 🟢 Multi-Tab Presence & Connection Management
- Uses a `Map<userId, Set<socketId>>` to support multiple tabs, windows, and devices per user.
- Users are joined to their authenticated personal room `user:<userId>`.
- Users only go offline when their *last* active socket connection disconnects.

### 3. 🛡️ Concurrency-Safe Direct Conversation Creation
- Solves 1-to-1 conversation creation race conditions by generating a deterministic `directKey` (sorted user IDs).
- Indexed with a unique compound sparse index in MongoDB. Concurrent message requests safely reuse the exact same conversation document without duplicates.

### 4. 🕒 Message Timestamps & Relative Date Separators
- Timestamps are stored in UTC via Mongoose timestamps and converted on the client to local user time.
- Messages are visually partitioned by calendar day ("Today", "Yesterday", and formatted dates like "Mon, Nov 10, 2026").

### 5. ✍️ Real-Time Typing Indicators
- Throttled and debounced typing events (`typing` and `stopTyping`) scoped to conversations and user rooms.
- Inactivity timeouts automatically clear typing states, and disconnects safely clear presence.

### 6. 📬 Three-State Message Delivery & Read Receipts
- **SENT**: Persisted in MongoDB. Displayed with a single checkmark (✓).
- **DELIVERED**: Acknowledged by recipient's active socket or sync connection. Displayed with double checkmarks (✓✓).
- **READ**: Marked when the recipient opens the conversation. Displayed with cyan double checkmarks (✓✓).
- Real-time updates push status changes immediately to senders.

### 7. 😄 Emoji Picker & Message Reactions
- Lightweight, Unicode emoji picker integrated directly beside the message input.
- Floating reaction bar on message bubbles for instant emoji reactions (`❤️, 😂, 👍, 😮, 😢, 🔥`).
- Toggleable reactions with real-time counters synchronized across conversation rooms.

### 8. 👥 Group Conversations with Server-Side RBAC
- Role-based access control with two roles: `GROUP_ADMIN` and `GROUP_MEMBER`.
- Creators automatically become the initial administrator.
- Admin privileges: add members, remove members, update group info, promote/demote members.
- Administrative safeguards: prevents demoting or removing the last administrator without transferring ownership.
- Non-members are strictly forbidden from reading or posting to group conversations.

### 9. ☁️ Cloudinary Profile Pictures with Private-by-Default Visibility
- Secure avatar upload pipeline utilizing Multer memory storage and the official Cloudinary SDK.
- File-type validation (JPEG, PNG, WEBP, GIF) and size limit enforcement (5MB).
- **Private by Default**: When visibility is `PRIVATE`, the backend sanitizes responses so other users only receive default placeholder avatars. The actual Cloudinary URL is never exposed unless the user explicitly switches visibility to `PUBLIC`.

### 10. 🛡️ Production Security Hardening
- **Helmet**: Secures HTTP response headers.
- **Express Rate Limiting**: Dedicated rate limits on authentication endpoints (brute-force defense) and global API endpoints.
- **Zod Validation**: Server-side request schema validation for payloads, queries, and MongoDB ObjectIds.
- **Centralized Error Handling**: Standardized JSON error responses without leaking sensitive traces.

---

## 🗄️ Database Schemas

### User Schema (`Backend/models/userModel.js`)
| Field | Type | Attributes | Description |
|---|---|---|---|
| `fullName` | String | Required, Trim | User's full name |
| `userName` | String | Required, Unique, Lowercase, Trim, Indexed | User login handle |
| `password` | String | Required | Bcrypt-hashed password |
| `profilePhoto` | String | Default `""` | Avatar URL (Cloudinary or default placeholder) |
| `profilePhotoPublicId` | String | Default `""` | Cloudinary asset ID for deletion |
| `profilePhotoVisibility` | String | Enum `['PRIVATE', 'PUBLIC']`, Default `'PRIVATE'` | Privacy visibility control |
| `gender` | String | Enum `['male', 'female', 'other']`, Required | User gender |
| `timestamps` | Boolean | True | `createdAt` and `updatedAt` |

### Conversation Schema (`Backend/models/conversationModel.js`)
| Field | Type | Attributes | Description |
|---|---|---|---|
| `type` | String | Enum `['DIRECT', 'GROUP']`, Default `'DIRECT'`, Indexed | Conversation type |
| `directKey` | String | Unique, Sparse, Indexed | Deterministic sorted key (`id1_id2`) for 1-to-1 chats |
| `participants` | `[ObjectId]` | Ref `'User'`, Indexed | Array of user IDs |
| `participantsMeta` | `[Object]` | Embedded Schema | Role (`GROUP_ADMIN`, `GROUP_MEMBER`), `joinedAt`, `lastReadAt` |
| `groupName` | String | Trim | Group name (for group conversations) |
| `groupDescription` | String | Trim | Group description |
| `groupPhoto` | String | Default `""` | Group avatar URL |
| `groupPhotoPublicId` | String | Default `""` | Cloudinary asset public ID |
| `createdBy` | ObjectId | Ref `'User'` | Creator user ID |
| `lastMessage` | ObjectId | Ref `'Message'` | Pointer to latest message |
| `messages` | `[ObjectId]` | Ref `'Message'` | Message references |
| `timestamps` | Boolean | True | `createdAt` and `updatedAt` |

### Message Schema (`Backend/models/messageModel.js`)
| Field | Type | Attributes | Description |
|---|---|---|---|
| `conversationId` | ObjectId | Ref `'Conversation'`, Required, Indexed | Parent conversation |
| `senderId` | ObjectId | Ref `'User'`, Required, Indexed | Message author |
| `receiverId` | ObjectId | Ref `'User'`, Default `null` | Direct message recipient |
| `message` | String | Required, Trim | Message body |
| `messageType` | String | Enum `['text', 'image', 'system']`, Default `'text'` | Message payload type |
| `status` | String | Enum `['SENT', 'DELIVERED', 'READ']`, Default `'SENT'`, Indexed | Delivery lifecycle state |
| `deliveryMetadata` | `[Object]` | Embedded Schema | `{ userId, deliveredAt }` |
| `readMetadata` | `[Object]` | Embedded Schema | `{ userId, readAt }` |
| `reactions` | `[Object]` | Embedded Schema | `{ userId, emoji, createdAt }` |
| `idempotencyKey` | String | Sparse, Indexed | Client idempotency identifier |
| `timestamps` | Boolean | True | `createdAt` and `updatedAt` |

---

## 📡 REST API Reference

### Authentication & User Endpoints (`/api/v1/user`)
| Method | Endpoint | Protection | Description |
|---|---|---|---|
| `POST` | `/api/v1/user/register` | Public (Rate Limited) | Register new account |
| `POST` | `/api/v1/user/login` | Public (Rate Limited) | Authenticate user & set HTTP-only cookie |
| `POST` | `/api/v1/user/logout` | Public | Clear auth cookie |
| `GET` | `/api/v1/user/profile` | Authenticated | Retrieve authenticated user profile |
| `GET` | `/api/v1/user` | Authenticated | Discover users (supports `search`, `page`, `limit`) |
| `POST` | `/api/v1/user/profile-photo` | Authenticated | Upload custom avatar via Multer to Cloudinary |
| `DELETE` | `/api/v1/user/profile-photo` | Authenticated | Reset avatar to default and destroy Cloudinary asset |
| `PUT` | `/api/v1/user/profile-photo/visibility` | Authenticated | Toggle avatar visibility (`PRIVATE` / `PUBLIC`) |

### Messaging Endpoints (`/api/v1/message`)
| Method | Endpoint | Protection | Description |
|---|---|---|---|
| `POST` | `/api/v1/message/send/:id` | Authenticated | Send message to user or group conversation |
| `GET` | `/api/v1/message/:id` | Authenticated | Fetch messages (cursor pagination, auto-marks READ) |
| `POST` | `/api/v1/message/:id/react` | Authenticated | Add or toggle reaction emoji |
| `DELETE` | `/api/v1/message/:id/react` | Authenticated | Remove user's reaction from message |

### Group Endpoints (`/api/v1/group`)
| Method | Endpoint | Protection | Description |
|---|---|---|---|
| `GET` | `/api/v1/group/conversations` | Authenticated | List all conversations for the user |
| `POST` | `/api/v1/group` | Authenticated | Create group (creator becomes `GROUP_ADMIN`) |
| `GET` | `/api/v1/group/:id` | Authenticated (Member) | Get group details and member list |
| `PUT` | `/api/v1/group/:id` | Authenticated (Admin) | Update group name, description, photo |
| `POST` | `/api/v1/group/:id/members` | Authenticated (Admin) | Add members to group |
| `DELETE` | `/api/v1/group/:id/members/:userId` | Authenticated (Admin) | Remove member from group |
| `PUT` | `/api/v1/group/:id/members/:userId/role` | Authenticated (Admin) | Promote or demote member |
| `POST` | `/api/v1/group/:id/leave` | Authenticated (Member) | Leave group with admin safeguard |

---

## ⚡ Socket.IO Event Architecture

### Client to Server
| Event | Payload | Purpose |
|---|---|---|
| `joinConversation` | `conversationId` | Joins authorized socket to conversation room |
| `leaveConversation` | `conversationId` | Leaves conversation room |
| `typing` | `{ conversationId, receiverId }` | Emits typing state |
| `stopTyping` | `{ conversationId, receiverId }` | Emits stopped typing state |
| `markDelivered` | `{ messageIds }` | Acknowledges receipt of messages |
| `markRead` | `{ conversationId, messageIds }` | Acknowledges message viewing |
| `addReaction` | `{ messageId, emoji }` | Adds or toggles message reaction |
| `removeReaction` | `{ messageId }` | Removes message reaction |

### Server to Client
| Event | Payload | Purpose |
|---|---|---|
| `getOnlineUsers` | `[userId]` | Array of currently connected user IDs |
| `newMessage` | `Message` object | Broadcasts newly sent message |
| `messagesDelivered` | `{ messageIds, deliveredTo, deliveredAt }` | Informs sender that message was delivered |
| `messagesRead` | `{ messageIds, readBy, readAt }` | Informs sender that message was read |
| `userTyping` | `{ userId, conversationId }` | Notifies recipients that user is typing |
| `userStoppedTyping` | `{ userId, conversationId }` | Notifies recipients that typing stopped |
| `reactionUpdated` | `{ messageId, reactions }` | Broadcasts updated reaction counts |
| `groupCreated` | `Conversation` object | Notifies added members of new group |
| `groupUpdated` | `Conversation` object | Broadcasts updated group metadata |
| `groupMemberAdded` | `{ group, addedMembers }` | Broadcasts new group members |
| `groupMemberRemoved` | `{ group, removedUserId }` | Broadcasts member removal |
| `groupRoleUpdated` | `{ group, userId, newRole }` | Broadcasts admin promotion/demotion |
| `removedFromGroup` | `{ groupId }` | Notifies user they were removed |

---

## ⚙️ Installation & Setup

### 1. Clone the repository
```bash
git clone https://github.com/cheyan07/Vortex.git
cd Vortex
```

### 2. Configure Backend Environment
Create `Backend/.env` based on `Backend/.env.example`:
```env
PORT=8080
NODE_ENV=development
CLIENT_URL=http://localhost:3000
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.example.mongodb.net/vortex
JWT_SECRET_KEY=your_super_secret_jwt_key_here_min_32_characters

# Optional Cloudinary (for avatar uploads)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

### 3. Install & Run Backend
```bash
cd Backend
npm install
npm run migrate   # Run database migrations for legacy records
npm run dev       # Starts server on http://localhost:8080
```

### 4. Configure Frontend Environment
Create `frontend/.env` based on `frontend/.env.example`:
```env
REACT_APP_API_URL=http://localhost:8080
```

### 5. Install & Run Frontend
```bash
cd frontend
npm install
npm start         # Launches React dev server on http://localhost:3000
```

---

## 🧪 Automated Testing

Automated tests are powered by **Jest**, **Supertest**, and **mongodb-memory-server** (no external MongoDB instance required for tests).

To run the full test suite:
```bash
cd Backend
npm test
```

### Test Suite Results (100% Pass Rate)
```text
PASS tests/auth.test.js
  Authentication & Authorization REST API
    √ POST /api/v1/user/register - should register a new user successfully
    √ POST /api/v1/user/register - should reject duplicate username
    √ POST /api/v1/user/register - should reject mismatched passwords
    √ POST /api/v1/user/login - should authenticate valid user and set cookie
    √ POST /api/v1/user/login - should reject invalid password
    √ GET /api/v1/user/profile - should reject request without token
    √ GET /api/v1/user/profile - should return user profile with valid cookie

PASS tests/messaging.test.js
  Messaging REST API & Race Condition Hardening
    √ POST /api/v1/message/send/:id - should send a message and create direct conversation
    √ Concurrency Race Condition Prevention - simultaneous sends create only 1 conversation
    √ Idempotency Key - duplicate send with same idempotencyKey returns existing message
    √ GET /api/v1/message/:id - should fetch messages and mark unread as READ
    √ Message Reactions - adding, updating, and removing reactions

PASS tests/group.test.js
  Group Conversations & Role-Based Access Control (RBAC)
    √ POST /api/v1/group - creates group with creator as GROUP_ADMIN
    √ RBAC - Non-admin cannot add members or update group metadata
    √ RBAC - Admin promotes member to admin, and safeguards last admin
    √ Outsider Protection - Non-members cannot read or send group messages

PASS tests/privacy.test.js
  Profile Photo Privacy & Visibility Enforcement
    √ User sees their own private photo on /profile
    √ Other users see default placeholder when visibility is PRIVATE
    √ Other users see custom photo when visibility is updated to PUBLIC

PASS tests/socket.test.js
  Socket.IO Handshake Authentication & Real-Time Presence
    √ Reject unauthenticated socket connection (missing JWT)
    √ Authenticate socket connection with valid JWT in auth token
    √ Multiple tabs/devices support - user stays online until all sockets disconnect

Test Suites: 5 passed, 5 total
Tests:       22 passed, 22 total
```

---

## 👨‍💻 Author
**Chetan Patil** — [@cheyan07](https://github.com/cheyan07)
#   V o r t e x - C h a t - A p p l i c a t i o n  
 #   V o r t e x - C h a t - A p p l i c a t i o n  
 