"""
EventHub Assistant — app.py
Run: python app.py  →  open http://127.0.0.1:5000
"""

import json
import os
import re
import socket
import traceback
import uuid
from datetime import datetime
from typing import Optional

import uvicorn
from bson import ObjectId
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from passlib.context import CryptContext
from pydantic import BaseModel, Field

try:
    from pymongo import MongoClient
except BaseException as exc:  # pragma: no cover - defensive for Windows/Python import issues
    MongoClient = None
    PYMONGO_IMPORT_ERROR = exc
else:
    PYMONGO_IMPORT_ERROR = None

# QR code generation
try:
    import qrcode
    from PIL import Image

    QR_AVAILABLE = True
except ImportError:
    QR_AVAILABLE = False

# Ollama HTTP client
try:
    import requests as req_lib

    OLLAMA_AVAILABLE = True
except ImportError:
    OLLAMA_AVAILABLE = False

app = FastAPI(title="EventHub API")
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

# ─── Paths ─────────────────────────────────────────────
BASE_DIR = os.path.dirname(__file__)
REG_FILE = "/tmp/registrations.json"
QR_DIR = "/tmp/qr_codes"
os.makedirs(QR_DIR, exist_ok=True)

# ─── MongoDB ───────────────────────────────────────────
if MongoClient is not None:
    try:
        client = MongoClient("mongodb://localhost:27017/", serverSelectionTimeoutMS=1000)
        db = client["eventbot_db"]
        col = db["registrations"]
        users_col = db["users"]
        contacts_col = db["contacts"]
        MONGO_AVAILABLE = True
    except BaseException:
        client = None
        db = None
        col = None
        users_col = None
        contacts_col = None
        MONGO_AVAILABLE = False
else:
    client = None
    db = None
    col = None
    users_col = None
    contacts_col = None
    MONGO_AVAILABLE = False

pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")

# ─── Ollama Config ───────────────────────────────────
OLLAMA_URL   = "http://localhost:11434/api/chat"
OLLAMA_MODEL = "gemma3"

SYSTEM_PROMPT = """You are EventHub Assistant — a professional, friendly AI assistant for EventHub.

Your ONLY job is to help users with:
- Event registration details and process
- Ticket booking information (General ₹500, Student ₹300, VIP ₹1000)
- Event schedule, sessions, speakers, and workshops
- Venue details, parking, and directions
- QR code check-in instructions
- Cancellation and refund policies
- Frequently asked questions about events

EVENTS AVAILABLE:
1. Tech Innovation Summit 2026 — 15 July 2026, 9:00 AM–6:00 PM
2. AI & Data Science Workshop — 20 July 2026, 10:00 AM–4:00 PM
3. Startup Networking Meet — 25 July 2026, 5:00 PM–9:00 PM
4. Music & Arts Festival 2026 — 10 August 2026, 6:00 PM–11:00 PM
5. Cybersecurity Conference — 18 August 2026, 9:00 AM–5:00 PM
6. Entrepreneurship Bootcamp — 5 September 2026, 10:00 AM–4:00 PM

TICKET PRICES:
- General Pass: ₹500
- Student Pass: ₹300
- VIP Pass: ₹1000

VENUE: TechHub Convention Center, Innovation Park, Bangalore - 560001
CONTACT: events@eventhub.com | +91 98765 43210

Keep answers concise, professional, and formatted with emojis for readability.
If asked about unrelated topics, politely redirect to event-related queries.
"""

# ─── Event Data ─────────────────────────────────────────
EVENTS = [
    {
        "name": "Tech Innovation Summit 2026",
        "date": "15 July 2026",
        "time": "9:00 AM – 6:00 PM",
        "venue": "Main Hall, TechHub Convention Center",
        "description": "The biggest tech event of the year featuring AI, blockchain, and IoT.",
        "target_date": "2026-07-15",
        "price": "From ₹300",
    },
    {
        "name": "AI & Data Science Workshop",
        "date": "20 July 2026",
        "time": "10:00 AM – 4:00 PM",
        "venue": "Workshop Hall A, TechHub Convention Center",
        "description": "Hands-on workshop covering ML, deep learning, and data pipelines.",
        "target_date": "2026-07-20",
        "price": "From ₹300",
    },
    {
        "name": "Startup Networking Meet",
        "date": "25 July 2026",
        "time": "5:00 PM – 9:00 PM",
        "venue": "Rooftop Arena, TechHub Convention Center",
        "description": "Connect with 200+ founders, investors, and startup enthusiasts.",
        "target_date": "2026-07-25",
        "price": "From ₹300",
    },
    {
        "name": "Music & Arts Festival 2026",
        "date": "10 August 2026",
        "time": "6:00 PM – 11:00 PM",
        "venue": "Garden Arena, TechHub Convention Center",
        "description": "An evening of music, performance art, and curated experiences.",
        "target_date": "2026-08-10",
        "price": "From ₹500",
    },
    {
        "name": "Cybersecurity Conference",
        "date": "18 August 2026",
        "time": "9:00 AM – 5:00 PM",
        "venue": "Security Hall, TechHub Convention Center",
        "description": "Expert sessions for CISOs, security leaders, and innovation teams.",
        "target_date": "2026-08-18",
        "price": "From ₹400",
    },
    {
        "name": "Entrepreneurship Bootcamp",
        "date": "5 September 2026",
        "time": "10:00 AM – 4:00 PM",
        "venue": "Innovation Lab, TechHub Convention Center",
        "description": "A high-impact bootcamp for founders, operators, and startup leaders.",
        "target_date": "2026-09-05",
        "price": "From ₹350",
    },
]

TICKET_PRICES = {"General": 500, "Student": 300, "VIP": 1000}

# ─── MongoDB Storage ───────────────────────────────────
def fix_mongo(doc):
    """Remove _id field from MongoDB document so it can be returned as JSON safely."""
    if doc is None:
        return None
    if isinstance(doc, list):
        return [fix_mongo(d) for d in doc]
    if isinstance(doc, dict):
        doc = dict(doc)
        doc.pop("_id", None)
        return doc
    if isinstance(doc, ObjectId):
        return str(doc)
    return doc


def save_registrations(regs):
    os.makedirs(os.path.dirname(REG_FILE), exist_ok=True)
    with open(REG_FILE, "w", encoding="utf-8") as handle:
        json.dump(regs, handle, indent=2)
    return regs


def load_registrations():
    if os.path.exists(REG_FILE):
        try:
            with open(REG_FILE, "r", encoding="utf-8") as handle:
                return fix_mongo(json.load(handle))
        except Exception:
            pass
    if not MONGO_AVAILABLE:
        return []
    results = list(col.find({}))
    return fix_mongo(results)


def add_registration(reg):
    if MONGO_AVAILABLE:
        col.insert_one(reg)
        reg.pop("_id", None)
        return reg
    try:
        regs = load_registrations()
        regs.append(reg)
        save_registrations(regs)
    except Exception:
        pass
    reg.pop("_id", None)
    return reg


def find_registration(identifier):
    if not MONGO_AVAILABLE:
        return None
    identifier = identifier.strip().lower()
    result = col.find_one(
        {"$or": [
            {"booking_id": {"$regex": f"^{identifier}$", "$options": "i"}},
            {"email": identifier},
        ]}
    )
    return fix_mongo(result)


def update_registration(booking_id, **changes):
    if not MONGO_AVAILABLE:
        return None
    col.update_one({"booking_id": booking_id}, {"$set": changes})
    result = col.find_one({"booking_id": booking_id})
    return fix_mongo(result)


def get_loyalty_summary(phone):
    if not MONGO_AVAILABLE:
        return {"points": 0, "vouchers": [], "progress_percent": 0}
    phone = (phone or "").strip()
    booking_count = col.count_documents({"phone": phone}) if col is not None else 0
    points = booking_count
    voucher_count = points // 4
    vouchers = [f"EVH-GEN-{i+1:03d}" for i in range(voucher_count)]
    progress_percent = min(100, (points % 4) * 25)
    return {"points": points, "vouchers": vouchers, "progress_percent": progress_percent}


# ─── QR Code Generation ─────────────────────────────────
def generate_qr(booking_id, name, event, ticket_type):
    if not QR_AVAILABLE:
        return None
    try:
        import base64
        from io import BytesIO
        
        data = json.dumps({
            "booking_id": booking_id,
            "name":       name,
            "event":      event,
            "ticket":     ticket_type,
        })
        
        qr = qrcode.QRCode(
            version=1,
            box_size=8,
            border=4
        )
        qr.add_data(data)
        qr.make(fit=True)
        
        img = qr.make_image(
            fill_color="#7C3AED",
            back_color="white"
        )
        
        filename = f"{booking_id}.png"
        filepath = os.path.join(QR_DIR, filename)
        img.save(filepath)
        
        buffer = BytesIO()
        img.save(buffer, format="PNG")
        buffer.seek(0)
        b64 = base64.b64encode(
            buffer.getvalue()
        ).decode("utf-8")
        
        return f"data:image/png;base64,{b64}"
        
    except Exception as e:
        print("QR generation error:", e)
        return None


def make_booking_id():
    return "EH" + uuid.uuid4().hex[:7].upper()


# ─── Ollama Chat ───────────────────────────────────────
def ollama_chat(history):
    try:
        messages = [{"role": "system",
                     "content": SYSTEM_PROMPT}] + history
        response = req_lib.post(
            OLLAMA_URL,
            json={
                "model":    OLLAMA_MODEL,
                "messages": messages,
                "stream":   False
            },
            timeout=60
        )
        if response.status_code == 200:
            return response.json()\
                ["message"]["content"]
        return (
            "⚠️ Ollama error. "
            "Run: ollama run gemma3"
        )
    except req_lib.exceptions.ConnectionError:
        return (
            "⚠️ Ollama is not running.\n\n"
            "Please open terminal and run:\n"
            "ollama run gemma3\n\n"
            "Then refresh this page."
        )
    except Exception as e:
        return f"⚠️ Error: {str(e)}"


# ─── Pydantic Models ───────────────────────────────────
class RegisterModel(BaseModel):
    name: str
    email: str
    phone: str
    event: str
    ticket_type: str
    date: str = ""
    time: str = ""
    voucher: str = ""
    price: int = 500
    time_slot: Optional[str] = None
    voucher_code: Optional[str] = None


class ChatModel(BaseModel):
    message: str
    history: list = Field(default_factory=list)


class LookupModel(BaseModel):
    identifier: str


class CheckinModel(BaseModel):
    booking_id: str


class UserRegisterModel(BaseModel):
    name: Optional[str] = None
    full_name: Optional[str] = None
    email: str
    phone: str
    password: str


class LoginModel(BaseModel):
    email: str
    password: str


class ContactModel(BaseModel):
    name: str
    email: str
    message: str


# ─── Routes ─────────────────────────────────────────────
@app.get("/")
async def index(request: Request):
    return templates.TemplateResponse(request=request, name="index.html")


@app.post("/api/chat")
async def chat(data: ChatModel):
    """Main chat endpoint for the EventHub AI assistant."""
    message = data.message.strip()
    history = data.history

    if not message:
        return {"reply": "Please type a message!"}

    history.append({"role": "user", "content": message})
    reply = ollama_chat(history)
    history.append({"role": "assistant", "content": reply})

    return {"reply": reply, "history": history}


@app.post("/api/register")
async def register(data: RegisterModel):
    """Register a booking and generate a QR code."""
    required = ["name", "email", "phone", "event", "ticket_type"]
    for field in required:
        if not getattr(data, field):
            return JSONResponse(status_code=400, content={"success": False, "error": f"Missing field: {field}"})

    if not re.match(r"[\w\.\+\-]+@[\w\-]+\.[a-zA-Z]{2,}", data.email):
        return JSONResponse(status_code=400, content={"success": False, "error": "Invalid email address"})

    event_names = [e["name"] for e in EVENTS]
    matched_event = None
    for ev in event_names:
        if ev.lower().strip() == data.event.lower().strip():
            matched_event = ev
            break
        if ev.lower().replace("&", "and").replace("  ", " ") == data.event.lower().replace("&", "and").replace("  ", " "):
            matched_event = ev
            break

    if not matched_event:
        return JSONResponse(status_code=400, content={
            "success": False,
            "error": "Event not found. Available: " + ", ".join(event_names)
        })
    data.event = matched_event

    if data.ticket_type not in TICKET_PRICES:
        return JSONResponse(status_code=400, content={"success": False, "error": "Invalid ticket type"})

    booking_id = make_booking_id()
    ticket_type = data.ticket_type
    price = TICKET_PRICES[ticket_type]
    if data.price and data.price > 0:
        price = data.price
    qr_url = generate_qr(booking_id, data.name, data.event, ticket_type)

    loyalty = get_loyalty_summary(data.phone)
    registration = {
        "booking_id": booking_id,
        "name": data.name.title(),
        "email": data.email.lower(),
        "phone": data.phone,
        "event": data.event,
        "ticket_type": ticket_type,
        "price": price,
        "date": (data.date or "").strip(),
        "time": (data.time or data.time_slot or "").strip(),
        "voucher": (data.voucher or data.voucher_code or "").strip(),
        "qr_url": qr_url,
        "checked_in": False,
        "registered_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "loyalty_points": loyalty["points"],
        "voucher_codes": loyalty["vouchers"],
    }

    add_registration(registration)
    registration = fix_mongo(registration)
    return {"success": True, "registration": registration, "loyalty": loyalty}


@app.post("/api/register-user")
async def register_user(data: UserRegisterModel):
    name = (data.name or data.full_name or "").strip()
    if not name or not data.email or not data.phone or not data.password:
        return JSONResponse(status_code=400, content={"success": False, "error": "All fields are required"})

    if not MONGO_AVAILABLE:
        return JSONResponse(status_code=503, content={"success": False, "error": "MongoDB is not available"})

    existing = users_col.find_one({"$or": [{"email": data.email.lower()}, {"phone": data.phone}]})
    if existing:
        return JSONResponse(status_code=409, content={"success": False, "error": "User already exists"})

    user = {
        "name": name.title(),
        "full_name": name.title(),
        "email": data.email.lower(),
        "phone": data.phone,
        "password_hash": pwd_context.hash(data.password),
        "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    users_col.insert_one(user)
    return {"success": True, "user": {"name": user["name"], "email": user["email"], "phone": user["phone"]}}


@app.post("/api/login")
async def login(data: LoginModel):
    if not MONGO_AVAILABLE:
        return JSONResponse(status_code=503, content={"success": False, "error": "MongoDB is not available"})

    user = users_col.find_one({"email": data.email.lower()})
    if not user or not pwd_context.verify(data.password, user.get("password_hash", "")):
        return JSONResponse(status_code=401, content={"success": False, "error": "Invalid email or password"})

    return {
        "success": True,
        "user": {
            "full_name": user.get("full_name", user.get("name", "")),
            "name": user.get("name", user.get("full_name", "")),
            "email": user["email"],
            "phone": user["phone"],
        },
    }


@app.post("/api/contact")
async def contact(data: ContactModel):
    if not MONGO_AVAILABLE:
        return JSONResponse(status_code=503, content={"success": False, "error": "MongoDB is not available"})

    contact_doc = {
        "name": data.name.title(),
        "email": data.email.lower(),
        "message": data.message,
        "submitted_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    contacts_col.insert_one(contact_doc)
    return {"success": True, "message": "Contact request saved"}


@app.post("/api/checkin")
async def checkin(data: CheckinModel):
    """Mark an attendee as checked in by booking ID."""
    booking_id = data.booking_id.strip()

    reg = find_registration(booking_id)
    if not reg:
        return JSONResponse(status_code=404, content={"success": False, "error": "Registration not found"})

    if reg.get("checked_in"):
        return JSONResponse(status_code=400, content={"success": False, "error": "Already checked in", "registration": reg})

    updated = update_registration(reg["booking_id"], checked_in=True, checked_in_at=datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
    return {"success": True, "registration": fix_mongo(updated)}


@app.post("/api/lookup")
async def lookup(data: LookupModel):
    """Look up a registration by booking ID or email."""
    identifier = data.identifier.strip()
    reg = find_registration(identifier)
    if not reg:
        return JSONResponse(status_code=404, content={"success": False, "error": "Not found"})
    return {"success": True, "registration": fix_mongo(reg)}


@app.get("/api/stats")
async def stats():
    """Return registration statistics."""
    regs = fix_mongo(load_registrations())
    checked_in = sum(1 for r in regs if r.get("checked_in"))
    by_event = {}
    by_ticket = {}
    revenue = 0
    for r in regs:
        by_event[r.get("event", "Unknown")] = by_event.get(r.get("event", "Unknown"), 0) + 1
        by_ticket[r.get("ticket_type", "Unknown")] = by_ticket.get(r.get("ticket_type", "Unknown"), 0) + 1
        revenue += r.get("price", 0)
    return {"total": len(regs), "checked_in": checked_in, "by_event": by_event, "by_ticket": by_ticket, "revenue": revenue, "events": EVENTS}


@app.get("/api/events")
async def get_events():
    return {"events": EVENTS, "prices": TICKET_PRICES}


@app.get("/api/my-bookings")
async def my_bookings(email: str):
    if not MONGO_AVAILABLE:
        return {"success": True, "bookings": []}
    bookings = list(col.find({"email": email.lower()}, {"_id": 0}).sort("registered_at", -1))
    return {"success": True, "bookings": bookings}


@app.get("/api/admin/all-registrations")
async def admin_all_registrations(password: str):
    if password != "admin123":
        return JSONResponse(status_code=401, content={"success": False, "error": "Unauthorized"})

    regs = load_registrations()
    contacts = []
    if MONGO_AVAILABLE:
        contacts = list(contacts_col.find({}, {"_id": 0}).sort("submitted_at", -1))

    revenue = sum(r.get("price", 0) for r in regs)
    checked_in = sum(1 for r in regs if r.get("checked_in"))
    return {
        "success": True,
        "registrations": regs,
        "contacts": contacts,
        "stats": {"total": len(regs), "checked_in": checked_in, "revenue": revenue},
    }


def get_available_port(start_port: int = 8000, max_attempts: int = 10) -> int:
    for port in range(start_port, start_port + max_attempts):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind(("127.0.0.1", port))
            except OSError:
                continue
            return port
    raise RuntimeError(f"Unable to find a free port from {start_port} to {start_port + max_attempts - 1}")


@app.exception_handler(Exception)
async def all_exception_handler(request: Request, exc: Exception):
    traceback_text = ''.join(traceback.format_exception(type(exc), exc, exc.__traceback__))
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": "Internal server error",
            "details": str(exc),
            "traceback": traceback_text,
        },
    )


if __name__ == "__main__":
    try:
        if not os.path.exists(REG_FILE):
            save_registrations([])
        port = get_available_port(5000, 20)
        print(f"Starting EventBot on http://127.0.0.1:{port}")
        uvicorn.run(app, host="127.0.0.1", port=port, reload=False)
    except KeyboardInterrupt:
        print("\nServer stopped.")
