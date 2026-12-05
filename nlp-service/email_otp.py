import os
import secrets
import smtplib
import time
from email.message import EmailMessage


class EmailDeliveryError(Exception):
    """Raised when the OTP email cannot be delivered over SMTP."""


SMTP_HOST = os.getenv("SMTP_HOST", "127.0.0.1")
SMTP_PORT = int(os.getenv("SMTP_PORT", "1025"))
SMTP_FROM = os.getenv("SMTP_FROM", "noreply@rtu-appointments.local")
OTP_TTL_SECONDS = int(os.getenv("OTP_TTL_SECONDS", "300"))  # 5 minutes

# In-memory store for local dev: {normalized_email: {"code": "123456", "expires_at": float}}
_OTP_STORE: dict[str, dict] = {}


def generate_and_send_otp(to_email: str, first_name: str | None = None) -> dict:
    key = to_email.strip().lower()
    code = f"{secrets.randbelow(1_000_000):06d}"
    expires_at = time.time() + OTP_TTL_SECONDS
    _OTP_STORE[key] = {"code": code, "expires_at": expires_at}

    greeting = f"Hi {first_name}," if first_name else "Hi,"
    msg = EmailMessage()
    msg["Subject"] = "Your RTU Appointment Verification Code"
    msg["From"] = SMTP_FROM
    msg["To"] = to_email
    msg.set_content(
        f"{greeting}\n\n"
        f"Your verification code is: {code}\n"
        f"This code expires in {OTP_TTL_SECONDS // 60} minutes.\n"
    )

    try:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=5) as server:
            server.send_message(msg)
    except (smtplib.SMTPException, OSError, TimeoutError) as exc:
        _OTP_STORE.pop(key, None)
        raise EmailDeliveryError(f"Failed to send verification email: {exc}") from exc

    return {
        "sent": True,
        "smtp_host": SMTP_HOST,
        "smtp_port": SMTP_PORT,
        "expires_in_seconds": OTP_TTL_SECONDS,
    }


def verify_otp(email: str, code: str) -> dict:
    key = email.strip().lower()
    record = _OTP_STORE.get(key)

    if not record:
        return {"verified": False, "reason": "No verification code found for this email"}

    if time.time() > record["expires_at"]:
        del _OTP_STORE[key]
        return {"verified": False, "reason": "Verification code has expired"}

    if not secrets.compare_digest(record["code"], code.strip()):
        return {"verified": False, "reason": "Invalid verification code"}

    del _OTP_STORE[key]
    return {"verified": True, "reason": "Email verified"}