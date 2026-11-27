"""Generate a base32 TOTP secret and otpauth:// URI for Google Authenticator (issuer: AgriAdmin).

Usage:
    python tools/make_totp_secret.py
    python tools/make_totp_secret.py owner@agrotech.com
"""
import sys
import pyotp


def main():
    email = sys.argv[1].strip() if len(sys.argv) > 1 and sys.argv[1].strip() else "owner@agrotech.com"
    secret = pyotp.random_base32()
    uri = pyotp.TOTP(secret).provisioning_uri(name=email, issuer_name="AgriAdmin")
    print("Generated TOTP secret for AgriAdmin 2FA:\n")
    print(f"ADMIN_TOTP_SECRET={secret}")
    print(f"\nOTPAuth URI (scan or import in Authenticator):\n{uri}")


if __name__ == "__main__":
    main()
