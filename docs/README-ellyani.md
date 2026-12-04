<div align="center">

<img src="../frontend/public/favicon.svg" width="84" alt="iRent logo" />

# iRent: listings, search, map and dashboard

**My part of the project, explained simply.**

**Said Ellyani** (`sellyani`) · Frontend developer and listings API

![React](https://img.shields.io/badge/React-19-1e3a5f?logo=react&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-API-1e3a5f?logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-1e3a5f?logo=postgresql&logoColor=white)
![TypeORM](https://img.shields.io/badge/TypeORM-ORM-f4845f)
![Tailwind](https://img.shields.io/badge/Tailwind_CSS-4-f4845f?logo=tailwindcss&logoColor=white)
![Google Maps](https://img.shields.io/badge/Google_Maps-API-f4845f?logo=googlemaps&logoColor=white)

</div>

---

## Contents

1. [What I built](#1-what-i-built)
2. [My modules (9 points)](#2-my-modules-9-points)
3. [How the pieces talk](#3-how-the-pieces-talk)
4. [Database](#4-database)
5. [The listings API](#5-the-listings-api)
6. [Deleting a listing](#6-deleting-a-listing)
7. [The frontend, page by page](#7-the-frontend-page-by-page)
8. [Languages and right-to-left](#8-languages-and-right-to-left)
9. [Design](#9-design)
10. [How to see my work](#10-how-to-see-my-work)
11. [How I tested it](#11-how-i-tested-it)
12. [Problems I met and how I solved them](#12-problems-i-met-and-how-i-solved-them)
13. [Limits](#13-limits)

---

## 1. What I built

I started the frontend of the project (React, Vite, Tailwind, Docker) and I built everything around **finding a home**: searching, the map, the listings, the details of a listing and the owner's dashboard. On the backend I wrote the listings API and its table.

| Side | What |
|------|------|
| 🏠 **Home page** | search panel, city suggestions while typing, map with price markers, featured listings |
| 📋 **Listings page** | cards, filters, sorting, pages; everything is kept in the URL |
| 🪟 **Details drawer** | photo slider, description, owner, contact button, delete button for my own listings |
| 📊 **Dashboard** | views, contacts and active listings for 7, 30 or 90 days, a chart, the top listings |
| 🌍 **Languages** | Arabic, French and English, the whole page mirrors in Arabic |
| 🧭 **Layout** | navbar, footer, logo, privacy policy and terms of service pages |
| ⚙️ **Backend** | `GET /listings` (filters, sorting, pages), `DELETE /listings/:id`, the `listing` table and its migrations |

---

## 2. My modules (9 points)

| Module | Type | Points | Mine |
|--------|:----:|:------:|------|
| Framework for frontend and backend | Major | 2 | shared with the team |
| ORM for the database | Minor | 1 | shared with the team |
| Multiple languages (3) | Minor | 1 | ✅ mine |
| Right-to-left support | Minor | 1 | ✅ mine |
| Custom: interactive map-based search | Major | 2 | ✅ mine |
| Advanced search: filters, sorting, pagination | Minor | 1 | ✅ mine |
| User activity analytics dashboard | Minor | 1 | frontend mine, backend by `spuvr` |

### 🧩 Framework (Major)
- **Why:** React and NestJS give each of us a clear place to work, so we could build in parallel.
- **How:** React + Vite + Tailwind on the frontend. NestJS on the backend, split into modules, controllers and services.

### 🗄️ ORM (Minor)
- **Why:** no hand-written SQL strings, and the schema lives in the code.
- **How:** TypeORM entities, and every change to the database goes through a migration. The search uses bound parameters, so what the user types is never glued into SQL.

### 🌍 Multiple languages (Minor)
- 3 languages: Arabic, French, English, with a switcher in the navbar.
- One dictionary, `frontend/src/translations.ts`. The 3 languages have **the same 652 keys**, none missing.
- The choice is saved in the browser. The first visit uses the browser language.

### ↔️ Right-to-left (Minor)
- In Arabic, `<html dir="rtl">` is set and **the whole layout mirrors**, not only the text.
- I used logical CSS (`start` / `end` instead of `left` / `right`), so most elements flip by themselves.
- Arrows, hover motion, the drawer, the slider swipe and the chart axes are handled one by one.
- Switching language needs no reload.

### 🗺️ Custom: map-based search (Major)
- **Why:** renting is about *where*. A map shows it, a list does not.
- **What makes it hard:**
  - a Google vector map with my own HTML price markers;
  - the map and the results always show the **same city**: typing `casa` moves the camera to Casablanca and loads its listings;
  - geolocation picks the nearest city on the first visit;
  - a marker opens the same details drawer as a card;
  - markers of the same city do not sit on top of each other.

### 🔎 Advanced search (Minor)
- **Filters:** city (any of the 3 languages), property type, price range, bedrooms (API).
- **Sorting:** newest, price low to high, price high to low, most bedrooms.
- **Pages:** 12 listings per page, page numbers, previous and next.
- One SQL query does it all (`WHERE`, `ORDER BY`, `LIMIT`, `OFFSET`), and the server only sends the page you see.

### 📊 Analytics dashboard (Minor)
- **My part:** the page. **Backend:** `spuvr` (recording views and `GET /analytics`).
- Period: last 7, 30 or 90 days.
- Three numbers (views, contacts, active listings) with the change from the period before.
- A chart of views per day, and a table of the most viewed listings.
- A view is counted when a signed-in user opens **someone else's** listing. The owner looking at their own listing does not count.

---

## 3. How the pieces talk

<img src="images/architecture.svg" alt="Browser, nginx, React, NestJS, PostgreSQL and Google Maps" />

**A search, step by step:**

<img src="images/search-flow.svg" alt="A search in six steps" />

The filters live in the **URL**, not in memory. So a refresh, the back button or a shared link all keep the same search.

---

## 4. Database

My table is `listing`. This is how it is linked to the rest:

<img src="images/database.svg" alt="The listing table and its linked tables" />

**What happens to the linked rows when a listing is deleted:**

| Table | Rule | Result |
|-------|------|--------|
| `listing_views` | `ON DELETE CASCADE` | deleted by the database |
| `roommate_post` | `ON DELETE CASCADE` | deleted by the database |
| `messages` | `ON DELETE SET NULL` | the message stays, the link is removed |
| `handshakes` | no cascade | **my code deletes them**, in the same transaction |
| `reviews` | linked to handshakes | if any exist, **the delete is refused** (see 6) |

**Why each text is stored 3 times** (`cityAr`, `cityFr`, `cityEn`...): a listing can be searched and shown in any language without translating on the fly.

**`listing.ownerId` → `user.id`** (`FK_listing_owner`, `ON DELETE CASCADE`): a listing can never point to a user who does not exist.

---

## 5. The listings API

### `GET /listings` (public)

| Parameter | Meaning |
|-----------|---------|
| `city` | searched in the Arabic, French and English names |
| `type` | `apartment`, `house`, `studio`, `riad`, `villa` |
| `minPrice`, `maxPrice` | price range |
| `minBedrooms` | at least this many bedrooms |
| `sortBy` / `sortOrder` | `id`, `price`, `bedrooms` / `ASC`, `DESC` |
| `page` / `limit` | page number from 1 / 12 by default, 50 at most |

```json
{
  "data": [ { "id": 7, "title": { "ar": "...", "fr": "...", "en": "..." }, "price": 2500 } ],
  "meta": { "total": 30, "page": 1, "limit": 12, "totalPage": 3 }
}
```

Every parameter is checked. A wrong value (`type=hotel`, `limit=51`, `minPrice` bigger than `maxPrice`, a price above 10 000 000...) returns **400**. When two listings have the same price, the `id` decides the order, so a listing never shows on two pages.

### `DELETE /listings/:id` (signed in)

| Answer | When |
|:------:|------|
| `204` | deleted |
| `400` | the id is not a whole number (`abc`, `1.5`) |
| `401` | not signed in, or a fake / expired token |
| `403` | the listing belongs to someone else |
| `404` | no listing with this id |
| `409` | the listing has reviews |

---

## 6. Deleting a listing

<img src="images/delete-flow.svg" alt="How a listing is deleted, step by step" />

The choices behind it:

- **Who you are comes from the cookie, never from the request body.** The token is signed by the server, so it cannot be faked.
- **Hiding the button is not security.** The real check is in the backend: anyone can send a request with `curl`.
- **One transaction.** The handshakes and the listing go together, or nothing goes.
- **Reviews are kept.** A review is the reputation of two people. Deleting a house must not erase the tenant's reputation, so a listing with reviews cannot be deleted.
- **Photos are deleted after the transaction.** A file cannot come back; if the transaction failed, the listing would stay without photos.
- In the page, the card disappears at once and the page reloads in the background, so the count and the page numbers stay right.

---

## 7. The frontend, page by page

```
frontend/src/
├── Pages/
│   ├── HomePage.tsx          search panel + map + featured listings
│   ├── ListingsPage.tsx      filters, sorting, pages, cards
│   ├── DashboardPage.tsx     analytics for the owner
│   └── LegalPage.tsx         privacy policy and terms
├── Components/
│   ├── Navbar.tsx            links, language switcher, user menu
│   ├── Footer.tsx            contact, legal links
│   ├── ListingCard.tsx       one card
│   ├── ImageSlider.tsx       photos: arrows, dots, swipe
│   ├── home/
│   │   ├── HomeSearchPanel.tsx    the 3 tabs and the search button
│   │   ├── HomeFilterFields.tsx   city, type, price (shared with the listings page)
│   │   ├── PropertyMap.tsx        Google map with price markers
│   │   ├── FeaturedListings.tsx   the first listings under the map
│   │   └── PropertyDetailsDrawer.tsx   details of one listing
│   └── dashboard/
│       ├── StatCard.tsx · ViewsChart.tsx · TopListingsTable.tsx
├── api/listings.ts           GET /listings
├── api/analytics.ts          GET /analytics, record a view
├── utils/searchFilters.ts    read and write the search in the URL
└── data/cities.ts            the cities and their names in 3 languages
```

A few things worth knowing:

- **URL = the search.** `searchFilters.ts` reads the URL and rejects unknown values (`?type=castle` becomes "any type"). Only non-default values are written, so links stay short.
- **300 ms wait.** While you type a city, the request is sent only when you stop typing, and an older request is cancelled if a newer one starts.
- **Photo slider.** Arrows and dots, swipe on phones (the direction flips in Arabic), and clicking an arrow on a card does not open the card.
- **Drawer.** It shows "Your listing" and a delete button on your own listings, and asks visitors to sign in before contacting an owner.
- **Menus** close when you click outside them.

---

## 8. Languages and right-to-left

| | English | Français | العربية |
|---|---|---|---|
| Direction | left to right | left to right | **right to left** |
| Keys | 652 | 652 | 652 |
| Example | `Delete listing` | `Supprimer l'annonce` | `حذف الإعلان` |

To add a text: add the same key in `ar`, `fr` and `en`, then use `translations[lang].section.key`.

---

## 9. Design

| Color | Hex | Used for |
|:-----:|-----|----------|
| ![](https://img.shields.io/badge/-%20%20%20%20-1e3a5f) | `#1e3a5f` | primary: titles, logo background |
| ![](https://img.shields.io/badge/-%20%20%20%20-f4845f) | `#f4845f` | accent: buttons, prices, active tab |
| ![](https://img.shields.io/badge/-%20%20%20%20-fff1ec) | `#fff1ec` | soft accent: hovers, icon boxes |
| ![](https://img.shields.io/badge/-%20%20%20%20-eef3f7) | `#eef3f7` | page background |
| ![](https://img.shields.io/badge/-%20%20%20%20-dc2626) | `#dc2626` | danger: delete, errors |

- **Fonts:** Geist for Latin text, Noto Sans Arabic for Arabic.
- **Colors are tokens** in `index.css` (`--color-accent`...), so every page uses the same orange.
- **Logo:** a roof over the letter "i" (`frontend/public/favicon.svg`), also used as the favicon.
- **Responsive:** tested at phone width (390 px) in Arabic, with no horizontal scroll.

---

## 10. How to see my work

1. Run the project: `docker compose up --build`, then open `https://localhost:8443`.
2. **Home:** type `casa`. The suggestions show Casablanca, the map flies there, the markers load. Click a marker: the drawer opens.
3. Press **Search**: the listings page opens with the same city in the URL.
4. **Listings:** sort by price, go to page 2, refresh, press back. The search is kept.
5. Switch to **العربية**: the whole page mirrors. Refresh: the language is kept.
6. Sign in and add a listing from **Add listing**.
   - Your listings have an orange frame and a "Your listing" badge.
   - Open one: no contact button, but a **Delete** button with a confirmation.
7. Open the **dashboard** from the profile sidebar, change the period, then switch to Arabic.
8. Footer: open the privacy policy and the terms.

---

## 11. How I tested it

| What | Tests | Result |
|------|:-----:|:------:|
| Search API: filters, sorting, pages, wrong values, SQL injection | 42 | ✅ |
| Dashboard API: periods, owner only, one view per day, 10 views at once, wrong ids | 18 | ✅ |
| Delete: tokens, ids, owner, reviews, handshakes, photos | 30 | ✅ |
| Real browser (Chrome): 3 languages, sorting, drawer, delete, phone | 61 | ✅ |
| Translations: same keys in the 3 languages | 652 keys | ✅ |
| Browser console on my pages | | clean |

---

## 12. Problems I met and how I solved them

| # | Problem | Solution |
|:-:|---------|----------|
| 1 | The backend started before PostgreSQL was ready and crashed. | A healthcheck on the database, and the backend waits for it. Migrations run when the backend starts. |
| 2 | The search was lost on refresh or back. | The filters moved into the URL. |
| 3 | `dir="rtl"` only moved the text, not the layout. | Logical CSS (`start` / `end`) and `rtl:` variants for arrows and motion. |
| 4 | Markers of the same city were stacked. | Each listing has its own latitude and longitude. |
| 5 | The browser blocked calls from the frontend to the API (CORS). | CORS for the frontend origin only, then everything behind nginx on one origin. |
| 6 | `minPrice=3000` arrives as text. | The DTO turns it into a number, wrong values get 400. |
| 7 | Changing a filter on page 3 showed an empty page. | Any filter or sort change goes back to page 1. |
| 8 | Equal prices moved between pages. | A second sort on `id`. |
| 9 | The chart did not mirror in Arabic. | The time axis is reversed and the numbers move to the right. |
| 10 | Sample listings pointed to owners that did not exist. | A migration creates 4 demo owners and adds the foreign key. |
| 11 | A listing with reviews could not be deleted (500). | The delete checks for reviews first and answers 409. |
| 12 | Photos of a deleted listing stayed on the server. | They are removed from `uploads/` after the delete. |
| 13 | A huge id (`99999999999`) crashed the delete query. | Ids above the database integer range answer 404. |
| 14 | A price like `99999999999` in the search crashed the query (500). | `minPrice` and `maxPrice` are capped at 10 000 000, the same limit as a new listing: 400. |
| 15 | 50 sample listings showed no photo: the seed saved the list as `{a,b}`, so the links kept the braces. | A new migration removes the braces. |
| 16 | Without a Google Maps key the home page printed many console errors. | The map is not drawn without a key or Map ID; a translated message is shown instead. |

---

## 13. Limits

- Street and city names drawn by Google Maps use Google's language, not our dictionary.
- When a listing is deleted, the chat interest requests about it stay (they belong to the chat part).
- The dots of the photo slider have an English label for screen readers (`Image 1`...), not translated yet.
