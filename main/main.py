import os
import re
import json
import time
import hmac
import base64
import shutil
import hashlib
import secrets
import sqlite3
import urllib.request
import urllib.error
import urllib.parse
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import FastAPI, HTTPException, Request, Depends
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

try:
    import pyotp
except ImportError:
    pyotp = None

load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"))
load_dotenv()

OPENROUTER_API_KEY = (os.getenv("OPENROUTER_API_KEY") or "").strip()
GEOAPIFY_API_KEY = (os.getenv("GEOAPIFY_API_KEY") or "").strip()
RAZORPAY_KEY_ID = (os.getenv("RAZORPAY_KEY_ID") or "").strip()
RAZORPAY_KEY_SECRET = (os.getenv("RAZORPAY_KEY_SECRET") or "").strip()


# ======================= OWNER (ADMIN) LOGIN =======================
# Owner credentials come ONLY from environment variables (or local dev hash below).
OWNER_EMAIL = ""
OWNER_PASSWORD_HASH = ""     # <-- optional local dev hash from make_admin_hash.py
# ===================================================================
ADMIN_EMAIL = (os.getenv("ADMIN_EMAIL") or OWNER_EMAIL).strip().lower()
ADMIN_NAME = (os.getenv("ADMIN_NAME") or "Owner").strip() or "Owner"
ADMIN_PASSWORD_HASH = (os.getenv("ADMIN_PASSWORD_HASH") or OWNER_PASSWORD_HASH).strip()
ADMIN_PASSWORD_RAW = (os.getenv("ADMIN_PASSWORD") or "").strip()
USER_SESSION_DAYS = 30
ADMIN_TOKEN_HOURS = max(1, int(os.getenv("ADMIN_TOKEN_HOURS") or os.getenv("ADMIN_SESSION_HOURS") or "8"))

DEFAULT_ALLOWED_ORIGINS = (
    "https://yogesh000v.github.io,"
    "http://localhost:5500,"
    "http://127.0.0.1:5500,"
    "http://localhost:8000,"
    "http://127.0.0.1:8000"
)
ALLOWED_ORIGINS = [
    o.strip().rstrip("/")
    for o in (os.getenv("ALLOWED_ORIGINS") or DEFAULT_ALLOWED_ORIGINS).split(",")
    if o.strip()
]


def _resolve_db_path() -> str:
    env_db = (os.getenv("AGRI_DB_PATH") or os.getenv("DB_PATH") or "").strip()
    if env_db:
        parent = os.path.dirname(os.path.abspath(env_db))
        if parent:
            os.makedirs(parent, exist_ok=True)
        return env_db
    # Keep SQLite outside the workspace so Live Server never reloads the browser on DB writes
    data_dir = os.path.join(os.path.expanduser("~"), ".ai_smart_agri_data")
    os.makedirs(data_dir, exist_ok=True)
    target = os.path.join(data_dir, "agri.db")
    legacy = os.path.join(os.path.dirname(os.path.abspath(__file__)), "agri.db")
    if not os.path.exists(target) and os.path.exists(legacy):
        shutil.copy2(legacy, target)
    return target


DB_PATH = _resolve_db_path()
DATABASE_URL = (os.getenv("DATABASE_URL") or "").strip()      # e.g. postgresql://user:pass@host:5432/dbname
USE_PG = DATABASE_URL.startswith(("postgres://", "postgresql://"))
if USE_PG:
    import psycopg2
    import psycopg2.pool
    IntegrityErrors = (sqlite3.IntegrityError, psycopg2.IntegrityError)
else:
    IntegrityErrors = (sqlite3.IntegrityError,)

app = FastAPI(title="AI Smart Agriculture Assistant API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    resp = await call_next(request)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["Referrer-Policy"] = "no-referrer"
    resp.headers["X-Frame-Options"] = "DENY"
    if request.url.path.startswith(("/api/admin", "/api/auth", "/api/orders", "/api/activity")):
        resp.headers["Cache-Control"] = "no-store"
    return resp


# ============================================================ database
_pool = None


class Row(dict):
    """A row you can read by name (row["email"]) or by position (row[0])."""
    def __getitem__(self, k):
        return list(self.values())[k] if isinstance(k, int) else dict.__getitem__(self, k)


class _Cur:
    def __init__(self, cur, pg):
        self.cur, self.pg = cur, pg

    def _row(self, r):
        return Row(zip([d[0] for d in self.cur.description], r)) if self.pg else r

    def fetchone(self):
        r = self.cur.fetchone()
        return None if r is None else self._row(r)

    def fetchall(self):
        return [self._row(r) for r in self.cur.fetchall()]


class Conn:
    """Same code runs on SQLite (default) or Postgres (when DATABASE_URL is set)."""
    def __init__(self):
        global _pool
        self.pg = USE_PG
        if USE_PG:
            if _pool is None:
                _pool = psycopg2.pool.ThreadedConnectionPool(1, int(os.getenv("DB_POOL", "8")), DATABASE_URL)
            self.raw = _pool.getconn()
        else:
            self.raw = sqlite3.connect(DB_PATH, timeout=15)
            self.raw.row_factory = sqlite3.Row

    def execute(self, sql, params=()):
        if self.pg:
            cur = self.raw.cursor()
            cur.execute(sql.replace("%", "%%").replace("?", "%s"), tuple(params))
            return _Cur(cur, True)
        return _Cur(self.raw.execute(sql, tuple(params)), False)

    def insert(self, sql, params=()):
        """INSERT and return the new row id."""
        if self.pg:
            return self.execute(sql + " RETURNING id", params).fetchone()["id"]
        return self.execute(sql, params).cur.lastrowid

    def __enter__(self):
        return self

    def __exit__(self, et, ev, tb):
        try:
            (self.raw.rollback if et else self.raw.commit)()
        finally:
            if self.pg:
                _pool.putconn(self.raw)
            else:
                self.raw.close()


def db():
    return Conn()


def now():
    return datetime.now(timezone.utc).isoformat()


def hash_pw(password: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 150_000).hex()


PK = "SERIAL PRIMARY KEY" if USE_PG else "INTEGER PRIMARY KEY AUTOINCREMENT"
SCHEMA = [
    f"CREATE TABLE IF NOT EXISTS users(id {PK}, full_name TEXT, email TEXT UNIQUE, salt TEXT, pw_hash TEXT, role TEXT, "
    "farm_name TEXT, phone TEXT, created_at TEXT, last_login TEXT, is_super INTEGER NOT NULL DEFAULT 0, "
    "is_active INTEGER NOT NULL DEFAULT 1, created_by TEXT DEFAULT '', permissions TEXT DEFAULT 'full')",
    "CREATE TABLE IF NOT EXISTS blocked_ips(ip TEXT PRIMARY KEY, reason TEXT DEFAULT '', blocked_by TEXT DEFAULT '', blocked_at TEXT DEFAULT '')",
    "CREATE TABLE IF NOT EXISTS sessions2(token_hash TEXT PRIMARY KEY, user_id INTEGER, expires_at BIGINT, kind TEXT NOT NULL DEFAULT 'user')",
    f"CREATE TABLE IF NOT EXISTS activity(id {PK}, time TEXT, user_id INTEGER, email TEXT, name TEXT, role TEXT, "
    "action TEXT, details TEXT, ip TEXT, device TEXT)",
    f"CREATE TABLE IF NOT EXISTS orders(id {PK}, client_id BIGINT, batch BIGINT, user_id INTEGER, buyer TEXT, crop TEXT, "
    "icon TEXT, cat TEXT, qty DOUBLE PRECISION, price DOUBLE PRECISION, total DOUBLE PRECISION, seller TEXT, name TEXT, "
    "phone TEXT, address TEXT, lat DOUBLE PRECISION, lng DOUBLE PRECISION, status TEXT, time TEXT, "
    "utr TEXT DEFAULT '', payment_method TEXT DEFAULT '', payment_status TEXT DEFAULT '', transaction_id TEXT DEFAULT '', payment_ref TEXT DEFAULT '')",
    f"CREATE TABLE IF NOT EXISTS produce(id {PK}, crop TEXT, cat TEXT, qty DOUBLE PRECISION, price DOUBLE PRECISION, "
    "loc TEXT, seller TEXT, seller_email TEXT, icon TEXT, note TEXT, owner_id INTEGER, created_at TEXT)",
    "CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)",
    "CREATE INDEX IF NOT EXISTS ix_act_time ON activity(time)",
    "CREATE INDEX IF NOT EXISTS ix_ord_user ON orders(user_id)",
]


def _migrate_sessions_table(c):
    """Additive migrations for sessions2 and users (admin team hierarchy)."""
    if USE_PG:
        for ddl in (
            "ALTER TABLE sessions2 ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'user'",
            "ALTER TABLE sessions2 ADD COLUMN IF NOT EXISTS expires_at BIGINT",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_super INTEGER NOT NULL DEFAULT 0",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active INTEGER NOT NULL DEFAULT 1",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by TEXT DEFAULT ''",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions TEXT DEFAULT 'full'",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS utr TEXT DEFAULT ''",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT ''",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT ''",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS transaction_id TEXT DEFAULT ''",
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_ref TEXT DEFAULT ''",
        ):
            try:
                c.execute(ddl)
            except Exception:
                pass
        return
    scols = {r[1] for r in c.execute("PRAGMA table_info(sessions2)").fetchall()}
    for col, ddl in (
        ("kind", "ALTER TABLE sessions2 ADD COLUMN kind TEXT NOT NULL DEFAULT 'user'"),
        ("expires_at", "ALTER TABLE sessions2 ADD COLUMN expires_at BIGINT"),
    ):
        if col not in scols:
            try:
                c.execute(ddl)
            except Exception:
                pass
    ucols = {r[1] for r in c.execute("PRAGMA table_info(users)").fetchall()}
    for col, ddl in (
        ("is_super", "ALTER TABLE users ADD COLUMN is_super INTEGER NOT NULL DEFAULT 0"),
        ("is_active", "ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1"),
        ("created_by", "ALTER TABLE users ADD COLUMN created_by TEXT DEFAULT ''"),
        ("permissions", "ALTER TABLE users ADD COLUMN permissions TEXT DEFAULT 'full'"),
    ):
        if col not in ucols:
            try:
                c.execute(ddl)
            except Exception:
                pass
    ocols = {r[1] for r in c.execute("PRAGMA table_info(orders)").fetchall()}
    for col, ddl in (
        ("utr", "ALTER TABLE orders ADD COLUMN utr TEXT DEFAULT ''"),
        ("payment_method", "ALTER TABLE orders ADD COLUMN payment_method TEXT DEFAULT ''"),
        ("payment_status", "ALTER TABLE orders ADD COLUMN payment_status TEXT DEFAULT ''"),
        ("transaction_id", "ALTER TABLE orders ADD COLUMN transaction_id TEXT DEFAULT ''"),
        ("payment_ref", "ALTER TABLE orders ADD COLUMN payment_ref TEXT DEFAULT ''"),
    ):
        if col not in ocols:
            try:
                c.execute(ddl)
            except Exception:
                pass
            try:
                c.execute(ddl)
            except Exception:
                pass


def seed_admin(c):
    """Ensure the single Super Admin (Owner) account matches server env config and invalidate stale admin tokens."""
    if not ADMIN_EMAIL:
        return
    c.execute("UPDATE users SET is_super=0 WHERE lower(email)!=?", (ADMIN_EMAIL,))
    row = c.execute("SELECT id FROM users WHERE lower(email)=?", (ADMIN_EMAIL,)).fetchone()
    if "$" in ADMIN_PASSWORD_HASH:
        salt, pwh = ADMIN_PASSWORD_HASH.split("$", 1)
    elif ADMIN_PASSWORD_RAW:
        if len(ADMIN_PASSWORD_RAW) < 12:
            print("WARNING: ADMIN_PASSWORD is shorter than 12 characters.")
        salt = secrets.token_hex(16)
        pwh = hash_pw(ADMIN_PASSWORD_RAW, salt)
    else:
        if row:
            c.execute("UPDATE users SET role='Admin', is_super=1, is_active=1 WHERE id=?", (row["id"],))
        return
    if row:
        c.execute(
            "UPDATE users SET full_name=?, salt=?, pw_hash=?, role='Admin', is_super=1, is_active=1 WHERE id=?",
            (ADMIN_NAME, salt, pwh, row["id"]),
        )
        c.execute("DELETE FROM sessions2 WHERE user_id=?", (row["id"],))
    else:
        c.execute(
            "INSERT INTO users(full_name,email,salt,pw_hash,role,farm_name,phone,created_at,is_super,is_active,created_by) "
            "VALUES(?,?,?,?,?,?,?,?,1,1,'server_env')",
            (ADMIN_NAME, ADMIN_EMAIL, salt, pwh, "Admin", "", "", now()),
        )


def init_db():
    with db() as c:
        for stmt in SCHEMA:
            c.execute(stmt)
        _migrate_sessions_table(c)
        # First start (or if produce table is still empty): load the marketplace catalogue.
        base_dir = os.path.dirname(os.path.abspath(__file__))
        seed = next((p for p in (
            os.path.join(base_dir, "produce_seed.json"),
            os.path.join(base_dir, "..", "js", "produce_seed.json"),
        ) if os.path.exists(p)), "")
        has_produce = c.execute("SELECT COUNT(*) FROM produce").fetchone()[0] > 0
        if not has_produce and seed:
            for it in json.load(open(seed, encoding="utf-8")):
                c.execute("INSERT INTO produce(crop,cat,qty,price,loc,seller,seller_email,icon,note,owner_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                          (it["crop"], it["cat"], it["qty"], it["price"], it["loc"], it["seller"], "", it["icon"], it["note"], None, now()))
            if not c.execute("SELECT 1 FROM meta WHERE k='seeded'").fetchone():
                c.execute("INSERT INTO meta VALUES('seeded','1')")
        seed_admin(c)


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


def tok_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_session(c, user, kind: str = "user"):
    token = secrets.token_urlsafe(32)
    ttl = ADMIN_TOKEN_HOURS * 3600 if kind == "admin" else USER_SESSION_DAYS * 86400
    exp_ts = int(time.time()) + ttl
    # Prune sessions older than 24h past expiry so freshly expired admin tokens still return clean 401
    c.execute("DELETE FROM sessions2 WHERE expires_at IS NOT NULL AND expires_at<?", (int(time.time()) - 86400,))
    c.execute(
        "INSERT INTO sessions2(token_hash,user_id,expires_at,kind) VALUES(?,?,?,?)",
        (tok_hash(token), user["id"], exp_ts, kind),
    )
    return token, datetime.fromtimestamp(exp_ts, timezone.utc).isoformat()


def token_of(request: Request) -> Optional[str]:
    h = request.headers.get("authorization") or ""
    return h[7:].strip() if h.lower().startswith("bearer ") else None


def optional_user(request: Request):
    t = token_of(request)
    if not t:
        return None
    with db() as c:
        return c.execute(
            "SELECT u.*, s.kind AS token_kind, s.expires_at AS token_expires_at "
            "FROM sessions2 s JOIN users u ON u.id=s.user_id "
            "WHERE s.token_hash=? AND s.kind='user' AND s.expires_at IS NOT NULL AND s.expires_at>?",
            (tok_hash(t), int(time.time())),
        ).fetchone()


def current_user(request: Request):
    u = optional_user(request)
    if not u:
        raise HTTPException(status_code=401, detail="Please sign in again.")
    return u


def current_admin(request: Request):
    t = token_of(request)
    if not t:
        raise HTTPException(status_code=404, detail="Not found.")
    with db() as c:
        row = c.execute(
            "SELECT u.*, s.kind AS token_kind, s.expires_at AS token_expires_at "
            "FROM sessions2 s JOIN users u ON u.id=s.user_id "
            "WHERE s.token_hash=?",
            (tok_hash(t),),
        ).fetchone()
    if not row or (row["token_kind"] or "user") != "admin" or (row["role"] or "").lower() != "admin":
        raise HTTPException(status_code=404, detail="Not found.")
    is_active = row["is_active"] if "is_active" in row.keys() and row["is_active"] is not None else 1
    if int(is_active) != 1:
        raise HTTPException(status_code=401, detail="Session expired, please sign in again.")
    exp = row["token_expires_at"]
    if exp is None or int(exp) <= int(time.time()):
        raise HTTPException(status_code=401, detail="Session expired, please sign in again.")
    return row


def current_super_admin(request: Request):
    row = current_admin(request)
    is_super = row["is_super"] if "is_super" in row.keys() and row["is_super"] is not None else 0
    if int(is_super) != 1:
        raise HTTPException(status_code=404, detail="Not found.")
    return row


_fails = {}
_hits = {}
_used_totp = {}
DUMMY_SALT = secrets.token_hex(16)
LOCKOUT_LIMIT = 5
LOCKOUT_WINDOW = 900  # 15 minutes


def _prune_fails(key: str, window: int = LOCKOUT_WINDOW) -> list:
    t = time.time()
    recent = [x for x in _fails.get(key, []) if t - x < window]
    if recent:
        _fails[key] = recent
    else:
        _fails.pop(key, None)
    return recent


def _lockout_enabled() -> bool:
    return (os.getenv("DISABLE_LOGIN_LOCKOUT") or "").strip().lower() not in ("1", "true", "yes")


def check_lockout(*keys: str, limit: int = LOCKOUT_LIMIT, window: int = LOCKOUT_WINDOW):
    if not _lockout_enabled():
        return
    t = time.time()
    max_wait = 0
    for k in keys:
        recent = _prune_fails(k, window)
        if len(recent) >= limit:
            wait_sec = max(1, int(window - (t - recent[0])))
            if wait_sec > max_wait:
                max_wait = wait_sec
    if max_wait > 0:
        mins = max(1, (max_wait + 59) // 60)
        raise HTTPException(
            status_code=429,
            detail=f"Too many failed login attempts. Try again in {mins} minute(s) ({max_wait}s).",
            headers={"Retry-After": str(max_wait)},
        )


def record_fail(*keys: str):
    t = time.time()
    for k in keys:
        _prune_fails(k, LOCKOUT_WINDOW)
        _fails.setdefault(k, []).append(t)


def clear_fails(*keys: str):
    for k in keys:
        _fails.pop(k, None)


def _get_totp_secret() -> str:
    env_sec = re.sub(r"\s+", "", (os.getenv("ADMIN_TOTP_SECRET") or "")).upper()
    if env_sec:
        return env_sec
    try:
        with db() as c:
            row = c.execute("SELECT v FROM meta WHERE k='admin_totp_secret'").fetchone()
            if row and row["v"]:
                return re.sub(r"\s+", "", str(row["v"])).upper()
    except Exception:
        pass
    return ""


def _ensure_totp_secret() -> str:
    sec = _get_totp_secret()
    if sec:
        return sec
    if pyotp is not None:
        sec = pyotp.random_base32()
    else:
        import base64
        sec = base64.b32encode(os.urandom(20)).decode("ascii").rstrip("=")
    try:
        with db() as c:
            c.execute("DELETE FROM meta WHERE k='admin_totp_secret'")
            c.execute("INSERT INTO meta(k, v) VALUES('admin_totp_secret', ?)", (sec,))
    except Exception:
        pass
    return sec


def _is_2fa_enforced() -> bool:
    if re.sub(r"\s+", "", (os.getenv("ADMIN_TOTP_SECRET") or "")):
        return True
    try:
        with db() as c:
            row = c.execute("SELECT v FROM meta WHERE k='admin_2fa_enforced'").fetchone()
            return bool(row and row["v"] == "1")
    except Exception:
        return False


def _verify_totp_with_secret(secret: str, otp_code: str) -> bool:
    if not secret:
        return True
    code = re.sub(r"\s+", "", (otp_code or ""))
    if not code or not code.isdigit():
        return False
    now_ts = time.time()
    for k in list(_used_totp.keys()):
        if now_ts - _used_totp[k] >= 90:
            _used_totp.pop(k, None)
    if code in _used_totp:
        return False
    if pyotp is not None:
        totp = pyotp.TOTP(secret)
        if not totp.verify(code, valid_window=1):
            return False
    else:
        # Pure-stdlib RFC 6238 fallback if pyotp is absent
        import base64
        import struct
        pad = "=" * ((8 - len(secret) % 8) % 8)
        key_bytes = base64.b32decode(secret + pad, casefold=True)
        step = int(now_ts // 30)
        matched = False
        for delta in (-1, 0, 1):
            msg = struct.pack(">Q", step + delta)
            digest = hmac.new(key_bytes, msg, hashlib.sha1).digest()
            off = digest[-1] & 0x0F
            val = struct.unpack(">I", digest[off:off + 4])[0] & 0x7FFFFFFF
            candidate = f"{val % 1_000_000:06d}"
            if hmac.compare_digest(code, candidate):
                matched = True
        if not matched:
            return False
    _used_totp[code] = now_ts
    return True


def _verify_totp(otp_code: str) -> bool:
    return _verify_totp_with_secret(_get_totp_secret(), otp_code)


def rate_ok(key: str, limit: int, window: int) -> bool:
    t = time.time()
    _hits[key] = [x for x in _hits.get(key, []) if t - x < window]
    if len(_hits[key]) >= limit:
        return False
    _hits[key].append(t)
    return True


def _log_scan(request: Request):
    u = optional_user(request)
    log(
        request,
        "scan",
        "Photo diagnosis",
        user=u,
        email=(u["email"] if u else "guest@farm"),
        name=(u["full_name"] if u else "Guest Farmer"),
    )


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
        "database": "postgres" if USE_PG else "sqlite",
        "admin_configured": bool(ADMIN_EMAIL and ("$" in ADMIN_PASSWORD_HASH or bool(ADMIN_PASSWORD_RAW)))
    }


@app.get("/api/sensors/latest")
def sensors_latest():
    return {"moisture": 64, "temperature": 26.5, "humidity": 68, "ph": 6.6}


# ============================================================ auth
class LoginReq(BaseModel):
    email: str
    password: str


class AdminLoginReq(BaseModel):
    email: str
    password: str
    otp: Optional[str] = ""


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
    if not rate_ok("signup|" + client_ip(request), 10, 3600):
        raise HTTPException(status_code=429, detail="Too many sign-ups from this network. Try later.")
    if "@" not in email or not (6 <= len(req.password) <= 200) or not req.full_name.strip():
        raise HTTPException(status_code=422, detail="Enter your name, a valid email and a password of 6+ characters.")
    if ADMIN_EMAIL and email == ADMIN_EMAIL:
        raise HTTPException(status_code=409, detail="This email is already registered. Please sign in.")
    role = "Farmer / Seller" if "farmer" in (req.role or "").lower() else "Customer / Buyer"   # never Admin from signup
    salt = secrets.token_hex(16)
    try:
        with db() as c:
            uid = c.insert("INSERT INTO users(full_name,email,salt,pw_hash,role,farm_name,phone,created_at) VALUES(?,?,?,?,?,?,?,?)",
                            (req.full_name.strip()[:80], email, salt, hash_pw(req.password, salt), role,
                             (req.farm_name or "")[:80], (req.phone or "")[:30], now()))
            u = c.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
            token, expires_at = new_session(c, u, kind="user")
    except IntegrityErrors:
        raise HTTPException(status_code=409, detail="This email is already registered. Please sign in.")
    log(request, "signup", role, user=u)
    return {"user": user_dict(u), "token": token, "expires_at": expires_at, "message": f"Welcome, {u['full_name']}!"}


@app.post("/api/auth/login")
def login(req: LoginReq, request: Request):
    email = req.email.strip().lower()[:200]
    ip = client_ip(request)
    with db() as c:
        if c.execute("SELECT 1 FROM blocked_ips WHERE ip=?", (ip,)).fetchone():
            raise HTTPException(status_code=403, detail="Your IP address has been blocked by the administrator.")
    ip_key, mail_key = f"pub_ip|{ip}", f"pub_mail|{email}"
    check_lockout(ip_key, mail_key)
    with db() as c:
        u = c.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        calc = hash_pw(req.password[:200], u["salt"] if u else DUMMY_SALT)
        ok = bool(u) and hmac.compare_digest(calc, u["pw_hash"])
        is_admin = bool(u) and (u["role"] or "").lower() == "admin"
        is_act = bool(u) and int(u["is_active"] if "is_active" in u.keys() and u["is_active"] is not None else 1) == 1
        if ok and not is_act and not is_admin:
            raise HTTPException(status_code=403, detail="Your account has been suspended by the administrator.")
        if not ok or is_admin:
            record_fail(ip_key, mail_key)
            fail_detail = "Admin account used public login" if is_admin else "Wrong email or password"
            log(request, "login_failed", fail_detail, email=email)
            time.sleep(0.15)
            raise HTTPException(status_code=401, detail="Incorrect email or password.")
        clear_fails(ip_key, mail_key)
        token, expires_at = new_session(c, u, kind="user")
        c.execute("UPDATE users SET last_login=? WHERE id=?", (now(), u["id"]))
    log(request, "login", "", user=u)
    return {"user": user_dict(u), "token": token, "expires_at": expires_at, "message": f"Welcome back, {u['full_name']}!"}


@app.get("/api/admin/config")
def admin_config(email: str = ""):
    em = email.strip().lower()
    if not em or not _is_2fa_enforced():
        return {"otp_required": False}
    with db() as c:
        u = c.execute("SELECT is_super, role FROM users WHERE email=?", (em,)).fetchone()
        is_sup = bool(u and (u["role"] or "").lower() == "admin" and int(u["is_super"] or 0) == 1)
    return {"otp_required": is_sup}


@app.post("/api/admin/login")
def admin_login(req: AdminLoginReq, request: Request):
    email = req.email.strip().lower()[:200]

    ip = client_ip(request)
    ip_key, mail_key = f"adm_ip|{ip}", f"adm_mail|{email}"
    check_lockout(ip_key, mail_key)
    with db() as c:
        u = c.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        calc = hash_pw(req.password[:200], u["salt"] if u else DUMMY_SALT)
        pw_ok = bool(u) and hmac.compare_digest(calc, u["pw_hash"])
        is_admin = bool(u) and (u["role"] or "").lower() == "admin"
        is_active = bool(u) and int(u["is_active"] if "is_active" in u.keys() and u["is_active"] is not None else 1) == 1
        is_super = bool(u and int(u["is_super"] if "is_super" in u.keys() and u["is_super"] is not None else 0) == 1)
        needs_otp = is_super and _is_2fa_enforced()
        if pw_ok and is_admin and is_active and needs_otp and not (req.otp or "").strip():
            return JSONResponse(status_code=401, content={"detail": "2FA is enabled for Super Admin. Enter your 6-digit authenticator code.", "otp_required": True})
        otp_ok = _verify_totp(req.otp or "") if (pw_ok and is_admin and is_active and needs_otp) else True
        if not pw_ok or not is_admin or not is_active or not otp_ok:
            record_fail(ip_key, mail_key)
            log(request, "admin_login_failed", "Failed admin portal login", email=email)
            time.sleep(0.15)
            raise HTTPException(status_code=401, detail="Incorrect email or password.")
        clear_fails(ip_key, mail_key)
        token, expires_at = new_session(c, u, kind="admin")
        c.execute("UPDATE users SET last_login=? WHERE id=?", (now(), u["id"]))
        is_super = bool(u["is_super"] if "is_super" in u.keys() and u["is_super"] is not None else 0)
    log(request, "admin_login", "Super Admin login" if is_super else "Sub-Admin login", user=u)
    return {
        "token": token,
        "expires_at": expires_at,
        "is_super": is_super,
        "user": {"full_name": u["full_name"], "email": u["email"]},
    }


@app.get("/api/admin/me")
def admin_me(a=Depends(current_admin)):
    exp = a["token_expires_at"]
    exp_iso = datetime.fromtimestamp(int(exp), timezone.utc).isoformat() if exp else ""
    is_super = bool(a["is_super"] if "is_super" in a.keys() and a["is_super"] is not None else 0)
    with db() as c:
        active_sessions = c.execute(
            "SELECT COUNT(*) FROM sessions2 WHERE user_id=? AND kind='admin' AND expires_at>?",
            (a["id"], int(time.time())),
        ).fetchone()[0]
        last_act = c.execute(
            "SELECT ip, device, time FROM activity WHERE (user_id=? OR lower(email)=lower(?)) AND action='admin_login' ORDER BY id DESC LIMIT 1",
            (a["id"], a["email"]),
        ).fetchone()
    return {
        "user": {
            "id": a["id"],
            "full_name": a["full_name"],
            "email": a["email"],
            "role": "Super Admin" if is_super else a["role"],
            "is_super": is_super,
            "phone": a["phone"] or "",
        },
        "expires_at": exp_iso,
        "otp_enabled": bool(_ensure_totp_secret()),
        "active_sessions": int(active_sessions or 1),
        "last_login_ip": last_act["ip"] if last_act else "",
        "last_login_device": last_act["device"] if last_act else "",
    }


@app.post("/api/admin/logout-all")
def admin_logout_all(request: Request, a=Depends(current_admin)):
    t = token_of(request)
    cur_hash = tok_hash(t) if t else ""
    with db() as c:
        before = c.execute("SELECT COUNT(*) FROM sessions2 WHERE user_id=? AND kind='admin' AND token_hash!=?", (a["id"], cur_hash)).fetchone()[0]
        c.execute("DELETE FROM sessions2 WHERE user_id=? AND kind='admin' AND token_hash!=?", (a["id"], cur_hash))
    log(request, "admin_logout_all", f"Signed out {before} other session(s)", user=a)
    return {"ok": True, "revoked": int(before or 0)}


class TwoFAEnableReq(BaseModel):
    secret: str
    otp: str


@app.get("/api/admin/2fa/setup")
def admin_2fa_setup(sa=Depends(current_super_admin)):
    sec = _ensure_totp_secret()
    env_locked = bool(re.sub(r"\s+", "", (os.getenv("ADMIN_TOTP_SECRET") or "")))
    if pyotp is not None:
        uri = pyotp.TOTP(sec).provisioning_uri(name=sa["email"], issuer_name="AgriAdmin")
    else:
        uri = f"otpauth://totp/AgriAdmin:{sa['email']}?secret={sec}&issuer=AgriAdmin"
    return {"enabled": True, "enforced": _is_2fa_enforced(), "env_locked": env_locked, "secret": sec, "otpauth_uri": uri}


@app.post("/api/admin/2fa/enable")
def admin_2fa_enable(req: TwoFAEnableReq, request: Request, sa=Depends(current_super_admin)):
    sec = re.sub(r"\s+", "", req.secret or "").upper()
    if len(sec) < 16:
        raise HTTPException(status_code=422, detail="Invalid 2FA secret.")
    if not _verify_totp_with_secret(sec, req.otp):
        raise HTTPException(status_code=400, detail="Invalid 6-digit OTP code. Please check your Authenticator app and try again.")
    with db() as c:
        c.execute("DELETE FROM meta WHERE k IN ('admin_totp_secret','admin_2fa_enforced')")
        c.execute("INSERT INTO meta(k, v) VALUES('admin_totp_secret', ?)", (sec,))
        c.execute("INSERT INTO meta(k, v) VALUES('admin_2fa_enforced', '1')")
    log(request, "admin_2fa_enabled", "2FA TOTP verified & enforced for Admin Portal", user=sa)
    return {"ok": True, "enabled": True, "enforced": True}


@app.post("/api/admin/2fa/disable")
def admin_2fa_disable(request: Request, sa=Depends(current_super_admin)):
    if re.sub(r"\s+", "", (os.getenv("ADMIN_TOTP_SECRET") or "")):
        raise HTTPException(status_code=400, detail="ADMIN_TOTP_SECRET is locked in server environment variables.")
    with db() as c:
        c.execute("DELETE FROM meta WHERE k='admin_2fa_enforced'")
    log(request, "admin_2fa_disabled", "2FA login enforcement paused", user=sa)
    return {"ok": True, "enabled": True, "enforced": False}


@app.post("/api/admin/logout")
def admin_logout(request: Request, a=Depends(current_admin)):
    t = token_of(request)
    if t:
        with db() as c:
            c.execute("DELETE FROM sessions2 WHERE token_hash=?", (tok_hash(t),))
    log(request, "admin_logout", "Admin portal sign-out", user=a)
    return {"ok": True}


@app.post("/api/auth/logout")
def logout(request: Request):
    t = token_of(request)
    if t:
        with db() as c:
            c.execute("DELETE FROM sessions2 WHERE token_hash=?", (tok_hash(t),))
    return {"ok": True}


class ProfileUpdateReq(BaseModel):
    full_name: str
    phone: Optional[str] = ""
    farm_name: Optional[str] = ""


@app.patch("/api/auth/profile")
def update_profile(req: ProfileUpdateReq, request: Request, u=Depends(current_user)):
    name = req.full_name.strip()[:80]
    if not name:
        raise HTTPException(status_code=422, detail="Full name cannot be empty.")
    phone = (req.phone or "").strip()[:30]
    farm = (req.farm_name or "").strip()[:80]
    with db() as c:
        c.execute("UPDATE users SET full_name=?, phone=?, farm_name=? WHERE id=?", (name, phone, farm, u["id"]))
        nu = c.execute("SELECT * FROM users WHERE id=?", (u["id"],)).fetchone()
    log(request, "profile_update", f"{name} · {farm}", user=nu)
    return {"ok": True, "user": user_dict(nu)}


class ChangePasswordReq(BaseModel):
    current_password: str
    new_password: str


@app.post("/api/auth/change-password")
def change_password(req: ChangePasswordReq, request: Request, u=Depends(current_user)):
    if not (6 <= len(req.new_password) <= 200):
        raise HTTPException(status_code=422, detail="New password must be at least 6 characters.")
    calc = hash_pw(req.current_password[:200], u["salt"])
    if not hmac.compare_digest(calc, u["pw_hash"]):
        raise HTTPException(status_code=401, detail="Current password is incorrect.")
    new_salt = secrets.token_hex(16)
    new_hash = hash_pw(req.new_password[:200], new_salt)
    with db() as c:
        c.execute("UPDATE users SET salt=?, pw_hash=? WHERE id=?", (new_salt, new_hash, u["id"]))
    log(request, "password_change", "Password updated", user=u)
    return {"ok": True, "message": "Password changed successfully."}


# ============================================================ activity
CLIENT_ACTIONS = {"tab_view", "scan", "crop_recommend", "valve", "cart_add", "listing_add", "order_placed", "order_cancelled", "logout"}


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
    utr: Optional[str] = ""
    paymentMethod: Optional[str] = ""
    paymentStatus: Optional[str] = ""
    transactionId: Optional[str] = ""
    paymentRef: Optional[str] = ""


class OrdersReq(BaseModel):
    orders: List[OrderIn]


def order_dict(o) -> dict:
    keys = o.keys() if hasattr(o, "keys") else []
    return {"id": o["id"], "client_id": o["client_id"], "batch": o["batch"], "crop": o["crop"], "icon": o["icon"],
            "cat": o["cat"], "qty": o["qty"], "price": o["price"], "total": o["total"], "seller": o["seller"],
            "buyer": o["buyer"], "buyerName": o["name"], "buyerPhone": o["phone"], "buyerAddress": o["address"],
            "name": o["name"], "phone": o["phone"], "address": o["address"], "lat": o["lat"], "lng": o["lng"],
            "status": o["status"], "time": o["time"],
            "utr": o["utr"] if "utr" in keys else "",
            "paymentMethod": o["payment_method"] if "payment_method" in keys else "",
            "paymentStatus": o["payment_status"] if "payment_status" in keys else "",
            "transactionId": o["transaction_id"] if "transaction_id" in keys else "",
            "paymentRef": o["payment_ref"] if "payment_ref" in keys else ""}


@app.post("/api/orders")
def post_orders(req: OrdersReq, request: Request, u=Depends(current_user)):
    saved = rejected = 0
    with db() as c:
        for o in req.orders[:100]:
            if not (0 < o.qty <= 10000):
                rejected += 1; continue
            if o.client_id is not None and c.execute("SELECT 1 FROM orders WHERE user_id=? AND client_id=?", (u["id"], o.client_id)).fetchone():
                continue   # already received (retry-safe)
            p = (c.execute("SELECT * FROM produce WHERE lower(crop)=lower(?) AND lower(seller)=lower(?) LIMIT 1", (o.crop, o.seller or "")).fetchone()
                 or c.execute("SELECT * FROM produce WHERE lower(crop)=lower(?) LIMIT 1", (o.crop,)).fetchone()
                 or c.execute("SELECT * FROM produce WHERE lower(crop) LIKE lower(?) || ' (%' LIMIT 1", (o.crop.strip(),)).fetchone())
            if p:
                if o.qty > p["qty"]:
                    rejected += 1; continue      # not enough stock
                price = p["price"]
                crop_name, icon_val, cat_val, seller_val = p["crop"], p["icon"], p["cat"], p["seller"]
                c.execute("UPDATE produce SET qty=qty-? WHERE id=?", (o.qty, p["id"]))
            else:
                # Fallback for legacy/local-only listings so user orders are never silently lost
                if not (0 < o.price <= 100000):
                    rejected += 1; continue
                price = o.price
                crop_name = o.crop.strip()[:120]
                icon_val = (o.icon or "🌱")[:8]
                cat_val = (o.cat or "Other")[:40]
                seller_val = (o.seller or "Local Farm")[:120]
            utr_val = re.sub(r"\D", "", o.utr or "")[:20]
            if utr_val and c.execute("SELECT 1 FROM orders WHERE utr=? AND COALESCE(payment_status,'')!='Rejected'", (utr_val,)).fetchone():
                rejected += 1; continue   # duplicate UTR blocked
            c.execute("INSERT INTO orders(client_id,batch,user_id,buyer,crop,icon,cat,qty,price,total,seller,name,phone,address,lat,lng,status,time,utr,payment_method,payment_status,transaction_id,payment_ref) "
                      "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                      (o.client_id, o.batch, u["id"], u["email"], crop_name, icon_val, cat_val, o.qty, price,
                       round(o.qty * price, 2), seller_val, (o.name or u["full_name"])[:80], (o.phone or "")[:30],
                       (o.address or "")[:300], o.lat, o.lng, "Placed", now(),
                       utr_val, (o.paymentMethod or "")[:30], (o.paymentStatus or "")[:30],
                       (o.transactionId or "")[:40], (o.paymentRef or "")[:120]))
            saved += 1
    if saved:
        log(request, "order_placed", f"{saved} item(s)", user=u)
    return {"ok": True, "saved": saved, "rejected": rejected}


@app.get("/api/orders/mine")
def my_orders(u=Depends(current_user)):
    with db() as c:
        rows = c.execute("SELECT * FROM orders WHERE user_id=? ORDER BY id DESC", (u["id"],)).fetchall()
    return [order_dict(r) for r in rows]


@app.patch("/api/orders/mine/{order_ref}/cancel")
def cancel_my_order(order_ref: int, request: Request, u=Depends(current_user)):
    with db() as c:
        o = c.execute(
            "SELECT * FROM orders WHERE user_id=? AND (client_id=? OR id=?) ORDER BY id DESC LIMIT 1",
            (u["id"], order_ref, order_ref),
        ).fetchone()
        if not o:
            raise HTTPException(status_code=404, detail="Order not found.")
        st = o["status"] or "Placed"
        if st == "Cancelled":
            return {"ok": True, "status": "Cancelled"}
        if st == "Delivered":
            raise HTTPException(status_code=400, detail="Delivered orders cannot be cancelled.")
        p = (c.execute("SELECT id FROM produce WHERE lower(crop)=lower(?) AND lower(seller)=lower(?) LIMIT 1",
                       (o["crop"], o["seller"] or "")).fetchone()
             or c.execute("SELECT id FROM produce WHERE lower(crop)=lower(?) LIMIT 1", (o["crop"],)).fetchone())
        if p:
            c.execute("UPDATE produce SET qty=qty+? WHERE id=?", (o["qty"], p["id"]))
        c.execute("UPDATE orders SET status='Cancelled' WHERE id=?", (o["id"],))
    log(request, "order_cancelled", f"Order #{order_ref} · {o['crop']} ({o['qty']} kg)", user=u)
    return {"ok": True, "status": "Cancelled"}


# ============================================================ produce catalogue
class ProduceIn(BaseModel):
    crop: str
    cat: Optional[str] = "Other"
    qty: float
    price: float
    loc: Optional[str] = ""
    seller: Optional[str] = ""
    icon: Optional[str] = ""
    note: Optional[str] = ""


class ProducePatch(BaseModel):
    price: Optional[float] = None
    qty: Optional[float] = None


def produce_dict(p) -> dict:
    return {"id": p["id"], "crop": p["crop"], "cat": p["cat"], "qty": p["qty"], "price": p["price"], "loc": p["loc"],
            "seller": p["seller"], "seller_email": p["seller_email"], "icon": p["icon"], "note": p["note"]}


def _valid_numbers(qty, price):
    return qty is None or (0 <= qty <= 100000), price is None or (0 < price <= 100000)


@app.get("/api/produce")
def list_produce():
    with db() as c:
        return [produce_dict(p) for p in c.execute("SELECT * FROM produce ORDER BY id").fetchall()]


@app.post("/api/produce")
def add_produce(req: ProduceIn, request: Request, u=Depends(current_user)):
    is_admin = (u["role"] or "").lower() == "admin"
    if not is_admin and not rate_ok("produce|" + str(u["id"]), 40, 3600):
        raise HTTPException(status_code=429, detail="Too many listings. Try later.")
    q_ok, p_ok = _valid_numbers(req.qty, req.price)
    if not req.crop.strip() or not q_ok or not p_ok:
        raise HTTPException(status_code=422, detail="Enter a name, a quantity and a price above 0.")
    with db() as c:
        pid = c.insert("INSERT INTO produce(crop,cat,qty,price,loc,seller,seller_email,icon,note,owner_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                        (req.crop.strip()[:120], (req.cat or "Other")[:40], req.qty, req.price, (req.loc or "")[:120],
                         (req.seller or u["farm_name"] or u["full_name"])[:120], u["email"], (req.icon or "")[:8],
                         (req.note or "")[:160], u["id"], now()))
    return {"ok": True, "id": pid}


def _own_or_admin(c, pid: int, u):
    p = c.execute("SELECT * FROM produce WHERE id=?", (pid,)).fetchone()
    if not p:
        raise HTTPException(status_code=404, detail="Not found.")
    if (u["role"] or "").lower() != "admin" and p["owner_id"] != u["id"]:
        raise HTTPException(status_code=403, detail="Not allowed.")
    return p


@app.patch("/api/produce/{pid}")
def edit_produce(pid: int, req: ProducePatch, u=Depends(current_user)):
    q_ok, p_ok = _valid_numbers(req.qty, req.price)
    if not q_ok or not p_ok:
        raise HTTPException(status_code=422, detail="Quantity or price is out of range.")
    with db() as c:
        p = _own_or_admin(c, pid, u)
        c.execute("UPDATE produce SET qty=?, price=? WHERE id=?",
                  (p["qty"] if req.qty is None else req.qty, p["price"] if req.price is None else req.price, pid))
    return {"ok": True}


@app.delete("/api/produce/{pid}")
def delete_produce(pid: int, u=Depends(current_user)):
    with db() as c:
        _own_or_admin(c, pid, u)
        c.execute("DELETE FROM produce WHERE id=?", (pid,))
    return {"ok": True}


# ============================================================ owner (admin) side
def ago(days=0, hours=0):
    return (datetime.now(timezone.utc) - timedelta(days=days, hours=hours)).isoformat()


@app.get("/api/admin/overview")
def admin_overview(a=Depends(current_admin)):
    is_super = bool(a["is_super"] if "is_super" in a.keys() and a["is_super"] is not None else 0)
    with db() as c:
        one = lambda q, *p: c.execute(q, p).fetchone()[0]
        if is_super:
            recent = [dict(r) for r in c.execute(
                "SELECT time,name,email,role,action,details FROM activity ORDER BY id DESC LIMIT 25").fetchall()]
        else:
            recent = [dict(r) for r in c.execute(
                "SELECT time,name,email,role,action,details FROM activity "
                "WHERE lower(COALESCE(role,''))!='admin' AND action NOT LIKE 'admin_%' ORDER BY id DESC LIMIT 25").fetchall()]
        top = [dict(r) for r in c.execute(
            "SELECT u.full_name AS name, u.email AS email, u.role AS role, COUNT(*) AS n FROM activity a "
            "JOIN users u ON u.id=a.user_id WHERE lower(u.role)!='admin' AND a.time>? AND a.action!='tab_view' "
            "GROUP BY u.id, u.full_name, u.email, u.role ORDER BY n DESC LIMIT 8", (ago(days=7),)).fetchall()]
        top_crops = [dict(r) for r in c.execute(
            "SELECT crop, COALESCE(SUM(qty),0) AS qty, COALESCE(SUM(total),0) AS revenue, COUNT(*) AS orders "
            "FROM orders WHERE status!='Cancelled' GROUP BY crop ORDER BY revenue DESC LIMIT 5").fetchall()]
        sales_rows = c.execute(
            "SELECT substr(time,1,10) AS day, COALESCE(SUM(total),0) AS revenue, COUNT(*) AS orders "
            "FROM orders WHERE status!='Cancelled' AND time>=? GROUP BY substr(time,1,10) ORDER BY day ASC",
            (ago(days=7),),
        ).fetchall()
        sales_map = {r["day"]: {"revenue": float(r["revenue"] or 0), "orders": int(r["orders"] or 0)} for r in sales_rows}
        sales_7d = []
        for d_off in range(6, -1, -1):
            d_key = (datetime.now(timezone.utc) - timedelta(days=d_off)).strftime("%Y-%m-%d")
            pt = sales_map.get(d_key, {"revenue": 0.0, "orders": 0})
            sales_7d.append({"day": d_key, "revenue": pt["revenue"], "orders": pt["orders"]})
        failed_ips = [dict(r) for r in c.execute(
            "SELECT ip, COUNT(*) AS n, MAX(time) AS last_time FROM activity "
            "WHERE action IN ('login_failed','admin_login_failed') AND time>? AND COALESCE(ip,'')!='' "
            "GROUP BY ip ORDER BY n DESC LIMIT 20",
            (ago(hours=24),),
        ).fetchall()]
        blocked_ips = [dict(r) for r in c.execute("SELECT ip, reason, blocked_at FROM blocked_ips ORDER BY blocked_at DESC").fetchall()]
        my_sessions = c.execute("SELECT COUNT(*) FROM sessions2 WHERE user_id=? AND kind='admin' AND expires_at>?", (a["id"], int(time.time()))).fetchone()[0]
        my_login = c.execute("SELECT ip, device, time FROM activity WHERE (user_id=? OR lower(email)=lower(?)) AND action='admin_login' ORDER BY id DESC LIMIT 1", (a["id"], a["email"])).fetchone()
        return {
            "users_total": one("SELECT COUNT(*) FROM users WHERE lower(role)!='admin'"),
            "buyers": one("SELECT COUNT(*) FROM users WHERE role LIKE 'Customer%'"),
            "farmers": one("SELECT COUNT(*) FROM users WHERE role LIKE 'Farmer%'"),
            "active_24h": one("SELECT COUNT(DISTINCT user_id) FROM activity WHERE time>? AND user_id IS NOT NULL", ago(hours=24)),
            "logins_24h": one("SELECT COUNT(*) FROM activity WHERE action='login' AND time>?", ago(hours=24)),
            "failed_24h": one("SELECT COUNT(*) FROM activity WHERE action IN ('login_failed','admin_login_failed') AND time>?", ago(hours=24)),
            "signups_7d": one("SELECT COUNT(*) FROM users WHERE lower(role)!='admin' AND created_at>?", ago(days=7)),
            "orders_total": one("SELECT COUNT(*) FROM orders"),
            "orders_pending": one("SELECT COUNT(*) FROM orders WHERE status IN ('Placed','Packed','Out for Delivery')"),
            "revenue": one("SELECT COALESCE(SUM(total),0) FROM orders WHERE status!='Cancelled'"),
            "scans_total": one("SELECT COUNT(*) FROM activity WHERE action='scan'"),
            "listings_total": one("SELECT COUNT(*) FROM produce"),
            "recent": recent,
            "top_users": top,
            "top_crops": top_crops,
            "sales_7d": sales_7d,
            "failed_ips": failed_ips,
            "blocked_ips": blocked_ips,
            "me_security": {
                "otp_enabled": bool(_ensure_totp_secret()),
                "active_sessions": int(my_sessions or 1),
                "last_login_ip": my_login["ip"] if my_login else "",
                "last_login_device": my_login["device"] if my_login else "",
            },
        }


@app.get("/api/admin/users")
def admin_users(a=Depends(current_admin)):
    with db() as c:
        rows = c.execute("""
          SELECT u.*, 
            (SELECT COUNT(*) FROM activity WHERE user_id=u.id AND action='login') logins,
            (SELECT COUNT(*) FROM activity WHERE user_id=u.id) actions,
            (SELECT COUNT(*) FROM orders WHERE user_id=u.id) orders
          FROM users u WHERE lower(u.role)!='admin' ORDER BY u.id DESC""").fetchall()
    return [{
        **user_dict(r),
        "is_active": bool(r["is_active"] if "is_active" in r.keys() and r["is_active"] is not None else 1),
        "last_login": r["last_login"],
        "logins": r["logins"],
        "actions": r["actions"],
        "orders": r["orders"],
    } for r in rows]


class UserStatusReq(BaseModel):
    is_active: bool


@app.patch("/api/admin/users/{uid}/status")
def admin_toggle_user(uid: int, req: UserStatusReq, request: Request, a=Depends(current_admin)):
    with db() as c:
        target = c.execute("SELECT * FROM users WHERE id=? AND lower(role)!='admin'", (uid,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="User not found.")
        val = 1 if req.is_active else 0
        c.execute("UPDATE users SET is_active=? WHERE id=?", (val, uid))
        if val == 0:
            c.execute("DELETE FROM sessions2 WHERE user_id=?", (uid,))
    log(request, "admin_toggle_user", f"{'Activated' if req.is_active else 'Suspended'} user {target['email']}", user=a)
    return {"ok": True, "is_active": bool(req.is_active)}


class BlockIpReq(BaseModel):
    ip: str
    reason: Optional[str] = "Excessive failed sign-ins"


@app.post("/api/admin/security/block-ip")
def admin_block_ip(req: BlockIpReq, request: Request, a=Depends(current_admin)):
    ip = req.ip.strip()[:64]
    if not ip:
        raise HTTPException(status_code=422, detail="IP address required.")
    with db() as c:
        c.execute("DELETE FROM blocked_ips WHERE ip=?", (ip,))
        c.execute("INSERT INTO blocked_ips(ip, reason, blocked_by, blocked_at) VALUES(?,?,?,?)",
                  (ip, (req.reason or "")[:120], a["email"], now()))
    log(request, "admin_block_ip", f"Blocked IP {ip}", user=a)
    return {"ok": True, "ip": ip}


@app.delete("/api/admin/security/block-ip")
def admin_unblock_ip(ip: str, request: Request, a=Depends(current_admin)):
    with db() as c:
        c.execute("DELETE FROM blocked_ips WHERE ip=?", (ip.strip(),))
    log(request, "admin_unblock_ip", f"Unblocked IP {ip.strip()}", user=a)
    return {"ok": True}


@app.get("/api/admin/orders")
def admin_orders(a=Depends(current_admin)):
    with db() as c:
        rows = c.execute("SELECT * FROM orders ORDER BY id DESC").fetchall()
    return [order_dict(r) for r in rows]


class StatusReq(BaseModel):
    ids: List[int]
    status: str


@app.patch("/api/admin/orders/status")
def admin_set_status(req: StatusReq, request: Request, a=Depends(current_admin)):
    if req.status not in ("Placed", "Packed", "Out for Delivery", "Delivered", "Cancelled"):
        raise HTTPException(status_code=422, detail="Unknown status.")
    with db() as c:
        for i in req.ids[:500]:
            c.execute("UPDATE orders SET status=? WHERE id=?", (req.status, i))
    log(request, "admin_order_status", f"Orders {req.ids[:10]} -> {req.status}", user=a)
    return {"ok": True}


@app.delete("/api/admin/orders/{order_id}")
def admin_delete_order(order_id: int, request: Request, a=Depends(current_admin)):
    with db() as c:
        c.execute("DELETE FROM orders WHERE id=?", (order_id,))
    log(request, "admin_order_delete", f"Order #{order_id}", user=a)
    return {"ok": True}


class AdminPayStatusReq(BaseModel):
    payment_status: str


@app.patch("/api/admin/orders/{order_id}/payment")
def admin_set_payment_status(order_id: int, req: AdminPayStatusReq, request: Request, a=Depends(current_admin)):
    if req.payment_status not in ("Paid", "Rejected", "Pay on Delivery"):
        raise HTTPException(status_code=422, detail="Invalid payment status.")
    with db() as c:
        c.execute("UPDATE orders SET payment_status=? WHERE id=?", (req.payment_status, order_id))
    log(request, "admin_payment_status", f"Order #{order_id} payment -> {req.payment_status}", user=a)
    return {"ok": True, "payment_status": req.payment_status}


# ============================================================ payments (UTR & Razorpay)
class VerifyUtrReq(BaseModel):
    utr: str
    amount: float = 0
    upi_id: str = ""


@app.post("/api/payment/verify-utr")
def verify_utr(req: VerifyUtrReq):
    utr = re.sub(r"\D", "", req.utr or "")
    if len(utr) != 12:
        return {"verified": False, "detail": "UTR must be exactly 12 digits."}
    if len(set(utr)) == 1 or utr in ("123456789012", "012345678901"):
        return {"verified": False, "detail": "Invalid/dummy UTR number rejected."}
    with db() as c:
        dup = c.execute("SELECT id FROM orders WHERE utr=? AND COALESCE(payment_status,'')!='Rejected'", (utr,)).fetchone()
        if dup:
            return {"verified": False, "detail": f"Duplicate UTR: already used on Order #{dup['id']}."}
    return {"verified": True, "utr": utr, "status": "Pending Admin Verification"}


class RazorpayOrderReq(BaseModel):
    amount: float
    currency: str = "INR"
    receipt: Optional[str] = ""


@app.post("/api/payment/create-order")
def razorpay_create_order(req: RazorpayOrderReq, u=Depends(current_user)):
    if not (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET):
        raise HTTPException(status_code=503, detail="Razorpay keys are not configured on server.")
    paise = max(100, int(round(req.amount * 100)))
    payload = json.dumps({
        "amount": paise,
        "currency": req.currency or "INR",
        "receipt": (req.receipt or f"rcpt_{int(time.time())}")[:40],
    }).encode("utf-8")
    auth = base64.b64encode(f"{RAZORPAY_KEY_ID}:{RAZORPAY_KEY_SECRET}".encode("utf-8")).decode("ascii")
    http_req = urllib.request.Request(
        "https://api.razorpay.com/v1/orders",
        data=payload,
        headers={"Content-Type": "application/json", "Authorization": f"Basic {auth}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(http_req, timeout=12) as resp:
            rzp = json.loads(resp.read().decode("utf-8"))
        return {"ok": True, "key_id": RAZORPAY_KEY_ID, "order_id": rzp["id"], "amount": rzp["amount"], "currency": rzp.get("currency", "INR")}
    except Exception as ex:
        raise HTTPException(status_code=502, detail=f"Razorpay order creation failed: {ex}")


class RazorpayVerifyReq(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


@app.post("/api/payment/verify")
def razorpay_verify(req: RazorpayVerifyReq, u=Depends(current_user)):
    if not RAZORPAY_KEY_SECRET:
        raise HTTPException(status_code=503, detail="Razorpay secret not configured.")
    msg = f"{req.razorpay_order_id}|{req.razorpay_payment_id}".encode("utf-8")
    expected = hmac.new(RAZORPAY_KEY_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, req.razorpay_signature or ""):
        raise HTTPException(status_code=400, detail="Invalid Razorpay payment signature.")
    return {"ok": True, "verified": True, "payment_id": req.razorpay_payment_id}


@app.get("/api/admin/map-config")
def admin_map_config(a=Depends(current_admin)):
    return {"key": GEOAPIFY_API_KEY}


@app.get("/api/admin/geocode")
def admin_geocode(q: str, a=Depends(current_admin)):
    query = (q or "").strip()
    if not query or not GEOAPIFY_API_KEY:
        return {"ok": False}
    try:
        qs = urllib.parse.urlencode({"text": query, "filter": "countrycode:in", "limit": 1, "apiKey": GEOAPIFY_API_KEY})
        with urllib.request.urlopen(f"https://api.geoapify.com/v1/geocode/search?{qs}", timeout=6) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        feats = data.get("features") or []
        if feats:
            coords = (feats[0].get("geometry") or {}).get("coordinates") or []
            if len(coords) >= 2:
                return {"ok": True, "lng": float(coords[0]), "lat": float(coords[1])}
    except Exception:
        pass
    return {"ok": False}


@app.get("/api/geo/reverse")
def geo_reverse(lat: float, lon: float):
    if not GEOAPIFY_API_KEY:
        return {"ok": False, "city": "", "state": "", "label": ""}
    try:
        qs = urllib.parse.urlencode({"lat": lat, "lon": lon, "apiKey": GEOAPIFY_API_KEY})
        with urllib.request.urlopen(f"https://api.geoapify.com/v1/geocode/reverse?{qs}", timeout=6) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        props = ((data.get("features") or [{}])[0]).get("properties") or {}
        city = props.get("city") or props.get("town") or props.get("county") or props.get("state_district") or ""
        state = props.get("state") or ""
        label = ", ".join([x for x in (city, state) if x])
        return {"ok": bool(label), "city": city, "state": state, "label": label}
    except Exception:
        pass
    return {"ok": False, "city": "", "state": "", "label": ""}


@app.post("/api/admin/produce")
def admin_add_produce(req: ProduceIn, request: Request, a=Depends(current_admin)):
    q_ok, p_ok = _valid_numbers(req.qty, req.price)
    if not req.crop.strip() or not q_ok or not p_ok:
        raise HTTPException(status_code=422, detail="Enter a name, a quantity and a price above 0.")
    with db() as c:
        pid = c.insert(
            "INSERT INTO produce(crop,cat,qty,price,loc,seller,seller_email,icon,note,owner_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            (req.crop.strip()[:120], (req.cat or "Other")[:40], req.qty, req.price, (req.loc or "")[:120],
             (req.seller or "GreenHorizon Smart Farm")[:120], a["email"], (req.icon or "")[:8],
             (req.note or "")[:160], a["id"], now()),
        )
    log(request, "admin_produce_add", f"Added {req.crop.strip()} (₹{req.price}/kg · {req.qty}kg)", user=a)
    return {"ok": True, "id": pid}


@app.patch("/api/admin/produce/{pid}")
def admin_edit_produce(pid: int, req: ProducePatch, request: Request, a=Depends(current_admin)):
    q_ok, p_ok = _valid_numbers(req.qty, req.price)
    if not q_ok or not p_ok:
        raise HTTPException(status_code=422, detail="Quantity or price is out of range.")
    with db() as c:
        p = c.execute("SELECT * FROM produce WHERE id=?", (pid,)).fetchone()
        if not p:
            raise HTTPException(status_code=404, detail="Not found.")
        new_qty = p["qty"] if req.qty is None else req.qty
        new_price = p["price"] if req.price is None else req.price
        c.execute("UPDATE produce SET qty=?, price=? WHERE id=?", (new_qty, new_price, pid))
    log(request, "admin_produce_edit", f"Updated {p['crop']} (#{pid}): ₹{new_price}/kg · {new_qty}kg", user=a)
    return {"ok": True}


@app.delete("/api/admin/produce/{pid}")
def admin_delete_produce(pid: int, request: Request, a=Depends(current_admin)):
    with db() as c:
        p = c.execute("SELECT id, crop FROM produce WHERE id=?", (pid,)).fetchone()
        if not p:
            raise HTTPException(status_code=404, detail="Not found.")
        c.execute("DELETE FROM produce WHERE id=?", (pid,))
    log(request, "admin_produce_delete", f"Deleted {p['crop']} (#{pid})", user=a)
    return {"ok": True}


ADMIN_AUDIT_ACTIONS = {"admin_tab_view", "admin_export_csv", "admin_user_view"}


@app.post("/api/admin/audit")
def admin_audit(req: ActivityReq, request: Request, a=Depends(current_admin)):
    if req.action in ADMIN_AUDIT_ACTIONS:
        log(request, req.action, req.details or "", user=a)
    return {"ok": True}


@app.get("/api/admin/activity")
def admin_activity(limit: int = 50, offset: int = 0, q: str = "", action: str = "", email: str = "", hide_nav: int = 0, a=Depends(current_admin)):
    is_super = bool(a["is_super"] if "is_super" in a.keys() and a["is_super"] is not None else 0)
    limit = max(1, min(limit, 5000)); offset = max(0, offset)
    where, args = ["1=1"], []
    if not is_super:
        where.append("lower(COALESCE(role,''))!='admin' AND action NOT LIKE 'admin_%'")
    if hide_nav and not action:
        where.append("action != 'tab_view'")
    if action:
        where.append("action=?"); args.append(action)
    if email:
        where.append("lower(email)=?"); args.append(email.lower())
    if q:
        where.append("(LOWER(name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(details) LIKE ? OR LOWER(ip) LIKE ?)"); args += [f"%{q.lower()}%"] * 4
    w = " AND ".join(where)
    with db() as c:
        total = c.execute(f"SELECT COUNT(*) FROM activity WHERE {w}", args).fetchone()[0]
        rows = c.execute(f"SELECT time,name,email,role,action,details,ip,device FROM activity WHERE {w} ORDER BY id DESC LIMIT ? OFFSET ?",
                         args + [limit, offset]).fetchall()
    return {"items": [dict(r) for r in rows], "total": total}


# ============================================================ super-admin team & audit
class SubAdminCreateReq(BaseModel):
    full_name: str
    email: str
    password: str
    phone: Optional[str] = ""
    permissions: Optional[str] = "full"


class SubAdminResetPwReq(BaseModel):
    new_password: str


class SubAdminStatusReq(BaseModel):
    is_active: bool


@app.get("/api/admin/super/admins")
def super_list_admins(
    limit: int = 80,
    offset: int = 0,
    q: str = "",
    action: str = "",
    email: str = "",
    sa=Depends(current_super_admin),
):
    limit = max(1, min(limit, 500)); offset = max(0, offset)
    now_ts = int(time.time())
    with db() as c:
        rows = c.execute(
            "SELECT * FROM users WHERE lower(role)='admin' ORDER BY is_super DESC, id ASC"
        ).fetchall()
        admins = []
        for r in rows:
            em = r["email"] or ""
            uid = r["id"]
            is_sup = bool(r["is_super"] if "is_super" in r.keys() and r["is_super"] is not None else 0)
            is_act = bool(r["is_active"] if "is_active" in r.keys() and r["is_active"] is not None else 1)
            total_logins = c.execute(
                "SELECT COUNT(*) FROM activity WHERE (user_id=? OR lower(email)=lower(?)) AND action='admin_login'",
                (uid, em),
            ).fetchone()[0]
            total_actions = c.execute(
                "SELECT COUNT(*) FROM activity WHERE user_id=? OR (lower(email)=lower(?) AND action LIKE 'admin_%')",
                (uid, em),
            ).fetchone()[0]
            active_sessions = c.execute(
                "SELECT COUNT(*) FROM sessions2 WHERE user_id=? AND kind='admin' AND expires_at>?",
                (uid, now_ts),
            ).fetchone()[0]
            last_act = c.execute(
                "SELECT time, action, details FROM activity "
                "WHERE user_id=? OR (lower(email)=lower(?) AND action LIKE 'admin_%') "
                "ORDER BY id DESC LIMIT 1",
                (uid, em),
            ).fetchone()
            admins.append({
                "id": uid,
                "full_name": r["full_name"] or "Admin",
                "email": em,
                "phone": r["phone"] or "",
                "is_super": is_sup,
                "is_active": is_act,
                "permissions": (r["permissions"] if "permissions" in r.keys() else "full") or "full",
                "created_by": (r["created_by"] if "created_by" in r.keys() else "") or "",
                "created_at": r["created_at"],
                "last_login": r["last_login"],
                "total_logins": total_logins,
                "total_actions": total_actions,
                "active_sessions": active_sessions,
                "last_action": last_act["action"] if last_act else "",
                "last_action_time": last_act["time"] if last_act else "",
                "last_action_details": last_act["details"] if last_act else "",
            })

        where = ["(lower(COALESCE(role,''))='admin' OR action LIKE 'admin_%')"]
        args = []
        if email:
            where.append("lower(email)=?"); args.append(email.strip().lower())
        if action:
            where.append("action=?"); args.append(action.strip())
        if q:
            ql = f"%{q.strip().lower()}%"
            where.append("(LOWER(name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(details) LIKE ? OR LOWER(ip) LIKE ?)")
            args += [ql] * 4
        w = " AND ".join(where)
        audit_total = c.execute(f"SELECT COUNT(*) FROM activity WHERE {w}", args).fetchone()[0]
        audit_rows = c.execute(
            f"SELECT time,name,email,role,action,details,ip,device FROM activity WHERE {w} ORDER BY id DESC LIMIT ? OFFSET ?",
            args + [limit, offset],
        ).fetchall()
        actions_24h = c.execute(
            "SELECT COUNT(*) FROM activity WHERE (lower(COALESCE(role,''))='admin' OR action LIKE 'admin_%') AND time>?",
            (ago(hours=24),),
        ).fetchone()[0]

    sub_admins = [x for x in admins if not x["is_super"]]
    return {
        "summary": {
            "total_admins": len(admins),
            "sub_admins": len(sub_admins),
            "active_admins": sum(1 for x in admins if x["is_active"]),
            "suspended_admins": sum(1 for x in admins if not x["is_active"]),
            "actions_24h": actions_24h,
        },
        "admins": admins,
        "audit": {"items": [dict(r) for r in audit_rows], "total": audit_total},
    }


@app.post("/api/admin/super/admins")
def super_create_admin(req: SubAdminCreateReq, request: Request, sa=Depends(current_super_admin)):
    email = req.email.strip().lower()
    full_name = req.full_name.strip()
    if "@" not in email or not full_name or not (8 <= len(req.password) <= 200):
        raise HTTPException(status_code=422, detail="Enter name, valid email, and password (min 8 characters).")
    perm = (req.permissions or "full").strip().lower()
    if perm not in ("full", "orders", "produce"):
        perm = "full"
    salt = secrets.token_hex(16)
    try:
        with db() as c:
            aid = c.insert(
                "INSERT INTO users(full_name,email,salt,pw_hash,role,farm_name,phone,created_at,is_super,is_active,created_by,permissions) "
                "VALUES(?,?,?,?,?,?,?,?,0,1,?,?)",
                (full_name[:80], email, salt, hash_pw(req.password, salt), "Admin", "",
                 (req.phone or "")[:30], now(), sa["email"], perm),
            )
    except IntegrityErrors:
        raise HTTPException(status_code=409, detail="This email is already registered.")
    log(request, "admin_create_admin", f"Issued Admin ID to {email} ({full_name}) · perm={perm}", user=sa)
    return {"ok": True, "id": aid, "email": email, "full_name": full_name, "permissions": perm}


@app.post("/api/admin/super/admins/{aid}/reset-password")
def super_reset_admin_pw(aid: int, req: SubAdminResetPwReq, request: Request, sa=Depends(current_super_admin)):
    if not (8 <= len(req.new_password) <= 200):
        raise HTTPException(status_code=422, detail="New password must be at least 8 characters.")
    with db() as c:
        target = c.execute("SELECT * FROM users WHERE id=? AND lower(role)='admin'", (aid,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Admin not found.")
        if int(target["is_super"] or 0) == 1:
            raise HTTPException(status_code=400, detail="Cannot reset Super Admin password from here.")
        new_salt = secrets.token_hex(16)
        c.execute("UPDATE users SET salt=?, pw_hash=? WHERE id=?", (new_salt, hash_pw(req.new_password, new_salt), aid))
        c.execute("DELETE FROM sessions2 WHERE user_id=?", (aid,))
    log(request, "admin_reset_pw", f"Reset password for Admin {target['email']}", user=sa)
    return {"ok": True}


@app.patch("/api/admin/super/admins/{aid}/status")
def super_toggle_admin(aid: int, req: SubAdminStatusReq, request: Request, sa=Depends(current_super_admin)):
    with db() as c:
        target = c.execute("SELECT * FROM users WHERE id=? AND lower(role)='admin'", (aid,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Admin not found.")
        if int(target["is_super"] or 0) == 1 or aid == sa["id"]:
            raise HTTPException(status_code=400, detail="Cannot change status of the Super Admin.")
        val = 1 if req.is_active else 0
        c.execute("UPDATE users SET is_active=? WHERE id=?", (val, aid))
        if val == 0:
            c.execute("DELETE FROM sessions2 WHERE user_id=?", (aid,))
    log(
        request,
        "admin_toggle_admin",
        f"{'Activated' if req.is_active else 'Suspended'} Admin ID {target['email']}",
        user=sa,
    )
    return {"ok": True, "is_active": bool(req.is_active)}


@app.delete("/api/admin/super/admins/{aid}")
def super_delete_admin(aid: int, request: Request, sa=Depends(current_super_admin)):
    with db() as c:
        target = c.execute("SELECT * FROM users WHERE id=? AND lower(role)='admin'", (aid,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Admin not found.")
        if int(target["is_super"] or 0) == 1 or aid == sa["id"]:
            raise HTTPException(status_code=400, detail="Cannot delete the Super Admin.")
        c.execute("DELETE FROM sessions2 WHERE user_id=?", (aid,))
        c.execute("DELETE FROM users WHERE id=?", (aid,))
    log(request, "admin_delete_admin", f"Revoked Admin ID {target['email']}", user=sa)
    return {"ok": True}


# ============================================================ AI vision (shared helper + endpoints)
class VisionRequest(BaseModel):
    image_base64: str


def _call_openrouter_vision(image_base64: str, prompt: str, request: Request, rate_key: str, rate_limit: int = 25):
    if not rate_ok(f"{rate_key}|{client_ip(request)}", rate_limit, 3600):
        raise HTTPException(status_code=429, detail='Scan limit reached for now. Try again in a while.')
    if len(image_base64) > 8_000_000:
        raise HTTPException(status_code=413, detail='Image is too large.')
    _log_scan(request)
    if not OPENROUTER_API_KEY:
        raise HTTPException(status_code=500, detail="OPENROUTER_API_KEY missing on server")

    image_url = image_base64 if image_base64.startswith("data:") else f"data:image/jpeg;base64,{image_base64}"
    priority_models = [
        "google/gemini-2.0-flash-001",
        "openai/gpt-4o-mini",
        "google/gemma-3-27b-it:free",
        "qwen/qwen2.5-vl-72b-instruct:free",
        "meta-llama/llama-3.2-11b-vision-instruct:free",
        "google/gemma-4-31b-it:free"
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
            req_obj = urllib.request.Request(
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
            with urllib.request.urlopen(req_obj, timeout=35) as resp:
                result = json.loads(resp.read().decode("utf-8"))
                raw_text = result["choices"][0]["message"]["content"].strip()
                start = raw_text.find("{")
                end = raw_text.rfind("}")
                if start != -1 and end != -1:
                    raw_text = raw_text[start:end + 1]
                parsed = json.loads(raw_text)
                print(f"SUCCESS ({rate_key}) with model: {model_name}")
                return parsed
        except urllib.error.HTTPError as he:
            err_body = he.read().decode("utf-8", errors="ignore")
            last_error = f"HTTP {he.code}: {err_body}"
            print(f"Model {model_name} failed -> {last_error}")
        except Exception as e:
            last_error = str(e)
            print(f"Model {model_name} failed -> {last_error}")

    raise HTTPException(status_code=500, detail=f"All vision models failed: {last_error}")


@app.post("/api/ai/vision-analyze")
def vision_analyze(req: VisionRequest, request: Request):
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
      "condition": "Healthy [Crop Name] OR exact disease/pest/rot/spoilage name (never just 'Moderate')",
      "severity": "Healthy OR Mild OR Moderate OR Severe (MUST be 'Severe' if fruit/veg shows heavy browning, mushiness, rot, mold, or decay)",
      "confidence": 95,
      "cause": "Pathogen name, nutrient deficiency, or 'No disease signs detected'",
      "symptoms": "2-3 lines describing visual state of the leaf/fruit/crop in the photo",
      "organic": "Practical organic/bio-fertilizer or natural remedy",
      "chemical": "Recommended fungicide/pesticide with dosage, or 'No chemical spray required'",
      "preventive": "Preventive farming and storage advice"
    }
    """
    return _call_openrouter_vision(req.image_base64, prompt, request, "vision")


@app.post("/api/ai/soil-crop-scan")
def soil_crop_scan(req: VisionRequest, request: Request):
    prompt = """
    You are an expert Indian agronomist, horticulturist, and soil scientist.
    Inspect the uploaded photo—it may show ANY Fruit (e.g., Mango, Apple, Banana, Strawberry, Dragon Fruit, Grapes, Papaya), Vegetable (e.g., Tomato, Potato, Brinjal, Chilli, Onion), Field Crop / Grain, Plant Leaf, Greenhouse, or Soil / Farmland—even if photographed indoors, on a table, or in a hand.
    ALWAYS set "is_relevant" to true if the image contains any fruit, vegetable, crop, plant, seed, leaf, greenhouse, or soil. Only set "is_relevant" to false if it is completely unrelated (e.g., a car, laptop, selfie, or blank screen).

    If a fruit, vegetable, or crop is shown, identify it clearly in "detected_type" and return the IDEAL soil NPK & climate parameters required to cultivate that exact fruit/vegetable/crop (use preset "greenhouse" for fruits/vegetables/horticulture, or "alluvial" / "loam" / "black" for field crops/soil).
    Return ONLY pure JSON (no markdown, no extra text) with these exact keys:
    {
      "is_relevant": true,
      "detected_type": "Exact Fruit/Vegetable/Crop or Soil Name (e.g., Dragon Fruit (ड्रैगन फ्रूट), Mango (आम), Tomato (टमाटर), Alluvial Loam Soil)",
      "preset": "alluvial OR loam OR black OR greenhouse",
      "nitrogen": 95,
      "phosphorus": 48,
      "potassium": 44,
      "ph": 6.6,
      "temperature": 26,
      "humidity": 68,
      "rainfall": 110,
      "notes": "One concise sentence explaining the detected fruit/crop/soil and its optimal growing conditions."
    }
    """
    return _call_openrouter_vision(req.image_base64, prompt, request, "soilscan")
