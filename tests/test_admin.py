import importlib
import os
import sqlite3
import sys
import time
from pathlib import Path

import pyotp
import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
MAIN_DIR = ROOT / "main"
if str(MAIN_DIR) not in sys.path:
    sys.path.insert(0, str(MAIN_DIR))


def load_app(tmp_path, monkeypatch, totp_secret=""):
    db_file = tmp_path / "test_agri.db"
    monkeypatch.setenv("AGRI_DB_PATH", str(db_file))
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("ADMIN_EMAIL", "owner@agrotech.com")
    monkeypatch.setenv("ADMIN_PASSWORD", "OwnerStrongPass#2026")
    monkeypatch.setenv("ADMIN_PASSWORD_HASH", "")
    monkeypatch.setenv("ADMIN_NAME", "Farm Owner")
    monkeypatch.setenv("ADMIN_TOKEN_HOURS", "8")
    monkeypatch.setenv("DISABLE_LOGIN_LOCKOUT", "0")
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://yogesh000v.github.io,http://localhost:5500")
    if totp_secret:
        monkeypatch.setenv("ADMIN_TOTP_SECRET", totp_secret)
    else:
        monkeypatch.delenv("ADMIN_TOTP_SECRET", raising=False)

    import main as m
    importlib.reload(m)
    m._fails.clear()
    m._hits.clear()
    m._used_totp.clear()
    return TestClient(m.app), m, db_file


def signup_buyer(client, email="buyer1@example.com", password="BuyerPass123!"):
    res = client.post(
        "/api/auth/signup",
        json={
            "full_name": "Rohan Verma",
            "email": email,
            "password": password,
            "role": "Customer / Buyer",
            "farm_name": "",
            "phone": "9876543210",
        },
        headers={"X-Forwarded-For": "10.0.0.50"},
    )
    assert res.status_code == 200, res.text
    return res.json()


def test_admin_login_and_me_success(tmp_path, monkeypatch):
    client, _, _ = load_app(tmp_path, monkeypatch)
    r = client.post(
        "/api/admin/login",
        json={"email": "owner@agrotech.com", "password": "OwnerStrongPass#2026"},
        headers={"X-Forwarded-For": "10.1.0.1"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["token"]
    assert body["expires_at"]
    assert body["user"] == {"full_name": "Farm Owner", "email": "owner@agrotech.com"}
    assert r.headers.get("cache-control") == "no-store"
    assert r.headers.get("x-content-type-options") == "nosniff"
    assert r.headers.get("referrer-policy") == "no-referrer"

    me = client.get("/api/admin/me", headers={"Authorization": f"Bearer {body['token']}"})
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "owner@agrotech.com"


def test_admin_login_identical_401_for_all_failures(tmp_path, monkeypatch):
    client, _, _ = load_app(tmp_path, monkeypatch)
    signup_buyer(client, email="farmer@example.com", password="FarmerPass123!")

    r_wrong_pw = client.post(
        "/api/admin/login",
        json={"email": "owner@agrotech.com", "password": "WrongPassword123"},
        headers={"X-Forwarded-For": "10.2.0.1"},
    )
    r_unknown = client.post(
        "/api/admin/login",
        json={"email": "nobody@example.com", "password": "WrongPassword123"},
        headers={"X-Forwarded-For": "10.2.0.2"},
    )
    r_non_admin = client.post(
        "/api/admin/login",
        json={"email": "farmer@example.com", "password": "FarmerPass123!"},
        headers={"X-Forwarded-For": "10.2.0.3"},
    )

    for res in (r_wrong_pw, r_unknown, r_non_admin):
        assert res.status_code == 401
        assert res.json() == {"detail": "Incorrect email or password."}


def test_public_login_rejects_admin_and_uses_generic_error(tmp_path, monkeypatch):
    client, m, _ = load_app(tmp_path, monkeypatch)
    signup_buyer(client, email="buyer2@example.com", password="BuyerPass123!")

    r_adm = client.post(
        "/api/auth/login",
        json={"email": "owner@agrotech.com", "password": "OwnerStrongPass#2026"},
        headers={"X-Forwarded-For": "10.3.0.1"},
    )
    r_bad_pw = client.post(
        "/api/auth/login",
        json={"email": "buyer2@example.com", "password": "WrongPassword!"},
        headers={"X-Forwarded-For": "10.3.0.2"},
    )
    r_unknown = client.post(
        "/api/auth/login",
        json={"email": "unknown@example.com", "password": "SomePassword!"},
        headers={"X-Forwarded-For": "10.3.0.3"},
    )

    for res in (r_adm, r_bad_pw, r_unknown):
        assert res.status_code == 401
        assert res.json() == {"detail": "Incorrect email or password."}

    with m.db() as c:
        row = c.execute(
            "SELECT details FROM activity WHERE action='login_failed' AND email='owner@agrotech.com' ORDER BY id DESC LIMIT 1"
        ).fetchone()
    assert row is not None
    assert "Admin account used public login" in row["details"]


def test_non_admin_and_public_tokens_get_404_on_all_admin_routes(tmp_path, monkeypatch):
    client, _, _ = load_app(tmp_path, monkeypatch)
    signup = signup_buyer(client, email="buyer3@example.com", password="BuyerPass123!")
    pub_login = client.post(
        "/api/auth/login",
        json={"email": "buyer3@example.com", "password": "BuyerPass123!"},
        headers={"X-Forwarded-For": "10.4.0.1"},
    ).json()

    admin_routes = [
        ("GET", "/api/admin/me", None),
        ("GET", "/api/admin/overview", None),
        ("GET", "/api/admin/users", None),
        ("GET", "/api/admin/orders", None),
        ("GET", "/api/admin/activity", None),
        ("PATCH", "/api/admin/orders/status", {"ids": [1], "status": "Packed"}),
        ("DELETE", "/api/admin/orders/1", None),
        ("POST", "/api/admin/produce", {"crop": "Test", "qty": 5, "price": 20}),
        ("PATCH", "/api/admin/produce/1", {"qty": 5, "price": 20}),
        ("DELETE", "/api/admin/produce/1", None),
        ("POST", "/api/admin/logout", None),
    ]

    for tok in (None, signup["token"], pub_login["token"], "bogus-token"):
        hdrs = {"Authorization": f"Bearer {tok}"} if tok else {}
        for method, path, payload in admin_routes:
            res = client.request(method, path, json=payload, headers=hdrs)
            assert res.status_code == 404, f"{method} {path} with token={bool(tok)} returned {res.status_code}"


def test_admin_token_works_only_for_admin_routes(tmp_path, monkeypatch):
    client, _, _ = load_app(tmp_path, monkeypatch)
    adm = client.post(
        "/api/admin/login",
        json={"email": "owner@agrotech.com", "password": "OwnerStrongPass#2026"},
        headers={"X-Forwarded-For": "10.5.0.1"},
    ).json()
    hdr = {"Authorization": f"Bearer {adm['token']}"}

    assert client.get("/api/admin/overview", headers=hdr).status_code == 200
    assert client.get("/api/orders/mine", headers=hdr).status_code == 401
    assert client.post("/api/activity", json={"action": "tab_view", "details": "x"}, headers=hdr).status_code == 401
    assert client.post("/api/produce", json={"crop": "X", "qty": 1, "price": 10}, headers=hdr).status_code == 401


def test_admin_token_expiry_and_logout_revocation(tmp_path, monkeypatch):
    client, m, _ = load_app(tmp_path, monkeypatch)
    r1 = client.post(
        "/api/admin/login",
        json={"email": "owner@agrotech.com", "password": "OwnerStrongPass#2026"},
        headers={"X-Forwarded-For": "10.6.0.1"},
    ).json()
    tok1 = r1["token"]

    # Expire tok1 in DB -> rejected (401)
    with m.db() as c:
        c.execute("UPDATE sessions2 SET expires_at=? WHERE token_hash=?", (int(time.time()) - 10, m.tok_hash(tok1)))
    expired_res = client.get("/api/admin/overview", headers={"Authorization": f"Bearer {tok1}"})
    assert expired_res.status_code == 401

    # Fresh token revoked cleanly by /api/admin/logout -> rejected (404)
    r2 = client.post(
        "/api/admin/login",
        json={"email": "owner@agrotech.com", "password": "OwnerStrongPass#2026"},
        headers={"X-Forwarded-For": "10.6.0.2"},
    ).json()
    tok2 = r2["token"]
    lo = client.post("/api/admin/logout", headers={"Authorization": f"Bearer {tok2}"})
    assert lo.status_code == 200
    after = client.get("/api/admin/overview", headers={"Authorization": f"Bearer {tok2}"})
    assert after.status_code == 404


def test_admin_login_lockout_after_five_failures(tmp_path, monkeypatch):
    client, _, _ = load_app(tmp_path, monkeypatch)
    for i in range(5):
        res = client.post(
            "/api/admin/login",
            json={"email": "owner@agrotech.com", "password": f"WrongPass{i}!!"},
            headers={"X-Forwarded-For": "10.7.0.99"},
        )
        assert res.status_code == 401

    blocked = client.post(
        "/api/admin/login",
        json={"email": "owner@agrotech.com", "password": "OwnerStrongPass#2026"},
        headers={"X-Forwarded-For": "10.7.0.99"},
    )
    assert blocked.status_code == 429
    assert "minute" in blocked.json()["detail"].lower()
    assert blocked.headers.get("retry-after")


def test_cors_allows_configured_and_rejects_unknown_origin(tmp_path, monkeypatch):
    client, _, _ = load_app(tmp_path, monkeypatch)
    ok = client.options(
        "/api/admin/login",
        headers={
            "Origin": "https://yogesh000v.github.io",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Authorization,Content-Type",
        },
    )
    assert ok.headers.get("access-control-allow-origin") == "https://yogesh000v.github.io"

    bad = client.get("/api/health", headers={"Origin": "https://evil.example.com"})
    assert bad.headers.get("access-control-allow-origin") is None


def test_totp_2fa_required_wrong_and_replay_protection(tmp_path, monkeypatch):
    secret = pyotp.random_base32()
    client, _, _ = load_app(tmp_path, monkeypatch, totp_secret=secret)

    cfg = client.get("/api/admin/config")
    assert cfg.status_code == 200
    assert cfg.json() == {"otp_required": True}

    # Missing OTP -> generic 401
    r_missing = client.post(
        "/api/admin/login",
        json={"email": "owner@agrotech.com", "password": "OwnerStrongPass#2026", "otp": ""},
        headers={"X-Forwarded-For": "10.8.0.1"},
    )
    assert r_missing.status_code == 401
    assert r_missing.json() == {"detail": "Incorrect email or password."}

    # Wrong OTP -> generic 401
    r_wrong = client.post(
        "/api/admin/login",
        json={"email": "owner@agrotech.com", "password": "OwnerStrongPass#2026", "otp": "000000"},
        headers={"X-Forwarded-For": "10.8.0.1"},
    )
    assert r_wrong.status_code == 401
    assert r_wrong.json() == {"detail": "Incorrect email or password."}

    # Valid OTP -> succeeds once
    code = pyotp.TOTP(secret).now()
    r_ok = client.post(
        "/api/admin/login",
        json={"email": "owner@agrotech.com", "password": "OwnerStrongPass#2026", "otp": code},
        headers={"X-Forwarded-For": "10.8.0.1"},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["token"]

    # Replay same OTP within 90s -> rejected with generic 401
    r_replay = client.post(
        "/api/admin/login",
        json={"email": "owner@agrotech.com", "password": "OwnerStrongPass#2026", "otp": code},
        headers={"X-Forwarded-For": "10.8.0.1"},
    )
    assert r_replay.status_code == 401
    assert r_replay.json() == {"detail": "Incorrect email or password."}


def test_additive_migration_preserves_legacy_data(tmp_path, monkeypatch):
    db_file = tmp_path / "legacy.db"
    conn = sqlite3.connect(db_file)
    conn.execute("CREATE TABLE users(id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT, email TEXT UNIQUE, salt TEXT, pw_hash TEXT, role TEXT, farm_name TEXT, phone TEXT, created_at TEXT, last_login TEXT)")
    conn.execute("CREATE TABLE sessions2(token_hash TEXT PRIMARY KEY, user_id INTEGER, expires_at BIGINT)")
    conn.execute("INSERT INTO users(full_name,email,salt,pw_hash,role,created_at) VALUES('Old Buyer','old@example.com','00','00','Customer / Buyer','2026-01-01')")
    conn.commit()
    conn.close()

    client, m, _ = load_app(tmp_path, monkeypatch)
    # Force point to legacy.db and call init_db()
    monkeypatch.setenv("AGRI_DB_PATH", str(db_file))
    importlib.reload(m)
    cols = [r[1] for r in sqlite3.connect(db_file).execute("PRAGMA table_info(sessions2)").fetchall()]
    assert "kind" in cols
    assert "expires_at" in cols
    row = sqlite3.connect(db_file).execute("SELECT email FROM users WHERE email='old@example.com'").fetchone()
    assert row is not None


def test_super_admin_manages_subadmins_and_sees_their_activity(tmp_path, monkeypatch):
    client, _, _ = load_app(tmp_path, monkeypatch)

    # 1. Super Admin logs in
    sa = client.post(
        "/api/admin/login",
        json={"email": "owner@agrotech.com", "password": "OwnerStrongPass#2026"},
        headers={"X-Forwarded-For": "10.9.0.1"},
    ).json()
    assert sa["is_super"] is True
    sa_hdr = {"Authorization": f"Bearer {sa['token']}"}

    # 2. Super Admin issues a Sub-Admin ID
    cr = client.post(
        "/api/admin/super/admins",
        json={"full_name": "Amit Staff", "email": "amit@agrotech.com", "password": "SubAdminPass#2026", "phone": "9999999999"},
        headers=sa_hdr,
    )
    assert cr.status_code == 200
    sub_id = cr.json()["id"]

    # 3. Sub-Admin logs in ONLY via /api/admin/login (public /api/auth/login rejects them)
    pub_try = client.post(
        "/api/auth/login",
        json={"email": "amit@agrotech.com", "password": "SubAdminPass#2026"},
        headers={"X-Forwarded-For": "10.9.0.2"},
    )
    assert pub_try.status_code == 401

    sub = client.post(
        "/api/admin/login",
        json={"email": "amit@agrotech.com", "password": "SubAdminPass#2026"},
        headers={"X-Forwarded-For": "10.9.0.2"},
    ).json()
    assert sub["is_super"] is False
    sub_hdr = {"Authorization": f"Bearer {sub['token']}"}

    # 4. Sub-Admin can use normal admin operations, and actions are audited
    assert client.get("/api/admin/overview", headers=sub_hdr).status_code == 200
    pr = client.post("/api/admin/produce", json={"crop": "Sub Tomato", "qty": 10, "price": 40}, headers=sub_hdr)
    assert pr.status_code == 200
    assert client.post("/api/admin/audit", json={"action": "admin_tab_view", "details": "Opened orders"}, headers=sub_hdr).status_code == 200

    # 5. Sub-Admin gets 404 on ALL Super Admin routes & cannot see admin_* entries in regular activity
    assert client.get("/api/admin/super/admins", headers=sub_hdr).status_code == 404
    assert client.post("/api/admin/super/admins", json={"full_name": "X", "email": "x@y.com", "password": "Password123"}, headers=sub_hdr).status_code == 404
    assert client.patch(f"/api/admin/super/admins/{sub_id}/status", json={"is_active": False}, headers=sub_hdr).status_code == 404
    assert client.delete(f"/api/admin/super/admins/{sub_id}", headers=sub_hdr).status_code == 404
    sub_act = client.get("/api/admin/activity", headers=sub_hdr).json()["items"]
    assert all(not a["action"].startswith("admin_") for a in sub_act)

    # 6. Super Admin sees total admins = 2, Sub-Admin's last action, and full audit trail
    team = client.get("/api/admin/super/admins?email=amit@agrotech.com", headers=sa_hdr).json()
    assert team["summary"]["total_admins"] == 2
    assert team["summary"]["sub_admins"] == 1
    amit_row = next(x for x in team["admins"] if x["email"] == "amit@agrotech.com")
    assert amit_row["total_actions"] >= 3
    assert amit_row["last_action"] == "admin_tab_view"
    assert len(team["audit"]["items"]) >= 3

    # 7. Suspending Sub-Admin immediately revokes their token (404 stealth) and blocks re-login
    assert client.patch(f"/api/admin/super/admins/{sub_id}/status", json={"is_active": False}, headers=sa_hdr).status_code == 200
    assert client.get("/api/admin/overview", headers=sub_hdr).status_code == 404
    assert client.post("/api/admin/login", json={"email": "amit@agrotech.com", "password": "SubAdminPass#2026"}, headers={"X-Forwarded-For": "10.9.0.3"}).status_code == 401

    # 8. Super Admin cannot delete themselves, but can delete Sub-Admin
    sa_row = next(x for x in team["admins"] if x["is_super"])
    assert client.delete(f"/api/admin/super/admins/{sa_row['id']}", headers=sa_hdr).status_code == 400
    assert client.delete(f"/api/admin/super/admins/{sub_id}", headers=sa_hdr).status_code == 200

