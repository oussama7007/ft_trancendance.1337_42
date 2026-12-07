*This project has been created as part of the 42 curriculum by moel-hai, noaziki, oadouz, oait-si-, sellyani.*

# iRent

**Student housing in Morocco: find a home or a roommate and talk directly with the owner. No broker.**

iRent is our ft_transcendence project at 1337 Khouribga, built by a team of five.

## Table of contents

1. [Description](#description)
2. [Instructions](#instructions)
3. [Team information](#team-information)
4. [Project management](#project-management)
5. [Technical stack](#technical-stack)
6. [Database schema](#database-schema)
7. [Features list](#features-list)
8. [Modules](#modules)
9. [Individual contributions](#individual-contributions)
10. [Resources](#resources)
11. [Known limitations](#known-limitations)
12. [More documentation](#more-documentation)

---

## Description

### The problem

A student who moves to a new city in Morocco often pays a broker 300 to 600 DH just to meet an owner. They also spend days searching door to door. Owners have the opposite problem: they rent to people they know nothing about.

We checked this before writing any code, by talking with students and property owners in Khouribga. Our first users are 1337 Khouribga students.

### Our answer

iRent connects students directly with property owners. A student finds an apartment or a room on a live map, talks to the owner in real time and can secure a place before arriving in the city. Before saying yes, the owner can see who they are renting to: a profile, and reviews from people who really rented with that person.

### Key features

- **Map search**: listings and rooms appear on a live Google map as price markers. Filters (city, type, price, bedrooms), sorting and pagination.
- **Interest requests and real-time chat**: a student sends a request about a listing. When the owner accepts, a chat opens. Messages, photos, videos, files and voice messages arrive live, with typing indicator, read receipts and online status.
- **Trust system**: when a rental really happens, the owner and the tenant both confirm a *handshake*. Only then can they review each other, so every review comes from a real rental.
- **Roommates**: post a room in your place or find one, on the same platform and the same map.
- **Accounts**:
  - sign-up with an email code, or with Google
  - two-factor authentication with an authenticator app
  - editable profiles with an avatar, public profile pages
  - friends with online status
- **Owner dashboard**: views, contacts and the most viewed listings over the last 7, 30 or 90 days.
- **Three languages**: English, French and Arabic, with a fully mirrored right-to-left layout in Arabic.
- **Security and operations**: the app is only served over HTTPS (through nginx), and Prometheus and Grafana monitor it.

### How it fits together

```
 Browser (React single-page app)
    |  HTTPS and secure WebSocket on https://localhost:8443
    v
 nginx  (TLS, security headers, http -> https)
    |-- /            -> frontend   (React, served by Vite)
    |-- /api/        -> backend    (NestJS REST API)
    `-- /socket.io/  -> backend    (Socket.IO gateway)
                           |
                           | TypeORM
                           v
                       PostgreSQL 17

 Prometheus  <- backend /metrics, postgres-exporter, node-exporter
 Grafana     <- Prometheus          (http://localhost:3001)
```

Only nginx (port 8443) is reachable from other machines. Grafana (port 3001) and Prometheus only answer on the machine that runs Docker. The backend, the frontend and the database have no published port.

---

## Instructions

### Prerequisites

| What | Notes |
|---|---|
| Docker Engine with the Compose plugin | `docker compose` (Compose v2). We use Docker 29 and Compose 5. |
| GNU make | Optional: every `make` rule is a short `docker compose` command. |
| Google Chrome, latest stable version | The browser we develop and test with. |
| A Google Cloud project | A **Maps JavaScript API** key, a **vector Map ID**, and an **OAuth 2.0 client ID** of type *Web application*. |
| A Gmail account with an app password | Used to send the sign-up, email-change and password-reset codes. |
| openssl | Only to generate the secrets below. |
| Free ports | `8443` (the app), `3001` (Grafana), `9090` (Prometheus, local only). |

### 1. Get the code

```bash
git clone git@github.com:oussama7007/ft_trancendance.1337_42.git
cd ft_trancendance.1337_42
```

### 2. Create the `.env` file

Every service reads one `.env` file at the root of the repository. git ignores it, so never commit real secrets. Start from the example:

```bash
cp .env.example .env
```

Then fill in the values:

| Variable | What to put |
|---|---|
| `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` | The database name, user and password. PostgreSQL creates them on the first start. |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | The same three values as above. |
| `DB_HOST`, `DB_PORT` | Keep `database` and `5432` (the Docker service name and port). |
| `JWT_SECRET` | A long random string, for example the output of `openssl rand -base64 48`. |
| `TOTP_ENCRYPTION_KEY` | Exactly 64 hex characters: `openssl rand -hex 32`. It encrypts the 2FA secrets in the database. |
| `FRONTEND_URL`, `PUBLIC_API_URL`, `VITE_API_URL` | Keep `https://localhost:8443`, `https://localhost:8443/api` and `https://localhost:8443/api`. |
| `MAIL_USER`, `MAIL_PASSWORD` | A Gmail address and an app password for it (Google Account, then Security, then 2-Step Verification, then App passwords). |
| `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID` | The same OAuth client ID twice. In Google Cloud, add `https://localhost:8443` to its *Authorized JavaScript origins*. |
| `VITE_GOOGLE_MAPS_API_KEY` | A key with the Maps JavaScript API enabled. |
| `VITE_GOOGLE_MAPS_MAP_ID` | A **vector** Map ID. The 3D map and our custom markers need it. |
| `GF_SECURITY_ADMIN_USER`, `GF_SECURITY_ADMIN_PASSWORD` | The Grafana login. Always set them: without them Grafana falls back to `admin` / `admin`. |

`GRAFANA_ADMIN_USER` and `GRAFANA_ADMIN_PASSWORD` are still in the example file, but the code no longer reads them. You can leave them as they are.

### 3. Build and start

```bash
make            # same as: docker compose up -d --build
make ps         # all containers should be "running" or "healthy"
```

The first start takes a few minutes. The startup order is:

1. PostgreSQL starts.
2. The backend waits until PostgreSQL is healthy, runs the database migrations, then starts.
3. nginx starts once the backend answers.

### 4. Open the app

| What | Address |
|---|---|
| iRent | **https://localhost:8443** |
| Grafana (dashboards) | http://localhost:3001, with the login from `.env`. Open the **iRent overview** dashboard. |
| Prometheus (targets, alerts) | http://localhost:9090, only from the machine that runs Docker |

The HTTPS certificate is self-signed: it is created when the nginx image is built. The first time, the browser shows a warning. Choose *Advanced*, then *Proceed to localhost*. Plain `http://localhost:8443` is redirected to HTTPS.

### 5. Try it

- **Create an account** with a real email address (you receive a 6-digit code), or sign in with Google.
- **Test the real-time features** (chat, online status, handshake, friends): open a private window, or a second browser profile, with another account.

The site starts empty, with no sample listings or users. Every user and listing comes from the sign-up and the *Add a listing* page.

### Make commands

| Command | What it does |
|---|---|
| `make` (or `make all`, `make up`) | Build the images and start everything in the background |
| `make build` | Only build the images |
| `make ps` (or `make status`) | Show the containers and their state |
| `make logs` | Follow all logs (`make backend` or `make frontend` for one service) |
| `make stop` and `make start` | Stop or start the existing containers |
| `make restart` | `make down`, then `make up`. The database is kept. |
| `make down` | Stop and remove the containers. The database is kept. |
| `make clean` | Like `make down`, and also removes old containers of services that are no longer in `docker-compose.yml`. The database is kept. |
| `make fclean` | Remove the containers, the volumes (**this deletes the database** and the monitoring data) and the images built for the project. Uploaded files stay in `backend/`. |
| `make re` | `make fclean`, then `make up` |
| `make prune` | `make fclean`, then clear Docker's build cache (`docker builder prune -f`) |
| `make help` | List the commands |

### Running the tests

The backend has unit tests written with Vitest. Run them inside the running backend container:

```bash
docker compose exec backend npm test
```

---

## Team information

| Member | Login | Role(s) | Area of responsibility |
|---|---|---|---|
| Oussama Ait Si Hamou | `oait-si-` | **Product Owner**, Developer | Authentication (sign-up, Google sign-in, 2FA), profile, settings, account security, design system |
| Said Ellyani | `sellyani` | **Project Manager**, Developer | Home page, map search, listings search, languages and right-to-left layout, dashboard page, legal pages |
| Oussama Adouz | `oadouz` | **Technical Lead**, Developer | Roommates, listing creation and file upload, analytics backend, monitoring |
| Nouhaila Aziki | `noaziki` | Developer | Real-time chat (WebSockets), interest requests and contact buttons, chat attachments and voice messages, notifications, Makefile |
| Mohamed El haia | `moel-hai` | Developer | Trust system (handshake and reviews), friends, public profile, HTTPS with nginx |

What each role meant for us:

- **Product Owner (oait-si-)**: keeps the product vision and the list of features, decides priorities with the team, checks that finished work matches what users need, and is the contact for evaluators and peers.
- **Project Manager (sellyani)**: organizes our meetings and planning, follows progress and deadlines, and makes sure blockers are raised and solved quickly.
- **Technical Lead (oadouz)**: leads the architecture and stack decisions with the team, keeps the repository and the Docker setup consistent, and reviews the critical changes.
- **Developers (all five of us)**: each of us builds one product area from start to end: the backend module, the database migration, the frontend pages, the translations in three languages, the validation on both sides and the tests. Everyone also reviews other members' pull requests.

---

## Project management

### How we organized the work

- **Split by product area, one owner per area** (see the table above). Each owner built the whole feature: API, database, pages, translations and validation. This way, everybody can explain their part from the database to the screen.
- **Shared parts** were changed by everyone through pull requests: the two frameworks, the ORM, the Docker setup, the translation file and the design system.
- **Three meetings a week** to share progress, blockers and the next tasks, and to agree on anything that touches more than one area.
- **Before coding** we validated the idea with interviews in Khouribga. Then we chose the modules together and gave each one an owner. We wrote this down in a short project proposal.

### Tools

- **GitHub Issues and GitHub Projects** for tasks and bugs: what to do, who does it, and what is done.
- **Git workflow**: `develop` is the integration branch. Every feature has its own branch (`feature/chat`, `feature/frontend`, `feature/profile-settings`, `feature/monitoring`, `feature/roommate`, `feature/dashboard-backend`...). It goes into `develop` through a pull request reviewed by another member. The history runs from September to December 2026, with **more than 25 merged pull requests**.
- **Conventional commit messages** (`feat(chat): ...`, `fix(auth): ...`), so the history says what changed and where.
- **Docker Compose and a Makefile**, so every member runs exactly the same stack with one command.

### Communication

- **Discord** for daily communication between meetings.
- **Our three weekly meetings** for planning and for decisions that affect the whole team.

---

## Technical stack

We use TypeScript from end to end.

### Frontend

| Technology | What we use it for |
|---|---|
| React 19 + TypeScript | Single-page application |
| Vite 8 | Dev server and build tool |
| React Router 7 | Pages and protected routes |
| Tailwind CSS 4 | Styling, plus our own components in `frontend/src/Components/ui` |
| socket.io-client | Chat, presence, notifications and live updates |
| @vis.gl/react-google-maps | Google map with our own HTML markers |
| Recharts | Charts of the owner dashboard |
| validator.js | Form validation in the browser |
| qrcode.react | The 2FA QR code, drawn in the browser |
| Lucide, react-icons | Icons |
| Geist, Noto Sans Arabic | Fonts for Latin and Arabic text |

### Backend

| Technology | What we use it for |
|---|---|
| NestJS 12 on Node.js 24 | REST API split into modules: `auth`, `profile`, `users`, `listings`, `roommates`, `chat`, `friends`, `handshake`, `reviews`, `analytics`, `metrics` |
| Socket.IO 4 (`@nestjs/websockets`) | WebSocket gateway |
| TypeORM | Entities, repositories and 38 versioned migrations |
| class-validator, class-transformer | Validation of every request body, parameter and query |
| bcrypt (cost 12) | Password hashing |
| @nestjs/jwt, cookie-parser | Session as a JWT inside an HttpOnly, Secure cookie |
| google-auth-library | Checks Google ID tokens (OpenID Connect) on the server |
| Node.js `crypto` (AES-256-GCM) | Encrypts the TOTP secrets in the database |
| Multer | File uploads |
| Nodemailer (Gmail) | Verification and reset emails |
| prom-client | `GET /metrics` for Prometheus |
| Vitest | Unit tests |

### Database

**PostgreSQL 17**, accessed through TypeORM.

We chose PostgreSQL because our data is strongly relational: users own listings, a handshake links an owner, a client and a listing, and a review depends on a handshake. PostgreSQL lets the database itself protect these rules with foreign keys and `UNIQUE` and `CHECK` constraints, so a bug in the code cannot break them. Examples:

- one review per person per handshake
- a rating between 1 and 5
- only one friendship row per pair of users, even when both send a request at the same time

It also gives us transactions, enum types, time zone aware dates and expression indexes, and it is free and well supported by TypeORM.

### Infrastructure and services

| Technology | What we use it for |
|---|---|
| Docker Compose | Starts the whole stack with one command |
| nginx 1.28 | HTTPS entry point (TLS) and reverse proxy for the app, the API and the WebSocket. Adds security headers and redirects http to https. |
| Prometheus 3, postgres-exporter, node-exporter | Collects metrics and checks the alert rules |
| Grafana 13 | Dashboards |
| Google Maps Platform, Google Identity Services, Gmail | External services: the map, Google sign-in, and emails |

### Why these choices

- **TypeScript everywhere**: one language for the whole team. Anyone can read and review any part of the project.
- **React**: a component model that fits a page made of cards, drawers and panels. It also has a large ecosystem; we use it for the map and the charts.
- **NestJS**: a clear structure (modules, controllers, services, dependency injection) that lets five people work in parallel without conflicts. Guards and pipes handle authentication and validation in one place, and it has a built-in WebSocket gateway.
- **PostgreSQL and TypeORM**: see above. The migrations are in git, so every member gets the same schema, and schema changes are reviewed like code (`synchronize` is off).
- **Socket.IO** instead of raw WebSockets: rooms per user and per conversation, automatic reconnection, and an easy way to send an event to all of a user's open tabs.
- **JWT in an HttpOnly, Secure cookie**: JavaScript cannot read the token, which protects it from XSS, and it is only sent over HTTPS. A `sessionVersion` stored in the token lets us sign out every session after a password change.
- **nginx in front of everything**: one HTTPS address for the pages, the API and the WebSocket. That means no CORS problems, no mixed content, and the backend is never exposed directly.
- **Tailwind CSS and our own components**: a consistent design system. Its logical classes (`start` / `end`) make the right-to-left layout much easier.

---

## Database schema

All changes to the schema go through **TypeORM migrations** (`backend/src/migrations`). The backend runs them every time it starts (`backend/start.sh`).

The diagram shows **all 20 tables** with every column. Every line is a real foreign key in the database (34 in total).

```mermaid
erDiagram
    user ||--o{ listing : owns
    user ||--o{ listing_uploads : uploads
    listing |o--o{ listing_uploads : "uses the file"
    listing ||--o| roommate_post : "room offer"
    listing ||--o{ listing_views : "is viewed"
    user ||--o{ listing_views : views

    listing ||--o{ handshakes : "deal on"
    user ||--o{ handshakes : "owner or client"
    handshakes ||--o{ reviews : unlocks
    user ||--o{ reviews : "writes or receives"

    user ||--o{ interest_requests : "tenant or owner"
    listing |o--o{ interest_requests : about
    conversations |o--o{ interest_requests : "opened by"

    user ||--o{ conversations : "takes part in"
    conversations ||--o{ messages : contains
    user ||--o{ messages : sends
    listing |o--o{ messages : "shared in"
    messages ||--o{ hidden_messages : "hidden as"
    user ||--o{ hidden_messages : hides
    conversations ||--o{ conversation_mutes : "muted as"
    user ||--o{ conversation_mutes : mutes

    user ||--o{ friendships : "requester or addressee"
    user ||--o{ user_blocks : "blocker or blocked"

    user ||--o| email_change_challenge : "changes email"
    user ||--o| password_reset_token : "resets password"
    user ||--o{ totp_enrollment : "sets up 2FA"
    user ||--o{ totp_login_challenge : "2FA login step"
    user ||--o{ totp_recovery_codes : "2FA recovery"

    user {
        int id PK
        varchar firstName
        varchar lastName
        varchar dateOfBirth
        varchar gender
        varchar email UK
        varchar passwordHash "bcrypt"
        text bio "nullable"
        varchar avatarUrl "nullable"
        varchar linkedin "nullable"
        varchar instagram "nullable"
        varchar facebook "nullable"
        varchar googleId UK "nullable"
        varchar googleEmail "nullable"
        boolean totpEnabled
        text totpSecretEncrypted "AES-256-GCM, nullable"
        varchar totpLastUsedStep "nullable"
        int sessionVersion
    }
    listing {
        int id PK
        int ownerId FK
        varchar ownerName
        varchar type "apartment house studio riad villa"
        varchar cityAr
        varchar cityFr
        varchar cityEn
        varchar titleAr
        varchar titleFr
        varchar titleEn
        text descriptionAr
        text descriptionFr
        text descriptionEn
        varchar district
        varchar districtEnFr
        int price
        int bedrooms
        boolean hasWifi
        varchar imageUrl
        text images "nullable"
        varchar video "nullable"
        double lat
        double lng
    }
    listing_uploads {
        int id PK
        varchar fileName UK
        int ownerId FK
        int listingId FK "null until used"
        timestamptz createdAt
    }
    roommate_post {
        int id PK
        int listingId FK, UK
        int monthlyShare
        int peopleWanted
        varchar genderPreference
        timestamptz createdAt
    }
    listing_views {
        int id PK
        int listingId FK
        int viewerId FK
        timestamptz createdAt
    }
    handshakes {
        int id PK
        int listing_id FK
        int owner_id FK
        int client_id FK
        boolean owner_approved
        boolean client_approved
        timestamptz confirmed_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }
    reviews {
        int id PK
        int handshake_id FK
        int reviewer_id FK
        int reviewed_id FK
        varchar role "owner tenant roommate"
        smallint rating "1 to 5"
        text comment "1 to 500 chars"
        timestamptz created_at
    }
    interest_requests {
        int id PK
        int tenantId FK
        int ownerId FK
        int listingId FK "nullable"
        jsonb listingTitle "nullable"
        enum kind "LISTING or ROOMMATE"
        enum status "PENDING ACCEPTED REJECTED"
        int conversationId FK "nullable"
        timestamp createdAt
        timestamp updatedAt
    }
    conversations {
        int id PK
        int participant_one_id FK
        int participant_two_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    messages {
        int id PK
        int conversation_id FK
        int sender_id FK
        varchar type "text image video audio file"
        text content "max 4000 chars"
        varchar attachment_path "nullable"
        varchar attachment_name "nullable"
        varchar attachment_mime "nullable"
        int attachment_size "nullable"
        int audio_duration "nullable"
        int listing_id FK "nullable"
        jsonb listing_snapshot "nullable"
        timestamptz read_at "nullable"
        timestamptz deleted_at "nullable"
        timestamptz created_at
    }
    hidden_messages {
        int message_id PK, FK
        int user_id PK, FK
        timestamptz created_at
    }
    conversation_mutes {
        int user_id PK, FK
        int conversation_id PK, FK
        timestamptz created_at
    }
    friendships {
        int id PK
        int requester_id FK
        int addressee_id FK
        varchar status "pending or accepted"
        timestamptz created_at
        timestamptz updated_at
    }
    user_blocks {
        int blocker_id PK, FK
        int blocked_id PK, FK
        timestamptz created_at
    }
    email_change_challenge {
        int id PK
        int userId FK, UK
        varchar pendingEmail
        varchar codeHash
        timestamptz expiresAt
        int attempts
    }
    password_reset_token {
        int id PK
        int userId FK, UK
        varchar tokenHash
        varchar grantHash "nullable"
        timestamptz expiresAt
        int attempts
        boolean used
        timestamptz createdAt
    }
    totp_enrollment {
        int id PK
        int userId FK
        text secretEncrypted
        varchar tokenHash UK
        timestamptz expiresAt
        int attempts
    }
    totp_login_challenge {
        int id PK
        int userId FK
        varchar tokenHash UK
        timestamptz expiresAt
        int attempts
    }
    totp_recovery_codes {
        int id PK
        int userId FK
        varchar codeHash
        boolean used
        timestamptz usedAt "nullable"
    }
    registration_session {
        int id PK
        uuid token UK
        varchar firstName
        varchar lastName
        varchar dateOfBirth
        varchar gender
        varchar email "nullable"
        varchar googleId "nullable"
        varchar verificationCode "hashed, nullable"
        timestamp verificationCodeExpiresAt "nullable"
        int verificationAttempts
        boolean isVerified
    }
```

`registration_session` has no foreign key: it holds a sign-up in progress, before the user exists.

### All tables

| Table | What it stores | Key fields and rules |
|---|---|---|
| `user` | Accounts | `email` unique, `passwordHash` (bcrypt), `googleId` unique, `totpSecretEncrypted`, `sessionVersion` |
| `listing` | Homes to rent | `ownerId` → `user` (cascade), every text in Arabic, French and English, `price`, `bedrooms`, `lat` / `lng` |
| `roommate_post` | A room offered in a listing | `listingId` → `listing`, unique (one post per listing) |
| `interest_requests` | "I am interested" requests from a student to an owner | `kind` (`LISTING`, `ROOMMATE`), `status` (`PENDING`, `ACCEPTED`, `REJECTED`), `conversationId` once accepted, `listingId` → `listing` (set to null if the listing is deleted, `listingTitle` keeps its name) |
| `conversations` | One chat between two users | `CHECK participant_one_id <> participant_two_id` |
| `messages` | Chat messages and attachments | `type` in (`text`, `image`, `video`, `audio`, `file`), content ≤ 4000 chars, `read_at`, `deleted_at`, `listing_id` → `listing` (set to null if the listing is deleted) |
| `hidden_messages` | Messages someone deleted "for me" | primary key (`message_id`, `user_id`) |
| `user_blocks` | Users blocked in the chat | primary key (`blocker_id`, `blocked_id`), `CHECK blocker_id <> blocked_id` |
| `conversation_mutes` | Muted conversations | primary key (`user_id`, `conversation_id`) |
| `handshakes` | The two-sided rental confirmation | `UNIQUE (listing_id, client_id)`, `CHECK owner_id <> client_id`, `confirmed_at` set when both approved |
| `reviews` | Reviews unlocked by a handshake | `UNIQUE (handshake_id, reviewer_id)`, `CHECK rating BETWEEN 1 AND 5`, comment 1 to 500 chars, `reviewer_id <> reviewed_id`, `role` in (`owner`, `tenant`, `roommate`) |
| `friendships` | Friend requests and friends | unique index on `(LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id))`, `status` in (`pending`, `accepted`) |
| `listing_views` | One row per listing view, for the dashboard | index on (`listingId`, `createdAt`) |
| `listing_uploads` | Who uploaded each listing photo or video | `fileName` unique, `ownerId` → `user`, `listingId` → `listing` (null until a listing uses the file, so a file can only be used once, by its owner) |
| `registration_session` | A sign-up in progress, before the account exists | `token` (uuid, unique), hashed verification code, expiry, attempt counter |
| `totp_enrollment` | A 2FA setup in progress | encrypted secret, `tokenHash` unique, expiry, attempts |
| `totp_login_challenge` | The second login step when 2FA is on | `tokenHash` unique, expiry, attempts |
| `totp_recovery_codes` | One-time 2FA recovery codes | `codeHash`, `used`, `usedAt` |
| `password_reset_token` | A password reset in progress | `userId` unique, `tokenHash`, expiry, attempts, `used` |
| `email_change_challenge` | An email change in progress | `userId` unique, `pendingEmail`, `codeHash`, expiry, attempts |

Almost every table that points to `user` uses `ON DELETE CASCADE`, so deleting an account leaves no orphan rows. The only foreign key without an `ON DELETE` rule is `handshakes.listing_id`: deleting a listing first checks for reviews, then deletes its handshakes, then the listing, in one transaction. The SMS 2FA tables and columns were dropped by a migration when we replaced SMS with TOTP.

---

## Features list

| Feature | What it does | Member(s) |
|---|---|---|
| Sign-up | Steps with an email verification code (6 digits, valid 5 minutes, stored hashed). Strong password rule (8 to 64 characters, lowercase, uppercase, number, symbol). | oait-si- |
| Sign-in and sessions | Email and password login. The JWT is kept in an HttpOnly, Secure cookie for 7 days. Changing or resetting the password signs out the other sessions. | oait-si- |
| Google sign-in | Sign in or sign up with Google, and link a Google account to an existing account (asks for the current password) | oait-si- |
| Two-factor authentication | Authenticator app (TOTP) with a QR code, 8 single-use recovery codes, and a 2FA step at login | oait-si- |
| Password reset and email change | Codes sent by email, with expiry, attempt limits and a waiting time before a new code | oait-si- |
| My profile and settings | Edit names, bio and social links, upload an avatar (initials by default), security settings | oait-si- (chat settings: noaziki) |
| Public profile | `/users/:id`: another user's name, age, bio, avatar and reviews. Never their email. | moel-hai |
| Home and map search | Search by city (in any of the 3 languages), type and price, with city suggestions. The map follows the search and geolocation finds the nearest city. | sellyani |
| Listings page | Cards, filters, sorting and 12 listings per page. The search is kept in the URL, so refresh and the back button keep it. | sellyani |
| Listing details | A drawer with a photo slider, description, owner and contact button. Your own listings are marked. | sellyani |
| Add a listing | A form with up to 9 photos or videos and a position picked on the map | oadouz |
| Delete a listing | Owners can delete their listings and the photos are removed. A listing with reviews is kept to protect the history. | sellyani |
| Roommates | Post a room (share of the rent, people wanted, gender preference) and search by city, budget and gender. Rooms appear on the home map. | oadouz (contact flow: noaziki, moel-hai) |
| Interest requests | Contact an owner about a home, or the person who posted a room. They accept or decline from the notifications menu, and the chat opens when they accept. Owners also see on their profile who is interested in their homes. | noaziki |
| Real-time chat | Messages, typing indicator, online status and last seen, read receipts, unread counters, emojis, a sound and desktop notifications, and a listing card inside the conversation. Names and photos change live. | noaziki |
| Attachments and voice messages | Images, videos (up to 25 MB, played in the chat), files and voice messages, up to 10 files at once. Voice messages have a waveform player and a speed control. Upload progress, a 200 MB storage quota per user, and a storage manager in the settings. | noaziki |
| Chat safety | Delete for me or for everyone, block, mute, rate limits (30 messages per minute). Two clicks at the same time never create two chats or two requests, and a password change closes the chat in the other sessions. | noaziki |
| Handshake | In the chat header, the owner and the tenant both confirm that the rental happened. The button updates live on both sides. | moel-hai |
| Reviews | After a confirmed handshake: 1 to 5 stars and a comment, owner ↔ tenant and roommate ↔ roommate, one review per person per handshake. Average and list on the profile. | moel-hai |
| Friends | Search people, send, accept, reject or cancel requests, remove friends. Live online dot and avatars. Blocked users are hidden, and a button opens the chat with a friend. | moel-hai (blocking and the chat button: noaziki) |
| Owner dashboard | Views, contacts and active listings, with the change from the previous period. Views per day chart, top listings, 7 / 30 / 90 days. | sellyani (page), oadouz (API) |
| Languages and RTL | English, French and Arabic everywhere, a language switcher, and a fully mirrored layout in Arabic | sellyani, with every member for their own pages |
| Privacy Policy and Terms of Service | Real content in 3 languages, linked from the footer | sellyani |
| Design system | Colors, typography, icons and 11 reusable components | oait-si- |
| HTTPS | nginx with TLS in front of the whole app. Backend and database ports are closed, and the cookie is only sent over HTTPS. | moel-hai |
| Monitoring | Metrics from the API, the database and the host, a Grafana dashboard, and alert rules | oadouz |
| Docker and Makefile | The whole stack with one command | whole team (Makefile: noaziki) |

---

## Modules

### Point calculation

| # | Module (name in the subject) | Type | Points | Member(s) |
|---|---|---|---|---|
| 1 | Use a framework for both the frontend and backend (React + NestJS) | Major | 2 | whole team |
| 2 | Implement real-time features using WebSockets (Socket.IO) | Major | 2 | noaziki |
| 3 | Allow users to interact with other users (chat, profile, friends) | Major | 2 | noaziki, oait-si-, moel-hai |
| 4 | Standard user management and authentication | Major | 2 | oait-si-, moel-hai |
| 5 | Monitoring system with Prometheus and Grafana | Major | 2 | oadouz |
| 6 | Module of choice: interactive map-based search | Major | 2 | sellyani (rooms on the map: oadouz) |
| 7 | Use an ORM for the database (TypeORM) | Minor | 1 | whole team |
| 8 | Custom-made design system with reusable components | Minor | 1 | oait-si- |
| 9 | Advanced search with filters, sorting and pagination | Minor | 1 | sellyani |
| 10 | File upload and management system | Minor | 1 | oadouz, oait-si-, noaziki |
| 11 | Support for multiple languages (3 languages) | Minor | 1 | sellyani, whole team |
| 12 | Right-to-left (RTL) language support | Minor | 1 | sellyani, whole team |
| 13 | Remote authentication with OAuth 2.0 (Google) | Minor | 1 | oait-si- |
| 14 | Complete 2FA system | Minor | 1 | oait-si- |
| 15 | User activity analytics and insights dashboard | Minor | 1 | sellyani, oadouz |
| 16 | Module of choice: trust system (handshake and verified reviews) | Minor | 1 | moel-hai |

**6 Major × 2 = 12 points, 10 Minor × 1 = 10 points. Total: 22 points.** The mandatory part needs 14 points. The modules beyond 14 are our bonus modules, and the subject counts at most 5 bonus points.

### Why and how, module by module

#### 1. Framework for frontend and backend (Major)
- **Why**: a clear structure for a five-person team, and one language (TypeScript) on both sides.
- **How**: React 19 + Vite on the frontend. NestJS 12 on the backend, with one module per product area, each with a controller, a service, DTOs and entities.

#### 2. Real-time features using WebSockets (Major)
- **Why**: a chat, online status and notifications are useless if you have to refresh the page.
- **How**:
  - A Socket.IO gateway in `backend/src/chat/chat.gateway.ts`. It authenticates each connection with the session cookie and puts every socket in a room for its user, so all the tabs of a user get the events.
  - Events: `newMessage`, `typing`, `messagesRead`, `presence`, `incomingInterestRequest`, `handshakeChanged`, `friendsChanged`, `friendPresence`, `peerUpdated`, `blockChanged`, `muteChanged` and more.
  - Disconnections are handled: a user goes offline (with a *last seen* time) only when their last tab closes, and the client reconnects by itself.
  - Typing events and messages are rate-limited.

#### 3. Allow users to interact with other users (Major)
- **Why**: renting is a conversation between people who need to trust each other.
- **How**:
  - **Chat** (noaziki): send and receive messages in real time, with history, attachments and read receipts. A chat can start from a home, a room post or the friends list.
  - **Profile system**: your own profile (oait-si-), and a public profile page `/users/:id` that shows a user's information and reviews but never their email (moel-hai).
  - **Friends system** (moel-hai): add, accept, reject, cancel and remove friends, and see the friends list.

#### 4. Standard user management and authentication (Major)
- **Why**: every feature of iRent depends on knowing who the user is.
- **How**:
  - **Profile update**: names (letters only), bio and social links, validated on both sides (oait-si-).
  - **Avatar**: upload (5 MB maximum, image types only), with the user's initials as the default avatar (oait-si-).
  - **Friends and online status**: a live green dot, updated through the WebSocket (moel-hai).
  - **Profile pages**: `/profile` for yourself and `/users/:id` for others (oait-si-, moel-hai).

#### 5. Monitoring system with Prometheus and Grafana (Major)
- **Why**: we want to know that the backend and the database are up and fast, and find out *before* a user complains.
- **How** (oadouz):
  - Prometheus collects metrics every 15 seconds from three sources:
    - the backend's own `GET /metrics` (a middleware counts and times every request by route pattern and status)
    - `postgres-exporter` for the database
    - `node-exporter` for the host
  - `monitoring/prometheus/alerts.yml` has 5 alert rules: backend down, database down, high error rate, slow requests, host memory almost full.
  - The *iRent overview* dashboard and the data source are provisioned from files in the repository.
  - Grafana requires a login, has no anonymous access and no self sign-up. Prometheus only listens on localhost.
  - Details: [docs/README-monitoring.md](docs/README-monitoring.md).

#### 6. Module of choice: interactive map-based search (Major)

**Why we chose it.** Renting is about location. A student who is still in another city cannot judge a district name and a price from a list. They need to see where the place is: near the school, near the city center, or far from everything. The map is the main way to search on iRent, so it sits on the home page, next to the search.

**Technical challenges.**
- **Custom markers**: a 3D *vector* Google map (it needs a Map ID) with our own HTML price markers (Advanced Markers) instead of the default pins, for listings and for rooms.
- **Map and search stay in sync**: the markers are exactly the results of the API. Typing a city moves the camera, and one resolved city drives the map, the listings and the URL together.
- **Geolocation**: the browser position finds the nearest supported city and centers a 3D view on it. Without permission, the map shows the whole of Morocco.
- **Real positions**: each marker sits at the exact latitude and longitude saved with the listing in the database, so listings of the same city show at their real places, apart from each other.
- **Graphics card check**: the 3D vector map is used only when the browser has a real graphics card. Otherwise Google shows the flat map, with no console error.
- **No map keys**: when the Google Maps key or Map ID is missing, the page shows a message in place of the map, with no console error.
- **One details view**: a marker opens the same details drawer as a card, with the same contact flow. The search fields suggest cities in the three languages.
- **Language independence**: the map works in all three languages and in the right-to-left layout.

**Value for the project.** A student in Casablanca can see in a few seconds where the rooms near 1337 Khouribga are and what they cost, and contact the owner from the marker. Without the map, iRent would be one more list of ads.

**Why it deserves Major status.** It combines an external mapping API, custom marker rendering on a vector map, browser geolocation, and state shared between the map, the filters, the URL and the details drawer, with server-side filtering behind it. It is separate from the *Advanced search* Minor module (number 9), which covers the list of results: filters, sorting and pages. The map module is the geographic side of the search, built on top of it. Its size and complexity are comparable to the other Major modules. Details: [docs/README-ellyani.md](docs/README-ellyani.md).

#### 7. ORM (Minor)
- **Why**: no hand-written SQL strings, and a schema that lives in git.
- **How**: TypeORM entities and repositories, 38 migrations run at startup, `synchronize` off. Queries use bound parameters, so user input is never concatenated into SQL.

#### 8. Custom-made design system (Minor)
- **Why**: five people building pages need the same buttons, inputs and colors, or the site looks like five sites.
- **How** (oait-si-):
  - 11 reusable components in `frontend/src/Components/ui`: alert, avatar, badge, button, card, checkbox, dialog, input, label, select, textarea. They are used across the app.
  - A color palette and typography (Geist, and Noto Sans Arabic for Arabic) defined in `index.css`.
  - Lucide icons.
  - Documentation: [frontend/docs/design-system.md](frontend/docs/design-system.md).

#### 9. Advanced search with filters, sorting and pagination (Minor)
- **Why**: sending every listing to the browser does not scale. The server should only send the page the user is looking at.
- **How** (sellyani):
  - `GET /listings` accepts these parameters, and the backend validates every one of them:
    - filters: city (searched in the 3 languages), type, `minPrice` and `maxPrice`, `minBedrooms`
    - sorting: `sortBy` and `sortOrder`
    - pages: `page` and `limit`
  - One SQL query does the filtering, the sorting and the paging, and returns `{ data, meta }`.
  - Every sort also uses the `id`, so the pages stay stable.
  - The filters, the sort and the page are kept in the URL.

#### 10. File upload and management system (Minor)
- **Why**: a housing platform needs photos, and a chat needs files.
- **How**:
  - **Listing photos and videos** (oadouz): up to 9 files of up to 50 MB each, an allowed-type list, and random file names.
  - **Avatars** (oait-si-): images up to 5 MB.
  - **Chat attachments** (noaziki):
    - images (5 MB), videos (25 MB), voice messages (3 MB, 2 minutes) and documents (10 MB), up to 10 files at once
    - the type and size are checked in the browser *and* on the server, which also reads the file content
    - files are stored outside the public folder and served only to the two people in the conversation
    - previews for images, videos and audio, and a real upload progress bar
    - a 200 MB quota per user
    - the user can delete a file, and it is removed from the server once both people have deleted it
    - unit tests cover these checks: an HTML file renamed to `.png` is refused, and Arabic or French file names are kept

#### 11. Multiple languages (Minor)
- **Why**: our users in Morocco speak Arabic, French and English.
- **How**:
  - One typed dictionary (`frontend/src/translations.ts`) with the same keys in the three languages. The build fails if a key is missing.
  - A language switcher in the navbar. The choice is saved, and the first visit uses the browser language.
  - No text is written directly in the pages. Each member translated their own pages.

#### 12. Right-to-left support (Minor)
- **Why**: Arabic is read from right to left, so the whole layout must mirror, not only the text.
- **How**:
  - `<html dir="rtl">` in Arabic.
  - Logical CSS (`start` / `end`) everywhere, plus `rtl:` variants for special cases: arrows, drawers, hover motion and chart axes.
  - Switching between LTR and RTL needs no reload.

#### 13. Remote authentication with OAuth 2.0 (Minor)
- **Why**: many students already have a Google account, and signing in with it is faster and avoids one more password.
- **How** (oait-si-):
  - The Google Identity Services button gives an ID token. This is OpenID Connect, which is built on top of OAuth 2.0.
  - The backend checks the token's signature and audience with `google-auth-library` before trusting it.
  - A new Google user can sign up. An existing user can link Google after typing their current password.
  - 2FA still applies to Google sign-in.

#### 14. Complete 2FA system (Minor)
- **Why**: accounts hold private conversations and rental history.
- **How** (oait-si-):
  - TOTP (RFC 6238), compatible with Google Authenticator, Microsoft Authenticator and similar apps.
  - Setup with a QR code drawn in the browser, then confirmation with a first code.
  - The secret is encrypted with AES-256-GCM in the database. A code cannot be used twice.
  - The login challenge has an expiry and an attempt limit.
  - 8 recovery codes, stored hashed and usable once. 2FA can be turned off, and the recovery codes can be regenerated.

#### 15. User activity analytics and insights dashboard (Minor)
- **Why**: an owner wants to know if people look at their listings and contact them.
- **How**:
  - The backend (oadouz) records a view when a signed-in user opens a listing.
  - `GET /analytics?range=7d|30d|90d` returns views, contacts and active listings, the same numbers for the previous period, the views per day and the top listings.
  - The page `/dashboard` (sellyani) shows them with Recharts, in three languages and in RTL.

#### 16. Module of choice: trust system, handshake and verified reviews (Minor)

**Why we chose it.** In housing, fake or unfair reviews are the main problem: anyone can rate an owner they never rented from. Our rule is simple: **only people who really rented together can review each other**. This is also what lets a student trust an owner without a broker.

**Technical challenges.**
- **A two-sided handshake.** The owner and the tenant each approve, and the rental is confirmed (`confirmed_at`) only when both have approved. The rules are:
  - the owner is the real owner of the listing, read from the database
  - the tenant is the logged-in user, read from the session cookie, never from the request body
  - approving is only possible after the owner accepted the tenant's interest request
  - there is one handshake per listing and tenant
- **Reviews only after a confirmed handshake**, with roles: owner → tenant, tenant → owner, and roommate ↔ roommate for people who share a roommate post.
- **Rules in two places**: the service checks them, and the database enforces them too, so even a bug cannot create bad data:
  - `UNIQUE (listing_id, client_id)`
  - `UNIQUE (handshake_id, reviewer_id)`
  - `CHECK rating BETWEEN 1 AND 5`, comment length, reviewer ≠ reviewed, owner ≠ client
- **Real time**: the handshake button updates live for both people through the Socket.IO gateway (`handshakeChanged`).
- **History is kept**: a listing that has reviews cannot be deleted.

**Value for the project.** Owners see real feedback on a student before accepting them, and students see the rating and reviews of an owner. Trust comes from the platform, not from a broker. This is the core promise of iRent.

**Why it deserves Minor status.** It is more than a CRUD feature: it has a two-sided state machine, integrity enforced by the database, rules about roles and order, and real-time updates. But it builds on the chat, the listings and the profiles that already exist, and adds two tables and their screens. That is smaller than a Major module, so we claim it as Minor.

---

## Individual contributions

The commit history shows everyone's work: `git log --author=<name>`.

### Oussama Ait Si Hamou (oait-si-): Product Owner, Developer

**Built**
- The backend's PostgreSQL and TypeORM setup, and the first migration.
- The whole authentication system:
  - sign-up in steps with an email code
  - login and the JWT cookie session
  - password reset and email change with codes
  - signing out the other sessions after a password change
- Google sign-in and account linking with OpenID Connect ID tokens.
- TOTP two-factor authentication with recovery codes.
- The profile and settings pages (backend and frontend) and the avatar upload.
- The design system: 11 reusable components, the palette and the typography.
- A large cleanup at the end: one exception filter for expected errors, one `api()` function for the frontend calls, and shared validation rules.

**Challenges and solutions**
- **SMS two-factor authentication** needed an external SMS provider and added a second login path that nobody used. It was replaced with TOTP, which works offline after setup in any authenticator app. The secrets are encrypted at rest, and a code cannot be reused.
- **Google account linking**: linking by email would let someone take over an iRent account whose email matches their Google email. The backend now checks every ID token itself (signature, issuer, audience, expiry). It links only by Google's stable account id (`sub`), and only after the user types their current password.
- **The password reset crashed (500)** when a field was missing. Every DTO now has validation decorators.
- **Expected errors filled the browser console** (wrong password, wrong code). They now come back as clear error codes through one exception filter, so the console stays clean.
- **Old sessions stayed valid after a password change.** A `sessionVersion` inside the token fixed it: changing the password signs out every other session.

### Said Ellyani (sellyani): Project Manager, Developer

**Built**
- The start of the frontend: React, Vite, Tailwind and its Docker setup.
- The home page with the search panel and the map.
- The listings page with filters, sorting, pagination and the details drawer.
- The `GET /listings` API and its migrations.
- The three languages and the right-to-left layout.
- The Privacy Policy and Terms of Service pages.
- The analytics dashboard page.
- The navbar and the footer.
- Deleting listings.

**Challenges and solutions** (more in [docs/README-ellyani.md](docs/README-ellyani.md))
- **The backend crashed at startup** because PostgreSQL was not ready yet. A healthcheck on the database now makes the backend wait for it.
- **The search was lost** when changing page, refreshing or going back. The filters, the sort and the page now live in the URL.
- **The Arabic layout did not mirror**: only the text direction changed. Fixed sides (`left` / `right`) were replaced with logical CSS (`start` / `end`) and `rtl:` variants.
- **Pages were unstable** when many listings had the same price: a listing could appear on two pages. Every sort now also uses the `id`.
- **Sample listings pointed to owners who did not exist.** A migration creates four demo owners and adds the foreign key.
- **Map console warnings**: Google warned when the map was flat (no graphics card, or the location was blocked) but we still sent a tilt. The map now asks for 3D only when a real graphics card exists, and sends the tilt only once Google confirms a vector map.

### Oussama Adouz (oadouz): Technical Lead, Developer

**Built**
- The roommates feature: posts saved in the database, search by city, budget and gender, posting steps, and rooms on the home map.
- The listing creation API and page, with photo and video upload and a position picked on the map.
- The analytics backend that records listing views.
- The whole monitoring module:
  - request metrics in the backend
  - Prometheus with exporters and alert rules
  - Grafana with a provisioned dashboard and a login

**Challenges and solutions**
- **Too many time series**: labelling metrics with real URLs (`/listings/42`) would create one series per id. The metrics use route patterns (`/listings/:id`) as labels, and unknown routes are grouped.
- **The same dashboards on every machine**: the Grafana data source and dashboard are files in git, loaded automatically at start. Nobody has to click them together by hand.
- **Alerts must not depend on Grafana**: the alert rules live in Prometheus, so they keep working even when Grafana is stopped.
- **Uploads are a security risk.** Files are limited in number, size and type, and saved under random names.

### Nouhaila Aziki (noaziki): Developer

**Built**
- The chat, from the first screen to the final version:
  - the NestJS chat API, its database tables and migrations, and the Socket.IO gateway
  - online status with last seen, typing, read receipts and unread counters
  - images, videos, files and voice messages, up to 10 files at once
  - voice messages with a waveform player, a speed control and a live recording meter
  - emojis, a notification sound and desktop notifications
  - delete for me or for everyone, blocking and muting
  - upload progress, the storage quota and the storage manager in the settings
  - the chat texts in English, French and Arabic
- Interest requests, which is how a chat starts:
  - the contact button on a home and on a room post
  - accept and decline in the notifications menu, live on both sides
  - the list of interested people on an owner's profile
- The chat's links with the other features:
  - a block also hides the friend and stops friend requests
  - a button in the friends list opens the chat
  - new names and photos show up live in the chat
  - an accepted request is kept for each home, which the handshake needs
- Unit tests for the file checks, the rate limiter and the id checks.
- The Makefile.

**Challenges and solutions**
- **Reliable presence and read receipts**: a user with several tabs must not appear offline when one tab closes, and read ticks must stay right even when a message copy arrives late. The server tracks every socket of each user and sends events to one room per user, so all tabs stay in sync.
- **Securing the chat files.** Attachments are stored outside the public folder and checked by size, declared type *and* real content. They are served only to the two people in the conversation, and a file is removed from the server only when both have deleted it. File names keep their Arabic or French letters but lose path parts and hidden direction characters.
- **Two clicks at the same time** could open two chats with the same person, or send the same request twice. Unique indexes in the database refuse the second row, and the second click gets the chat or the request that the first one created.
- **Old sessions kept their live chat.** After a password change, or once the cookie had expired, a socket could stay connected. The gateway now checks the cookie like the HTTP guard does (signature, expiry and session version), and a password change closes the chat in the other sessions.
- **A block must count everywhere**, not only in the chat. A blocked friend disappears from the friends list, friend requests between the two stop, and the contact button shows the block. The friend comes back after an unblock.
- **Abuse and storage**: rate limits for messages, uploads and typing events, and a 200 MB quota per user with a page to free space. The "too fast" message shows before the server refuses, so no error lands in the browser console.
- **A responsive, right-to-left chat** on phones, tablets and desktops, with arrows that follow the language.

### Mohamed El haia (moel-hai): Developer

**Built**
- The trust system:
  - the handshake API and button, updated live in the chat header
  - the reviews API and interface: stars, comments, rating summary, review tabs
  - the database rules for both
- The friends system: the API, the friends panel, search, requests, a live online dot and avatars.
- The public profile endpoint and page `/users/:id`.
- HTTPS for the project:
  - nginx with a self-signed certificate
  - the backend and frontend ports closed
  - the cookie only sent over HTTPS
  - http redirected to https
  - security headers

**Challenges and solutions**
- **A handshake must reflect a real rental.** The first version did not use the real listing owner or the logged-in user. Now:
  - the owner is read from the listing and the client from the login cookie
  - approving is only allowed after the owner accepted the interest request
  - the database allows one handshake per listing and client
- **One chat, several listings**: two people can talk about more than one home, so the handshake now works for every listing discussed in a conversation.
- **Two friend requests at the same time** could create two rows. A unique index on the *pair* of users (`LEAST`, `GREATEST`) makes the second request fail cleanly with a conflict.
- **Too-large ids returned a server error (500)**: PostgreSQL integers stop at 2,147,483,647. A shared `IdPipe` rejects bigger ids with a 400 error.
- **Mixed content and exposed ports**: nginx in front gives one HTTPS address for the pages, the API and the WebSocket.

---

## Resources

### Documentation and references

- **Frontend**
  - [React](https://react.dev/)
  - [Vite](https://vite.dev/guide/)
  - [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html)
  - [React Router](https://reactrouter.com/)
  - [Tailwind CSS](https://tailwindcss.com/docs)
  - [Recharts](https://recharts.org/)
- **Backend**
  - [NestJS documentation](https://docs.nestjs.com/), especially [Guards](https://docs.nestjs.com/guards), [Validation](https://docs.nestjs.com/techniques/validation) and [Gateways](https://docs.nestjs.com/websockets/gateways)
  - [TypeORM](https://typeorm.io/)
  - [Socket.IO v4](https://socket.io/docs/v4/) and [Rooms](https://socket.io/docs/v4/rooms/)
  - [Nodemailer](https://nodemailer.com/)
- **Database**
  - [PostgreSQL 17 documentation](https://www.postgresql.org/docs/17/)
  - [Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)
- **Maps**
  - [Maps JavaScript API](https://developers.google.com/maps/documentation/javascript)
  - [Advanced Markers](https://developers.google.com/maps/documentation/javascript/advanced-markers/overview)
  - [vis.gl react-google-maps](https://visgl.github.io/react-google-maps/)
- **Authentication and security**
  - [Google Identity Services](https://developers.google.com/identity/gsi/web/guides/overview)
  - [Verify the Google ID token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)
  - [RFC 6238, TOTP](https://datatracker.ietf.org/doc/html/rfc6238)
  - [RFC 4226, HOTP](https://datatracker.ietf.org/doc/html/rfc4226)
  - OWASP cheat sheets: [Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [File Upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
  - [MDN: Set-Cookie (HttpOnly, Secure, SameSite)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie)
- **Languages and RTL**
  - [W3C: structural markup and right-to-left text](https://www.w3.org/International/questions/qa-html-dir)
  - [MDN: CSS logical properties](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_logical_properties_and_values)
- **DevOps**
  - [Docker Compose](https://docs.docker.com/compose/)
  - [Control startup order](https://docs.docker.com/compose/how-tos/startup-order/)
  - [nginx SSL module](https://nginx.org/en/docs/http/ngx_http_ssl_module.html)
  - [nginx WebSocket proxying](https://nginx.org/en/docs/http/websocket.html)
- **Monitoring**
  - [Prometheus](https://prometheus.io/docs/introduction/overview/)
  - [Alerting rules](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/)
  - [prom-client](https://github.com/siimon/prom-client)
  - [Grafana provisioning](https://grafana.com/docs/grafana/latest/administration/provisioning/)
- **Teamwork**
  - [Conventional Commits](https://www.conventionalcommits.org/)

### How we used AI

We used AI assistants (chat tools) mainly as a **learning aid**, in the same way we used the documentation above:

- **Understanding new topics** before we implemented them: NestJS guards and pipes, TypeORM migrations, Socket.IO rooms, TOTP, OpenID Connect ID tokens, Prometheus metrics and alert rules, right-to-left layouts.
- **Understanding error messages** while debugging: TypeScript errors, Docker networking, CORS.
- **Reviewing our code** before the evaluation, to find possible bugs and security problems. Every finding was checked against our code, and every fix was reviewed and tested by the member who owns that part.
- **Organizing and proofreading our documentation**, including this README.

Every member is responsible for the code of their own area: they read it, tested it and can explain it. When an AI answer and the official documentation disagreed, we followed the documentation.

---

## Known limitations

- **Self-signed certificate**: the browser shows a warning the first time.
- **External services**: the sign-up and reset emails need a Gmail app password, and the map and Google sign-in need Google keys. Without them, those features do not work.
- **Map labels**: the street and city names drawn by Google Maps use Google's own language, not our translations.
- **Development servers**: the frontend runs on the Vite development server behind nginx. That is fine for the evaluation, but it is not an optimized production build.
- **Grafana and Prometheus are for the team only**: Grafana uses plain HTTP on port 3001 with a login, and Grafana and Prometheus only listen on localhost. Alerts are shown in Prometheus and Grafana but are not sent by email or chat.

---

## More documentation

- [docs/README-ellyani.md](docs/README-ellyani.md): listings, search, map, dashboard, languages (sellyani)
- [docs/README-monitoring.md](docs/README-monitoring.md): monitoring with Prometheus and Grafana (oadouz)
- [docs/README-auth-security.md](docs/README-auth-security.md): profile, settings, 2FA and Google sign-in changes, with flow diagrams (oait-si-)
- [oussamareadme.md](oussamareadme.md): how the authentication works, step by step (oait-si-)
- [frontend/docs/design-system.md](frontend/docs/design-system.md): the design system (oait-si-)
