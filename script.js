"use strict";

const API_BASE = window.CELEFI_API_BASE || "http://localhost:3000";
const ROOM_PRICES = { Standard: 120, Deluxe: 200, Suite: 350 };

document.addEventListener("DOMContentLoaded", function () {
  initNavigation();
  initRevealAnimations();
  initBackToTop();
  initLightbox();
  initFaq();
  initBooking();
});

function initNavigation() {
  var toggle = document.querySelector(".menu-toggle");
  var links = document.querySelector(".nav-links");
  if (toggle && links) {
    toggle.addEventListener("click", function () {
      var isOpen = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(isOpen));
    });
  }
  var currentPage = window.location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".nav-links a").forEach(function (link) {
    if (link.getAttribute("href") === currentPage) {
      link.classList.add("active");
      link.setAttribute("aria-current", "page");
    }
  });
}

function initRevealAnimations() {
  var items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    items.forEach(function (item) { item.classList.add("visible"); });
    return;
  }
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  items.forEach(function (item) { observer.observe(item); });
}

function initBackToTop() {
  var button = document.createElement("button");
  button.id = "back-to-top";
  button.type = "button";
  button.setAttribute("aria-label", "Back to top");
  button.textContent = "\u2191";
  document.body.appendChild(button);
  window.addEventListener("scroll", function () {
    button.classList.toggle("show", window.scrollY > 400);
  }, { passive: true });
  button.addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

function initLightbox() {
  var images = document.querySelectorAll(".gallery-item img");
  if (!images.length) return;
  var overlay = document.createElement("div");
  overlay.className = "lightbox";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "Image viewer");
  var closeButton = document.createElement("button");
  closeButton.className = "lightbox-close";
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Close image viewer");
  closeButton.textContent = "\u00D7";
  var largeImage = document.createElement("img");
  overlay.appendChild(closeButton);
  overlay.appendChild(largeImage);
  document.body.appendChild(overlay);
  function close() {
    overlay.classList.remove("open");
    largeImage.removeAttribute("src");
  }
  images.forEach(function (image) {
    image.addEventListener("click", function () {
      largeImage.src = image.src;
      largeImage.alt = image.alt;
      overlay.classList.add("open");
    });
  });
  overlay.addEventListener("click", close);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") close();
  });
}

function initFaq() {
  document.querySelectorAll(".faq-question").forEach(function (button) {
    button.addEventListener("click", function () {
      var item = button.closest(".faq-item");
      var isOpen = item.classList.toggle("open");
      button.setAttribute("aria-expanded", String(isOpen));
    });
  });
}

function parseDate(value) {
  if (!value) return null;
  var parts = value.split("-").map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function startOfToday() {
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

function generateReference() {
  var characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var code = "";
  for (var i = 0; i < 6; i++) {
    code += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return "CLF-" + code;
}

function loadBookings() {
  try {
    return JSON.parse(window.localStorage.getItem("celefi_bookings")) || [];
  } catch (error) {
    return [];
  }
}

function saveBookings(bookings) {
  window.localStorage.setItem("celefi_bookings", JSON.stringify(bookings));
}

function initBooking() {
  var form = document.getElementById("booking-form");
  if (!form) return;
  var checkIn = document.getElementById("checkIn");
  var checkOut = document.getElementById("checkOut");
  var roomType = document.getElementById("roomType");
  var summary = document.getElementById("priceSummary");
  var errorBox = document.getElementById("formError");
  var confirmation = document.getElementById("confirmation");

  function calculate() {
    var start = parseDate(checkIn.value);
    var end = parseDate(checkOut.value);
    var price = ROOM_PRICES[roomType.value] || 0;
    if (!start || !end || end <= start) {
      summary.textContent = "Select your dates to see the total price. " +
        roomType.value + " rooms are $" + price + " per night.";
      return null;
    }
    var nights = Math.round((end - start) / 86400000);
    var total = nights * price;
    summary.textContent = nights + (nights === 1 ? " night" : " nights") +
      " x $" + price + " = $" + total + " total";
    return { nights: nights, pricePerNight: price, total: total };
  }

  [checkIn, checkOut, roomType].forEach(function (field) {
    field.addEventListener("change", calculate);
    field.addEventListener("input", calculate);
  });
  calculate();
  renderMyBookings();

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    errorBox.textContent = "";
    confirmation.textContent = "";
    var start = parseDate(checkIn.value);
    var end = parseDate(checkOut.value);
    if (!start || !end) {
      errorBox.textContent = "Please choose both check-in and check-out dates.";
      return;
    }
    if (start < startOfToday()) {
      errorBox.textContent = "Check-in date cannot be in the past.";
      return;
    }
    if (end <= start) {
      errorBox.textContent = "Check-out date must be after the check-in date.";
      return;
    }

    var pricing = calculate();
    var payload = {
      fullName: document.getElementById("fullName").value.trim(),
      email: document.getElementById("email").value.trim(),
      phone: document.getElementById("phone").value.trim(),
      checkIn: checkIn.value,
      checkOut: checkOut.value,
      roomType: roomType.value,
      guests: Number(document.getElementById("guests").value),
      specialRequests: document.getElementById("specialRequests").value.trim()
    };

    var booking = null;
    var mode = "";
    try {
      var response = await fetch(API_BASE + "/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error("API returned " + response.status);
      var data = await response.json();
      booking = Object.assign({}, payload, data, { source: "api" });
      booking.guests = payload.guests;
      if (!booking.nights) booking.nights = pricing.nights;
      if (!booking.totalPrice) booking.totalPrice = pricing.total;
      if (!booking.status) booking.status = "pending";
      mode = "Saved through the booking API (" + API_BASE + ").";
    } catch (error) {
      booking = Object.assign({}, payload, {
        reference: generateReference(),
        nights: pricing.nights,
        totalPrice: pricing.total,
        status: "pending",
        source: "local",
        createdAt: new Date().toISOString()
      });
      mode = "The booking API was unreachable, so this booking was saved in the " +
        "front-end demo store (localStorage) only. Production uses the API " +
        "and PostgreSQL database. No real payment was taken.";
    }

    var bookings = loadBookings();
    bookings.push(booking);
    saveBookings(bookings);
    renderMyBookings();

    confirmation.textContent =
      "Thank you, " + booking.fullName + ". Your " + booking.roomType +
      " room is reserved from " + booking.checkIn + " to " + booking.checkOut +
      " (" + booking.nights + (booking.nights === 1 ? " night" : " nights") +
      ", " + booking.guests + " guest(s)). Total: $" + booking.totalPrice +
      ". Booking reference: " + booking.reference + ". " + mode;
    confirmation.scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

function renderMyBookings() {
  var list = document.getElementById("myBookingsList");
  if (!list) return;
  var bookings = loadBookings();
  list.textContent = "";
  if (!bookings.length) {
    var empty = document.createElement("p");
    empty.className = "lead center";
    empty.textContent = "You have no saved bookings yet.";
    list.appendChild(empty);
    return;
  }
  bookings.forEach(function (booking) {
    var card = document.createElement("div");
    card.className = "card";
    var title = document.createElement("h3");
    title.textContent = booking.roomType + " room - " + booking.reference;
    card.appendChild(title);
    var details = document.createElement("p");
    details.textContent = booking.fullName + " | " + booking.checkIn + " to " +
      booking.checkOut + " | " + booking.guests + " guest(s) | $" +
      booking.totalPrice + " total | Status: " + booking.status +
      " | Saved via: " + (booking.source === "api" ? "API" : "demo store");
    card.appendChild(details);
    var cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "btn btn-dark";
    cancel.textContent = "Cancel booking";
    cancel.addEventListener("click", async function () {
      if (booking.source === "api") {
        try {
          await fetch(API_BASE + "/api/bookings/" +
            encodeURIComponent(booking.reference), { method: "DELETE" });
        } catch (error) { /* still remove the local copy below */ }
      }
      saveBookings(loadBookings().filter(function (saved) {
        return saved.reference !== booking.reference;
      }));
      renderMyBookings();
    });
    card.appendChild(cancel);
    list.appendChild(card);
  });
}


document.addEventListener("DOMContentLoaded", function () {
  var checkIn = document.getElementById("checkIn");
  var checkOut = document.getElementById("checkOut");
  var roomType = document.getElementById("roomType");
  var message = document.getElementById("availabilityMessage");
  if (!checkIn || !checkOut || !roomType || !message) return;

  async function checkAvailability() {
    if (!checkIn.value || !checkOut.value) {
      message.textContent = "";
      return;
    }
    try {
      var query = "?checkIn=" + encodeURIComponent(checkIn.value) +
        "&checkOut=" + encodeURIComponent(checkOut.value) +
        "&roomType=" + encodeURIComponent(roomType.value);
      var response = await fetch(API_BASE + "/api/availability" + query);
      if (!response.ok) throw new Error("API returned " + response.status);
      var data = await response.json();
      message.textContent = data.available
        ? "Available: " + data.remaining + " " + roomType.value +
          " room(s) left for these dates."
        : "Sold out: no " + roomType.value +
          " rooms are available for these dates. Please choose other dates or a different room type.";
    } catch (error) {
      message.textContent =
        "Availability could not be checked because the booking API is unreachable; " +
        "the demo booking store will be used instead.";
    }
  }

  [checkIn, checkOut, roomType].forEach(function (field) {
    field.addEventListener("change", checkAvailability);
  });
});


document.addEventListener("DOMContentLoaded", function () {
  var navbar = document.querySelector(".navbar");
  if (!navbar) return;
  function onScroll() {
    navbar.classList.toggle("scrolled", window.scrollY > 40);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
});


(function loadFonts() {
  var link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500&family=Playfair+Display:wght@400;500;600&display=swap";
  document.head.appendChild(link);
})();

document.addEventListener("DOMContentLoaded", function () {
  var params = new URLSearchParams(window.location.search);
  ["checkIn", "checkOut", "guests"].forEach(function (name) {
    var field = document.getElementById(name);
    if (field && params.get(name)) {
      field.value = params.get(name);
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
});

document.addEventListener("DOMContentLoaded", function () {
  var nav = document.querySelector(".navbar nav");
  if (nav && !nav.querySelector(".reserve-btn")) {
    var reserve = document.createElement("a");
    reserve.href = "register.html";
    reserve.className = "reserve-btn";
    reserve.textContent = "Reserve";
    nav.appendChild(reserve);
  }
});

/* Site features: pages nav, auth, newsletter, reviews, booking chatbot */
(function () {
  var API = window.CELEFI_API_BASE || "http://localhost:3000";
  var PRICES = { Standard: 120, Deluxe: 200, Suite: 350 };
  function api(path, options, ms) {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, ms || 2500);
    options = options || {}; options.signal = ctrl.signal;
    options.headers = Object.assign({ "Content-Type": "application/json" }, options.headers || {});
    return fetch(API + path, options).then(function (r) { clearTimeout(t); return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "Request failed"); return d; }); });
  }
  function hash(text) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    });
  }
  function user() { try { return JSON.parse(localStorage.getItem("celefi_user")); } catch (e) { return null; } }
  function setSession(token, u, mode) { localStorage.setItem("celefi_token", token); localStorage.setItem("celefi_user", JSON.stringify(u)); localStorage.setItem("celefi_auth_mode", mode); }
  function logout() { localStorage.removeItem("celefi_token"); localStorage.removeItem("celefi_user"); localStorage.removeItem("celefi_auth_mode"); window.location.href = "index.html"; }
  var css = document.createElement("style");
  css.textContent = "#chat-fab{position:fixed;right:20px;bottom:76px;z-index:1200;width:48px;height:48px;border-radius:50%;border:1px solid rgba(212,175,55,.5);background:rgba(13,27,42,.82);backdrop-filter:blur(14px);color:#e8c97a;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 14px 34px rgba(10,25,45,.35);transition:transform .25s ease}" +
    "#chat-fab:hover{transform:translateY(-3px)}#chat-fab svg{width:20px;height:20px}" +
    "#chat-panel{position:fixed;right:20px;bottom:136px;z-index:1200;width:min(340px,calc(100vw - 40px));max-height:min(520px,70vh);display:flex;flex-direction:column;background:rgba(255,252,247,.88);backdrop-filter:blur(20px) saturate(150%);border:1px solid rgba(255,255,255,.7);border-radius:16px;box-shadow:0 28px 64px rgba(10,25,45,.35);overflow:hidden;opacity:0;transform:translateY(14px) scale(.98);pointer-events:none;transition:opacity .3s ease,transform .3s ease}" +
    "#chat-panel.open{opacity:1;transform:none;pointer-events:auto}" +
    ".chat-head{background:rgba(13,27,42,.92);color:#fff;padding:14px 18px;font-family:Georgia,serif;font-size:1rem;display:flex;justify-content:space-between;align-items:center}" +
    ".chat-head button{background:none;border:none;color:#e8c97a;cursor:pointer;font-size:1rem}" +
    "#chat-log{padding:14px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;font-size:.9rem}" +
    ".chat-msg{max-width:86%;padding:9px 13px;border-radius:14px;line-height:1.5}" +
    ".chat-bot{background:#fff;align-self:flex-start;box-shadow:0 4px 14px rgba(10,25,45,.08)}" +
    ".chat-user{background:#0d1b2a;color:#fff;align-self:flex-end}" +
    ".chat-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px}" +
    ".chat-chip{border:1px solid rgba(201,162,39,.55);background:rgba(255,255,255,.8);color:#0d1b2a;border-radius:999px;padding:5px 12px;font-size:.78rem;cursor:pointer}" +
    ".chat-chip:hover{background:#c9a227;color:#fff}" +
    ".chat-form{display:flex;gap:8px;padding:12px;border-top:1px solid rgba(13,27,42,.1)}" +
    ".chat-form input{flex:1;border:1px solid rgba(13,27,42,.18);border-radius:999px;padding:9px 14px;font-size:.88rem;background:#fff}" +
    ".chat-form button{border:none;border-radius:999px;padding:9px 16px;background:#c9a227;color:#fff;cursor:pointer;font-size:.82rem}" +
    ".chat-typing{font-style:italic;color:#5b6b7a}.chat-cta{display:inline-block;margin-top:8px;background:#c9a227;color:#fff!important;padding:8px 16px;border-radius:999px;text-decoration:none;font-size:.82rem}" +
    ".auth-card{max-width:440px;margin:0 auto;background:rgba(255,252,247,.86);backdrop-filter:blur(18px);border:1px solid rgba(255,255,255,.7);border-radius:16px;box-shadow:0 24px 54px rgba(10,25,45,.18);padding:36px 34px}" +
    ".newsletter-form{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.newsletter-form input{flex:1;min-width:180px;padding:10px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.12);color:#fff}" +
    ".reviews-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:24px}";
  document.head.appendChild(css);
  document.addEventListener("DOMContentLoaded", function () {
    var nav = document.querySelector(".navbar nav");
    if (nav) {
      [["rooms.html", "Rooms"], ["dining.html", "Dining"], ["offers.html", "Offers"]].forEach(function (l) {
        if (!nav.querySelector('a[href="' + l[0] + '"]')) { var a = document.createElement("a"); a.href = l[0]; a.textContent = l[1]; var r = nav.querySelector(".reserve-btn"); if (r) nav.insertBefore(a, r); else nav.appendChild(a); }
      });
      var u = user();
      if (u) {
        var acc = document.createElement("a"); acc.href = "account.html"; acc.textContent = "Account"; nav.appendChild(acc);
        var out = document.createElement("a"); out.href = "#"; out.textContent = "Logout"; out.addEventListener("click", function (e) { e.preventDefault(); logout(); }); nav.appendChild(out);
      } else {
        [["login.html", "Login"], ["signup.html", "Sign up"]].forEach(function (l) { var a = document.createElement("a"); a.href = l[0]; a.textContent = l[1]; nav.appendChild(a); });
      }
    }
    var footer = document.querySelector("footer");
    if (footer && !footer.querySelector(".newsletter-form")) {
      var wrap = document.createElement("div");
      wrap.innerHTML = '<p style="margin-top:18px">Newsletter</p><form class="newsletter-form"><input type="email" required placeholder="Your email address" aria-label="Email for newsletter"><button class="btn" type="submit">Subscribe</button></form><p class="newsletter-msg" aria-live="polite"></p>';
      footer.appendChild(wrap);
      wrap.querySelector("form").addEventListener("submit", function (e) {
        e.preventDefault();
        var email = wrap.querySelector("input").value.trim();
        var msg = wrap.querySelector(".newsletter-msg");
        api("/api/newsletter", { method: "POST", body: JSON.stringify({ email: email }) }).then(function () { msg.textContent = "Thank you for subscribing."; }).catch(function () {
          var list = JSON.parse(localStorage.getItem("celefi_newsletter") || "[]"); if (list.indexOf(email) < 0) list.push(email); localStorage.setItem("celefi_newsletter", JSON.stringify(list));
          msg.textContent = "Thank you for subscribing (demo store).";
        });
      });
    }
    var params = new URLSearchParams(window.location.search);
    var roomField = document.getElementById("roomType");
    if (roomField && params.get("roomType")) { roomField.value = params.get("roomType"); roomField.dispatchEvent(new Event("change", { bubbles: true })); }
    function authError(id, text) { var el = document.getElementById(id); if (el) el.textContent = text; }
    var signup = document.getElementById("signup-form");
    if (signup) signup.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = document.getElementById("signupName").value.trim();
      var email = document.getElementById("signupEmail").value.trim().toLowerCase();
      var pass = document.getElementById("signupPassword").value;
      if (name.length < 2 || pass.length < 8) { authError("authError", "Please enter your name and a password of at least 8 characters."); return; }
      api("/api/auth/signup", { method: "POST", body: JSON.stringify({ fullName: name, email: email, password: pass }) }).then(function (d) { setSession(d.token, d.user, "api"); window.location.href = "account.html"; }).catch(function () {
        hash(pass).then(function (h) {
          var users = JSON.parse(localStorage.getItem("celefi_users") || "[]");
          if (users.some(function (x) { return x.email === email; })) { authError("authError", "An account with this email already exists. Please log in."); return; }
          users.push({ name: name, email: email, passHash: h }); localStorage.setItem("celefi_users", JSON.stringify(users));
          setSession("demo-" + h.slice(0, 24), { name: name, email: email }, "demo"); window.location.href = "account.html";
        });
      });
    });
    var login = document.getElementById("login-form");
    if (login) login.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = document.getElementById("loginEmail").value.trim().toLowerCase();
      var pass = document.getElementById("loginPassword").value;
      api("/api/auth/login", { method: "POST", body: JSON.stringify({ email: email, password: pass }) }).then(function (d) { setSession(d.token, d.user, "api"); window.location.href = "account.html"; }).catch(function () {
        hash(pass).then(function (h) {
          var users = JSON.parse(localStorage.getItem("celefi_users") || "[]");
          var found = users.find(function (x) { return x.email === email && x.passHash === h; });
          if (!found) { authError("authError", "Invalid email or password. If you are new, please sign up first."); return; }
          setSession("demo-" + h.slice(0, 24), { name: found.name, email: found.email }, "demo"); window.location.href = "account.html";
        });
      });
    });
    if (/account\.html$/.test(window.location.pathname)) {
      var me = user();
      if (!me) { window.location.href = "login.html"; return; }
      var nameEl = document.getElementById("accountName"); if (nameEl) nameEl.textContent = me.name || me.fullName || "Guest";
      var emailEl = document.getElementById("accountEmail"); if (emailEl) emailEl.textContent = me.email;
      var modeEl = document.getElementById("accountMode"); if (modeEl) modeEl.textContent = localStorage.getItem("celefi_auth_mode") === "api" ? "Signed in via the hotel API." : "Demo mode: account stored in this browser only (password kept as a SHA-256 hash, never plain text).";
      var bookings = JSON.parse(localStorage.getItem("celefi_bookings") || "[]");
      var list = document.getElementById("accountBookings");
      if (list) list.innerHTML = bookings.length ? bookings.map(function (b) { return "<li>" + (b.reference || b.bookingReference || "Booking") + " - " + (b.roomType || "") + " - " + (b.checkIn || "") + " to " + (b.checkOut || "") + "</li>"; }).join("") : "<li>No bookings yet.</li>";
      var outBtn = document.getElementById("logoutBtn"); if (outBtn) outBtn.addEventListener("click", logout);
    }
    if (/(index\.html|\/)$/.test(window.location.pathname) && footer) {
      var sec = document.createElement("section");
      sec.className = "container";
      sec.innerHTML = '<div class="section-heading"><p class="eyebrow">Guest reviews</p><h2>Reviews</h2></div><div class="reviews-grid" id="reviewsList"></div>' +
        '<form id="review-form" style="max-width:560px;margin:32px auto 0;display:grid;gap:10px"><input id="reviewName" required placeholder="Your name" aria-label="Your name"><select id="reviewRating" aria-label="Rating"><option value="5">5 - Excellent</option><option value="4">4 - Very good</option><option value="3">3 - Good</option><option value="2">2 - Fair</option><option value="1">1 - Poor</option></select><textarea id="reviewComment" required placeholder="Your review" aria-label="Your review"></textarea><button class="btn" type="submit">Post review</button></form>';
      footer.parentNode.insertBefore(sec, footer);
      function renderReviews(items) {
        document.getElementById("reviewsList").innerHTML = items.length ? items.map(function (r) { return '<article class="testimonial-card" style="padding:22px"><p>"' + r.comment + '"</p><p><strong>' + r.name + "</strong> - " + r.rating + "/5</p></article>"; }).join("") : "<p>No reviews yet. Be the first to share your stay.</p>";
      }
      api("/api/reviews", { method: "GET" }).then(function (d) { renderReviews(d.reviews || d); }).catch(function () { renderReviews(JSON.parse(localStorage.getItem("celefi_reviews") || "[]")); });
      sec.querySelector("#review-form").addEventListener("submit", function (e) {
        e.preventDefault();
        var review = { name: document.getElementById("reviewName").value.trim(), rating: Number(document.getElementById("reviewRating").value), comment: document.getElementById("reviewComment").value.trim() };
        api("/api/reviews", { method: "POST", body: JSON.stringify(review) }).then(function () { return api("/api/reviews", { method: "GET" }); }).then(function (d) { renderReviews(d.reviews || d); }).catch(function () {
          var items = JSON.parse(localStorage.getItem("celefi_reviews") || "[]"); items.unshift(review); localStorage.setItem("celefi_reviews", JSON.stringify(items)); renderReviews(items);
        });
        e.target.reset();
      });
    }
    initChat();
  });
  function faq(text) {
    var t = text.toLowerCase();
    if (/price|cost|rate|much/.test(t)) return "Our rooms: Standard $120, Deluxe $200 and Suite $350 per night, breakfast options available.";
    if (/check.?in|check.?out|arrival|departure/.test(t)) return "Check-in is from 14:00 and check-out is until 12:00. Early check-in and late check-out are subject to availability.";
    if (/cancel/.test(t)) return "Cancellation is free up to 48 hours before check-in.";
    if (/breakfast/.test(t)) return "Breakfast is served daily from 06:30 to 10:30 in the main restaurant; it is included with Deluxe and Suite bookings.";
    if (/park/.test(t)) return "Secure on-site parking with valet service is available for guests.";
    if (/wifi|internet/.test(t)) return "Free high-speed wifi is available throughout the hotel.";
    if (/where|location|address|find/.test(t)) return "We are at 123 Corniche Road, Alexandria, Egypt, on the Mediterranean waterfront near the Bibliotheca Alexandrina.";
    if (/offer|deal|discount|honeymoon|weekend/.test(t)) return "Current offers: Weekend Escape, Honeymoon Package and Long Stay savings. See the Offers page for terms.";
    if (/pool|spa|gym|restaurant|dining/.test(t)) return "The hotel has an outdoor pool, spa, fitness centre and a Mediterranean restaurant. See the Dining page for hours.";
    return "I can help with booking a room, prices, check-in times, offers and our location in Alexandria. Try one of the quick options below.";
  }
  function initChat() {
    if (document.getElementById("chat-fab")) return;
    var fab = document.createElement("button");
    fab.id = "chat-fab"; fab.setAttribute("aria-label", "Open booking help chat");
    fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.7a8.5 8.5 0 1 1 16.1-3.8z"/></svg>';
    var panel = document.createElement("div");
    panel.id = "chat-panel"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Booking help chat");
    panel.innerHTML = '<div class="chat-head"><span>Booking help</span><button id="chat-close" aria-label="Close chat">x</button></div><div id="chat-log"></div><div class="chat-chips"></div><form class="chat-form"><input id="chat-input" placeholder="Type your message" aria-label="Chat message" autocomplete="off"><button type="submit">Send</button></form>';
    document.body.appendChild(fab); document.body.appendChild(panel);
    var log = panel.querySelector("#chat-log");
    var chips = panel.querySelector(".chat-chips");
    var input = panel.querySelector("#chat-input");
    var flow = null;
    function add(text, who, html) {
      var d = document.createElement("div"); d.className = "chat-msg " + (who === "user" ? "chat-user" : "chat-bot");
      if (html) d.innerHTML = text; else d.textContent = text;
      log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
    }
    function botSay(text, html) {
      var typing = add("Typing...", "bot"); typing.classList.add("chat-typing");
      setTimeout(function () { typing.remove(); add(text, "bot", html); }, 650);
    }
    function setChips(list) {
      chips.innerHTML = "";
      list.forEach(function (label) { var b = document.createElement("button"); b.type = "button"; b.className = "chat-chip"; b.textContent = label; b.addEventListener("click", function () { handle(label); }); chips.appendChild(b); });
    }
    function startFlow() { flow = { step: "checkIn" }; botSay("Wonderful. What is your check-in date? Please type it as YYYY-MM-DD, for example 2027-01-10."); setChips([]); }
    function validDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)); }
    function handle(text) {
      add(text, "user");
      if (flow) {
        if (flow.step === "checkIn") {
          if (!validDate(text)) { botSay("Please type the check-in date as YYYY-MM-DD."); return; }
          flow.checkIn = text; flow.step = "checkOut"; botSay("And your check-out date? (YYYY-MM-DD)"); return;
        }
        if (flow.step === "checkOut") {
          if (!validDate(text) || Date.parse(text) <= Date.parse(flow.checkIn)) { botSay("Check-out must be a valid date after check-in. Please try again (YYYY-MM-DD)."); return; }
          flow.checkOut = text; flow.step = "guests"; botSay("How many guests will stay?"); setChips(["1", "2", "3", "4"]); return;
        }
        if (flow.step === "guests") {
          var g = parseInt(text, 10);
          if (!g || g < 1 || g > 6) { botSay("Please choose between 1 and 6 guests."); return; }
          flow.guests = g; flow.step = "room"; botSay("Which room type would you like?"); setChips(["Standard", "Deluxe", "Suite"]); return;
        }
        if (flow.step === "room") {
          var room = Object.keys(PRICES).find(function (r) { return r.toLowerCase() === text.trim().toLowerCase(); });
          if (!room) { botSay("Please choose Standard, Deluxe or Suite."); setChips(["Standard", "Deluxe", "Suite"]); return; }
          var nights = Math.round((Date.parse(flow.checkOut) - Date.parse(flow.checkIn)) / 86400000);
          var total = nights * PRICES[room];
          var url = "register.html?checkIn=" + flow.checkIn + "&checkOut=" + flow.checkOut + "&guests=" + flow.guests + "&roomType=" + room;
          botSay("A " + room + " room for " + flow.guests + " guest(s), " + flow.checkIn + " to " + flow.checkOut + " is " + nights + " night(s) at $" + PRICES[room] + " = $" + total + " total.<br><a class=\"chat-cta\" href=\"" + url + "\">Continue to booking</a>", true);
          flow = null; setChips(["Book a room", "Room prices", "Offers"]); return;
        }
      }
      if (/book/i.test(text)) { startFlow(); return; }
      api("/api/chat", { method: "POST", body: JSON.stringify({ message: text }) }, 1500).then(function (d) { botSay(d.reply || faq(text)); }).catch(function () { botSay(faq(text)); });
    }
    fab.addEventListener("click", function () {
      var open = panel.classList.toggle("open");
      if (open && !log.children.length) {
        botSay("Hello and welcome to Alexandria Celefi Hotel. I can help you book a room or answer questions about your stay.");
        setChips(["Book a room", "Room prices", "Check-in times", "Offers", "Location"]);
      }
      if (open) input.focus();
    });
    panel.querySelector("#chat-close").addEventListener("click", function () { panel.classList.remove("open"); });
    panel.querySelector(".chat-form").addEventListener("submit", function (e) { e.preventDefault(); var v = input.value.trim(); if (!v) return; input.value = ""; handle(v); });
  }
})();

/* Checkout: Card (Stripe) or Crypto, demo-mode when unavailable */
document.addEventListener("DOMContentLoaded", function () {
  if (!/(register|account)\.html$/.test(window.location.pathname)) return;
  var footer = document.querySelector("footer");
  if (!footer || document.getElementById("checkout")) return;
  var API = window.CELEFI_API_BASE || "http://localhost:3000";
  var bookings = JSON.parse(localStorage.getItem("celefi_bookings") || "[]");
  var last = bookings[bookings.length - 1] || {};
  var reference = last.reference || last.bookingReference || "";
  var total = last.total || last.totalPrice || "";
  var sec = document.createElement("section");
  sec.id = "checkout"; sec.className = "container";
  sec.innerHTML = '<div class="auth-card" style="max-width:640px"><div class="section-heading"><p class="eyebrow">Payment</p><h2>Checkout</h2></div>' +
    '<p id="checkoutSummary">' + (reference ? "Booking " + reference + (total ? " - total $" + total : "") : "Complete a booking above, then pay here by card or crypto.") + "</p>" +
    '<label for="checkoutReference">Booking reference</label><input id="checkoutReference" value="' + reference + '" placeholder="CLF-XXXXXX">' +
    '<div style="display:flex;gap:10px;margin:16px 0"><button class="btn" id="payCardBtn" type="button">Pay by card (Stripe)</button><button class="btn" id="payCryptoBtn" type="button">Pay with crypto</button></div>' +
    '<div id="cryptoBox" style="display:none"><p id="cryptoInfo">Loading wallet details...</p><button class="btn" id="copyWalletBtn" type="button">Copy wallet address</button>' +
    '<label for="txHash">Transaction hash</label><input id="txHash" placeholder="0x...">' +
    '<button class="btn" id="submitTxBtn" type="button" style="margin-top:10px">Submit transaction</button></div>' +
    '<p id="checkoutMsg" aria-live="polite"></p></div>';
  footer.parentNode.insertBefore(sec, footer);
  var msg = sec.querySelector("#checkoutMsg");
  function ref() { return sec.querySelector("#checkoutReference").value.trim(); }
  sec.querySelector("#payCardBtn").addEventListener("click", function () {
    if (!ref()) { msg.textContent = "Please enter your booking reference first."; return; }
    fetch(API + "/api/payments/stripe/create-checkout-session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingReference: ref() }) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "Stripe unavailable"); return d; }); })
      .then(function (d) { if (d.url) window.location.href = d.url; })
      .catch(function (e) { msg.textContent = "Card payment is in demo mode: " + e.message + ". No payment was taken. Live payments need the hotel Stripe account keys on the server."; });
  });
  var wallet = "";
  sec.querySelector("#payCryptoBtn").addEventListener("click", function () {
    sec.querySelector("#cryptoBox").style.display = "block";
    fetch(API + "/api/payments/crypto/info").then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "Crypto unavailable"); return d; }); })
      .then(function (d) { wallet = d.walletAddress; sec.querySelector("#cryptoInfo").textContent = "Send USDT on " + d.network + " to: " + wallet; })
      .catch(function (e) { sec.querySelector("#cryptoInfo").textContent = "Crypto payment is in demo mode: " + e.message + ". No wallet is configured yet."; });
  });
  sec.querySelector("#copyWalletBtn").addEventListener("click", function () {
    if (wallet && navigator.clipboard) navigator.clipboard.writeText(wallet).then(function () { msg.textContent = "Wallet address copied."; });
    else msg.textContent = "No wallet address configured yet.";
  });
  sec.querySelector("#submitTxBtn").addEventListener("click", function () {
    var tx = sec.querySelector("#txHash").value.trim();
    if (!ref() || !tx) { msg.textContent = "Please enter the booking reference and transaction hash."; return; }
    fetch(API + "/api/payments/crypto/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingReference: ref(), txHash: tx }) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "Submit failed"); return d; }); })
      .then(function () { msg.textContent = "Transaction recorded as pending verification. Thank you."; })
      .catch(function (e) { msg.textContent = "Demo mode: transaction noted locally only (" + e.message + ")."; localStorage.setItem("celefi_crypto_tx", tx); });
  });
});

/* Refined reviews: gold stars and star-rating selector */
document.addEventListener("DOMContentLoaded", function () {
  var list = document.getElementById("reviewsList");
  if (!list) return;
  var section = list.closest("section");
  if (section) section.id = "reviews";
  function decorate() {
    list.querySelectorAll("article").forEach(function (card) {
      if (card.querySelector(".review-stars")) return;
      var match = card.textContent.match(/(\d)\s*\/\s*5/);
      var rating = match ? Math.max(1, Math.min(5, Number(match[1]))) : 5;
      var stars = document.createElement("div");
      stars.className = "review-stars";
      stars.setAttribute("aria-label", rating + " out of 5 stars");
      stars.textContent = "\u2605".repeat(rating) + "\u2606".repeat(5 - rating);
      card.insertBefore(stars, card.firstChild);
    });
  }
  decorate();
  new MutationObserver(decorate).observe(list, { childList: true });
  var select = document.getElementById("reviewRating");
  if (select && !document.querySelector(".star-rating")) {
    var wrap = document.createElement("div");
    wrap.className = "star-rating";
    wrap.setAttribute("role", "radiogroup");
    wrap.setAttribute("aria-label", "Your rating");
    for (var i = 1; i <= 5; i++) {
      (function (value) {
        var b = document.createElement("button");
        b.type = "button";
        b.textContent = "\u2605";
        b.setAttribute("aria-label", value + " star" + (value > 1 ? "s" : ""));
        b.addEventListener("click", function () { select.value = String(value); paint(); });
        wrap.appendChild(b);
      })(i);
    }
    function paint() {
      wrap.querySelectorAll("button").forEach(function (b, idx) { b.classList.toggle("on", idx < Number(select.value)); });
    }
    select.style.display = "none";
    select.parentNode.insertBefore(wrap, select);
    paint();
  }
});

/* Booking guest-detail validation (capture, before submit handler) */
document.addEventListener('submit', function (e) {
  if (!e.target || e.target.id !== 'booking-form') return;
  var n = document.getElementById('fullName'), m = document.getElementById('email'), p = document.getElementById('phone'), err = document.getElementById('formError');
  var bad = !n.value.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m.value.trim()) || !p.value.trim();
  if (bad) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (err) err.textContent = 'Please enter your full name, a valid email address and a phone number.';
  }
}, true);
/* Friendlier demo-mode wording */
new MutationObserver(function () {
  document.querySelectorAll('#checkoutMsg, #cryptoMsg').forEach(function (el) {
    if (el.textContent.indexOf('Failed to fetch') !== -1) el.textContent = el.textContent.replace('Failed to fetch', 'booking API unreachable');
  });
}).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
