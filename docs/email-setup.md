# Email setup (Resend + own domain)

Tashbek sends two kinds of email:

- **App email** (welcome, weekly digest, urgent match, company match, deadline reminders) through Resend's API in `src/lib/email/send.ts`. Without `RESEND_API_KEY` and `EMAIL_FROM` every email is logged in `email_log` as `skipped`.
- **Auth email** (confirm sign-up, sign-in link, reset password, change email) sent by Supabase Auth. Its built-in sender is for testing only and allows a handful of emails per hour, so it must point at Resend's SMTP.

Both use the same Resend account and the same verified domain. Below, `tashbek.co` stands for whichever domain is bought.

## 1. Domain

1. Buy the domain on Vercel (team `tashbek`) so its DNS is managed there.
2. Vercel → project `tashbek` → Domains: add `tashbek.co` and `www.tashbek.co` (redirect `www` to the apex).
3. Vercel env `NEXT_PUBLIC_SITE_URL` (Production) = `https://tashbek.co`, then redeploy.
4. Supabase SQL editor:
   ```sql
   update private.app_settings set value = 'https://tashbek.co' where key = 'site_url';
   ```

## 2. Resend

1. Create a Resend account (free plan: 3,000 emails a month, at most 100 a day, counting auth email).
2. Domains → Add domain → `tashbek.co`, region **Ireland (eu-west-1)**, next to the Supabase project.
3. Add the DNS records Resend shows in Vercel → Domains → `tashbek.co` → DNS records. They are usually:
   - `MX send` → `feedback-smtp.eu-west-1.amazonses.com`, priority 10
   - `TXT send` → `v=spf1 include:amazonses.com ~all`
   - `TXT resend._domainkey` → the DKIM key Resend shows
   - `TXT _dmarc` → `v=DMARC1; p=none;` (recommended; tighten later)
   Copy the values from Resend itself, not from this list. Then press Verify in Resend.
4. API Keys → create a key with **Sending access** for `tashbek.co` only.
5. Vercel env (Production and Preview):
   - `RESEND_API_KEY` = the key, as a **Sensitive** variable
   - `EMAIL_FROM` = `Tashbek <hello@tashbek.co>`
6. Optional, for bounce and complaint tracking on the admin page: Resend → Webhooks → add
   `https://tashbek.co/api/email/webhook` for `email.delivered`, `email.bounced`, `email.complained`, `email.opened`,
   and put its signing secret in Vercel env `RESEND_WEBHOOK_SECRET`.
7. Redeploy production so the new variables load.

## 3. Supabase Auth

1. Authentication → URL Configuration
   - Site URL: `https://tashbek.co`
   - Redirect URLs: `https://tashbek.co/auth/callback`, `https://tashbek.co/auth/confirm`
     (keep the `tashbek.vercel.app` ones until the old address is retired)
2. Authentication → Emails → SMTP Settings → enable custom SMTP:
   - Sender email `no-reply@tashbek.co`, sender name `Tashbek | تشبيك`
   - Host `smtp.resend.com`, port `465`, username `resend`, password = the Resend API key
3. Authentication → Emails → Templates: paste the files in `supabase/templates/` (each switches between Arabic and English on the `locale` saved at sign-up, Arabic by default):

   | Template | File | Subject |
   |---|---|---|
   | Confirm sign up | `confirm-signup.html` | `أكّد بريدك على تشبيك · Confirm your Tashbek email` |
   | Magic link | `magic-link.html` | `رابط الدخول إلى تشبيك · Your Tashbek sign-in link` |
   | Reset password | `reset-password.html` | `إعادة تعيين كلمة المرور · Reset your Tashbek password` |
   | Change email address | `change-email.html` | `أكّد بريدك الجديد · Confirm your new email` |

   Sign-up, reset and change-email links use `/auth/confirm?token_hash=…`, which works even when the link is opened in another browser or the mail app. The sign-in link keeps `{{ .ConfirmationURL }}` so the page the person was heading to is kept.
4. Authentication → Rate Limits: with custom SMTP the email limit starts at 30 per hour; raise it if sign-ups need more (Resend's free plan caps the day at 100).

## 4. Check

1. Sign up with a fresh address: the confirmation arrives from `no-reply@tashbek.co` in Arabic, and the link lands on onboarding.
2. Finish onboarding: the welcome email arrives from `hello@tashbek.co`, and `email_log` shows `sent` with a `provider_id`.
3. Use "Forgot password": the link opens the reset page.
4. In Gmail, "Show original" shows SPF, DKIM and DMARC as PASS.

## When to upgrade

Resend's free plan stops at 100 emails a day. The Sunday digest goes to every founder with matches at once, so move to Resend Pro ($20 a month, 50,000 emails, no daily cap) before about 80 active founders.
