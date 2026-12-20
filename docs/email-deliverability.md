# WorkSet transactional email authentication (Issue #148)

Reviewed December 20, 2026. Documentation only; do not change Auth settings, secrets, production data, deletion gates, or application behavior in this task.

## Existing configuration

Previously established sender: WorkSet <workset@aalbertsberg.us>; DNS managed through Squarespace. Resend domain verification was reported successful on November 28, 2026. Supabase Auth custom SMTP was configured with smtp.resend.com, port 465 (TLS), username resend, and a server-side Resend sending API key. Password reset delivery was previously reported successful. Current SMTP settings are dashboard-only; reconfirm the non-secret fields without rotating/re-entering the key.

Production project lplybuzlgowxeszkvtqe (WorkoutBoard) is active. Signup, password reset and guest email change use Supabase Auth in src/App.jsx and src/GuestEmailBanner.jsx. The deployed workset-invite-email function is active and uses the separate Resend API path with RESEND_API_KEY, WORKSET_EMAIL_FROM and WORKSET_APP_URL. See docs/web-inbox-messaging.md. Do not expose credentials, OTPs, confirmation URLs or full message bodies in issues or logs.

## Squarespace DNS records

Owner-provided PowerShell DNS results, December 20, 2026, confirm the following existing records resolve (TTL 14400 on domain-owned records):

| Host | Type | Observed value |
| --- | --- | --- |
| @ | TXT | `v=spf1 include:mailgun.org ~all` |
| resend._domainkey | TXT | RSA DKIM public key present (compare complete key in Resend) |
| send | CNAME | `send.forge.rmta.net` |
| rsend | CNAME | `rsend.forge.rmta.net` |
| send.forge.rmta.net | TXT | `v=spf1 include:_spf.forge.rmta.net ~all` |
| _dmarc | TXT | `v=DMARC1; p=quarantine` with existing aggregate-report destination (omitted for privacy) |

No DNS change recommended based on these results. Preserve the existing quarantine policy, reporting destination and Mailgun SPF record. Resend's return-path SPF resolves through its CNAME; do not add a second SPF record, replace the root SPF, or add TXT/MX alongside an existing CNAME. Preserve unrelated DNS and inbound MX records. Compare these answers to the Resend domain dashboard before declaring provider verification complete. The published DKIM key and SPF records do not by themselves establish authentication of a delivered email. Verify alignment from recipient headers. Review aggregate reports before any separate decision to strengthen enforcement. 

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

Repeat using 8.8.8.8 if resolvers disagree; compare CNAME targets and DKIM TXT to the Resend dashboard. Verify domain status and sending enabled in Resend. A root TXT SPF query may show a different provider or none; the actual envelope sender and DKIM signature determine alignment. Check actual message headers rather than assuming SPF on the root is required for WorkSet. The provider dashboard and recipient authentication results are useful for diagnosing deliverability, beyond the presence of records.

## Transactional delivery verification (reference for future troubleshooting)

1. Confirm production Authentication > Emails > SMTP Settings: custom SMTP enabled; sender WorkSet / workset@aalbertsberg.us; host smtp.resend.com, port 465, username resend. Do not display or reset password.
2. In Resend domain settings verify sending and disable open/click tracking for Auth mail if not already off (separate owner-approved configuration action). Tracking can rewrite single-use verification links. Do not change Auth redirect allowlists during DNS verification.
3. Owner tests one new disposable account verification, password reset for an owned test account, and email upgrade of a disposable guest with a saved test workout. Verify delivery and links, same guest Auth UUID/workout retention, and successful login. Use controlled Gmail and Outlook/Hotmail mailboxes if available, not real users. No tests or account creation performed by this documentation change.
4. In Resend email details verify Delivered (not just Accepted/Sent) and inspect Deliverability Insights. In the recipient's original message headers confirm SPF=pass, DKIM=pass, DMARC=pass, visible From workset@aalbertsberg.us; DKIM d=aalbertsberg.us or aligned domain and/or SPF envelope domain aligned. Record inbox/junk placement separately; authentication does not guarantee inbox delivery. Redact recipients, verification URLs, tokens and other private message data.
5. Check delivery/bounce/complaint diagnostics if a message still goes to spam; do not repeatedly resend or change secrets. A separate invitation test can verify the Resend API path with an opted-in test recipient.

## Closeout — December 20, 2026

Accepted by the project owner: DNS presence and return-path SPF resolution confirmed from PowerShell output; Resend domain status Verified / Forge Ready; previous successful account verification and password reset tests accepted, together with the previously accepted guest email upgrade. Owner explicitly waived repeat header screenshots and manual testing for this item. Individual message SPF/DKIM/DMARC authentication results and inbox placement were not independently rechecked during this closeout; DNS configuration and provider readiness are verified, not a guarantee of inbox delivery. No DNS, SMTP, secret or production data modifications; account deletion, admin deletion and automatic guest cleanup remain disabled. Documentation only, no application deployment required. Issue #148 email deliverability setup accepted as complete.

References:
- https://supabase.com/docs/guides/auth/auth-smtp
- https://resend.com/docs/dashboard/domains/introduction
- https://resend.com/changelog/custom-return-path
- https://resend.com/blog/dmarc-policy-modes
- https://resend.com/guides/email/deliverability/why-emails-go-to-spam
- https://support.squarespace.com/hc/en-us/articles/31120985010957-Add-DNS-records-for-email
