"use strict";

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
const port = Number(process.env.PORT) || 3000;

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL environment variable is required.");
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

app.use(cors());
app.use(express.json({ verify: (req, res, buf) => { req.rawBody = buf; } }));

function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  return Number.isNaN(date.getTime()) ? null : date;
}

function validateDates(checkInValue, checkOutValue) {
  const checkIn = parseDate(checkInValue);
  const checkOut = parseDate(checkOutValue);
  if (!checkIn || !checkOut) {
    return { error: "checkIn and checkOut must be valid dates (YYYY-MM-DD)." };
  }
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  if (checkIn < today) return { error: "Check-in date cannot be in the past." };
  if (checkOut <= checkIn) {
    return { error: "Check-out date must be after the check-in date." };
  }
  const nights = Math.round((checkOut - checkIn) / 86400000);
  return { checkIn, checkOut, nights };
}

function generateReference() {
  const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return "CLF-" + code;
}

function requireAdmin(req, res, next) {
  const token = process.env.ADMIN_TOKEN;
  if (!token || req.get("x-admin-token") !== token) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  return next();
}

async function countOverlapping(client, roomId, checkIn, checkOut) {
  const result = await client.query(
    `SELECT COUNT(*)::int AS booked
       FROM bookings
      WHERE room_id = $1
        AND status IN ('pending', 'confirmed')
        AND check_in < $3
        AND check_out > $2`,
    [roomId, checkIn, checkOut]
  );
  return result.rows[0].booked;
}

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    res.status(503).json({ status: "error", database: "unreachable" });
  }
});

app.get("/api/rooms", async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, room_type, price_per_night, capacity, inventory_count, description
         FROM rooms ORDER BY price_per_night ASC`
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

app.get("/api/availability", async (req, res, next) => {
  try {
    const { checkIn, checkOut, roomType } = req.query;
    const validation = validateDates(checkIn, checkOut);
    if (validation.error) return res.status(400).json({ error: validation.error });
    if (!roomType) return res.status(400).json({ error: "roomType is required." });

    const roomResult = await pool.query(
      "SELECT id, inventory_count FROM rooms WHERE room_type = $1",
      [roomType]
    );
    if (!roomResult.rows.length) {
      return res.status(404).json({ error: "Room type not found." });
    }
    const room = roomResult.rows[0];
    const booked = await countOverlapping(pool, room.id, checkIn, checkOut);
    const remaining = Math.max(room.inventory_count - booked, 0);
    return res.json({
      roomType,
      checkIn,
      checkOut,
      inventory: room.inventory_count,
      booked,
      remaining,
      available: remaining > 0
    });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/bookings", async (req, res, next) => {
  const {
    fullName, email, phone, checkIn, checkOut,
    roomType, guests, specialRequests
  } = req.body || {};

  if (!fullName || !email || !roomType) {
    return res.status(400).json({ error: "fullName, email and roomType are required." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "A valid email address is required." });
  }
  const guestsCount = Number(guests) || 1;
  if (!Number.isInteger(guestsCount) || guestsCount < 1 || guestsCount > 10) {
    return res.status(400).json({ error: "guests must be a whole number between 1 and 10." });
  }
  const validation = validateDates(checkIn, checkOut);
  if (validation.error) return res.status(400).json({ error: validation.error });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const roomResult = await client.query(
      "SELECT id, price_per_night, capacity, inventory_count FROM rooms WHERE room_type = $1 FOR UPDATE",
      [roomType]
    );
    if (!roomResult.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Room type not found." });
    }
    const room = roomResult.rows[0];
    if (guestsCount > room.capacity) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: roomType + " rooms sleep up to " + room.capacity + " guests."
      });
    }

    const booked = await countOverlapping(client, room.id, checkIn, checkOut);
    if (booked >= room.inventory_count) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "No " + roomType + " rooms are available for these dates."
      });
    }

    const guestResult = await client.query(
      `INSERT INTO guests (full_name, email, phone) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name,
         phone = COALESCE(EXCLUDED.phone, guests.phone)
       RETURNING id`,
      [fullName, email, phone || null]
    );

    const totalPrice = validation.nights * Number(room.price_per_night);
    const reference = generateReference();
    const bookingResult = await client.query(
      `INSERT INTO bookings (
         guest_id, room_id, check_in, check_out, guests_count,
         total_price, status, booking_reference, special_requests
       ) VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $8)
       RETURNING id, booking_reference, status, created_at`,
      [
        guestResult.rows[0].id, room.id, checkIn, checkOut, guestsCount,
        totalPrice, reference, specialRequests || null
      ]
    );

    await client.query("COMMIT");
    return res.status(201).json({
      id: bookingResult.rows[0].id,
      reference: bookingResult.rows[0].booking_reference,
      fullName,
      email,
      checkIn,
      checkOut,
      roomType,
      guests: guestsCount,
      nights: validation.nights,
      totalPrice,
      status: bookingResult.rows[0].status,
      createdAt: bookingResult.rows[0].created_at
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return next(error);
  } finally {
    client.release();
  }
});

app.get("/api/bookings/:reference", async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT b.booking_reference, b.check_in, b.check_out, b.guests_count,
              b.total_price, b.status, b.created_at,
              g.full_name, g.email, r.room_type
         FROM bookings b
         JOIN guests g ON g.id = b.guest_id
         JOIN rooms r ON r.id = b.room_id
        WHERE b.booking_reference = $1`,
      [req.params.reference]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: "Booking not found." });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/bookings/:reference", async (req, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE bookings SET status = 'cancelled'
        WHERE booking_reference = $1 AND status <> 'cancelled'
        RETURNING booking_reference, status`,
      [req.params.reference]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: "Booking not found or already cancelled." });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    return next(error);
  }
});

app.get("/api/admin/bookings", requireAdmin, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT b.id, b.booking_reference, b.check_in, b.check_out, b.guests_count,
              b.total_price, b.status, b.created_at,
              g.full_name, g.email, g.phone, r.room_type
         FROM bookings b
         JOIN guests g ON g.id = b.guest_id
         JOIN rooms r ON r.id = b.room_id
        ORDER BY b.created_at DESC`
    );
    return res.json(result.rows);
  } catch (error) {
    return next(error);
  }
});

require('./features').registerFeatures(app, pool); app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(port, () => {
  console.log("Alexandria Celefi Hotel API listening on port " + port);
});
