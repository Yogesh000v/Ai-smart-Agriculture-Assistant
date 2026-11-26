import os
import json
import time
import hmac
import hashlib
import secrets
import sqlite3
import urllib.request
import urllib.error
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import FastAPI, HTTPException, Request, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()
OPENROUTER_API_KEY = (os.getenv("OPENROUTER_API_KEY") or "").strip()
ADMIN_EMAIL = (os.getenv("ADMIN_EMAIL") or "").strip().lower()
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD") or ""
DB_PATH = os.getenv("DB_PATH", "agri.db")

app = FastAPI(title="AI Smart Agriculture Assistant API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============================================================ database
def db():
    c = sqlite3.connect(DB_PATH, timeout=15)
    c.row_factory = sqlite3.Row
    return c


def now():
    return datetime.now(timezone.utc).isoformat()


def hash_pw(password: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 150_000).hex()


def init_db():
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS users(
          id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT, email TEXT UNIQUE, salt TEXT, pw_hash TEXT,
          role TEXT, farm_name TEXT, phone TEXT, created_at TEXT, last_login TEXT);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, created_at TEXT);
        CREATE TABLE IF NOT EXISTS activity(
          id INTEGER PRIMARY KEY AUTOINCREMENT, time TEXT, user_id INTEGER, email TEXT, name TEXT, role TEXT,
          action TEXT, details TEXT, ip TEXT, device TEXT);
        CREATE TABLE IF NOT EXISTS orders(
          id INTEGER PRIMARY KEY AUTOINCREMENT, client_id INTEGER, batch INTEGER, user_id INTEGER, buyer TEXT,
          crop TEXT, icon TEXT, cat TEXT, qty REAL, price REAL, total REAL, seller TEXT,
          name TEXT, phone TEXT, address TEXT, lat REAL, lng REAL, status TEXT, time TEXT);
        CREATE INDEX IF NOT EXISTS ix_act_time ON activity(time);
        CREATE INDEX IF NOT EXISTS ix_ord_user ON orders(user_id);
        """)
        # The owner account comes ONLY from server settings (ADMIN_EMAIL / ADMIN_PASSWORD).
        if ADMIN_EMAIL and len(ADMIN_PASSWORD) >= 8:
            salt = secrets.token_hex(16)
            row = c.execute("SELECT id FROM users WHERE email=?", (ADMIN_EMAIL,)).fetchone()
            if row:
                c.execute("UPDATE users SET salt=?, pw_hash=?, role='Admin' WHERE id=?",
                          (salt, hash_pw(ADMIN_PASSWORD, salt), row["id"]))
            else:
                c.execute("INSERT INTO users(full_name,email,salt,pw_hash,role,farm_name,phone,created_at) VALUES(?,?,?,?,?,?,?,?)",
                          ("Owner", ADMIN_EMAIL, salt, hash_pw(ADMIN_PASSWORD, salt), "Admin", "", "", now()))


init_db()

# ============================================================ helpers
def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    return (fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else ""))[:64]


def user_dict(u) -> dict:
    return {"id": u["id"], "full_name": u["full_name"], "email": u["email"], "role": u["role"],
            "farm_name": u["farm_name"] or "", "phone": u["phone"] or "", "created_at": u["created_at"]}


def log(request: Request, action: str, details: str = "", user=None, email: str = "", name: str = ""):
    try:
        with db() as c:
            c.execute("INSERT INTO activity(time,user_id,email,name,role,action,details,ip,device) VALUES(?,?,?,?,?,?,?,?,?)",
                      (now(), user["id"] if user else None, user["email"] if user else email,
                       user["full_name"] if user else name, user["role"] if user else "",
                       action, (details or "")[:300], client_ip(request),
                       (request.headers.get("user-agent") or "")[:300]))
    except Exception as e:
        print("activity log failed:", e)


def token_of(request: Request) -> Optional[str]:
    h = request.headers.get("authorization") or ""
    return h[7:].strip() if h.lower().startswith("bearer ") else None


def optional_user(request: Request):
    t = token_of(request)
    if not t:
        return None
    with db() as c:
        return c.execute("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?", (t,)).fetchone()


def current_user(request: Request):
    u = optional_user(request)
    if not u:
        raise HTTPException(status_code=401, detail="Please sign in again.")
    return u


def admin_user(request: Request):
    u = current_user(request)
    if (u["role"] or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Not allowed.")
    return u


_fails = {}


def too_many_fails(key: str) -> bool:
    t = time.time()
    _fails[key] = [x for x in _fails.get(key, []) if t - x < 600]
    return len(_fails[key]) >= 8


def _log_scan(request: Request):
    u = optional_user(request)
    if u and (u["role"] or "").lower() != "admin":
        log(request, "scan", "Photo diagnosis", user=u)


# ============================================================ status
@app.get("/")
@app.get("/api/health")
@app.get("/api/status")
def status_check():
    return {
        "status": "ok",
        "online": True,
        "mode": "live",
        "api_key_configured": bool(OPENROUTER_API_KEY),
        "admin_configured": bool(ADMIN_EMAIL and len(ADMIN_PASSWORD) >= 8)
    }


@app.get("/api/sensors/latest")
def sensors_latest():
    return {"moisture": 64, "temperature": 26.5, "humidity": 68, "ph": 6.6}


# ============================================================ auth
class LoginReq(BaseModel):
    email: str
    password: str


class SignupReq(BaseModel):
    full_name: str
    email: str
    password: str
    role: Optional[str] = "Customer / Buyer"
    farm_name: Optional[str] = ""
    phone: Optional[str] = ""


@app.post("/api/auth/signup")
def signup(req: SignupReq, request: Request):
    email = req.email.strip().lower()
    if "@" not in email or len(req.password) < 6 or not req.full_name.strip():
        raise HTTPException(status_code=422, detail="Enter your name, a valid email and a password of 6+ characters.")
    role = "Farmer / Seller" if "farmer" in (req.role or "").lower() else "Customer / Buyer"   # never Admin from signup
    salt = secrets.token_hex(16)
    try:
        with db() as c:
            cur = c.execute("INSERT INTO users(full_name,email,salt,pw_hash,role,farm_name,phone,created_at) VALUES(?,?,?,?,?,?,?,?)",
                            (req.full_name.strip()[:80], email, salt, hash_pw(req.password, salt), role,
                             (req.farm_name or "")[:80], (req.phone or "")[:30], now()))
            uid = cur.lastrowid
            token = secrets.token_urlsafe(32)
            c.execute("INSERT INTO sessions VALUES(?,?,?)", (token, uid, now()))
            u = c.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="This email is already registered. Please sign in.")
    log(request, "signup", role, user=u)
    return {"user": user_dict(u), "token": token, "message": f"Welcome, {u['full_name']}!"}


@app.post("/api/auth/login")
def login(req: LoginReq, request: Request):
    email = req.email.strip().lower()
    key = client_ip(request) + "|" + email
    if too_many_fails(key):
        raise HTTPException(status_code=429, detail="Too many attempts. Please wait a few minutes.")
    with db() as c:
        u = c.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        ok = bool(u) and hmac.compare_digest(hash_pw(req.password, u["salt"]), u["pw_hash"])
        if not ok:
            _fails.setdefault(key, []).append(time.time())
            log(request, "login_failed", "Wrong email or password", email=email)
            raise HTTPException(status_code=401, detail="Incorrect email or password.")
        token = secrets.token_urlsafe(32)
        c.execute("INSERT INTO sessions VALUES(?,?,?)", (token, u["id"], now()))
        c.execute("UPDATE users SET last_login=? WHERE id=?", (now(), u["id"]))
    if (u["role"] or "").lower() != "admin":
        log(request, "login", "", user=u)
    return {"user": user_dict(u), "token": token, "message": f"Welcome back, {u['full_name']}!"}


# ============================================================ activity
CLIENT_ACTIONS = {"tab_view", "scan", "crop_recommend", "valve", "cart_add", "listing_add", "order_placed", "logout"}


class ActivityReq(BaseModel):
    action: str
    details: Optional[str] = ""


@app.post("/api/activity")
def post_activity(req: ActivityReq, request: Request, u=Depends(current_user)):
    if (u["role"] or "").lower() != "admin" and req.action in CLIENT_ACTIONS:
        log(request, req.action, req.details or "", user=u)
    return {"ok": True}


# ============================================================ orders (customer side)
class OrderIn(BaseModel):
    crop: str
    qty: float
    price: float
    icon: Optional[str] = ""
    cat: Optional[str] = ""
    seller: Optional[str] = ""
    name: Optional[str] = ""
    phone: Optional[str] = ""
    address: Optional[str] = ""
    lat: Optional[float] = None
    lng: Optional[float] = None
    batch: Optional[int] = None
    client_id: Optional[int] = None


class OrdersReq(BaseModel):
    orders: List[OrderIn]


def order_dict(o) -> dict:
    return {"id": o["id"], "client_id": o["client_id"], "batch": o["batch"], "crop": o["crop"], "icon": o["icon"],
            "cat": o["cat"], "qty": o["qty"], "price": o["price"], "total": o["total"], "seller": o["seller"],
            "buyer": o["buyer"], "buyerName": o["name"], "buyerPhone": o["phone"], "buyerAddress": o["address"],
            "name": o["name"], "phone": o["phone"], "address": o["address"], "lat": o["lat"], "lng": o["lng"],
            "status": o["status"], "time": o["time"]}


@app.post("/api/orders")
def post_orders(req: OrdersReq, request: Request, u=Depends(current_user)):
    saved = 0
    with db() as c:
        for o in req.orders[:100]:
            if o.qty <= 0 or o.price < 0:
                continue
            if o.client_id is not None and c.execute("SELECT 1 FROM orders WHERE user_id=? AND client_id=?", (u["id"], o.client_id)).fetchone():
                continue   # already received (retry-safe)
            c.execute("INSERT INTO orders(client_id,batch,user_id,buyer,crop,icon,cat,qty,price,total,seller,name,phone,address,lat,lng,status,time) "
                      "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                      (o.client_id, o.batch, u["id"], u["email"], o.crop[:120], o.icon, o.cat, o.qty, o.price,
                       round(o.qty * o.price, 2), o.seller, (o.name or u["full_name"])[:80], (o.phone or "")[:30],
                       (o.address or "")[:300], o.lat, o.lng, "Placed", now()))
            saved += 1
    if saved:
        log(request, "order_placed", f"{saved} item(s)", user=u)
    return {"ok": True, "saved": saved}


@app.get("/api/orders/mine")
def my_orders(u=Depends(current_user)):
    with db() as c:
        rows = c.execute("SELECT * FROM orders WHERE user_id=? ORDER BY id DESC", (u["id"],)).fetchall()
    return [order_dict(r) for r in rows]


# ============================================================ owner (admin) side
def ago(days=0, hours=0):
    return (datetime.now(timezone.utc) - timedelta(days=days, hours=hours)).isoformat()


@app.get("/api/admin/overview")
def admin_overview(a=Depends(admin_user)):
    with db() as c:
        one = lambda q, *p: c.execute(q, p).fetchone()[0]
        recent = [dict(r) for r in c.execute(
            "SELECT time,name,email,role,action,details FROM activity ORDER BY id DESC LIMIT 25").fetchall()]
        top = [dict(r) for r in c.execute(
            "SELECT name,email,role,COUNT(*) n FROM activity WHERE time>? AND user_id IS NOT NULL AND action!='tab_view' "
            "GROUP BY user_id ORDER BY n DESC LIMIT 8", (ago(days=7),)).fetchall()]
        return {
            "users_total": one("SELECT COUNT(*) FROM users WHERE lower(role)!='admin'"),
            "buyers": one("SELECT COUNT(*) FROM users WHERE role LIKE 'Customer%'"),
            "farmers": one("SELECT COUNT(*) FROM users WHERE role LIKE 'Farmer%'"),
            "active_24h": one("SELECT COUNT(DISTINCT user_id) FROM activity WHERE time>? AND user_id IS NOT NULL", ago(hours=24)),
            "logins_24h": one("SELECT COUNT(*) FROM activity WHERE action='login' AND time>?", ago(hours=24)),
            "failed_24h": one("SELECT COUNT(*) FROM activity WHERE action='login_failed' AND time>?", ago(hours=24)),
            "signups_7d": one("SELECT COUNT(*) FROM users WHERE lower(role)!='admin' AND created_at>?", ago(days=7)),
            "orders_total": one("SELECT COUNT(*) FROM orders"),
            "orders_pending": one("SELECT COUNT(*) FROM orders WHERE status IN ('Placed','Packed','Out for Delivery')"),
            "revenue": one("SELECT COALESCE(SUM(total),0) FROM orders WHERE status!='Cancelled'"),
            "scans_total": one("SELECT COUNT(*) FROM activity WHERE action='scan'"),
            "listings_total": one("SELECT COUNT(*) FROM activity WHERE action='listing_add'"),
            "recent": recent,
            "top_users": top,
        }


@app.get("/api/admin/users")
def admin_users(a=Depends(admin_user)):
    with db() as c:
        rows = c.execute("""
          SELECT u.*, 
            (SELECT COUNT(*) FROM activity WHERE user_id=u.id AND action='login') logins,
            (SELECT COUNT(*) FROM activity WHERE user_id=u.id) actions,
            (SELECT COUNT(*) FROM orders WHERE user_id=u.id) orders
          FROM users u WHERE lower(u.role)!='admin' ORDER BY u.id DESC""").fetchall()
    return [{**user_dict(r), "last_login": r["last_login"], "logins": r["logins"], "actions": r["actions"], "orders": r["orders"]} for r in rows]


@app.get("/api/admin/orders")
def admin_orders(a=Depends(admin_user)):
    with db() as c:
        rows = c.execute("SELECT * FROM orders ORDER BY id DESC").fetchall()
    return [order_dict(r) for r in rows]


class StatusReq(BaseModel):
    ids: List[int]
    status: str


@app.patch("/api/admin/orders/status")
def admin_set_status(req: StatusReq, request: Request, a=Depends(admin_user)):
    if req.status not in ("Placed", "Packed", "Out for Delivery", "Delivered", "Cancelled"):
        raise HTTPException(status_code=422, detail="Unknown status.")
    with db() as c:
        c.executemany("UPDATE orders SET status=? WHERE id=?", [(req.status, i) for i in req.ids])
    return {"ok": True}


@app.delete("/api/admin/orders/{order_id}")
def admin_delete_order(order_id: int, a=Depends(admin_user)):
    with db() as c:
        c.execute("DELETE FROM orders WHERE id=?", (order_id,))
    return {"ok": True}


@app.get("/api/admin/activity")
def admin_activity(limit: int = 50, offset: int = 0, q: str = "", action: str = "", email: str = "", a=Depends(admin_user)):
    limit = max(1, min(limit, 5000)); offset = max(0, offset)
    where, args = ["1=1"], []
    if action:
        where.append("action=?"); args.append(action)
    if email:
        where.append("lower(email)=?"); args.append(email.lower())
    if q:
        where.append("(name LIKE ? OR email LIKE ? OR details LIKE ? OR ip LIKE ?)"); args += [f"%{q}%"] * 4
    w = " AND ".join(where)
    with db() as c:
        total = c.execute(f"SELECT COUNT(*) FROM activity WHERE {w}", args).fetchone()[0]
        rows = c.execute(f"SELECT time,name,email,role,action,details,ip,device FROM activity WHERE {w} ORDER BY id DESC LIMIT ? OFFSET ?",
                         args + [limit, offset]).fetchall()
    return {"items": [dict(r) for r in rows], "total": total}


# ============================================================ AI vision (unchanged)
class VisionRequest(BaseModel):
    image_base64: str

@app.post("/api/ai/vision-analyze")
def vision_analyze(req: VisionRequest, request: Request):
    _log_scan(request)
    if not OPENROUTER_API_KEY:
        raise HTTPException(status_code=500, detail="OPENROUTER_API_KEY missing on server")

    image_url = req.image_base64 if req.image_base64.startswith("data:") else f"data:image/jpeg;base64,{req.image_base64}"

    prompt = """
    You are an expert agricultural scientist and botanist.
    Analyze the uploaded image. Identify ANY crop, fruit, vegetable, spice, grain, herb, or plant leaf shown—even if it is uncommon.
    If the image does NOT contain any plant, crop, fruit, vegetable, seed, or agricultural produce, set "is_plant_or_food" to false.

    Return ONLY pure JSON (no markdown, no extra text) with these exact keys:
    {
      "is_plant_or_food": true,
      "crop": "Common English Name with Hindi Name (e.g., Dragon Fruit (ड्रैगन फ्रूट))",
      "icon": "Single best matching emoji (e.g., 🐉, 🍅, 🥭, 🌾, 🍓)",
      "category": "Vegetable / Fruit / Cereal Crop / Pulse / Spice / Oilseed / Commercial Crop",
      "categoryBadge": "Emoji + Category · Short botanical type (e.g., 🍎 Fruit · Tropical Climbing Cactus Fruit)",
      "badgeColor": "#10b981",
      "family": "Botanical Family (e.g., Cactaceae (Cactus Family))",
      "botanical": "Scientific Latin name (e.g., Selenicereus undatus)",
      "nature": "1-2 lines describing plant type, growth habit, and edible part",
      "nutrition": "Key vitamins, minerals, antioxidants, or commercial value",
      "climate": "Ideal temperature range · Best soil type · Optimal soil pH",
      "care": "Key irrigation, fertilizer, and cultivation tip",
      "condition": "Healthy [Crop Name] OR exact disease/pest/rot name",
      "severity": "Healthy OR Mild OR Moderate OR Severe",
      "confidence": 95,
      "cause": "Pathogen name, nutrient deficiency, or 'No disease signs detected'",
      "symptoms": "2-3 lines describing visual state of the leaf/fruit/crop in the photo",
      "organic": "Practical organic/bio-fertilizer or natural remedy",
      "chemical": "Recommended fungicide/pesticide with dosage, or 'No chemical spray required'",
      "preventive": "Preventive farming and storage advice"
    }
    """

    priority_models = [
        "google/gemma-4-31b-it:free",
        "google/gemma-4-26b-a4b-it:free",
        "nvidia/nemotron-3.5-super-vl:free",
        "openrouter/free"
    ]

    last_error = "Unknown error"

    for model_name in priority_models:
        try:
            payload = {
                "model": model_name,
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {"type": "image_url", "image_url": {"url": image_url}}
                        ]
                    }
                ]
            }

            request = urllib.request.Request(
                "https://openrouter.ai/api/v1/chat/completions",
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {OPENROUTER_API_KEY}",
                    "Content-Type": "application/json",
                    "HTTP-Referer": "https://yogesh000v.github.io/Ai-smart-Agriculture-Assistant/",
                    "X-Title": "AI Smart Agriculture"
                },
                method="POST"
            )

            with urllib.request.urlopen(request, timeout=35) as resp:
                result = json.loads(resp.read().decode("utf-8"))
                raw_text = result["choices"][0]["message"]["content"].strip()

                start = raw_text.find("{")
                end = raw_text.rfind("}")
                if start != -1 and end != -1:
                    raw_text = raw_text[start:end + 1]

                parsed = json.loads(raw_text)
                print(f"SUCCESS with model: {model_name}")
                return parsed

        except urllib.error.HTTPError as he:
            err_body = he.read().decode("utf-8", errors="ignore")
            last_error = f"HTTP {he.code}: {err_body}"
            print(f"Model {model_name} failed -> {last_error}")
        except Exception as e:
            last_error = str(e)
            print(f"Model {model_name} failed -> {last_error}")

    raise HTTPException(status_code=500, detail=f"All vision models failed: {last_error}")