# TieMind — Microsoft Store Metadata (EN)

> All user-visible store copy is English. Product name: **TieMind**. Publisher: **LxStudio**.

## Identity

| Field | Value |
|---|---|
| Product name | TieMind — Personal relationship follow-up CRM |
| Publisher | LxStudio |
| Category | Productivity |
| Age rating | Everyone (E) — no adult content, no data collection beyond local processing |
| Primary language | English (United States) |
| Price tier | Free with optional one-time Pro upgrade ($19.99 one-time) via Paddle (out-of-band) |

## PWABuilder inputs

| Field | Value |
|---|---|
| App URL | https://lm203688.github.io/tiemind-lx/ |
| Web manifest URL | https://lm203688.github.io/tiemind-lx/manifest.webmanifest |
| Package name | com.lxstudio.tiemind |
| Publisher display name | LxStudio |
| Support URL | https://lm203688.github.io/tiemind-lx/ |

## Short description (35 chars, limit 100)

> Personal relationship follow-up CRM

## Long description

Track the people you follow up with, keep each relationship at cold / warm / hot, and let your own AI key draft a follow-up email in your tone. Import contacts from CSV or add them by hand. Nothing leaves your device except the AI request you send with your own key.

**Everything is stored on your device.** No servers, no accounts, no telemetry. AI features use your own key (Google Gemini); requests go directly from your app to that provider — we are not in the middle.

**Free** — no account, no sign-up:
- up to 10 contacts per month
- up to 10 AI email drafts per month

**Pro (one-time, via Paddle)**: Everything in Free, no monthly limits ($19.99 once).

**FAQ**

- **Does it connect to my email or inbox?** No. v1 never asks for an email OAuth or inbox access. You add contacts by hand or from a CSV, and your own key drafts follow-up text you copy into your own mail app.
- **Is it an enterprise sales CRM?** No. TieMind is a personal relationship follow-up tool: contact temperature, notes and due-to-touch list. It is not a pipeline, quotas or team sales workflow.
- **Where is my data stored?** On your device in IndexedDB. Nothing is uploaded to us; the AI reads only the contact you choose, directly from your browser to your provider.
- **What does Pro cost?** $19.99 one-time, no subscription.

## Keywords (8)

crm, relationship, follow up, contact, outreach, email draft, local, privacy

## Screenshots (1920×1080, English captions — CAPTURE ON A REAL DEVICE BEFORE SUBMITTING)

| File | Caption |
|---|---|
| `screenshots/01-shot1.png` | Contact temperature: keep each person at cold / warm / hot and see who is due for a touch |
| `screenshots/02-shot2.png` | BYOK follow-up email drafts: your own key writes a draft in your voice from the contact notes |
| `screenshots/03-shot3.png` | CSV import and manual entry; local notes and last-touch history per contact |
| `screenshots/04-shot4.png` | Local due list: contacts you have not touched in a while float up |
| `screenshots/05-shot5.png` | Export your contacts as CSV |

## Icons

- 44×44 (store), 50×50, 120×120, 192×192, 512×512 (repo `icons/`, all generated at assembly).
- Design: product icon glyph, no text.

## Legal / privacy URLs (live)

- Privacy policy: https://lm203688.github.io/tiemind-lx/pages/privacy.html
- Terms of service: https://lm203688.github.io/tiemind-lx/pages/terms.html
- Refund policy: https://lm203688.github.io/tiemind-lx/pages/refund.html

## Release notes

v1.0.0 initial release.

## Open item — out-of-band Paddle (O3)

The Pro upgrade is purchased through **Paddle** (out-of-band checkout), not Microsoft IAP. This path is validated live on PicPress Pro and TextLoom (both MSIX + out-of-band Paddle). If certification flags in-app payments, submit the free-tier store build and keep the PWA (with Paddle Pro) as the full version.
