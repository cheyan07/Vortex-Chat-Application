
<div align="center">

# Vortex

### Real-Time Messaging Platform

A full-stack messaging application built with the MERN stack, featuring real-time communication, secure authentication, group conversations, message delivery tracking, and privacy controls.

[![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-010101?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
[![Redux](https://img.shields.io/badge/Redux_Toolkit-764ABC?style=for-the-badge&logo=redux&logoColor=white)](https://redux-toolkit.js.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Cloudinary](https://img.shields.io/badge/Cloudinary-3448C5?style=for-the-badge&logo=cloudinary&logoColor=white)](https://cloudinary.com/)

</div>

---

## Overview

Vortex is a real-time messaging platform designed around secure communication, reliable message delivery, and maintainable backend architecture.

The application supports direct and group conversations, multi-device presence, real-time typing indicators, message reactions, delivery receipts, and customizable profile privacy settings.

Beyond basic messaging, Vortex addresses engineering challenges such as concurrent conversation creation, duplicate message prevention, cursor-based pagination, authenticated WebSocket connections, and synchronization after network interruptions.

---

## Table of Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Engineering Highlights](#engineering-highlights)
- [Security](#security)
- [Database Design](#database-design)
- [REST API Reference](#rest-api-reference)
- [SocketIO Events](#socketio-events)
- [Getting Started](#getting-started)
- [Deployment](#deployment)
- [Future Improvements](#future-improvements)
- [Author](#author)

---

## Features

### Real-Time Messaging

- Instant one-to-one messaging using Socket.IO.
- Group conversations with real-time message synchronization.
- Message timestamps and relative date separators.
- Real-time typing indicators.
- Online and offline presence.
- Multi-tab and multi-device support.
- Emoji picker and message reactions.
- Unread message counters.
- Automatic conversation sorting based on recent activity.
- Cursor-based message history pagination.

### Message Reliability

- Three-state message delivery lifecycle.
- Real-time delivery and read receipts.
- Per-member read tracking in group conversations.
- Idempotency keys to prevent duplicate message creation.
- Failed-message retry with draft preservation.
- Independent message drafts for each conversation.
- Message deduplication between REST responses and socket events.
- Message synchronization following network interruptions.

### Group Conversations

- Create and manage group conversations.
- Role-based access control.
- Add and remove group members.
- Promote and demote administrators.
- Update group names, descriptions, and profile pictures.
- Last-administrator protection.
- Automatic socket room eviction for removed members.
- Server-side conversation membership verification.

### User Profiles

- Secure account registration and login.
- Persistent authenticated sessions.
- Server-side user search.
- Cloudinary-powered profile picture uploads.
- Gender-specific default avatars.
- Profile and profile picture visibility controls.
- Avatar reset and asset management.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| Frontend | React, JavaScript, Tailwind CSS |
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
    A["React Client"] --> B["Redux Toolkit"]
    A -->|"HTTP / REST API"| C["Express Server"]
    A <-->|"Real-Time Events"| D["Socket.IO Server"]

    C --> E["Authentication & Security Middleware"]
    E --> F["Routes & Controllers"]

    D --> G["Socket Authentication & Authorization"]
    G --> H["Socket Event Handlers"]

    F --> I["Mongoose Models"]
    H --> I

    I --> J[("MongoDB Atlas")]
    F --> K["Cloudinary"]
```

Vortex follows a modular client-server architecture that separates application logic, real-time communication, authentication, database operations, and frontend state management.

REST APIs handle persistent application operations, while Socket.IO provides real-time communication and event synchronization between authenticated clients.

MongoDB acts as the persistent source of truth for users, conversations, messages, reactions, and delivery metadata.

---

## Engineering Highlights

### 1. Concurrency-Safe Conversation Creation

Concurrent requests between two users can otherwise create multiple direct conversations.

Vortex generates a deterministic `directKey` by sorting the participant IDs.

```javascript
const directKey = [senderId, receiverId].sort().join("_");
```

A unique sparse MongoDB index prevents duplicate direct conversations from being created for the same pair of users.

This provides database-level protection against concurrent conversation creation.

### 2. Message Idempotency

Network failures can cause clients to retry requests even when the original message has already been persisted.

Each message submission carries an idempotency key. A unique partial index on the sender ID and idempotency key prevents duplicate message creation.

The client preserves the original key when retrying the same message.

This helps maintain consistent message delivery during unstable network conditions.

### 3. Cursor-Based Pagination

Messages are stored in a dedicated collection rather than an unbounded array inside conversation documents.

Message history is retrieved using cursor-based pagination with deterministic ordering based on `createdAt` and `_id`.

```javascript
{
    conversationId: 1,
    createdAt: -1,
    _id: -1
}
```

Benefits include:

- Efficient retrieval of large message histories.
- Reduced database document growth.
- Stable ordering for messages with identical timestamps.
- Avoidance of expensive offset-based pagination for message history.
- Prevention of conversation documents growing toward MongoDB's document size limit.

### 4. Multi-Device Presence Management

Online presence is maintained using a mapping between authenticated users and their active socket connections.

```javascript
Map<userId, Set<socketId>>
```

A user remains online while at least one active socket connection exists.

This supports multiple browser tabs, windows, and devices without incorrectly marking users offline when a single connection disconnects.

### 5. Message Delivery Lifecycle

```mermaid
stateDiagram-v2
    [*] --> SENT
    SENT --> DELIVERED
    DELIVERED --> READ
    READ --> [*]
```

| Status | Description |
| :--- | :--- |
| `SENT` | Message successfully persisted in MongoDB |
| `DELIVERED` | Message delivery acknowledged by the recipient |
| `READ` | Recipient has viewed the message |

Delivery and read updates are synchronized through Socket.IO.

Group conversations additionally maintain per-member read metadata to support independent read tracking.

### 6. Socket Reconnection and State Synchronization

Network interruptions can cause clients to miss real-time events.

Vortex uses reconnect-triggered synchronization to refresh message history, conversation data, presence, and relevant client state.

Existing messages are merged with synchronized messages instead of unnecessarily clearing the conversation.

Message identifiers are used to prevent duplicate entries.

### 7. Role-Based Access Control

Group conversations support two roles:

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

---

## Security

Vortex implements multiple layers of application security.

| Security Mechanism | Implementation |
| :--- | :--- |
| Authentication | JWT stored in HTTP-only cookies |
| Password Security | bcrypt password hashing |
| Secret Management | Environment-based JWT secret validation |
| CSRF Protection | Session-bound HMAC double-submit tokens |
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

    Client->>API: Login request with CSRF token
    API->>DB: Retrieve user
    DB-->>API: User credentials
    API->>API: Verify password
    API-->>Client: HTTP-only JWT cookie and rotated CSRF token
    Client->>API: Authenticated request with cookie
    API->>API: Verify JWT and CSRF when required
    API-->>Client: Authorized response
    Client->>Socket: Connection handshake with cookie
    Socket->>Socket: Verify JWT and origin
    Socket-->>Client: Authenticated connection
```

JWTs are not exposed through normal authentication response bodies or stored in browser localStorage.

State-changing requests are protected through CSRF validation, and socket events are authorized using server-verified user identities.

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
| `updatedAt` | Date | Last activity timestamp |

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

| Collection | Index | Purpose |
| :--- | :--- | :--- |
| User | `userName` | Unique username lookup |
| User | `profileVisibility` | Profile visibility queries |
| Conversation | `directKey` | Prevent duplicate direct conversations |
| Conversation | `participants` | Retrieve user conversations |
| Conversation | `participants, type, updatedAt` | Conversation filtering and sorting |
| Message | `conversationId, createdAt, _id` | Cursor-based message pagination |
| Message | `conversationId, senderId` | Conversation-specific message queries |
| Message | `receiverId, status` | Delivery and unread message queries |
| Message | `senderId, idempotencyKey` | Prevent duplicate message creation |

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
| `PUT` | `/profile-photo/visibility` | Update avatar visibility |

### CSRF

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/csrf-token` | Retrieve CSRF token |

### Messages

Base path: `/api/v1/message`

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/send/:id` | Send a direct or group message |
| `GET` | `/:id` | Retrieve paginated message history |
| `POST` | `/:id/react` | Add or toggle a message reaction |
| `DELETE` | `/:id/react` | Remove a message reaction |

### Group Conversations

Base path: `/api/v1/group`

| Method | Endpoint | Access |
| :--- | :--- | :--- |
| `GET` | `/conversations` | Authenticated |
| `POST` | `/` | Authenticated |
| `GET` | `/:id` | Group member |
| `PUT` | `/:id` | Group admin |
| `POST` | `/:id/members` | Group admin |
| `DELETE` | `/:id/members/:userId` | Group admin |
| `PUT` | `/:id/members/:userId/role` | Group admin |
| `POST` | `/:id/leave` | Group member |

State-changing endpoints require CSRF validation. Protected endpoints additionally require valid authentication and applicable authorization.

---

## SocketIO Events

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
| `userTyping` | Receive typing notification |
| `userStoppedTyping` | Clear typing notification |
| `reactionUpdated` | Synchronize message reactions |
| `groupCreated` | Notify members of a new group |
| `groupUpdated` | Synchronize group information |
| `groupMemberAdded` | Notify members of membership changes |
| `groupMemberRemoved` | Notify members of user removal |
| `groupRoleUpdated` | Synchronize group role changes |
| `removedFromGroup` | Notify a removed group member |

### Socket Room Structure

| Room | Purpose |
| :--- | :--- |
| `user:<userId>` | User-specific notifications across active devices |
| `conversation:<conversationId>` | Conversation-scoped real-time events |

Room access is validated on the server using authenticated user identities and conversation membership.

---

## Getting Started

### Prerequisites

Ensure the following are available:

- Node.js
- npm
- Git
- MongoDB instance or MongoDB Atlas account
- Cloudinary account for profile picture uploads

### 1. Clone the Repository

```bash
git clone https://github.com/cheyan07/Vortex.git
cd Vortex
```

### 2. Backend Configuration

Navigate to the backend directory.

```bash
cd Backend
npm install
```

Create a `.env` file inside the `Backend` directory using the existing `.env.example` as a reference.

```env
PORT=8080
NODE_ENV=development

CLIENT_URL=http://localhost:3000

MONGO_URI=mongodb+srv://<username>:<password>@<cluster>/vortex

JWT_SECRET_KEY=<cryptographically-generated-secret>

CLOUDINARY_CLOUD_NAME=<your-cloud-name>
CLOUDINARY_API_KEY=<your-api-key>
CLOUDINARY_API_SECRET=<your-api-secret>
```

Generate a secure JWT secret using Node.js.

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Never commit environment files or production credentials to version control.

### 3. Start the Backend

```bash
npm run dev
```

The backend runs at:

```text
http://localhost:8080
```

For existing legacy databases, review the migration script and create a database backup before executing:

```bash
npm run migrate
```

### 4. Frontend Configuration

Open a separate terminal from the repository root.

```bash
cd frontend
npm install
```

Create a `.env` file inside the frontend directory.

```env
REACT_APP_API_URL=http://localhost:8080
```

### 5. Start the Frontend

```bash
npm start
```

The application runs at:

```text
http://localhost:3000
```

### 6. Production Build

```bash
cd frontend
npm run build
```

---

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
    A["Browser"] --> B["Vercel - React Frontend"]
    A <-->|"HTTPS / WebSocket"| C["Render - Express & Socket.IO"]
    C --> D[("MongoDB Atlas")]
    C --> E["Cloudinary"]
```

### Production Considerations

- Configure `NODE_ENV=production`.
- Generate and securely store a strong JWT secret.
- Configure exact allowed frontend origins.
- Enable secure authentication cookies.
- Configure MongoDB Atlas network access.
- Ensure required database indexes are created.
- Configure Cloudinary credentials.
- Verify HTTPS and secure WebSocket connections.
- Validate authentication across deployment domains.
- Consider shared-domain hosting to avoid third-party cookie restrictions.
- Back up existing data before running migrations.

The current architecture uses single-instance, in-memory socket presence and rate-limiting state. Horizontal scaling requires shared infrastructure to coordinate these operations across backend instances.

---

## Future Improvements

- Image, video, and document messaging.
- Redis-backed Socket.IO adapter for horizontal scaling.
- Distributed rate limiting and presence management.
- Push notifications.
- Message editing and deletion.
- Advanced conversation search.
- Structured application logging and monitoring.
- Continuous integration and regression testing.
- Load testing and performance benchmarking.
- Improved session lifecycle management.

---

## Author

**Chetan Patil**

Computer Engineering Undergraduate | Full-Stack Development | Competitive Programming | System Design

[![GitHub](https://img.shields.io/badge/GitHub-cheyan07-181717?style=for-the-badge&logo=github)](https://github.com/cheyan07)

---

<div align="center">

Built with React, Node.js, MongoDB, and Socket.IO.

If you find this project useful, consider giving the repository a star.

</div>
