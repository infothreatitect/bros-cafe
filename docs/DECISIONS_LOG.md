# Decisions Log

## Confirmed setup decisions

- Neon PostgreSQL is the only connected cloud service for now. Use its free plan while building.
- Firebase runs only in the local Emulator Suite until a later connection phase.
- Use Firebase Auth and Cloud Functions from the start of application development so the authentication and backend do not need to be rewritten later. The Functions emulator will be added in Phase 1 when function code exists.
- Connect Razorpay in a later phase.
- Use React, TypeScript, and Tailwind CSS for the frontend.
- Use standard PostgreSQL features only so the database provider can be changed after go-live.
- Run the Firebase CLI through `npx firebase-tools` on this machine because the global command is not on PATH.
