# App Store Connect compliance checklist — WorkSet

Reviewed Apple documentation December 17, 2026. Candidate responses, not submitted declarations. Match exact signed app, backend and territories.

## Age rating and app compliance

| Questionnaire item | Candidate assessment / verification |
| --- | --- |
| User-generated content | Present: workout feed, names, posts and messages. |
| Messaging and chat | Present: direct and group messaging. |
| Social media | Present: community feed. Do not claim under-13 gating without implemented and verified age controls. |
| Shared location | Audit Together/live, route sharing and notification payloads before selecting. Private GPS recording alone does not establish sharing. |
| Dating and relationships | Not a feature in reviewed fitness scope; confirm no such feature ships. |
| Unrestricted web access | No general browser intended; verify actual external links and embedded web views. |
| Ads, gambling and purchases | None identified in current scope; verify final app. |
| Wellness/medical information | Fitness/nutrition tracking; answer actual frequency and nature of health information honestly. |
| Parental controls / age assurance | Do not claim unless implemented. |
| Content frequency | Assess actual app content and social capabilities; Apple calculates age rating. Do not promise a specific rating. |
| Regulated medical device | Ordinary fitness/wellness positioning; owner must confirm device-status declaration and no regulated claims for applicable territories. |

Apple requires social capability declarations for submissions since September 2026. Shared Location and Dating and Relationships questions are now in the questionnaire, with January 12, 2027 deadline for all apps. Review current form. Health & Fitness category requires applicable medical-device declaration in App Compliance for US, UK and EU/EEA availability. References:
- https://developer.apple.com/news/?id=k1mtkt1k
- https://developer.apple.com/news/?id=yxkh08us
- https://developer.apple.com/help/app-store-connect/release-notes/
- https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/
- https://developer.apple.com/help/app-store-connect/reference/app-information/app-and-compliance-information

## Other submission fields

- Encryption: inspect exact archive and dependencies, including encrypted account export and network transport. Do not assume HTTPS-only or declare exempt solely based on TLS; verify export classification and any France-specific documentation. Retain current territory exclusions pending review. https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance
- Territories: owner approves countries and any country-specific requirements; EU trader status and contact information are owner declarations, not inferred. Confirm applicable regulatory documentation before enabling additional territories.
- Accessibility Nutrition Labels: declare only supported features actually tested under Apple's criteria. No blanket accessibility claims. https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels
- Privacy: use app-store-privacy-disclosures.md; confirm provider practices and exact signed archive. Confirm public policy and support URLs.
- UGC: verify filtering, reporting, blocking, timely operator response and support contact. See community-moderation-runbook.md. Final integrated erasure/cleanup outstanding.
- SDK: current minimum Xcode 26 / iOS 26 SDK (April 28, 2026); Apple announced iOS 27 SDK minimum starting April 2027. Deployment target iOS 13+ required since September 9, 2026. Verify latest applicable requirement at upload, not just simulator success. https://developer.apple.com/support/upcoming-requirements/ and https://developer.apple.com/app-store/submitting/
- Owner approves review contact, rights holder, pricing, territories, agreements and release method. Keep manual release until approval. No submission or external release from this checklist.
