<<<<<<< HEAD

<div align="center">

# Vortex

### Real-Time Messaging Platform

A full-stack messaging application built with the MERN stack, featuring real-time communication, secure authentication, group conversations, reliable message delivery, and customizable privacy controls.

[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-010101?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
=======
<div align="center">

# Vortex

### Real-Time Messaging Platform

A full-stack messaging application built with the MERN stack, featuring real-time communication, HTTP-only cookie authentication, session-bound CSRF protection, reliable message delivery and read tracking, role-based group administration, and customizable privacy controls.

[![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite_7-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express_5-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO_4-010101?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
>>>>>>> b187e89 (Improve message reliability, concurrency, session security and rate limiting)
[![Redux](https://img.shields.io/badge/Redux_Toolkit-764ABC?style=for-the-badge&logo=redux&logoColor=white)](https://redux-toolkit.js.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![DaisyUI](https://img.shields.io/badge/DaisyUI-1AD1A5?style=for-the-badge&logo=daisyui&logoColor=white)](https://daisyui.com/)
[![Cloudinary](https://img.shields.io/badge/Cloudinary-3448C5?style=for-the-badge&logo=cloudinary&logoColor=white)](https://cloudinary.com/)

</div>

---

<<<<<<< HEAD
## Overview

Vortex is a real-time messaging application designed around secure communication, reliable message delivery, and maintainable backend architecture.

The platform supports direct and group conversations, multi-device presence, typing indicators, message reactions, delivery receipts, unread message tracking, and customizable profile privacy settings.

Beyond basic messaging, Vortex addresses engineering challenges such as concurrent conversation creation, duplicate message prevention, cursor-based pagination, authenticated WebSocket connections, and state synchronization following network interruptions.

---

## Table of Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Engineering Highlights](#engineering-highlights)
- [Security](#security)
- [Database Design](#database-design)
- [REST API Reference](#rest-api-reference)
- [Socket.IO Events](#socketio-events)
- [Getting Started](#getting-started)
- [Deployment](#deployment)
- [Current Limitations](#current-limitations)
- [Future Improvements](#future-improvements)
- [Author](#author)
=======
## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Engineering Highlights](#engineering-highlights)
- [Security & Rate Limiting](#security--rate-limiting)
- [Database Design](#database-design)
- [REST API Reference](#rest-api-reference)
- [Socket.IO Events](#socketio-events)
- [Getting Started](#getting-started)
- [Deployment](#deployment)
- [Current Limitations](#current-limitations)
- [Author](#author)

---

## Overview

Vortex is a single-instance modular-monolith MERN + Socket.IO real-time chat application built around correctness under concurrency, reliable message synchronization, and strict transport/session security.

It supports one-to-one direct chats and administered group conversations, multi-tab online presence, throttled typing indicators, single-reaction-per-user message reactions, explicit client-acknowledged 3-state delivery/read receipts, incremental reconnect catch-up, infinite-scroll message history pagination, and server-enforced profile privacy.
>>>>>>> b187e89 (Improve message reliability, concurrency, session security and rate limiting)

---

## Features

<<<<<<< HEAD
### Real-Time Messaging

- Instant one-to-one messaging using Socket.IO.
- Group conversations with real-time message synchronization.
- Message timestamps and relative date separators.
- Real-time typing indicators.
- Online and offline presence.
- Multi-tab and multi-device support.
- Emoji picker and message reactions.
- Unread message counters.
- Conversation sorting based on recent activity.
- Cursor-based message history pagination at the backend API level.

### Message Reliability

- Three-state message delivery lifecycle.
- Real-time delivery and read receipts.
- Per-member read tracking in group conversations.
- Idempotency keys to prevent duplicate message creation.
- Failed-message retry with draft preservation.
- Independent message drafts for each conversation.
- Message deduplication between REST responses and socket events.
- Reconnect-triggered message and conversation synchronization.

### Group Conversations

- Create and manage group conversations.
- Server-side role-based access control.
- Add and remove group members.
- Promote and demote administrators.
- Update group names, descriptions, and profile pictures.
- Last-administrator protection.
- Automatic socket room eviction for removed members.
- Conversation membership verification.

### User Profiles

- Secure account registration and login.
- Session restoration using HTTP-only cookies.
- Server-side user search.
- Cloudinary-powered profile picture uploads.
- Gender-specific default avatars.
- Profile and profile picture visibility controls.
- Avatar reset and Cloudinary asset management.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| Frontend | React, JavaScript |
| Build Tool | Vite |
| Styling | Tailwind CSS, DaisyUI |
| State Management | Redux Toolkit, Redux Persist |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Real-Time Communication | Socket.IO |
| Authentication | JWT, HTTP-only Cookies, bcrypt |
| Request Validation | Zod |
| HTTP Client | Axios |
| File Uploads | Multer |
| Cloud Storage | Cloudinary |
| Security | Helmet, CORS, CSRF Protection, Express Rate Limit |
| Deployment | Vercel, Render, MongoDB Atlas |

---

## System Architecture

```mermaid
flowchart TD
    A["React + Vite Client"] --> B["Redux Toolkit"]

    A -->|"HTTP / REST API"| C["Express Server"]
    A <-->|"Real-Time Events"| D["Socket.IO Server"]

    C --> E["Authentication & Security Middleware"]
    E --> F["Routes & Controllers"]

    D --> G["Socket Authentication & Authorization"]
    G --> H["Socket Event Handlers"]

    F --> I["Mongoose Models"]
    H --> I

    I --> J[("MongoDB")]
    F --> K["Cloudinary"]
```

Vortex follows a modular client-server architecture that separates application logic, real-time communication, authentication, database operations, and frontend state management.

- **REST APIs** handle authentication, message persistence, user discovery, profile management, and group operations.
- **Socket.IO** handles real-time messaging, presence, typing indicators, reactions, and delivery receipts.
- **MongoDB** acts as the persistent source of truth for application data.
- **Redux Toolkit** manages client-side authentication, conversation, message, and presence state.
- **Cloudinary** handles profile picture storage and asset management.

---

## Engineering Highlights

### 1. Concurrency-Safe Conversation Creation

Concurrent requests between two users can otherwise result in duplicate direct conversations.

Vortex generates a deterministic `directKey` by sorting the participant IDs.

```javascript
const directKey = [senderId, receiverId].sort().join("_");
```

A unique sparse MongoDB index prevents multiple direct conversations from being created for the same pair of users.

This provides database-level protection against duplicate conversation creation during concurrent requests.

### 2. Message Idempotency

Network failures can cause clients to retry requests even when the original message has already been persisted.

Vortex associates message submissions with idempotency keys and enforces uniqueness through a partial compound index.

```javascript
{
    senderId: 1,
    idempotencyKey: 1
}
```

The client preserves the original idempotency key when retrying the same message.

The backend also validates that an existing idempotency key belongs to the intended conversation.

This prevents duplicate message creation during retries and reduces inconsistencies caused by unstable network connections.

### 3. Cursor-Based Pagination

Messages are stored independently in a dedicated collection instead of maintaining an unbounded array of message references inside conversation documents.

The backend supports cursor-based pagination through:

```http
GET /api/v1/message/:id?cursor=<messageId>&limit=50
```

Message retrieval uses deterministic ordering based on `createdAt` and `_id`.

```javascript
{
    conversationId: 1,
    createdAt: -1,
    _id: -1
}
```

Benefits include:

- Efficient retrieval of large message histories.
- Stable ordering when messages have identical timestamps.
- Reduced conversation document growth.
- Avoidance of expensive offset-based pagination for message history.
- Prevention of conversation documents growing toward MongoDB's document size limit.

The frontend currently retrieves the initial page of 50 messages. Infinite scrolling and loading older messages are planned improvements.

### 4. Multi-Device Presence Management

Online presence is maintained using a mapping between authenticated users and their active socket connections.

```text
Map<userId, Set<socketId>>
```

A user remains online while at least one active socket connection exists.

This supports multiple browser tabs, windows, and devices without incorrectly marking a user offline when a single connection disconnects.

### 5. Message Delivery Lifecycle

```mermaid
stateDiagram-v2
    [*] --> SENT
    SENT --> DELIVERED
    SENT --> READ
    DELIVERED --> READ
```

| Status | Description |
| :--- | :--- |
| `SENT` | Message successfully persisted in MongoDB |
| `DELIVERED` | Message delivery acknowledged by the recipient |
| `READ` | Recipient has viewed the message |

Delivery and read updates are synchronized through Socket.IO.

Group conversations maintain per-member read metadata, allowing unread counts and read acknowledgements to be tracked independently for each participant.

### 6. Reconnection and State Synchronization

Network interruptions can cause clients to miss real-time events.

Vortex uses reconnect-triggered synchronization to refresh:

- Message history.
- Conversation information.
- Online presence.
- Relevant client state.

Existing messages are merged with synchronized messages rather than unnecessarily clearing the conversation.

Message identifiers are used to prevent duplicate entries.

Typing indicators are cleared during connection transitions to prevent stale typing states.

### 7. Reliable Message Submission

The frontend preserves unsent message drafts when a request fails.

Each conversation maintains its own draft, preventing message text from leaking between different chats.

The submission lifecycle supports:

- Duplicate submission prevention.
- Loading states.
- Error notifications.
- Failed-message retries.
- Idempotency-key reuse.
- Draft preservation.

### 8. Role-Based Access Control

Group conversations support two roles:

- `GROUP_ADMIN`
- `GROUP_MEMBER`

| Permission | Group Admin | Group Member |
| :--- | :---: | :---: |
| Send messages | Yes | Yes |
| Read messages | Yes | Yes |
| React to messages | Yes | Yes |
| View group information | Yes | Yes |
| Add members | Yes | No |
| Remove members | Yes | No |
| Update group information | Yes | No |
| Manage member roles | Yes | No |
| Leave group | Yes* | Yes |

\* Subject to last-administrator safeguards.

Authorization is enforced on the backend rather than relying solely on frontend controls.

Removed or departing members are evicted from the corresponding Socket.IO conversation rooms.

### 9. Request Cancellation and Race Condition Prevention

Frontend data-fetching hooks use `AbortController` to cancel obsolete requests when users switch conversations or components unmount.

This prevents stale API responses from overwriting the currently selected conversation.

Server-side user search also uses debouncing and request cancellation to reduce unnecessary requests.

### 10. Account State Isolation

Redux Persist is restricted to the required authentication-related state.

Transient application state, including messages, conversations, presence, and typing indicators, remains in memory.

Authentication failures and logout operations clear account-specific state to prevent information from a previous session appearing after account switching.

---

## Security

Vortex implements multiple layers of application security.

| Security Mechanism | Implementation |
| :--- | :--- |
| Authentication | JWT stored in HTTP-only cookies |
| Password Security | bcrypt password hashing |
| Secret Management | Environment-based JWT secret validation |
| CSRF Protection | Session-bound HMAC double-submit tokens |
| Origin Validation | Origin, Referer, and Sec-Fetch-Site checks |
| CORS | Explicitly allowed frontend origins |
| HTTP Headers | Helmet middleware |
| Rate Limiting | Authentication and API request limits |
| Input Validation | Zod request schemas |
| Socket Authentication | JWT verification during Socket.IO handshake |
| Authorization | Conversation membership and role verification |
| File Upload Security | File signatures, MIME validation, and size restrictions |
| Profile Privacy | Viewer-specific sanitization of user information |
| Error Handling | Sanitized production error responses |
| Session Cleanup | Account-specific Redux and authentication state cleanup |

### Authentication Flow

```mermaid
sequenceDiagram
    participant Client
    participant API as Express API
    participant DB as MongoDB
    participant Socket as Socket.IO

    Client->>API: Login request
    API->>API: Validate request origin
    API->>DB: Retrieve user credentials
    DB-->>API: User record
    API->>API: Verify password
    API->>API: Generate JWT and session-bound CSRF token
    API-->>Client: HTTP-only JWT cookie and CSRF token

    Client->>API: Authenticated request with cookie
    API->>API: Verify JWT
    API->>API: Validate CSRF token for protected mutations
    API-->>Client: Authorized response

    Client->>Socket: Connection handshake with cookie
    Socket->>Socket: Verify JWT and origin
    Socket-->>Client: Authenticated connection
```

Login and registration are exempt from double-submit CSRF token header validation but remain subject to request-origin security checks.

JWTs are not exposed through normal authentication response bodies or stored in browser localStorage.

### CSRF Protection

Protected state-changing requests use a session-bound HMAC double-submit token.

The CSRF implementation includes:

- Cryptographically generated token nonces.
- HMAC-SHA256 signature verification.
- Binding to the authenticated JWT session.
- Token rotation following login.
- Cookie and request-header validation.
- Origin and Referer validation.
- Sec-Fetch-Site validation.
- Client-side token recovery when required.

### Socket.IO Security

Socket connections are authenticated during the handshake using server-verified JWT credentials.

Socket handlers validate conversation membership before processing protected events.

Client-supplied user identifiers are not treated as the authenticated identity.

### File Upload Security

Profile picture uploads are processed through Multer and Cloudinary.

Supported image formats:

- JPEG
- PNG
- WEBP
- GIF

Uploads are restricted to 5MB and validated using file signatures and MIME-type checks.

Unsupported formats, including SVG, are rejected.

### Profile Privacy

User information is sanitized according to the requesting user's permissions and the target user's visibility preferences.

Private profile pictures are replaced with appropriate default avatars in application responses.

Privacy masking is applied across user discovery, message responses, group information, and relevant real-time events.

---

## Database Design

Vortex uses three primary MongoDB collections.

```mermaid
erDiagram
    USER ||--o{ MESSAGE : sends
    USER }o--o{ CONVERSATION : participates
    CONVERSATION ||--o{ MESSAGE : contains

    USER {
        ObjectId _id PK
        string fullName
        string userName
        string password
        string profilePhoto
        string profilePhotoPublicId
        string profilePhotoVisibility
        string profileVisibility
        string gender
    }

    CONVERSATION {
        ObjectId _id PK
        string type
        string directKey
        array participants
        array participantsMeta
        string groupName
        string groupDescription
        string groupPhoto
        ObjectId createdBy FK
        ObjectId lastMessage FK
    }

    MESSAGE {
        ObjectId _id PK
        ObjectId conversationId FK
        ObjectId senderId FK
        ObjectId receiverId FK
        string message
        string messageType
        string status
        array deliveryMetadata
        array readMetadata
        array reactions
        string idempotencyKey
        datetime createdAt
    }
```

### User Collection

Stores account information, hashed passwords, profile pictures, and privacy preferences.

| Field | Type | Description |
| :--- | :--- | :--- |
| `fullName` | String | User's full name |
| `userName` | String | Unique username |
| `password` | String | bcrypt-hashed password |
| `profilePhoto` | String | Profile picture URL |
| `profilePhotoPublicId` | String | Cloudinary asset identifier |
| `profilePhotoVisibility` | String | Avatar visibility preference |
| `profileVisibility` | String | Profile visibility preference |
| `gender` | String | Default avatar selection |
| `createdAt` | Date | Account creation timestamp |
| `updatedAt` | Date | Last modification timestamp |

### Conversation Collection

Stores conversation metadata, participants, group roles, and the latest message reference.

| Field | Type | Description |
| :--- | :--- | :--- |
| `type` | String | `DIRECT` or `GROUP` |
| `directKey` | String | Unique deterministic direct conversation key |
| `participants` | ObjectId[] | Conversation participants |
| `participantsMeta` | Object[] | Membership roles and metadata |
| `groupName` | String | Group name |
| `groupDescription` | String | Group description |
| `groupPhoto` | String | Group profile picture |
| `groupPhotoPublicId` | String | Cloudinary asset identifier |
| `createdBy` | ObjectId | Conversation creator |
| `lastMessage` | ObjectId | Latest message reference |
| `createdAt` | Date | Creation timestamp |
| `updatedAt` | Date | Last modification timestamp |

Messages are not stored as an unbounded reference array within conversation documents.

### Message Collection

Stores individual messages independently of conversation documents.

| Field | Type | Description |
| :--- | :--- | :--- |
| `conversationId` | ObjectId | Parent conversation |
| `senderId` | ObjectId | Message sender |
| `receiverId` | ObjectId | Direct message recipient |
| `message` | String | Message content |
| `messageType` | String | Message payload type |
| `status` | String | Delivery lifecycle state |
| `deliveryMetadata` | Object[] | Delivery acknowledgement metadata |
| `readMetadata` | Object[] | Per-user read metadata |
| `reactions` | Object[] | Message reactions |
| `idempotencyKey` | String | Duplicate prevention identifier |
| `createdAt` | Date | Message creation timestamp |
| `updatedAt` | Date | Last modification timestamp |

### Database Indexing

#### User Indexes

| Index | Purpose |
| :--- | :--- |
| `{ userName: 1 }` | Unique username lookup |
| `{ profileVisibility: 1 }` | Profile visibility queries |

#### Conversation Indexes

| Index | Purpose |
| :--- | :--- |
| `{ directKey: 1 }` | Unique sparse direct conversation constraint |
| `{ participants: 1 }` | Retrieve user conversations |
| `{ type: 1 }` | Filter conversation types |
| `{ updatedAt: -1 }` | Conversation activity sorting |
| `{ participants: 1, type: 1, updatedAt: -1 }` | Conversation filtering and sorting |

#### Message Indexes

| Index | Purpose |
| :--- | :--- |
| `{ conversationId: 1 }` | Conversation message lookup |
| `{ senderId: 1 }` | Sender-specific queries |
| `{ status: 1 }` | Message delivery status queries |
| `{ conversationId: 1, createdAt: -1, _id: -1 }` | Deterministic cursor pagination |
| `{ conversationId: 1, senderId: 1 }` | Conversation-specific sender queries |
| `{ receiverId: 1, status: 1 }` | Delivery and unread message queries |
| `{ senderId: 1, createdAt: -1 }` | Sender message history |
| `{ senderId: 1, idempotencyKey: 1 }` | Unique partial duplicate prevention constraint |

---

## REST API Reference

### Authentication and Users

Base path: `/api/v1/user`

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/register` | Register a new account |
| `POST` | `/login` | Authenticate and establish session |
| `POST` | `/logout` | Clear authentication session |
| `GET` | `/profile` | Retrieve authenticated user profile |
| `GET` | `/` | Search and discover users |
| `POST` | `/profile-photo` | Upload profile picture |
| `DELETE` | `/profile-photo` | Reset profile picture |
| `PUT` | `/profile-visibility` | Update profile visibility settings |
| `PUT` | `/profile-photo/visibility` | Compatibility alias for visibility updates |

User discovery supports search and pagination parameters.

```http
GET /api/v1/user?search=chetan&page=1&limit=20
```

### Application Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Application and database health status |
| `GET` | `/api/v1/csrf-token` | Retrieve CSRF token |

### Messages

Base path: `/api/v1/message`

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/send/:id` | Send a direct or group message |
| `GET` | `/:id` | Retrieve paginated message history |
| `POST` | `/:id/react` | Add or toggle a message reaction |
| `DELETE` | `/:id/react` | Remove a message reaction |

Message history supports cursor-based pagination.

```http
GET /api/v1/message/:id?cursor=<messageId>&limit=50
```

### Group Conversations

Base path: `/api/v1/group`

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/conversations` | Authenticated | List user conversations |
| `POST` | `/` | Authenticated | Create group |
| `GET` | `/:id` | Group member | Retrieve group details |
| `PUT` | `/:id` | Group admin | Update group information |
| `POST` | `/:id/members` | Group admin | Add members |
| `DELETE` | `/:id/members/:userId` | Group admin | Remove member |
| `PUT` | `/:id/members/:userId/role` | Group admin | Update member role |
| `POST` | `/:id/leave` | Group member | Leave group |

Protected endpoints require valid authentication and applicable authorization.

State-changing requests require CSRF validation, except explicitly exempt authentication endpoints.

---

## Socket.IO Events

### Client to Server

| Event | Description |
| :--- | :--- |
| `joinConversation` | Join an authorized conversation room |
| `leaveConversation` | Leave a conversation room |
| `typing` | Broadcast typing state |
| `stopTyping` | Clear typing state |
| `markDelivered` | Acknowledge message delivery |
| `markRead` | Acknowledge message viewing |
| `addReaction` | Add or toggle a reaction |
| `removeReaction` | Remove a reaction |

### Server to Client

| Event | Description |
| :--- | :--- |
| `getOnlineUsers` | Synchronize online user presence |
| `newMessage` | Receive a newly created message |
| `messagesDelivered` | Synchronize delivery receipts |
| `messagesRead` | Synchronize read receipts |
| `conversationRead` | Synchronize conversation read state across tabs |
| `userTyping` | Receive typing notification |
| `userStoppedTyping` | Clear typing notification |
| `reactionUpdated` | Synchronize message reactions |
| `groupCreated` | Notify members of a new group |
| `groupUpdated` | Synchronize group information |
| `groupMemberAdded` | Notify members of membership changes |
| `groupMemberRemoved` | Notify members of user removal |
| `groupRoleUpdated` | Synchronize group role changes |
| `removedFromGroup` | Notify a removed group member |
| `app_error` | Report application-level socket errors |
| `error` | Report socket-related errors |

### Socket Room Structure

| Room | Purpose |
| :--- | :--- |
| `user:<userId>` | User-specific notifications across active devices |
| `conversation:<conversationId>` | Conversation-scoped real-time events |

Room access is validated on the server using authenticated user identities and conversation membership.

### Message Communication Flow

```mermaid
sequenceDiagram
    participant Sender
    participant API as Express API
    participant DB as MongoDB
    participant Socket as Socket.IO
    participant Receiver

    Sender->>API: Send message with idempotency key
    API->>API: Authenticate and authorize
    API->>DB: Check idempotency and persist message
    DB-->>API: Persisted message
    API->>Socket: Emit newMessage
    API-->>Sender: Message response
    Socket-->>Receiver: newMessage

    Receiver->>Socket: markDelivered
    Socket->>DB: Update delivery metadata
    Socket-->>Sender: messagesDelivered

    Receiver->>Socket: markRead
    Socket->>DB: Update read metadata
    Socket-->>Sender: messagesRead
```

---

## Getting Started

### Prerequisites

- Node.js
- npm
- Git
- MongoDB instance or MongoDB Atlas account
- Cloudinary account for profile picture uploads

### 1. Clone the Repository

```bash
git clone https://github.com/cheyan07/Vortex-Chat-Application.git
cd Vortex-Chat-Application
```

### 2. Install Backend Dependencies

```bash
cd Backend
npm install
```

### 3. Configure Backend Environment

Create a `.env` file inside the `Backend` directory using `Backend/.env.example` as a reference.

=======
### Real-Time Messaging & Pagination
- Instant 1-to-1 and group messaging over WebSockets (with polling fallback) via Socket.IO 4.
- Backward infinite-scroll cursor pagination (`?cursor=<messageId>&limit=50`) preserving scroll position when prepending older messages.
- Forward bounded incremental catch-up (`?afterCursor=<messageId>&limit=50`) on reconnect without dropping same-millisecond messages or resetting existing history.
- UTC message timestamps formatted into client-local time with calendar day separators (`Today`, `Yesterday`, formatted dates).
- Real-time throttled typing indicators (`typing` / `stopTyping`) cleaned up on disconnect and conversation switch.
- Multi-tab and multi-device presence (`Map<userId, Set<socketId>>`).
- Explicit-action single-reaction-per-user emoji picker and floating bar (`❤️`, `😂`, `👍`, `😮`, `😢`, `🔥`).
- Unread counters (including group `readMetadata` aggregations) and monotonic activity-sorted sidebar previews.

### Reliability & Delivery Semantics
- **Explicit 3-state delivery lifecycle** (`SENT` → `DELIVERED` → `READ`): online presence alone never promotes a message to `DELIVERED`.
- Independent per-recipient `deliveryMetadata` and `readMetadata` tracking using a send-time `recipientIds` snapshot.
- Client-side per-conversation drafts and retry state preserving the original `crypto.randomUUID()` `idempotencyKey`.
- Read acknowledgements restricted to visible browser tabs (`document.visibilityState === "visible"` / window focus).
- Monotonic Redux merge pipeline preventing stale HTTP responses from overwriting newer Socket.IO events or read states.

### Group Conversations & Administration
- Server-enforced RBAC with `GROUP_ADMIN` and `GROUP_MEMBER` roles.
- Configurable maximum group size (`MAX_GROUP_SIZE`, default `100`).
- Admin operations: create group, edit group metadata/avatar, add members, remove members, promote/demote roles.
- Last-administrator protection (blocks last admin demotion; automatically promotes an eligible remaining member if the final admin leaves).
- Automatic deletion of empty groups and orphaned `Message` records when the final participant leaves.
- Double-sweep Socket.IO room eviction (`io.in(userRoom).socketsLeave(room)`) on member removal or leave.

### User Profiles & Privacy
- Cookie-authenticated sessions with user discovery (`GET /api/v1/user?search=...`).
- Multer memory uploads validated by file magic bytes + SVG/XML/HTML signature rejection + 5MB size limit, backed by Cloudinary.
- Gender-aware local static default avatars (`/default_male.jpg` and `/default_female.jpg`).
- Viewer-aware sanitization (`profileVisibility` and `profilePhotoVisibility` configurable between `PUBLIC` and `PRIVATE`).

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| Frontend | React 19, JavaScript, Vite 7 |
| Styling | Tailwind CSS 3, DaisyUI 4 |
| State Management | Redux Toolkit, scoped Redux Persist (`authUser` identity only) |
| Backend | Node.js, Express 5 |
| Database | MongoDB, Mongoose 9 |
| Real-Time Communication | Socket.IO 4 |
| Authentication & Security | `HS256` JWT in `httpOnly` cookies, `bcryptjs`, session-bound HMAC CSRF, Helmet, CORS, Zod 4 |
| File Uploads & Storage | Multer 2 (memory storage), Cloudinary 2 |
| HTTP Client | Axios (with `withCredentials: true` and CSRF recovery interceptor) |

---

## System Architecture

```mermaid
flowchart TD
    A["React 19 + Vite Client"] --> B["Redux Toolkit (messages in-memory, authUser persisted)"]

    A -->|"HTTPS REST + CSRF + Cookie"| C["Express 5 API"]
    A <-->|"WebSocket / Polling + Cookie"| D["Socket.IO 4 Server"]

    C --> E["Helmet, CORS, Origin/CSRF, Rate Limiters, Auth, Zod"]
    E --> F["Controllers & Services"]

    D --> G["Origin & Session Handshake Auth + Rate Quotas"]
    G --> H["Socket Event Handlers & Receipt/Reaction Services"]

    F --> I["Mongoose 9 Models"]
    H --> I

    I --> J[("MongoDB")]
    F --> K["Cloudinary"]
```

- **Backend structure (`Backend/`):** `config/` (env/DB/Cloudinary), `models/`, `middleware/` (auth, CSRF, rate limiters, upload signature verification, Zod schemas), `services/` (`sessionService`, `messageService`, `conversationService`, `receiptService`, `reactionService`, `groupService`, `rateLimitService`), `controllers/`, `routes/`, `socket/`, `utils/`, `scripts/`.
- **Frontend structure (`frontend/src/`):** `redux/` (`store.js`, `userSlice.js`, `messageSlice.js`), `context/SocketContext.jsx`, `hooks/` (`useGetUser`, `useGetOtherUsers`, `useGetGroups`, `useGetMessages`, `useGetRealTimeMessage`), `components/`, `utils/api.js`.

---

## Engineering Highlights

### 1. Explicit Receipt Semantics & Group Snapshot Isolation
- Messages always persist with `status: "SENT"` (`deliveryMetadata: []`, `readMetadata: []`) regardless of whether recipients currently hold an active socket.
- Delivery only transitions when the recipient fetches messages (or syncs `/api/v1/message/pending/deliveries` on connect) and explicitly emits `markDelivered` (or `POST /api/v1/message/delivered`).
- Each message records `recipientIds` at send time (all intended recipients excluding the sender):
  - **Independent recording:** Recipients record entries in `deliveryMetadata` and `readMetadata` independently—later recipients are never blocked by `status !== "SENT"`.
  - **Implicit delivery on read:** A valid `markRead` atomically records both `deliveryMetadata` and `readMetadata` if delivery was not yet acknowledged.
  - **Aggregate status:** `status` upgrades monotonically (`SENT` → `DELIVERED` when every ID in `recipientIds` is in `deliveryMetadata`; `DELIVERED` → `READ` when every ID is in `readMetadata`).
  - **Membership changes:** Historical messages retain their send-time `recipientIds` target set. New members added later receive subsequent messages going forward; removed members cannot read or emit receipts for conversations they no longer belong to; leaving/removed members only retain receipt rights if still active participants.
  - **Grouped notifications:** Receipt emissions (`messagesDelivered`, `messagesRead`) are grouped by `(senderId, conversationId)` so multi-sender batches never leak message IDs across senders.

### 2. Concurrency-Safe Conversation Creation & Latest-Message Consistency
- 1-to-1 chats enforce a deterministic `directKey` (`[id1, id2].sort().join("_")`) backed by a unique sparse index (`Conversation.getDirectKey`).
- `persistMessageAndConversationRef` runs inside a MongoDB transaction when `supportsTransactions()` detects a ReplicaSet/Sharded topology, and falls back to atomic conditional `updateConversationLastMessage` writes (with retry + idempotent retry repair) on standalone deployments.
- Conditional `$or` filters compare `lastMessageCreatedAt` and `_id` so out-of-order concurrent writes never overwrite a newer `lastMessage`.

### 3. Hardened Message Idempotency
- Messages carry an optional `idempotencyKey` matching `^[a-zA-Z0-9_-]{8,100}$` under a partial unique index `{ senderId: 1, idempotencyKey: 1 }`.
- Retries (including `E11000` duplicate-key collision recovery) revalidate active conversation membership (`403` if removed), verify identical target conversation + trimmed message body (`409 Conflict` if reused for a different target or text), repair missing `lastMessage` references if needed, emit no duplicate Socket.IO/unread notifications, and **do not** consume the `60/min` send quota.

### 4. Backward Pagination & Incremental Reconnect Sync
- **History scrolling (`GET /api/v1/message/:id?cursor=<messageId>&limit=50`):** Queries deterministic tuple `(createdAt < cursor.createdAt) || (createdAt === cursor.createdAt && _id < cursor._id)`, fetching `limit + 1` rows to derive `nextCursor` and `hasMore`. `Messages.jsx` preserves `scrollTop` via `useLayoutEffect` when older messages prepend.
- **Reconnect catch-up (`GET /api/v1/message/:id?afterCursor=<messageId>&limit=50`):** Queries ascending `(createdAt, _id)` strictly after `latestCursor`, catching up in up to `40` bounded batches per reconnect. Missing anchor cursors signal `{ resetRequired: true }` so the client cleanly re-fetches the latest window. Reading or loading older history does **not** implicitly mark unseen messages as `READ`; only explicit client `markRead` while the tab is visible promotes read state.

### 5. Optimistic Concurrency Group RBAC
- `groupService.js` protects group updates, member additions, removals, role promotions/demotions, and `leaveGroup` using Mongoose `__v` optimistic concurrency retries (`MAX_CONFLICT_RETRIES = 4`) and conditional `participants` filters, returning `409 Conflict` if concurrent updates exhaust retries.

### 6. Idempotent Atomic Reactions
- Each user holds at most one reaction per message. `reactionService.js` shares `setReaction` and `clearReaction` across REST and Socket.IO using atomic positional updates / `$ne` guards and duplicate-retry protection, while the UI dispatches `addReaction` vs `removeReaction` explicitly based on current reaction state.

---

## Security & Rate Limiting

### Authentication, Sessions & CSRF
- **Startup fail-fast validation (`Backend/config/env.js`):** Refuses to start if `MONGO_URI` or `JWT_SECRET_KEY` (minimum `32` characters) is missing; in `NODE_ENV=production`, also rejects known placeholders and fewer than `8` unique characters.
- **HS256 & Session Tracking (`Backend/services/sessionService.js`):** Explicitly enforces `algorithms: ["HS256"]`, `1d` expiration, unique `sid`, and `tokenVersion` (`tv`). Revoked `sid` tokens are cached in memory and persisted to the TTL-indexed `RevokedSession` collection; logout revokes the session and disconnects all matching active sockets immediately (`auth_expired`).
- **Scheduled Socket Expiry & Fail-Closed DB Checks:** Sockets schedule timers to auto-disconnect on JWT `exp` and verify session revocation + DB availability on protected events. Deleted user accounts immediately fail with `401`.
- **Strict Token Precedence:** `extractAuthToken` checks Cookie first, then `Authorization: Bearer <token>`, then `handshake.auth.token` (without falling back if a cookie token is invalid or an `Authorization` header is malformed).
- **Passwords:** Registration validates `8–72` characters and max `72` UTF-8 bytes; login runs timing-equalized `bcryptjs.compare` against a dummy hash when the username does not exist.
- **Session-Bound CSRF (`Backend/middleware/csrf.js`):** State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) verify `Origin`, `Referer` fallback, and `Sec-Fetch-Site`. Cookie-authenticated mutations require matching `x-csrf-token` header and `vortex_csrf_token` cookie containing an HMAC-SHA256 signature bound to the user's active JWT session (`24`-char SHA-256 session prefix, or `anon` before login). Tokens rotate cleanly on login and register.
- **Profile Privacy & Upload Hardening:** `verifyImageSignature` validates raw JPEG/PNG/GIF/WEBP magic bytes (plus PNG `IHDR` / WEBP `VP8` chunk headers), explicitly blocks SVG/XML/HTML payloads, and limits uploads to `5MB`. Private profiles/photos are stripped via `sanitizeUserForViewer` before JSON responses or socket broadcasts.

### Rate-Limiting Architecture

All HTTP 429 and Socket.IO `RATE_LIMITED` responses return `Retry-After` / `retryAfter` wait seconds (`DISABLED` only when `DISABLE_RATE_LIMIT === "true"`).

| Scope | Identifier | Limit | Window | Backing Store |
| :--- | :--- | :--- | :--- | :--- |
| Global API (`/api/*`) | Client IP | `500` requests | `15m` | In-memory |
| Register (`POST /user/register`) | Client IP | `5` requests | `1h` | In-memory |
| Login (`POST /user/login`) | Username + IP | `5` failed attempts | `15m` | MongoDB TTL (`RateLimitBucket`) |
| Login (`POST /user/login`) | Client IP | `30` failed attempts | `15m` | MongoDB TTL (`RateLimitBucket`) |
| Login (`POST /user/login`) | Username | `15` failed attempts | `15m` | MongoDB TTL (`RateLimitBucket`) |
| User search (`GET /user`) | User ID | `60` requests | `1m` | In-memory |
| Avatar upload (`POST /user/profile-photo`) | User ID | `5` uploads | `1h` | In-memory |
| Message history & pending deliveries | User ID | `60` requests | `1m` | In-memory |
| Send new unique message (`POST /message/send/:id`) | User ID | `60` messages | `1m` | In-memory (retries exempt) |
| Message reactions (REST + Socket shared) | User ID | `30` actions | `1m` | In-memory |
| Group creation (`POST /group`) | User ID | `5` groups | `1h` | In-memory |
| Group management (`PUT`/`POST`/`DELETE`) | User ID | `30` requests | `1m` | In-memory |
| Socket handshake connections | IP & User ID | `30` connects | `1m` | In-memory |
| Socket `typing` / `stopTyping` | User ID | `20` events | `1m` | In-memory |
| Socket `markDelivered` / `markRead` | User ID | `60` events each | `1m` | In-memory |
| Socket `joinConversation` / `leaveConversation` | User ID | `30` events | `1m` | In-memory |
| Socket `getOnlineUsers` | User ID | `10` requests | `1m` | In-memory |

---

## Database Design

Vortex stores data across three primary domain collections plus two TTL-indexed security collections (with the legacy unbounded `Conversation.messages` array completely removed):

### Domain Schemas
1. **User (`Backend/models/userModel.js`):** `fullName`, `userName` (unique lowercase), `password`, `profilePhoto`, `profilePhotoPublicId`, `profilePhotoVisibility` (`PRIVATE` | `PUBLIC`), `profileVisibility` (`PRIVATE` | `PUBLIC`), `gender` (`male` | `female` | `other`), `tokenVersion` (`Number`, default `0`), timestamps. Index: `{ profileVisibility: 1 }`.
2. **Conversation (`Backend/models/conversationModel.js`):** `type` (`DIRECT` | `GROUP`), `directKey` (unique sparse), `participants` (`[ObjectId]`), `participantsMeta` (`[{ user, role: GROUP_ADMIN | GROUP_MEMBER, joinedAt, lastReadAt }]`), `groupName`, `groupDescription`, `groupPhoto`, `groupPhotoPublicId`, `createdBy`, `lastMessage` (`ObjectId`), `lastMessageCreatedAt` (`Date`), timestamps. Indexes: `{ participants: 1 }`, `{ participants: 1, type: 1, updatedAt: -1 }`, `{ updatedAt: -1 }`.
3. **Message (`Backend/models/messageModel.js`):** `conversationId`, `senderId`, `receiverId`, `recipientIds` (`[ObjectId]` snapshot), `message`, `messageType` (`text` | `image` | `system`), `status` (`SENT` | `DELIVERED` | `READ`), `deliveryMetadata`, `readMetadata`, `reactions`, `idempotencyKey`, timestamps. Indexes: `{ conversationId: 1, createdAt: -1, _id: -1 }`, `{ conversationId: 1, senderId: 1 }`, `{ receiverId: 1, status: 1 }`, `{ recipientIds: 1, status: 1 }`, `{ senderId: 1, createdAt: -1 }`, and unique partial `{ senderId: 1, idempotencyKey: 1 }` (`partialFilterExpression: { idempotencyKey: { $type: "string" } }`).

### Security TTL Collections
4. **RateLimitBucket (`Backend/models/rateLimitModel.js`):** Unique `key`, `count`, TTL-indexed `expiresAt`.
5. **RevokedSession (`Backend/models/revokedSessionModel.js`):** Unique `sid`, `userId`, TTL-indexed `expiresAt`.

---

## REST API Reference

### Operational & CSRF Endpoints
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/live` | Process liveness check (returns `200`) |
| `GET` | `/api/health`, `/api/ready` | Database readiness check (`200` when connected, `503` when disconnected) |
| `GET` | `/api/v1/csrf-token` | Issues/returns session-bound CSRF token (`vortex_csrf_token` + JSON body) |

All `/api/v1/*` routes fail fast with `503 SERVICE_UNAVAILABLE` when MongoDB is disconnected and enforce CSRF protection on mutating methods.

### User & Authentication Endpoints (`/api/v1/user`)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/user/register` | Public | Register account (`8–72` byte password), set cookies & CSRF token |
| `POST` | `/api/v1/user/login` | Public | Login with Mongo-backed failure throttling, set cookies & CSRF token |
| `POST` | `/api/v1/user/logout` | Cookie / Token | Revoke `sid`, disconnect matching sockets, clear auth & CSRF cookies |
| `GET` | `/api/v1/user/profile` | Required | Get authenticated user profile |
| `GET` | `/api/v1/user` | Required | Search/list users (`search`, `page`, `limit`) respecting `profileVisibility` |
| `POST` | `/api/v1/user/profile-photo` | Required | Upload avatar (`image`, max 5MB, magic-byte validated) to Cloudinary |
| `DELETE` | `/api/v1/user/profile-photo` | Required | Delete custom avatar and reset to local default avatar |
| `PUT` | `/api/v1/user/profile-visibility` | Required | Update `profileVisibility` (`PRIVATE` / `PUBLIC`) |
| `PUT` | `/api/v1/user/profile-photo/visibility` | Required | Update `profilePhotoVisibility` (`PRIVATE` / `PUBLIC`) |

### Messaging Endpoints (`/api/v1/message`)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/message/send/:id` | Required | Send message to user ID or group conversation ID (idempotent) |
| `GET` | `/api/v1/message/:id` | Required | Fetch messages (`?limit=50`, backward `?cursor=`, or forward `?afterCursor=`) |
| `GET` | `/api/v1/message/pending/deliveries` | Required | List up to 200 undelivered incoming messages for explicit delivery ack |
| `POST` | `/api/v1/message/delivered` | Required | HTTP delivery acknowledgement (`{ messageIds }`) |
| `POST` | `/api/v1/message/read` | Required | HTTP read acknowledgement (`{ conversationId }` or `{ messageIds }`) |
| `POST` | `/api/v1/message/:id/react` | Required | Set user reaction (`{ emoji }`) |
| `DELETE` | `/api/v1/message/:id/react` | Required | Clear current user's reaction |

### Group Endpoints (`/api/v1/group`)
| Method | Endpoint | Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/group/conversations` | Member | List user conversations with unread counts and latest previews |
| `POST` | `/api/v1/group` | Any Auth | Create group (creator assigned `GROUP_ADMIN`, up to `MAX_GROUP_SIZE`) |
| `GET` | `/api/v1/group/:id` | Member | Get populated group details sanitized for the viewer |
| `PUT` | `/api/v1/group/:id` | Admin | Update `groupName`, `groupDescription`, or `groupPhoto` |
| `POST` | `/api/v1/group/:id/members` | Admin | Add members up to `MAX_GROUP_SIZE` |
| `DELETE` | `/api/v1/group/:id/members/:userId` | Admin | Remove member and evict sockets from group room |
| `PUT` | `/api/v1/group/:id/members/:userId/role` | Admin | Update role (blocks last-admin demotion) |
| `POST` | `/api/v1/group/:id/leave` | Member | Leave group (auto-promotes replacement admin or deletes empty group) |

---

## Socket.IO Events

### Client to Server
| Event | Payload | Purpose |
| :--- | :--- | :--- |
| `getOnlineUsers` | — | Request active online user IDs |
| `joinConversation` | `conversationId` | Verify membership and join `conversation:<id>` room |
| `leaveConversation` | `conversationId` | Leave `conversation:<id>` room |
| `typing` | `{ conversationId?, receiverId? }` | Notify direct recipient or group conversation room |
| `stopTyping` | `{ conversationId?, receiverId? }` | Clear typing state in direct/group room |
| `markDelivered` | `{ messageIds }` | Record explicit client delivery receipts (max 100 per payload) |
| `markRead` | `{ conversationId?, messageIds? }` | Record read (and implicit delivery) receipts |
| `addReaction` | `{ messageId, emoji }` | Set/update sender's reaction |
| `removeReaction` | `{ messageId }` | Remove sender's reaction |

### Server to Client
| Event | Payload | Purpose |
| :--- | :--- | :--- |
| `getOnlineUsers` | `[userId]` | Connected user IDs |
| `newMessage` | `Message` | Broadcast newly persisted message |
| `messagesDelivered` | `{ conversationId, messageIds, deliveredTo, deliveredAt, statusUpdates }` | Update sender receipt state & delivery metadata |
| `messagesRead` | `{ conversationId, messageIds, readBy, readAt, statusUpdates }` | Update sender receipt state & read metadata |
| `conversationRead` | `{ conversationId }` | Sync unread badge clearing across reader's own open tabs |
| `userTyping` / `userStoppedTyping` | `{ userId, conversationId? }` | Update live typing UI |
| `reactionUpdated` | `{ messageId, conversationId, reactions }` | Synchronize message reaction list |
| `groupCreated` / `groupUpdated` | `Conversation` | Synchronize group metadata |
| `groupMemberAdded` | `{ group, addedMembers }` | Notify participants of newly added members |
| `groupMemberRemoved` | `{ group, removedUserId }` | Notify remaining participants |
| `groupRoleUpdated` | `{ group, userId, newRole }` | Synchronize role promotions/demotions |
| `removedFromGroup` | `{ groupId }` | Evict removed user's UI & selection |
| `auth_expired` | `{ code, message }` | Force logout when session revoked or JWT expired |
| `app_error` / `error` | `{ code, message, retryAfter? }` | Report socket rate limits or validation failures |

---

## Getting Started

### Prerequisites
- Node.js (v18+ recommended)
- MongoDB (Atlas or local MongoDB Server)
- Cloudinary account (optional; only required if uploading custom profile pictures)

### 1. Clone the repository
```bash
git clone https://github.com/cheyan07/Vortex-Chat-Application.git
cd Vortex-Chat-Application
```

### 2. Backend Setup
Create `Backend/.env` using `Backend/.env.example`:
>>>>>>> b187e89 (Improve message reliability, concurrency, session security and rate limiting)
```env
PORT=8080
NODE_ENV=development

CLIENT_URL=http://localhost:3000
<<<<<<< HEAD

MONGO_URI=mongodb+srv://<username>:<password>@<cluster>/vortex

JWT_SECRET_KEY=<cryptographically-generated-secret>

COOKIE_DOMAIN=

CLOUDINARY_CLOUD_NAME=<your-cloud-name>
CLOUDINARY_API_KEY=<your-api-key>
CLOUDINARY_API_SECRET=<your-api-secret>
```

Generate a secure JWT secret using Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copy the generated value into `JWT_SECRET_KEY`.

Never commit environment files, JWT secrets, database credentials, or Cloudinary credentials to version control.

### 4. Start the Backend

```bash
npm run dev
```

The backend runs at:

```text
http://localhost:8080
```

The health endpoint is available at:

```text
http://localhost:8080/api/health
```

#### Database Migration

For existing legacy databases, review the migration script and create a database backup before executing:

```bash
npm run migrate
```

This migration is intended for existing records that require schema updates.

### 5. Install Frontend Dependencies

Open a separate terminal from the repository root.

```bash
cd frontend
npm install
```

### 6. Configure Frontend Environment

Create a `.env` file inside the `frontend` directory using `frontend/.env.example` as a reference.

```env
VITE_API_URL=http://localhost:8080
```

The frontend uses Vite environment variables.

Environment variables exposed to frontend code must use the `VITE_` prefix.

Do not place sensitive credentials in frontend environment variables.

### 7. Start the Frontend

```bash
npm start
```

The Vite development server is configured to run at:

```text
http://localhost:3000
```
=======
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.example.mongodb.net/vortex?retryWrites=true&w=majority
JWT_SECRET_KEY=replace_with_a_secure_random_256bit_secret_min_32_characters_long
# Optional: MAX_GROUP_SIZE=100
# Optional Cloudinary credentials for avatar uploads
```

Install dependencies, run the idempotent schema migration if upgrading legacy records, and start the backend:
```bash
cd Backend
npm install
npm run migrate
npm run dev
```

The schema migration (`Backend/scripts/migrateSchemas.js`) idempotently adds `tokenVersion`, normalizes legacy `tinyurl.com` avatar URLs to local `/default_*.jpg` paths, removes legacy `Conversation.messages` arrays, and backfills `lastMessage`, `lastMessageCreatedAt`, and `Message.recipientIds` safely.

### 3. Frontend Setup
Create `frontend/.env` using `frontend/.env.example`:
```env
VITE_API_URL=http://localhost:8080
```

Install dependencies and start Vite on port `3000` (configured in `frontend/vite.config.mjs` with `/api` and `/socket.io` dev proxies to `localhost:8080`):
```bash
cd frontend
npm install
npm run dev
```

Other frontend commands:
- `npm run build` — generates production static assets in `frontend/dist`
- `npm run preview` — previews the production bundle locally on port `3000`
- `npm run lint` — runs ESLint across `frontend/`

---

## Deployment

Vortex supports separate frontend and backend hosting:

1. **Backend (Render):**
   - Root directory: `Backend`
   - Build command: `npm install`
   - Start command: `npm start`
   - Set `NODE_ENV=production`, `MONGO_URI`, a strong >= 32-char `JWT_SECRET_KEY`, Cloudinary keys (if used), and `CLIENT_URL` to the exact deployed frontend origin(s) (comma-separated, no trailing slash).
2. **Frontend (Vercel):**
   - Root directory: `frontend`
   - Build command: `npm run build`, output directory: `dist`
   - `frontend/vercel.json` rewrites all SPA routes to `/index.html`.
   - Set `VITE_API_URL` to the exact HTTPS backend URL (no trailing slash).

### Cross-Origin Cookie & CSRF Notes
In `NODE_ENV=production`, auth and CSRF cookies use `SameSite=None; Secure` so browsers attach credentials from a Vercel origin to a Render API. Strict third-party cookie blocking in privacy browsers (such as Safari ITP on separate `*.vercel.app` and `*.onrender.com` public suffixes) can prevent cross-site cookies unless both apps share a parent custom domain (configured via `COOKIE_DOMAIN=.yourdomain.com`, e.g., `app.yourdomain.com` + `api.yourdomain.com`).
>>>>>>> b187e89 (Improve message reliability, concurrency, session security and rate limiting)

### 8. Create a Production Build

From the `frontend` directory:

```bash
npm run build
```

Vite generates the production frontend assets in the `dist` directory.

---

<<<<<<< HEAD
## Deployment

Vortex can be deployed using the following infrastructure.

| Component | Platform |
| :--- | :--- |
| Frontend | Vercel |
| Backend | Render |
| Database | MongoDB Atlas |
| Image Storage | Cloudinary |

### Deployment Architecture

```mermaid
flowchart LR
    A["Browser"] --> B["Vercel - React + Vite"]

    A <-->|"HTTPS / WebSocket"| C["Render - Express & Socket.IO"]

    C --> D[("MongoDB Atlas")]
    C --> E["Cloudinary"]
```

### Backend Deployment — Render

Configure the backend service with the required environment variables.

```env
NODE_ENV=production

CLIENT_URL=https://<your-frontend>.vercel.app

MONGO_URI=<mongodb-atlas-connection-string>

JWT_SECRET_KEY=<secure-random-secret>

COOKIE_DOMAIN=

CLOUDINARY_CLOUD_NAME=<your-cloud-name>
CLOUDINARY_API_KEY=<your-api-key>
CLOUDINARY_API_SECRET=<your-api-secret>
```

Use the platform-assigned port where applicable.

Set the backend root directory to:

```text
Backend
```

Use the startup command defined in the backend `package.json`.

### Frontend Deployment — Vercel

Configure the frontend project with:

| Setting | Value |
| :--- | :--- |
| Framework Preset | Vite |
| Root Directory | `frontend` |
| Install Command | `npm install` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

Configure the frontend environment variable:

```env
VITE_API_URL=https://<your-backend>.onrender.com
```

Environment variables must be configured before building the frontend because Vite incorporates them during the build process.

Ensure SPA routing is configured correctly for direct navigation and browser refreshes.

### Cookie Configuration

When deploying the frontend and backend on separate domains, such as `vercel.app` and `onrender.com`, leave `COOKIE_DOMAIN` unset or blank.

Production authentication cookies use secure cross-site cookie settings.

However, browser third-party cookie restrictions may interfere with authentication across unrelated domains.

For improved browser compatibility, consider deploying both services under subdomains of a shared custom domain.

```text
chat.example.com
api.example.com
```

A shared cookie domain is not required merely because the services use different subdomains.

### Production Checklist

- Configure `NODE_ENV=production`.
- Generate and securely store a cryptographically random JWT secret.
- Configure exact allowed frontend origins.
- Configure secure authentication cookies.
- Configure MongoDB Atlas network access.
- Ensure required database indexes are created.
- Configure Cloudinary credentials.
- Verify HTTPS and secure WebSocket connections.
- Verify cross-origin authentication and CSRF protection.
- Verify authentication under browser privacy restrictions.
- Verify real-time communication after network interruptions.
- Back up existing data before running database migrations.

---

## Current Limitations

- The backend supports cursor-based message pagination, but the frontend currently loads only the initial page of 50 messages.
- Socket presence is maintained in application memory and is currently designed for a single backend instance.
- Rate-limiting state is maintained in application memory.
- Reconnect synchronization refreshes message history, but complete recovery after long offline periods requires further verification.
- Cross-site cookie authentication may be affected by browser third-party cookie restrictions.
- Profile picture privacy is enforced through application-level response sanitization rather than guaranteed revocation of previously exposed public asset URLs.
- Horizontal scaling requires shared infrastructure for real-time communication and rate limiting.
- Production-scale throughput and concurrent-user capacity have not been benchmarked.

---

## Future Improvements

### Messaging

- Image, video, and document attachments.
- Message editing and deletion.
- Advanced conversation and message search.
- Infinite scrolling for older messages.
- Push notifications.
- Improved offline message synchronization.

### Scalability

- Redis-backed Socket.IO adapter.
- Distributed presence management.
- Distributed rate limiting.
- Multi-instance backend deployment.
- Database query performance benchmarking.

### Reliability and Infrastructure

- Structured application logging.
- Centralized monitoring and alerting.
- Automated regression testing and CI pipelines.
- Load testing and performance benchmarking.
- Improved session lifecycle management.
- Enhanced browser-level integration verification.
=======
## Current Limitations

- **Single-Instance Scope:** Online presence (`userSocketMap`), revoked session fast-cache, and non-login rate-limit buckets are stored in Node.js process memory. Horizontal multi-instance scaling would require an external store (such as Redis) and a Socket.IO adapter.
- **No Automated Permanent Test Suite in Repo:** Automated verification is executed out-of-band during validation rather than shipping permanent Jest/Vitest suites inside the repository.
- **Cross-Origin Deployment Caveat:** Cross-domain cookie delivery between separate public-suffix hosts (`*.vercel.app` ↔ `*.onrender.com`) depends on end-user browser third-party cookie policies unless served under a shared parent domain.
>>>>>>> b187e89 (Improve message reliability, concurrency, session security and rate limiting)

---

## Author

<<<<<<< HEAD
**Chetan Patil**

Computer Engineering Undergraduate


[![GitHub](https://img.shields.io/badge/GitHub-cheyan07-181717?style=for-the-badge&logo=github)](https://github.com/cheyan07)

---

<div align="center">

Built with React, Vite, Node.js, MongoDB, and Socket.IO.

If you find this project useful, consider giving the repository a star.

</div>
=======
**Chetan Patil** — [@cheyan07](https://github.com/cheyan07)
>>>>>>> b187e89 (Improve message reliability, concurrency, session security and rate limiting)
