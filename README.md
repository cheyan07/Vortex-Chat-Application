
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
[![Redux](https://img.shields.io/badge/Redux_Toolkit-764ABC?style=for-the-badge&logo=redux&logoColor=white)](https://redux-toolkit.js.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![DaisyUI](https://img.shields.io/badge/DaisyUI-1AD1A5?style=for-the-badge&logo=daisyui&logoColor=white)](https://daisyui.com/)
[![Cloudinary](https://img.shields.io/badge/Cloudinary-3448C5?style=for-the-badge&logo=cloudinary&logoColor=white)](https://cloudinary.com/)

</div>

---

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

```env
PORT=8080
NODE_ENV=development

CLIENT_URL=http://localhost:3000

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

### 8. Create a Production Build

From the `frontend` directory:

```bash
npm run build
```

Vite generates the production frontend assets in the `dist` directory.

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

---

## Author

**Chetan Patil**

Computer Engineering Undergraduate


[![GitHub](https://img.shields.io/badge/GitHub-cheyan07-181717?style=for-the-badge&logo=github)](https://github.com/cheyan07)

---

<div align="center">

Built with React, Vite, Node.js, MongoDB, and Socket.IO.

If you find this project useful, consider giving the repository a star.

</div>
