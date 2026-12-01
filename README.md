# Amoria — Telegram Mini App starter

## Included
- Soft Luxury React interface and demo flows.
- Telegram Web App SDK initialization (`ready`, `expand`) and first-name greeting.
- Express endpoint validating Telegram `initData` server-side using the bot token and HMAC.
- Vite proxy for `/api` during local development.

## Create the bot
1. Open Telegram and message **@BotFather**.
2. Send `/newbot`, choose a name and username.
3. Copy the bot token.
4. Copy `.env.example` to `.env` and put the token in `BOT_TOKEN`. Never put it in frontend code or commit `.env`.

## Run locally
Requires Node.js 20+.
```bash
npm install
cp .env.example .env
# add your real BotFather token to .env
npm run dev
```
Vite serves the frontend (usually `http://localhost:5173`); Express listens on port `3001`.
Telegram Mini Apps need an HTTPS URL when launched by Telegram, so deploy before testing inside Telegram.

## Attach the Mini App to your bot
After deploying to HTTPS:
1. In BotFather use `/mybots` → select bot → **Bot Settings** → **Menu Button**.
2. Set the Mini App URL to your HTTPS deployment URL.
3. Optionally configure a Main Mini App.
4. Open your bot and launch it from its menu button.

## Security / current limits
- The bot token stays only on the server in `.env`.
- The frontend sends `Telegram.WebApp.initData` to `/api/auth/telegram`.
- The server verifies HMAC and rejects payloads older than 24 hours. `initDataUnsafe` is used only for display, never trusted for authentication.
- This starter verifies identity but does not yet create persistent sessions, store balances, or authorize admin actions.
- Coin changes and money rewards must be processed server-side. Money redemption remains a manual admin-approved request.

## Next milestone
Add persistent users, invite/pair codes, admin/player roles, tasks, photo storage, an immutable coin ledger, reward requests and Telegram Bot notifications. Enforce all balance changes in database transactions.
