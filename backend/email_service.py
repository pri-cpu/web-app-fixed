"""Email notification helpers using Resend.

Emails are sent in a background thread so API handlers stay non-blocking.
All failures are swallowed (logged) so transactional failures never break
the core request.
"""
from __future__ import annotations

import os
import asyncio
import logging
from typing import Iterable

import resend

log = logging.getLogger("taskflow.email")

RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
SENDER_EMAIL = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "").rstrip("/")

if RESEND_API_KEY:
    resend.api_key = RESEND_API_KEY


def _send_sync(to: str, subject: str, html: str) -> None:
    if not RESEND_API_KEY:
        log.info("RESEND_API_KEY not configured; skipping email to %s", to)
        return
    try:
        params = {
            "from": SENDER_EMAIL,
            "to": [to],
            "subject": subject,
            "html": html,
        }
        result = resend.Emails.send(params)
        log.info("Sent email to %s (id=%s)", to, result.get("id"))
    except Exception as e:  # noqa: BLE001
        log.warning("Failed to send email to %s: %s", to, e)


async def send_email(to: str, subject: str, html: str) -> None:
    """Dispatch an email without blocking the event loop."""
    try:
        await asyncio.to_thread(_send_sync, to, subject, html)
    except Exception as e:  # noqa: BLE001
        log.warning("send_email dispatch error: %s", e)


async def send_many(recipients: Iterable[str], subject: str, html: str) -> None:
    """Send the same email to many recipients (deduped, skips empties)."""
    seen: set[str] = set()
    for addr in recipients:
        if not addr:
            continue
        lower = addr.lower()
        if lower in seen:
            continue
        seen.add(lower)
        await send_email(addr, subject, html)


# -------------------------- Templates --------------------------
BASE_WRAPPER = """\
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; \
background:#FDFBF7; padding:24px; color:#09090B;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;">
    <tr>
      <td style="padding:20px 24px; background:#FEF08A; border:2px solid #09090B;">
        <div style="font-family: 'Outfit', Arial, sans-serif; font-weight:900; font-size:22px; letter-spacing:-0.02em;">
          TaskFlow
        </div>
      </td>
    </tr>
    <tr>
      <td style="background:#FFFFFF; border:2px solid #09090B; border-top:none; padding:24px;">
        {body}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 4px; font-size:12px; color:#52525B;">
        You are receiving this because you are part of a TaskFlow project.
      </td>
    </tr>
  </table>
</div>
"""


def _cta(url: str, label: str) -> str:
    if not url:
        return ""
    return (
        f'<a href="{url}" style="display:inline-block; margin-top:16px; '
        f'background:#A7F3D0; color:#09090B; text-decoration:none; '
        f'border:2px solid #09090B; padding:10px 18px; font-weight:700; '
        f'text-transform:uppercase; letter-spacing:0.08em; font-size:13px;">{label}</a>'
    )


def render_assignment(assignee_name: str, assigner_name: str, task_title: str,
                      project_name: str, project_id: str, due_date: str | None) -> str:
    url = f"{FRONTEND_URL}/projects/{project_id}" if FRONTEND_URL else ""
    due_line = f"<p style='margin:6px 0; color:#52525B;'>Due: <strong>{due_date}</strong></p>" if due_date else ""
    body = f"""\
<p style="margin:0 0 12px; font-size:14px; color:#52525B;">Hi {assignee_name},</p>
<h2 style="font-family: 'Outfit', Arial, sans-serif; font-size:22px; font-weight:800; margin:0 0 8px;">
  You have a new task.
</h2>
<p style="margin:0 0 16px;">
  <strong>{assigner_name}</strong> assigned you a task in <strong>{project_name}</strong>.
</p>
<div style="border:2px solid #09090B; padding:12px; background:#FDFBF7;">
  <div style="font-family:'Outfit',Arial,sans-serif; font-weight:800; font-size:16px;">{task_title}</div>
  {due_line}
</div>
{_cta(url, "Open project")}
"""
    return BASE_WRAPPER.format(body=body)


def render_comment(recipient_name: str, commenter_name: str, task_title: str,
                   project_name: str, project_id: str, text: str) -> str:
    url = f"{FRONTEND_URL}/projects/{project_id}" if FRONTEND_URL else ""
    safe_text = (text or "").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br>")
    body = f"""\
<p style="margin:0 0 12px; font-size:14px; color:#52525B;">Hi {recipient_name},</p>
<h2 style="font-family: 'Outfit', Arial, sans-serif; font-size:22px; font-weight:800; margin:0 0 8px;">
  New comment on &quot;{task_title}&quot;
</h2>
<p style="margin:0 0 16px;">
  <strong>{commenter_name}</strong> commented in <strong>{project_name}</strong>:
</p>
<div style="border-left:4px solid #DDD6FE; padding:10px 14px; background:#FDFBF7;">
  <div style="font-size:14px; color:#09090B;">{safe_text}</div>
</div>
{_cta(url, "View task")}
"""
    return BASE_WRAPPER.format(body=body)
