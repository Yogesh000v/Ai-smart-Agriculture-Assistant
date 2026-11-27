"""Run on YOUR computer:  python make_admin_hash.py
Type your admin password (it is not shown). Paste the printed line into main.py.
The printed value is a one-way hash - it cannot be turned back into your password."""
import getpass, hashlib, secrets

def hash_pw(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 150_000).hex()

pw = getpass.getpass("Admin password (12+ characters): ")
if len(pw) < 12:
    raise SystemExit("Too short. Use at least 12 characters (a few words + numbers is fine).")
if pw != getpass.getpass("Type it again: "):
    raise SystemExit("The two passwords are different.")
salt = secrets.token_hex(16)
print("\nPaste this into main.py:\n")
print(f'OWNER_PASSWORD_HASH = "{salt}${hash_pw(pw, salt)}"')
