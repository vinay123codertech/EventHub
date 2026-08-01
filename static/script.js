"use strict";

let currentPage = "home";
let eventData = [];
let assistantHistory = [];
let currentUser = null;

const navButtons = document.querySelectorAll(".nav-link[data-page]");
const pageElements = document.querySelectorAll(".page");
const loginNav = document.getElementById("login-nav");
const registerNav = document.getElementById("register-nav");
const logoutNav = document.getElementById("logout-nav");

function showPage(page) {
  currentPage = page;
  pageElements.forEach((section) => section.classList.toggle("active", section.id === `${page}-page`));
  navButtons.forEach((button) => button.classList.toggle("active", button.dataset.page === page));
}

function showSection(page) {
  showPage(page);
}

function setMessage(element, text, success = true) {
  element.textContent = text;
  element.classList.add("show");
  element.style.background = success ? "rgba(245,158,11,0.1)" : "rgba(239,68,68,0.12)";
  element.style.color = success ? "#fbbf24" : "#f87171";
}

function clearMessage(element) {
  element.textContent = "";
  element.classList.remove("show");
}

function updateAuthUI() {
  const saved = JSON.parse(localStorage.getItem("user") || localStorage.getItem("eventhub_user") || "null");
  currentUser = saved;
  if (saved) {
    loginNav.hidden = true;
    registerNav.hidden = true;
    logoutNav.hidden = false;
    const displayName = saved.name || saved.full_name || "User";
    logoutNav.textContent = `Logout • ${displayName}`;
  } else {
    loginNav.hidden = false;
    registerNav.hidden = false;
    logoutNav.hidden = true;
  }
  populateBookingUserDetails();
}

function saveUser(user) {
  localStorage.setItem("user", JSON.stringify(user));
  localStorage.removeItem("eventhub_user");
  updateAuthUI();
}

function populateBookingUserDetails() {
  const container = document.getElementById("book-user-info");
  if (!container) return;
  const user = currentUser || JSON.parse(localStorage.getItem("user") || localStorage.getItem("eventhub_user") || "null");
  if (user) {
    const displayName = user.name || user.full_name || "Guest";
    container.innerHTML = `<strong>${displayName}</strong><br />${user.email}<br />${user.phone}`;
    container.classList.add("show");
  } else {
    container.innerHTML = "";
    container.classList.remove("show");
  }
}

function loadEvents() {
  fetch("/api/events")
    .then((res) => res.json())
    .then((data) => {
      eventData = data.events || [];
      const homeEvents = document.getElementById("home-events");
      const eventList = document.getElementById("events-list");
      const bookingEvent = document.getElementById("book-event") || document.getElementById("booking-event");
      const heroNext = document.getElementById("hero-next-event");
      homeEvents.innerHTML = "";
      eventList.innerHTML = "";
      if (bookingEvent) {
        bookingEvent.innerHTML = '<option value="">Choose an Event</option>';
      }

      eventData.forEach((event) => {
        const card = document.createElement("article");
        card.className = "event-card card";
        card.innerHTML = `
          <h3>${event.name}</h3>
          <p>${event.description}</p>
          <div class="meta">${event.date} • ${event.time}</div>
          <div class="meta">${event.venue}</div>
          <div class="meta">${event.price}</div>
          <button class="pill" data-book="${event.name}">Book Now</button>
        `;
        homeEvents.appendChild(card);

        const listCard = card.cloneNode(true);
        listCard.querySelector(".pill").textContent = "Book Now";
        eventList.appendChild(listCard);
        if (bookingEvent) {
          const option = document.createElement("option");
          option.value = event.name;
          option.textContent = event.name;
          bookingEvent.appendChild(option);
        }
      });

      const nextEvent = eventData.find((event) => new Date(event.target_date) > new Date()) || eventData[0];
      heroNext.textContent = nextEvent ? `${nextEvent.name} • ${nextEvent.date}` : "No upcoming events";

      document.querySelectorAll("[data-book]").forEach((button) => {
        button.addEventListener("click", () => {
          if (!currentUser) {
            showPage("login");
            setMessage(document.getElementById("login-message"), "Please login to book this event.", false);
            return;
          }
          const eventName = button.dataset.book;
          const bookingEvent = document.getElementById("book-event") || document.getElementById("booking-event");
          if (bookingEvent) {
            bookingEvent.value = eventName;
          }
          showPage("book");
        });
      });
    })
    .catch(() => {
      document.getElementById("hero-next-event").textContent = "Events unavailable";
    });
}

function renderSpeakers() {
  const speakers = [
    { name: "Dr. Rajan Mehta", title: "AI & Future Tech", topic: "Tech Innovation Summit 2026", initials: "RM" },
    { name: "Priya Sharma", title: "Data Science Expert", topic: "AI & Data Science Workshop", initials: "PS" },
    { name: "Arjun Kapoor", title: "Startup Investor", topic: "Startup Networking Meet", initials: "AK" },
    { name: "Dr. Ananya Singh", title: "Machine Learning", topic: "Cybersecurity Conference", initials: "AS" },
    { name: "Vikram Nair", title: "IoT & Smart Cities", topic: "Tech Innovation Summit 2026", initials: "VN" },
    { name: "Neha Verma", title: "Cybersecurity Expert", topic: "Cybersecurity Conference", initials: "NV" },
    { name: "Rohan Das", title: "Music Producer & Artist", topic: "Music & Arts Festival 2026", initials: "RD" },
    { name: "Kavya Reddy", title: "Entrepreneurship Coach", topic: "Entrepreneurship Bootcamp", initials: "KR" },
    { name: "Amit Patel", title: "Blockchain Developer", topic: "Tech Innovation Summit 2026", initials: "AP" },
    { name: "Sunita Rao", title: "Digital Marketing Guru", topic: "Startup Networking Meet", initials: "SR" },
  ];

  const container = document.getElementById("speakers-grid");
  container.innerHTML = "";
  speakers.forEach((speaker) => {
    const card = document.createElement("article");
    card.className = "speaker-card card";
    card.innerHTML = `
      <img src="https://ui-avatars.com/api/?name=${speaker.initials}&background=f59e0b&color=fff" alt="${speaker.name}" />
      <h3>${speaker.name}</h3>
      <p><strong>${speaker.title}</strong></p>
      <p>${speaker.topic}</p>
    `;
    container.appendChild(card);
  });
}

function attachNavHandlers() {
  document.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      const page = button.dataset.page;
      if (page === "book" && !currentUser) {
        showPage("login");
        setMessage(document.getElementById("login-message"), "Please login before booking.", false);
        return;
      }
      showPage(page);
    });
  });
}

function attachForms() {
  document.getElementById("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value.trim();
    const message = document.getElementById("login-message");
    const response = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    const data = await response.json();
    if (!data.success) {
      setMessage(message, data.error || "Login failed", false);
      return;
    }
    saveUser(data.user);
    setMessage(message, `Welcome back, ${data.user.name || data.user.full_name || "there"}!`, true);
    showPage("home");
  });

  document.getElementById("register-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const full_name = document.getElementById("register-name").value.trim();
    const email = document.getElementById("register-email").value.trim();
    const phone = document.getElementById("f-phone").value.trim();
    const password = document.getElementById("register-password").value.trim();
    const message = document.getElementById("register-message");
    if (!/^\d{10}$/.test(phone)) {
      setMessage(message, "Please enter a valid 10-digit phone number.", false);
      return;
    }
    const response = await fetch("/api/register-user", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: full_name, email, phone, password }) });
    const data = await response.json();
    if (!data.success) {
      setMessage(message, data.error || "Registration failed", false);
      return;
    }
    saveUser({ name: data.user.name || full_name, email: data.user.email || email, phone: data.user.phone || phone });
    setMessage(message, "Account created successfully.", true);
    showPage("book");
    document.getElementById("booking-message").textContent = "";
    document.getElementById("booking-confirmation").hidden = true;
  });

  const bookingForm = document.getElementById("booking-form");
  if (bookingForm) {
    bookingForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = document.getElementById("booking-message");
      const confirmation = document.getElementById("booking-confirmation");
      if (!currentUser) {
        setMessage(message, "Please login to book an event", false);
        return;
      }
      const payload = {
        name: currentUser.name || currentUser.full_name || "Guest",
        email: currentUser.email,
        phone: currentUser.phone,
        event: document.getElementById("book-event").value,
        ticket_type: document.getElementById("book-ticket").value,
        date: document.getElementById("book-date").value,
        time_slot: document.getElementById("book-time").value,
        voucher_code: document.getElementById("book-voucher").value.trim(),
      };
      const response = await fetch("/api/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!data.success) {
        setMessage(message, data.error || "Booking failed", false);
        confirmation.hidden = true;
        return;
      }
      setMessage(message, "Booking confirmed. Please review your details below.", true);
      const qrMarkup = data.registration.qr_url ? `<img src="${data.registration.qr_url}" alt="QR" style="width:160px;height:160px;margin-top:12px;border-radius:12px;" />` : "";
      confirmation.hidden = false;
      confirmation.innerHTML = `
        <h3>Booking confirmed</h3>
        <p><strong>Booking ID:</strong> ${data.registration.booking_id}</p>
        <p><strong>Event:</strong> ${data.registration.event}</p>
        <p><strong>Date:</strong> ${data.registration.date || "Not provided"}</p>
        <p><strong>Time:</strong> ${data.registration.time_slot || "Not provided"}</p>
        ${qrMarkup}
        <button class="btn btn-secondary" id="view-bookings-btn" type="button">View My Bookings</button>
      `;
      document.getElementById("view-bookings-btn").addEventListener("click", () => {
        showPage("history");
        loadHistory();
      });
      await loadHistory();
    });
  }

  document.getElementById("contact-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      name: document.getElementById("contact-name").value.trim(),
      email: document.getElementById("contact-email").value.trim(),
      message: document.getElementById("contact-message").value.trim(),
    };
    const message = document.getElementById("contact-message-box");
    const response = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json();
    if (!data.success) {
      setMessage(message, data.error || "Could not send your message", false);
      return;
    }
    setMessage(message, "Thanks! Your message was saved successfully.", true);
  });

  document.getElementById("admin-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = document.getElementById("admin-password").value;
    const result = document.getElementById("admin-result");
    const response = await fetch(`/api/admin/all-registrations?password=${encodeURIComponent(password)}`);
    const data = await response.json();
    if (!data.success) {
      setMessage(result, data.error || "Unauthorized", false);
      return;
    }
    setMessage(result, "Admin access granted", true);
    renderAdmin(data);
  });

  document.getElementById("assistant-send").addEventListener("click", sendAssistantMessage);
  document.getElementById("assistant-input").addEventListener("keydown", (event) => {
    if (event.key === "Enter") sendAssistantMessage();
  });
  document.querySelectorAll(".qa-btn[data-message]").forEach((button) => {
    button.addEventListener("click", () => sendAssistantMessage(button.dataset.message));
  });
}

function appendAssistantMessage(role, content) {
  const container = document.getElementById("assistant-messages");
  const bubble = document.createElement("div");
  bubble.className = `msg-bubble ${role}`;
  bubble.textContent = content;
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
}

async function sendAssistantMessage(messageOverride) {
  const input = document.getElementById("assistant-input");
  const content = (messageOverride || input.value).trim();
  if (!content) return;
  input.value = "";
  appendAssistantMessage("user", content);
  try {
    const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: content, history: assistantHistory }) });
    const data = await response.json();
    assistantHistory = data.history || [];
    appendAssistantMessage("bot", data.reply || "No reply");
  } catch {
    appendAssistantMessage("bot", "The AI assistant is currently unavailable. Please ensure Ollama is running.");
  }
}

async function loadHistory() {
  const historyList = document.getElementById("history-list");
  if (!currentUser) {
    historyList.innerHTML = '<div class="history-item">Please login to view your bookings.</div>';
    return;
  }
  const response = await fetch(`/api/my-bookings?email=${encodeURIComponent(currentUser.email)}`);
  const data = await response.json();
  if (!data.bookings.length) {
    historyList.innerHTML = '<div class="history-item">No bookings yet.</div>';
    return;
  }
  historyList.innerHTML = data.bookings.map((booking) => `
    <div class="history-item">
      <strong>${booking.event}</strong><br />
      ${booking.date || booking.registered_at} • ${booking.ticket_type} • ${booking.booking_id}<br />
      ${booking.qr_url ? `<img src="${booking.qr_url}" alt="QR" style="width:120px;height:120px;margin-top:12px;border-radius:12px;" />` : ""}
    </div>
  `).join("");
}

async function submitBooking() {
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    
    if (!user.email) {
        alert("Please login or register first!");
        showSection("register");
        return;
    }

    const eventVal  = document.getElementById("book-event").value.trim();
    const ticket    = document.getElementById("book-ticket").value.trim();
    const date      = document.getElementById("book-date").value.trim();
    const time      = document.getElementById("book-time").value.trim();
    const voucher   = document.getElementById("book-voucher") 
                      ? document.getElementById("book-voucher").value.trim() 
                      : "";
    const errorEl   = document.getElementById("book-error");

    // Show error helper
    function showError(msg) {
        if (errorEl) {
            errorEl.textContent = msg;
            errorEl.style.display = "block";
        } else {
            alert(msg);
        }
    }

    function showErr(msg) {
        showError(msg);
    }

    // Hide error
    if (errorEl) errorEl.style.display = "none";

    // Validate all fields
    if (!eventVal) { showError("Please select an event."); return; }
    if (!ticket)   { showError("Please select a ticket type."); return; }
    if (!date)     { showError("Please select a date."); return; }
    if (!time)     { showError("Please select a time slot."); return; }

    // Get price from ticket type
    const prices = { "General": 500, "Student": 300, "VIP": 1000 };
    const price  = prices[ticket] || 500;

    // Disable button and show loading
    const btn = document.getElementById("book-submit-btn");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Booking...";
    }

    try {
        const res = await fetch("/api/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name:        user.name  || "Guest",
                email:       user.email || "",
                phone:       user.phone || "",
                event:       eventVal,
                ticket_type: ticket,
                date:        date,
                time:        time,
                voucher:     voucher,
                price:       price
            }),
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            showErr(err.error || "Server returned error: " + res.status);
            return;
        }

        const data = await res.json();

        if (data.success) {
            // Show confirmation
            const reg = data.registration;
            
            // Hide form
            const formCard = document.querySelector(".book-form-card");
            if (formCard) formCard.style.display = "none";

            // Show confirmation div
            let confirmDiv = document.getElementById("booking-confirmation");
            if (!confirmDiv) {
                confirmDiv = document.createElement("div");
                confirmDiv.id = "booking-confirmation";
                confirmDiv.style.cssText = `
                    background: #1a1a2e;
                    border: 1px solid #f59e0b;
                    border-radius: 16px;
                    padding: 32px;
                    text-align: center;
                    max-width: 600px;
                    margin: 20px auto;
                    color: #fff;
                `;
                document.getElementById("section-book").appendChild(confirmDiv);
            }

            confirmDiv.innerHTML = `
                <div style="font-size:3rem; margin-bottom:16px;">🎉</div>
                <h2 style="color:#f59e0b; margin-bottom:16px;">
                    Booking Confirmed!
                </h2>
                <div style="background:#0d0d1a; border-radius:12px; 
                            padding:20px; text-align:left; 
                            margin-bottom:20px; line-height:2;">
                    <div>🆔 <strong style="color:#f59e0b;">
                        Booking ID:</strong> ${reg.booking_id}</div>
                    <div>👤 <strong style="color:#f59e0b;">
                        Name:</strong> ${reg.name}</div>
                    <div>📧 <strong style="color:#f59e0b;">
                        Email:</strong> ${reg.email}</div>
                    <div>🎪 <strong style="color:#f59e0b;">
                        Event:</strong> ${reg.event}</div>
                    <div>🎟️ <strong style="color:#f59e0b;">
                        Ticket:</strong> ${reg.ticket_type} Pass</div>
                    <div>💰 <strong style="color:#f59e0b;">
                        Amount:</strong> ₹${reg.price}</div>
                    <div>📅 <strong style="color:#f59e0b;">
                        Date:</strong> ${reg.date || date}</div>
                    <div>⏰ <strong style="color:#f59e0b;">
                        Time:</strong> ${reg.time || time}</div>
                </div>
                ${reg.qr_url ? `
                <div class="qr-wrapper" id="qr-wrapper" hidden>
                    <p class="qr-label">
                        📱 Your QR Code — Show at Entry Gate
                    </p>
                    <img id="qr-img" src="" alt="QR Code" class="qr-img"
                         style="width:200px; height:200px; display:block; margin:0 auto 12px; border-radius:12px; border:3px solid #7C3AED;" />
                    <a id="qr-download" href="#" download="QR_Code.png" class="qr-download-btn"
                       style="display:inline-block; padding:10px 20px; background:rgba(124,58,237,.2); border:1px solid #7C3AED; color:#a78bfa; border-radius:99px; text-decoration:none; font-size:.85rem; font-weight:600;">
                        ⬇️ Download QR Code
                    </a>
                </div>` : ""}
                <button onclick="bookAnother()"
                    style="padding:12px 30px; border-radius:10px;
                           background:linear-gradient(135deg,#f59e0b,#d97706);
                           color:#000; font-weight:700; border:none;
                           cursor:pointer; font-size:1rem; margin-right:10px;">
                    + Book Another
                </button>
                <button onclick="showSection('history')"
                    style="padding:12px 30px; border-radius:10px;
                           background:transparent;
                           border:1px solid #f59e0b;
                           color:#f59e0b; font-weight:700;
                           cursor:pointer; font-size:1rem;">
                    View My Bookings
                </button>
            `;
            confirmDiv.style.display = "block";

            if (reg.qr_url) {
                const qrWrapper = document.getElementById("qr-wrapper");
                const qrImg = document.getElementById("qr-img");
                const qrDownload = document.getElementById("qr-download");
                
                if (qrWrapper && qrImg && qrDownload) {
                    qrWrapper.removeAttribute("hidden");
                    qrImg.src = reg.qr_url;
                    qrImg.style.display = "block";
                    qrImg.style.width = "200px";
                    qrImg.style.height = "200px";
                    qrImg.style.margin = "0 auto";
                    qrImg.style.border = "3px solid #7C3AED";
                    qrImg.style.borderRadius = "12px";
                    qrDownload.href = reg.qr_url;
                    qrDownload.download = `${reg.booking_id}_QR.png`;
                    qrDownload.style.display = "inline-block";
                    qrDownload.textContent = "⬇️ Download QR Code";
                    qrDownload.addEventListener("click", function(e) {
                        e.preventDefault();
                        const link = document.createElement("a");
                        link.href = reg.qr_url;
                        link.download = `${reg.booking_id}_QR.png`;
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                    });
                }
            }

            // Update stats
            if (typeof loadStats === "function") loadStats();

        } else {
            showError(data.error || "Booking failed. Please try again.");
        }

    } catch (err) {
        console.error("Booking error:", err);
        showErr(
          "Cannot connect to server. " +
          "Make sure you opened http://127.0.0.1:5000 in browser " +
          "and Flask is running in terminal."
        );
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = "Book Now 🎟️";
        }
    }
}

// Reset form for new booking
function bookAnother() {
    const confirmDiv = document.getElementById("booking-confirmation");
    if (confirmDiv) confirmDiv.style.display = "none";
    const formCard = document.querySelector(".book-form-card");
    if (formCard) formCard.style.display = "block";
    document.getElementById("book-event").value  = "";
    document.getElementById("book-ticket").value = "";
    document.getElementById("book-date").value   = "";
    document.getElementById("book-time").value   = "";
    if (document.getElementById("book-voucher"))
        document.getElementById("book-voucher").value = "";
}

function renderAdmin(data) {
  const stats = document.getElementById("admin-stats");
  stats.innerHTML = `
    <div class="admin-stat"><strong>${data.stats.total}</strong><br />Total Registrations</div>
    <div class="admin-stat"><strong>${data.stats.checked_in}</strong><br />Checked In</div>
    <div class="admin-stat"><strong>₹${data.stats.revenue}</strong><br />Revenue</div>
  `;

  const registrations = document.getElementById("admin-registrations");
  registrations.innerHTML = '<h3>Registrations</h3>' + data.registrations.map((item) => `
    <div class="admin-item">
      <strong>${item.name}</strong> • ${item.event} • ${item.ticket_type}<br />
      Booking ID: ${item.booking_id} • Status: ${item.checked_in ? "Checked In" : "Pending"}
      ${!item.checked_in ? `<button class="btn btn-secondary" data-checkin="${item.booking_id}">Mark Checked In</button>` : ""}
    </div>
  `).join("");

  document.querySelectorAll("[data-checkin]").forEach((button) => {
    button.addEventListener("click", async () => {
      const response = await fetch("/api/checkin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ booking_id: button.dataset.checkin }) });
      await response.json();
      document.getElementById("admin-form").dispatchEvent(new Event("submit"));
    });
  });

  const contacts = document.getElementById("admin-contacts");
  contacts.innerHTML = '<h3>Contacts</h3>' + data.contacts.map((item) => `
    <div class="admin-item">${item.name} • ${item.email}<br />${item.message}</div>
  `).join("");
}

logoutNav.addEventListener("click", () => {
  localStorage.removeItem("user");
  localStorage.removeItem("eventhub_user");
  currentUser = null;
  updateAuthUI();
  showPage("home");
});

function init() {
  updateAuthUI();
  attachNavHandlers();
  attachForms();
  renderSpeakers();
  loadEvents();
  loadHistory();
  if (currentUser) {
  }
  showPage("home");
}

init();
