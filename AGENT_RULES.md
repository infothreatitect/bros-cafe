# Bro's Cafe — Rules for the coding agent

## Who you work with
The owner is a beginner. Explain things in simple language. Work on one task at a time.

## Always
- Read docs/README.md and the documents relevant to the current task before changing anything.
- Check what already exists before creating anything.
- Make small, controlled changes. Never rewrite working code without a clear reason.
- Never claim to have run, tested or deployed anything unless you actually did.
- After each task, report: what you did, files created/changed, how you verified it, errors, manual steps for the owner, and the recommended next step.
- Update PROJECT_STATUS.md after each task.

## Never
- Never hardcode or print passwords, API keys, connection strings or tokens. Use environment variables. Never commit .env files.
- Never trust prices, totals or payment status sent from the browser. The server decides.
- Never run destructive commands (delete data, drop tables, force-push, reset) without asking.
- Never enable paid services, create extra cloud projects or change billing without asking.
- Never add a dependency unless it is necessary; say why.

## Stack (approved)
- Frontend: React + TypeScript + Tailwind CSS.
- Backend: Firebase Cloud Functions (TypeScript) and Firebase Auth, developed locally on the Firebase Emulator Suite first. Cloud Firebase and Razorpay are connected in a later phase.
- Database: PostgreSQL on Neon. Use only standard PostgreSQL features so we can move provider later.
- Payments: Razorpay (later phase), verified on the server.
- Money is stored as whole paise (integers), never decimals.

## Git
Check status before work. Make logical commits with clear messages. Never commit secrets.

## Session start (do this every time)
- Print the current folder path. It should be /workspaces/bros-cafe (Codespaces) or the local bros-cafe folder. If it is neither, stop and tell me.
- Run git status and tell me the result before changing anything.
- Check which shell I am using (bash in Codespaces, PowerShell on Windows) and give me commands for that shell only.
- Run Firebase as: npx firebase-tools
- Never open, print or ask for the contents of .env or any connection string.
- When you ask me a question, I will answer only "Yes" or "No" unless you ask for a non-secret choice.
