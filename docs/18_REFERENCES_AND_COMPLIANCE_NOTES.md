# 18 — References and Compliance Notes

**Reviewed:** 27 October 2026. This is a software planning reference list, not legal or tax advice. Re-check official material at implementation and launch because rules and provider APIs change.

## India consumer pricing and restaurant charges

1. Government of India Press Information Bureau, Ministry of Consumer Affairs, “CCPA issues advisory to prevent unfair trade practices relating to levy of LPG Charges and similar charges in hotels and restaurants,” 25 March 2026: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2245074&lang=1&reg=3
   - The advisory says menu prices should be final except applicable taxes and prohibits default/automatic LPG/fuel-related charges. It does not conclusively answer every legal question about demand-based price changes; obtain specific review of this product's presentation and operation.
2. Government of India PIB, “DPDP Rules, 2025 Notified,” 17 November 2025: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190655&lang=2&reg=48
   - Notes the Digital Personal Data Protection Act, 2023 and DPDP Rules, 2025. Commencement is phased; verify the provisions effective on the actual launch date.
3. GST Council, “GST on Hotel & Restaurant Services” reference material: https://gstcouncil.gov.in/sites/default/files/2024-04/restaurantservices_vns-i.pdf
   - Background on restaurant services including cafés and takeaway. It is not a substitute for checking current notifications and the individual café's applicable classification/rate/ITC treatment with a CA.
4. CCPA service-charge guidance and updates should be checked through the official Department of Consumer Affairs/CCPA site before launch: https://doca.gov.in/ccpa/guidelins.php

## Payment integration security

5. Razorpay Trust Portal security checklist: https://security.razorpay.com/security/checklist/
   - Useful example of provider security expectations: keep API secrets out of version control/client builds, validate signatures and use backend/trusted amounts. The selected provider's current official docs take precedence; Razorpay is not selected by this specification.
6. Razorpay webhook documentation source (reference for duplicate event IDs and out-of-order delivery): https://github.com/razorpay/razorpay.github.io or https://github.com/razorpay/markdown-docs
   - Confirm current URL and behavior in the chosen provider's official API docs during integration. Implement event deduplication and state-machine-safe processing irrespective of provider.

## Implementation guidance

- Use the selected framework/database/payment provider's official documentation at the implementation date.
- Run security, accessibility, dependency and recovery checks before launch.
- Get the café accountant to approve tax configuration, invoice details and offline receipt numbering.
- Get qualified Indian legal/privacy review for customer-facing price messaging, customer-data collection, privacy notice/consent and applicable consumer-protection obligations.
