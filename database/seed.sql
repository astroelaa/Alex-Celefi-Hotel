-- Alexandria Celefi Hotel - seed data
-- Run after schema.sql: psql "$DATABASE_URL" -f database/seed.sql

INSERT INTO rooms (room_type, price_per_night, capacity, inventory_count, description) VALUES
  ('Standard', 120, 2, 10, 'Queen bed, free wifi, air conditioning and en-suite bathroom.'),
  ('Deluxe', 200, 3, 6, 'King bed, sea-facing balcony, breakfast included, rain shower.'),
  ('Suite', 350, 4, 3, 'Separate living room, panoramic Mediterranean view, breakfast and spa access.')
ON CONFLICT (room_type) DO UPDATE SET
  price_per_night = EXCLUDED.price_per_night,
  capacity = EXCLUDED.capacity,
  inventory_count = EXCLUDED.inventory_count,
  description = EXCLUDED.description;

INSERT INTO guests (full_name, email, phone) VALUES
  ('Sample Guest One', 'guest.one@example.com', '+20 100 000 0001'),
  ('Sample Guest Two', 'guest.two@example.com', '+20 100 000 0002')
ON CONFLICT (email) DO NOTHING;

INSERT INTO bookings (
  guest_id, room_id, check_in, check_out, guests_count,
  total_price, status, booking_reference, special_requests
)
SELECT g.id, r.id, DATE '2027-01-10', DATE '2027-01-13', 2,
       3 * r.price_per_night, 'confirmed', 'CLF-SAMPLE1', 'Sea view if possible'
FROM guests g, rooms r
WHERE g.email = 'guest.one@example.com' AND r.room_type = 'Deluxe'
ON CONFLICT (booking_reference) DO NOTHING;

INSERT INTO bookings (
  guest_id, room_id, check_in, check_out, guests_count,
  total_price, status, booking_reference, special_requests
)
SELECT g.id, r.id, DATE '2027-02-01', DATE '2027-02-03', 2,
       2 * r.price_per_night, 'pending', 'CLF-SAMPLE2', 'Early check-in requested'
FROM guests g, rooms r
WHERE g.email = 'guest.two@example.com' AND r.room_type = 'Standard'
ON CONFLICT (booking_reference) DO NOTHING;
