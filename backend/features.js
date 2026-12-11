// Extra API features: auth, reviews, newsletter, chat, payments.
// Registered from server.js before the 404 handler. No secrets in code:
// JWT_SECRET, LLM_API_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET,
// CRYPTO_WALLET_ADDRESS and CRYPTO_NETWORK all come from the environment.
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

function knowledgeBase(message) {
  const t = String(message || '').toLowerCase();
  if (/price|cost|rate|much/.test(t)) return 'Our rooms: Standard $120, Deluxe $200 and Suite $350 per night.';
  if (/check.?in|check.?out/.test(t)) return 'Check-in is from 14:00 and check-out is until 12:00.';
  if (/cancel/.test(t)) return 'Cancellation is free up to 48 hours before check-in.';
  if (/breakfast/.test(t)) return 'Breakfast is served daily 06:30-10:30 and is included with Deluxe and Suite bookings.';
  if (/park/.test(t)) return 'Secure on-site parking with valet service is available.';
  if (/wifi|internet/.test(t)) return 'Free high-speed wifi is available throughout the hotel.';
  if (/where|location|address/.test(t)) return '123 Corniche Road, Alexandria, Egypt, on the Mediterranean waterfront.';
  if (/offer|deal|honeymoon|weekend/.test(t)) return 'Current offers: Weekend Escape, Honeymoon Package and Long Stay savings. See offers.html.';
  if (/book|reserve|room/.test(t)) return 'You can book on the Reserve page, or use the booking chat on the website for a guided flow with dates, guests and room type.';
  return 'I can help with booking, prices, check-in times, offers and our location in Alexandria.';
}

function registerFeatures(app, pool) {
  function sign(user) {
    if (!process.env.JWT_SECRET) return null;
    return jwt.sign({ sub: user.id, email: user.email, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
  }
  function auth(req, res, next) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ') || !process.env.JWT_SECRET) return res.status(401).json({ error: 'Authentication required' });
    try { req.user = jwt.verify(header.slice(7), process.env.JWT_SECRET); return next(); }
    catch (e) { return res.status(401).json({ error: 'Invalid or expired token' }); }
  }
  app.post('/api/auth/signup', async (req, res) => {
    try {
      const { fullName, email, password } = req.body || {};
      if (!fullName || !email || !password || password.length < 8) return res.status(400).json({ error: 'fullName, email and a password of at least 8 characters are required' });
      if (!process.env.JWT_SECRET) return res.status(501).json({ error: 'Auth is not configured: set JWT_SECRET' });
      const hash = await bcrypt.hash(password, 12);
      const { rows } = await pool.query('INSERT INTO users (full_name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, full_name, email, role', [fullName, email.toLowerCase(), hash]);
      const u = rows[0];
      return res.status(201).json({ token: sign(u), user: { id: u.id, name: u.full_name, email: u.email, role: u.role } });
    } catch (e) {
      if (e.code === '23505') return res.status(409).json({ error: 'An account with this email already exists' });
      return res.status(500).json({ error: 'Signup failed' });
    }
  });
  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body || {};
      if (!email || !password) return res.status(400).json({ error: 'email and password are required' });
      if (!process.env.JWT_SECRET) return res.status(501).json({ error: 'Auth is not configured: set JWT_SECRET' });
      const { rows } = await pool.query('SELECT id, full_name, email, role, password_hash FROM users WHERE email = $1', [email.toLowerCase()]);
      if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) return res.status(401).json({ error: 'Invalid email or password' });
      const u = rows[0];
      return res.json({ token: sign(u), user: { id: u.id, name: u.full_name, email: u.email, role: u.role } });
    } catch (e) { return res.status(500).json({ error: 'Login failed' }); }
  });
  app.get('/api/auth/me', auth, async (req, res) => {
    const { rows } = await pool.query('SELECT id, full_name, email, role, created_at FROM users WHERE id = $1', [req.user.sub]);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    const u = rows[0];
    return res.json({ user: { id: u.id, name: u.full_name, email: u.email, role: u.role, createdAt: u.created_at } });
  });
  app.patch('/api/bookings/:reference/link', auth, async (req, res) => {
    const { rows } = await pool.query('UPDATE bookings SET user_id = $1 WHERE booking_reference = $2 RETURNING booking_reference, user_id', [req.user.sub, req.params.reference]);
    if (!rows.length) return res.status(404).json({ error: 'Booking not found' });
    return res.json({ booking: rows[0] });
  });
  app.get('/api/reviews', async (req, res) => {
    const { rows } = await pool.query('SELECT id, guest_name AS name, rating, comment, created_at FROM reviews ORDER BY created_at DESC LIMIT 50');
    return res.json({ reviews: rows });
  });
  app.post('/api/reviews', async (req, res) => {
    const { name, rating, comment } = req.body || {};
    if (!name || !comment || !(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'name, rating (1-5) and comment are required' });
    const { rows } = await pool.query('INSERT INTO reviews (guest_name, rating, comment) VALUES ($1, $2, $3) RETURNING id, guest_name AS name, rating, comment', [name, rating, comment]);
    return res.status(201).json({ review: rows[0] });
  });
  app.post('/api/newsletter', async (req, res) => {
    const { email } = req.body || {};
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'A valid email is required' });
    await pool.query('INSERT INTO newsletter_subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING', [email.toLowerCase()]);
    return res.status(201).json({ subscribed: true });
  });
  app.post('/api/chat', async (req, res) => {
    const message = (req.body || {}).message || '';
    if (process.env.LLM_API_KEY) {
      try {
        const url = process.env.LLM_API_URL || 'https://api.openai.com/v1/chat/completions';
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.LLM_API_KEY }, body: JSON.stringify({ model: process.env.LLM_MODEL || 'gpt-4o-mini', messages: [{ role: 'system', content: 'You are the booking assistant for Alexandria Celefi Hotel, 123 Corniche Road, Alexandria, Egypt. Rooms: Standard $120, Deluxe $200, Suite $350 per night. Check-in 14:00, check-out 12:00, free cancellation up to 48 hours. Be brief and helpful.' }, { role: 'user', content: message }] }) });
        const data = await r.json();
        const reply = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        if (reply) return res.json({ reply, source: 'llm' });
      } catch (e) { /* fall through to knowledge base */ }
    }
    return res.json({ reply: knowledgeBase(message), source: 'knowledge-base' });
  });
  function stripeClient() {
    if (!process.env.STRIPE_SECRET_KEY) return null;
    return require('stripe')(process.env.STRIPE_SECRET_KEY);
  }
  app.post('/api/payments/stripe/create-checkout-session', async (req, res) => {
    const stripe = stripeClient();
    if (!stripe) return res.status(501).json({ error: 'Stripe is not configured: set STRIPE_SECRET_KEY' });
    try {
      const { bookingReference } = req.body || {};
      const { rows } = await pool.query('SELECT id, total_price, booking_reference FROM bookings WHERE booking_reference = $1', [bookingReference]);
      if (!rows.length) return res.status(404).json({ error: 'Booking not found' });
      const booking = rows[0];
      const site = process.env.SITE_URL || 'https://astroelaa.github.io/Alex-Celefi-Hotel';
      const session = await stripe.checkout.sessions.create({ mode: 'payment', payment_method_types: ['card'], line_items: [{ price_data: { currency: 'usd', product_data: { name: 'Alexandria Celefi Hotel booking ' + booking.booking_reference }, unit_amount: Math.round(Number(booking.total_price) * 100) }, quantity: 1 }], success_url: site + '/account.html?paid=1', cancel_url: site + '/register.html?paid=0', metadata: { bookingReference: booking.booking_reference } });
      await pool.query('INSERT INTO payments (booking_id, provider, amount, currency, status, provider_reference) VALUES ($1, $2, $3, $4, $5, $6)', [booking.id, 'stripe', booking.total_price, 'usd', 'pending', session.id]);
      return res.json({ url: session.url, sessionId: session.id });
    } catch (e) { return res.status(500).json({ error: 'Could not create checkout session' }); }
  });
  app.post('/api/payments/stripe/webhook', async (req, res) => {
    const stripe = stripeClient();
    if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.status(501).json({ error: 'Stripe webhook is not configured: set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET' });
    let event;
    try {
      const payload = req.rawBody || JSON.stringify(req.body);
      event = stripe.webhooks.constructEvent(payload, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
    } catch (e) { return res.status(400).json({ error: 'Webhook signature verification failed' }); }
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const reference = session.metadata && session.metadata.bookingReference;
      await pool.query("UPDATE payments SET status = 'paid' WHERE provider_reference = $1", [session.id]);
      if (reference) await pool.query("UPDATE bookings SET status = 'confirmed' WHERE booking_reference = $1", [reference]);
    }
    return res.json({ received: true });
  });
  app.get('/api/payments/crypto/info', (req, res) => {
    if (!process.env.CRYPTO_WALLET_ADDRESS) return res.status(501).json({ error: 'Crypto payments are not configured: set CRYPTO_WALLET_ADDRESS and CRYPTO_NETWORK' });
    return res.json({ walletAddress: process.env.CRYPTO_WALLET_ADDRESS, network: process.env.CRYPTO_NETWORK || 'Ethereum (USDT)' });
  });
  app.post('/api/payments/crypto/submit', async (req, res) => {
    try {
      const { bookingReference, txHash, amount, currency } = req.body || {};
      if (!bookingReference || !txHash) return res.status(400).json({ error: 'bookingReference and txHash are required' });
      const { rows } = await pool.query('SELECT id, total_price FROM bookings WHERE booking_reference = $1', [bookingReference]);
      if (!rows.length) return res.status(404).json({ error: 'Booking not found' });
      const { rows: pay } = await pool.query('INSERT INTO payments (booking_id, provider, amount, currency, status, tx_hash) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, status', [rows[0].id, 'crypto', amount || rows[0].total_price, currency || 'USDT', 'pending', txHash]);
      return res.status(201).json({ payment: pay[0], message: 'Transaction recorded as pending verification' });
    } catch (e) { return res.status(500).json({ error: 'Could not record crypto payment' }); }
  });
}

module.exports = { registerFeatures, knowledgeBase };
