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
