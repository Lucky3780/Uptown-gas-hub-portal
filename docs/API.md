# API overview

All API routes are mounted under `/api`. The OpenAPI contract in `lib/api-spec/openapi.yaml` is the source of truth. After editing it, regenerate the React Query hooks and Zod request/response validators:

```sh
pnpm run --filter @workspace/api-spec codegen
```

## Access and roles

- Public: health check, CSRF token, register, sign in, password-reset request, and reset.
- Signed-in affiliate: own dashboard, refill history, commission ledger, leaderboard, payout history and requests, notification history.
- Approved affiliate: refill and payout requests are enabled only after administrator approval.
- Administrator: affiliate review, refill capture/review, tier configuration, payout review, notification queue, settings, and CSV report.
- Write operations require the authenticated session and CSRF token.

## Main route groups

| Route | Purpose |
| --- | --- |
| `/api/auth/*` | CSRF token, current user, registration, login/logout, and password reset |
| `/api/dashboard` | Role-specific dashboard summary and balances |
| `/api/sales` | Affiliate refill history; administrators can capture and review refills |
| `/api/commissions` | Affiliate commission ledger |
| `/api/leaderboard` | Weekly, monthly, or all-time partner rankings |
| `/api/payouts` | Affiliate payout history and requests |
| `/api/notifications` | Earning, sale, and payout notification history with linked-phone delivery status |
| `/api/admin/affiliates` | List and review affiliate applications |
| `/api/admin/sales` | List refills for administrator review |
| `/api/admin/tiers` | Configure commission tiers |
| `/api/admin/payouts` | Review, approve, reject, and record completed manual payouts |
| `/api/admin/notifications` | Review WhatsApp delivery status; retry automatic sends or open manual links |
| `/api/admin/settings` | Minimum payout, referral URL, and notification settings |
| `/api/admin/reports.csv` | Download approved refill and commission report |

## Manual payout lifecycle

Affiliate requests reserve the available commission entries. An administrator approves or rejects the request. After making the transfer outside the portal, the administrator marks the approved request paid and enters the M-Pesa transaction reference. Rejected requests release reserved commissions. The API does not initiate payment transfers.

## WhatsApp notification lifecycle

Notifications are queued when an affiliate is approved, a refill sale is credited, the partner tier changes, a payout is requested, or a payout is marked paid. The recipient is the phone number linked to the partner account at registration. When Meta Cloud API credentials are configured and the provider is set to `meta_cloud`, the API sends the message immediately after the triggering database transaction commits and records `sent` or `failed` with the attempt count. Otherwise the notification stays queued with a `wa.me` link for manual follow-up.

For the complete request/response schemas, see `lib/api-spec/openapi.yaml`.
