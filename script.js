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
