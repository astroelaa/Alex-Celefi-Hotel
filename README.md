# Alexandria Celefi Hotel

A professional hotel website for **Alexandria Celefi Hotel**, a luxury hotel on the Corniche in Alexandria, Egypt. It has a navy and gold design, animated sections, room cards, amenities, special offers, testimonials, a gallery with lightbox, a booking form with live pricing and availability checks, and an admin dashboard.

Live site (GitHub Pages): https://astroelaa.github.io/Alex-Celefi-Hotel/

## Pages

| Page | Description |
|---|---|
| `index.html` | Home: hero, rooms and suites, amenities, special offers, testimonials, location map |
| `aboutpage.html` | About the hotel, plus hotel policies |
| `gallery.html` | Photo gallery with hover zoom and click-to-open lightbox |
| `contact.html` | Address, phone, email, reception hours and FAQ accordion |
| `register.html` | Booking form: dates, room type, guests, live total price, availability message, confirmation summary and My Bookings |
| `admin.html` | Admin dashboard: booking stats, revenue and bookings table (requires the API and admin token) |
| `404.html` | Custom not-found page in the site style |

## Tech

- HTML5, CSS3 (`styles.css`, shared by every page) and vanilla JavaScript (`script.js`)
- No front-end framework or build step
- Node.js + Express booking API in `backend/`
- PostgreSQL database (schema and seed data in `database/`)
- Docker Compose for running the API and database together

Interactive features in `script.js`: mobile hamburger menu, active navigation highlighting, scroll-reveal animations (IntersectionObserver), back-to-top button, gallery lightbox, FAQ accordion, booking date validation, live price calculation, availability checking, and booking submission.

## How to run the website

Open `index.html` in a browser, or serve the folder with any static file server, for example:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Without the API running, bookings are saved in the browser's localStorage under the key `celefi_bookings` as a front-end demo store, and the confirmation panel says so. No real payment is taken.

## Database

PostgreSQL schema in `database/schema.sql`:

| Table | Columns |
|---|---|
| `guests` | `id`, `full_name`, `email` (unique), `phone`, `created_at` |
| `rooms` | `id`, `room_type` (unique), `price_per_night`, `capacity`, `inventory_count`, `description` |
| `bookings` | `id`, `guest_id` (FK), `room_id` (FK), `check_in`, `check_out`, `guests_count`, `total_price`, `status` (`pending` / `confirmed` / `cancelled`), `booking_reference` (unique), `special_requests`, `created_at` |

Constraints include `check_out > check_in`, a status check, and positive prices/capacities. Indexes cover guest email, booking dates, room plus dates, guest and booking reference.

`database/seed.sql` inserts the three room types (Standard $120 with inventory 10, Deluxe $200 with inventory 6, Suite $350 with inventory 3) plus two sample guests and bookings.

Create the database manually:

```bash
createdb celefi_hotel
psql "postgres://celefi:change-me@localhost:5432/celefi_hotel" -f database/schema.sql
psql "postgres://celefi:change-me@localhost:5432/celefi_hotel" -f database/seed.sql
```

## Production

### Architecture

```text
Static front end (GitHub Pages)
        |
        |  fetch() to API_BASE (window.CELEFI_API_BASE or http://localhost:3000)
        v
Express API (backend/server.js, Docker)
        |
        |  parameterised SQL queries (pg)
        v
PostgreSQL 16 (Docker volume, schema + seed on first start)
```

The front end tries the API first and falls back to the localStorage demo store when the API is unreachable, showing which mode was used.

### Run with Docker Compose

```bash
cp .env.example .env   # then edit .env and set real secrets

docker compose up --build
```

This starts PostgreSQL (initialised from `database/schema.sql` and `database/seed.sql`) and the API on http://localhost:3000. Check it with:

```bash
curl http://localhost:3000/api/health
curl http://localhost:3000/api/rooms
```

### API endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Health check including database connectivity |
| GET | `/api/rooms` | List room types, prices, capacity and inventory |
| GET | `/api/availability?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&roomType=Deluxe` | Remaining rooms for the dates |
| POST | `/api/bookings` | Create a booking (validates dates and availability, computes the total, returns a booking reference) |
| GET | `/api/bookings/:reference` | Fetch one booking by reference |
| DELETE | `/api/bookings/:reference` | Cancel a booking |
| GET | `/api/admin/bookings` | List all bookings; requires the `x-admin-token` header matching `ADMIN_TOKEN`, otherwise 401 |

Example booking request:

```bash
curl -X POST http://localhost:3000/api/bookings \
  -H "Content-Type: application/json" \
  -d '{"fullName":"Test Guest","email":"test@example.com","phone":"+20 100 000 0000","checkIn":"2027-01-10","checkOut":"2027-01-13","roomType":"Deluxe","guests":2}'
```

### Environment variables

| Variable | Used by | Description |
|---|---|---|
| `POSTGRES_DB` | db service | Database name (default `celefi_hotel`) |
| `POSTGRES_USER` | db service | Database user (default `celefi`) |
| `POSTGRES_PASSWORD` | db service | Database password - set a real secret in `.env` |
| `DATABASE_URL` | API | PostgreSQL connection string |
| `ADMIN_TOKEN` | API | Token required by `GET /api/admin/bookings` |
| `PORT` | API | API port (default `3000`) |

See `.env.example` for placeholders. Never commit a real `.env` file; it is covered by `.gitignore`.

### Deployment notes

- The static site deploys from the `main` branch root through GitHub Pages.
- The API and database need a host that runs Docker or Node.js plus PostgreSQL; GitHub Pages cannot run them.
- Point the front end at the deployed API by setting `window.CELEFI_API_BASE` before `script.js` loads, or change the default in `script.js`.
- Serve the API over HTTPS and restrict CORS to the site's domain before taking real bookings.

## What a real deployment still needs

This repository is production-shaped, but a real hotel deployment still needs accounts and services that only the owner can create:

- **Hosting for the API and database** - for example Render, Railway, Fly.io or a VPS running `docker compose up`, with the environment variables above set as secrets.
- **A domain name and HTTPS** - a custom domain for the site and API, with TLS certificates (for example through the host or Let's Encrypt).
- **A payment provider** - for example Stripe, with publishable and secret keys stored as environment variables, plus webhook handling to confirm paid bookings. No payment is taken by the current code.
- **Transactional email** - a provider such as Resend, SendGrid or Amazon SES to send booking confirmations and cancellation emails.
- **Backups** - scheduled PostgreSQL backups (for example `pg_dump` to object storage) and a tested restore process.
- **Operations** - log monitoring, uptime alerts, rate limiting and abuse protection on the API, and a privacy policy / terms page for guests.

## Project structure

```text
.
|-- index.html, aboutpage.html, gallery.html, contact.html, register.html
|-- admin.html, 404.html
|-- styles.css, script.js
|-- logo.jpg, room.jpg, roomfancy.jpg
|-- robots.txt, sitemap.xml
|-- backend/          Express API (server.js, package.json, Dockerfile)
|-- database/         schema.sql, seed.sql
|-- docker-compose.yml
`-- .env.example
```

## Photography credits

Professional hotel photography is served from the Unsplash CDN (https://unsplash.com) and used under the Unsplash licence. Photographs used on the site:

- Suite with sea view (hero): https://images.unsplash.com/photo-1582719478250-c89cae4dc85b
- Standard room: https://images.unsplash.com/photo-1611892440504-42a792e24d32
- Deluxe room: https://images.unsplash.com/photo-1590490360182-c33d57733427
- Pool: https://images.unsplash.com/photo-1520250497591-112f2f40a3f4
- Dining: https://images.unsplash.com/photo-1414235077428-338989a2e8c0
- Spa: https://images.unsplash.com/photo-1544161515-4ab6ce6db874

The hotel logo (logo.jpg) and the original room photographs (room.jpg, roomfancy.jpg) are kept in the repository root.

## Pages

| Page | Purpose |
|---|---|
| `index.html` | Home: hero, booking bar, experience, rooms, amenities, testimonials, offers, location, reviews |
| `rooms.html` | All room types with images, size, capacity, amenities, prices and book buttons |
| `dining.html` | Restaurant, breakfast terrace and lounge/bar with hours |
| `offers.html` | Special offers with terms |
| `aboutpage.html` | About the hotel and policies |
| `gallery.html` | Photography gallery with lightbox |
| `contact.html` | Contact details and FAQ |
| `register.html` | Booking form and checkout (card or crypto) |
| `login.html` / `signup.html` | Guest account login and sign-up |
| `account.html` | Profile, my bookings, checkout and logout (redirects to login when signed out) |
| `admin.html` | Admin dashboard (token protected) |

## Accounts and auth

- Database: `users` table (id, full_name, email unique, password_hash, role guest/admin, created_at); `bookings.user_id` links a booking to a signed-in user.
- API (`backend/features.js`): `POST /api/auth/signup`, `POST /api/auth/login` (bcrypt password hashing, JWT signed with `JWT_SECRET`), `GET /api/auth/me` with a Bearer token, `PATCH /api/bookings/:reference/link` to link a booking to the signed-in user.
- Front end stores the token in localStorage; the navbar shows Login/Sign up or Account/Logout depending on state. When the API is unreachable, a clearly labelled demo mode stores accounts in the browser with passwords kept only as SHA-256 hashes, never plain text.

## Reviews and newsletter

- `reviews` table with `GET /api/reviews` and `POST /api/reviews`; the home page shows a reviews section with a posting form (demo-store fallback).
- `newsletter_subscribers` table with `POST /api/newsletter`; every footer has a newsletter form (demo-store fallback).

## Booking chatbot

A floating glass chat button on every page opens a booking-help panel with quick replies (Book a room, Room prices, Check-in times, Offers, Location), a typing indicator and a guided booking flow: check-in, check-out, guests and room type, with nights and total computed from room prices (Standard 120, Deluxe 200, Suite 350 USD), then a button to continue to `register.html` prefilled via query parameters. FAQ answers cover prices, check-in 14:00 / check-out 12:00, 48-hour cancellation, breakfast, parking, wifi and the Alexandria location. `POST /api/chat` answers from the same knowledge base and calls an LLM provider only when `LLM_API_KEY` is set (optional `LLM_API_URL`, `LLM_MODEL`); no keys are in code, and the front end works standalone when the API is unreachable.

## Payments and blockchain

- `payments` table: id, booking_id FK, provider (`stripe`/`crypto`), amount, currency, status (`pending`/`paid`/`failed`/`refunded`), provider_reference, tx_hash, created_at.
- Card: `POST /api/payments/stripe/create-checkout-session` creates a Stripe Checkout session using `STRIPE_SECRET_KEY` (success/cancel URLs from `SITE_URL`); `POST /api/payments/stripe/webhook` verifies the signature with `STRIPE_WEBHOOK_SECRET` and marks the payment paid and the booking confirmed. Without keys, both return HTTP 501 with a clear message - never a fake success.
- Crypto: `GET /api/payments/crypto/info` returns the wallet address and network from `CRYPTO_WALLET_ADDRESS` / `CRYPTO_NETWORK` (for example Ethereum/USDT); `POST /api/payments/crypto/submit` records a transaction hash for a booking as pending verification. The checkout section shows the address with a copy button and a tx hash input.
- Front end: the checkout section on the booking/account flow offers Card (Stripe) or Crypto with an order summary, and shows a demo-mode message when the backend or keys are unavailable. No real keys or wallet addresses are in code.
- Test mode: create a Stripe account, use test keys (`sk_test_...`) in `.env`, forward webhooks with the Stripe CLI (`stripe listen --forward-to localhost:3000/api/payments/stripe/webhook`), and pay with test card 4242 4242 4242 4242. Live payments need the hotel's own Stripe account and crypto wallet, set only through environment variables.
Photo credit: lounge/bar image via Unsplash (photo-1470337458703-46ad1756a187).
