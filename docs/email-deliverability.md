# WorkSet transactional email authentication (Issue #148)

Reviewed December 20, 2026. Documentation only; do not change Auth settings, secrets, production data, deletion gates, or application behavior in this task.

## Existing configuration

Previously established sender: WorkSet <workset@aalbertsberg.us>; DNS managed through Squarespace. Resend domain verification was reported successful on November 28, 2026. Supabase Auth custom SMTP was configured with smtp.resend.com, port 465 (TLS), username resend, and a server-side Resend sending API key. Password reset delivery was previously reported successful. Current SMTP settings are dashboard-only; reconfirm the non-secret fields without rotating/re-entering the key.

Production project lplybuzlgowxeszkvtqe (WorkoutBoard) is active. Signup, password reset and guest email change use Supabase Auth in src/App.jsx and src/GuestEmailBanner.jsx. The deployed workset-invite-email function is active and uses the separate Resend API path with RESEND_API_KEY, WORKSET_EMAIL_FROM and WORKSET_APP_URL. See docs/web-inbox-messaging.md. Do not expose credentials, OTPs, confirmation URLs or full message bodies in issues or logs.

## Squarespace DNS records

Open Resend Domains > aalbertsberg.us > DNS Records. Compare with Squarespace Domains > aalbertsberg.us > DNS > DNS Settings. Historical setup used these three verified records:

| Squarespace host | Type | Data |
| --- | --- | --- |
| resend._domainkey | TXT | Exact full DKIM public key from the existing Resend domain |
| send | CNAME | Exact existing send target from Resend |
| rsend | CNAME | Exact existing rsend target from Resend |
| _dmarc | TXT | v=DMARC1; p=none; adkim=r; aspf=r (only if no valid DMARC policy already exists) |

The current resolver was unavailable during this review; exact provider-generated targets and live DNS cannot be confirmed from repository contents. Never publish example/truncated values. Keep verified records if they still match. If Resend currently shows a different return-path record type, use the exact records it provides for this domain and resolve conflicts before making edits. A CNAME cannot coexist with TXT or MX at the same owner name. Do not add a second SPF record to the same owner or blindly change the root SPF record: other mail providers may rely on it, and Resend authenticates its return-path domain. Preserve all unrelated DNS and existing inbound MX records. Do not enable Resend receiving just for outbound mail.

Only one DMARC policy record is permitted at _dmarc. If an existing valid DMARC record is present, preserve it and review the existing policy/alignment instead of duplicating or weakening it. For a new record, p=none monitors without enforcement. Add rua=mailto:dmarc@aalbertsberg.us only after confirming that mailbox or reporting destination is operational and authorized. Review all legitimate domain senders and aggregate reports before separately authorizing quarantine/reject. Avoid altering a stronger existing policy. TTL: existing default or 3600 seconds.

## Read-only verification on Windows

```powershell
$domain = 'aalbertsberg.us'
Resolve-DnsName $domain -Type NS -Server 1.1.1.1 -DnsOnly
Resolve-DnsName $domain -Type TXT -Server 1.1.1.1 -DnsOnly
Resolve-DnsName "_dmarc.$domain" -Type TXT -Server 1.1.1.1 -DnsOnly
Resolve-DnsName "resend._domainkey.$domain" -Type TXT -Server 1.1.1.1 -DnsOnly
Resolve-DnsName "send.$domain" -Type CNAME -Server 1.1.1.1 -DnsOnly
Resolve-DnsName "rsend.$domain" -Type CNAME -Server 1.1.1.1 -DnsOnly
Resolve-DnsName "send.$domain" -Type TXT -Server 1.1.1.1 -DnsOnly
```

Repeat using 8.8.8.8 if resolvers disagree; compare CNAME targets and DKIM TXT to the Resend dashboard. Verify domain status and sending enabled in Resend. A root TXT SPF query may show a different provider or none; the actual envelope sender and DKIM signature determine alignment. Check actual message headers rather than assuming SPF on the root is required for WorkSet. The provider dashboard and recipient authentication results are acceptance criteria, not merely the presence of records.

## Transactional delivery acceptance (owner-run after DNS)

1. Confirm production Authentication > Emails > SMTP Settings: custom SMTP enabled; sender WorkSet / workset@aalbertsberg.us; host smtp.resend.com, port 465, username resend. Do not display or reset password.
2. In Resend domain settings verify sending and disable open/click tracking for Auth mail if not already off (separate owner-approved configuration action). Tracking can rewrite single-use verification links. Do not change Auth redirect allowlists during DNS verification.
3. Owner tests one new disposable account verification, password reset for an owned test account, and email upgrade of a disposable guest with a saved test workout. Verify delivery and links, same guest Auth UUID/workout retention, and successful login. Use controlled Gmail and Outlook/Hotmail mailboxes if available, not real users. No tests or account creation performed by this documentation change.
4. In Resend email details verify Delivered (not just Accepted/Sent) and inspect Deliverability Insights. In the recipient's original message headers confirm SPF=pass, DKIM=pass, DMARC=pass, visible From workset@aalbertsberg.us; DKIM d=aalbertsberg.us or aligned domain and/or SPF envelope domain aligned. Record inbox/junk placement separately; authentication does not guarantee inbox delivery. Redact recipients, verification URLs, tokens and other private message data.
5. Check delivery/bounce/complaint diagnostics if a message still goes to spam; do not repeatedly resend or change secrets. A separate invitation test can verify the Resend API path with an opted-in test recipient.

Status: DNS records not changed or live-verified in this task. No secrets or production data modified; no deployment required for docs. Close the DNS item only after owner-provided DNS verification and actual message authentication results.

References:
- https://supabase.com/docs/guides/auth/auth-smtp
- https://resend.com/docs/dashboard/domains/introduction
- https://resend.com/changelog/custom-return-path
- https://resend.com/blog/dmarc-policy-modes
- https://resend.com/guides/email/deliverability/why-emails-go-to-spam
- https://support.squarespace.com/hc/en-us/articles/31120985010957-Add-DNS-records-for-email
