import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import pg from 'pg';

const app = express();
const PORT = Number(process.env.PORT || 3001);
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const ADMIN_TELEGRAM_ID = process.env.ADMIN_TELEGRAM_ID || '';
const DATABASE_URL = process.env.DATABASE_URL || '';
const pool = DATABASE_URL
  ? new pg.Pool({
      connectionString: DATABASE_URL,
      ssl: { rejectUnauthorized: false }
    })
  : null;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.json({limit:'1mb'}));

function validateTelegramInitData(initData, botToken) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  const authDate = Number(params.get('auth_date'));
  if (!hash || !Number.isFinite(authDate)) return null;
  const now = Math.floor(Date.now()/1000);
  if (authDate > now + 60 || now - authDate > 86400) return null;
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([a],[b]) => a.localeCompare(b))
    .map(([key,value]) => `${key}=${value}`).join('\n');
  const secretKey = crypto.createHmac('sha256','WebAppData').update(botToken).digest();
  const calculatedHash = crypto.createHmac('sha256',secretKey).update(dataCheckString).digest('hex');
  const a = Buffer.from(calculatedHash,'hex'), b = Buffer.from(hash,'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a,b)) return null;
  let user;
  try { user = JSON.parse(params.get('user') || 'null'); } catch { return null; }
  if (!user?.id) return null;
  return {id:user.id,first_name:user.first_name || '',username:user.username || null,auth_date:authDate};
}
async function startTelegramPolling() {
  if (!BOT_TOKEN) return;

  let offset = 0;
  const api = (method) =>
    `https://api.telegram.org/bot${BOT_TOKEN}/${method}`;

  while (true) {
    try {
      const response = await fetch(
        api(`getUpdates?timeout=25&offset=${offset}`)
      );
      const data = await response.json();

      if (!data.ok) throw new Error(data.description);

      for (const update of data.result || []) {
        offset = update.update_id + 1;

        const message = update.message;
        if (!message?.text) continue;

        const command = message.text.split(' ')[0].split('@')[0];
        if (command !== '/start') continue;

        await fetch(api('sendMessage'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            chat_id: message.chat.id,
            text:
              '💌 Привет, бусь!\n\n' +
              'Я сделал для нас маленький мир, полный сюрпризов, заданий и подарков.\n' +
              'Выполняй задания, собирай монетки и обменивай их на маленькие радости.\n\n' +
              'Я тебя очень люблю, родная! ❤️',
            reply_markup: {
              inline_keyboard: [[
                {
                  text: '💗 Открыть Amoria',
                  web_app: {
                    url: 'https://my-miniapp-479m.onrender.com'
                  }
                }
              ]]
            }
          })
        });
      }
    } catch (error) {
      console.error('Telegram polling error:', error.message);
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
}
app.get('/api/health',(_req,res)=>res.json({ok:true,telegramConfigured:Boolean(BOT_TOKEN)}));
app.post('/api/auth/telegram',(req,res)=>{
  const user=validateTelegramInitData(req.body?.initData,BOT_TOKEN);
  if(!user) return res.status(401).json({ok:false,error:'Invalid or expired Telegram initData'});
  return res.json({ok:true,user});
});
function requireTelegram(req, res, next) {
  const initData = req.get('x-telegram-init-data') || '';
  const user = validateTelegramInitData(initData, BOT_TOKEN);

  if (!user) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }

  req.telegramUser = user;
  next();
}
function requireAdmin(req, res, next) {
  if (
    !ADMIN_TELEGRAM_ID ||
    String(req.telegramUser.id) !== ADMIN_TELEGRAM_ID
  ) {
    return res.status(403).json({ ok: false, error: 'Forbidden' });
  }

  next();
}

app.get('/api/admin/check', requireTelegram, requireAdmin, (req, res) => {
  res.json({ ok: true, isAdmin: true });
});

app.get('/api/state', requireTelegram, async (req, res) => {
  if (!pool) {
    return res.status(503).json({ ok: false, error: 'Database unavailable' });
  }

  try {
    const result = await pool.query(
      'SELECT state FROM user_app_state WHERE telegram_user_id = $1',
      [String(req.telegramUser.id)]
    );

    res.json({ ok: true, state: result.rows[0]?.state ?? null });
  } catch (error) {
    console.error('Load state error:', error);
    res.status(500).json({ ok: false, error: 'Could not load state' });
  }
});

app.put('/api/state', requireTelegram, async (req, res) => {
  if (!pool) {
    return res.status(503).json({ ok: false, error: 'Database unavailable' });
  }

  const state = req.body?.state;

  if (
    !state ||
    !Number.isFinite(state.balance) ||
    state.balance < 0 ||
    !Array.isArray(state.tasks) ||
    !Array.isArray(state.requests)
  ) {
    return res.status(400).json({ ok: false, error: 'Invalid state' });
  }

  try {
    await pool.query(
      `INSERT INTO user_app_state (telegram_user_id, state)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (telegram_user_id)
       DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
      [
        String(req.telegramUser.id),
        JSON.stringify({
          balance: state.balance,
          tasks: state.tasks,
          requests: state.requests
        })
      ]
    );

    res.json({ ok: true, saved: true });
  } catch (error) {
    console.error('Save state error:', error);
    res.status(500).json({ ok: false, error: 'Could not save state' });
  }
});
if(process.env.NODE_ENV==='production'){
  const dist=path.resolve(__dirname,'../dist');
  app.use(express.static(dist));
  app.get(/.*/,(_req,res)=>res.sendFile(path.join(dist,'index.html')));
}
async function start() {
  if (pool) {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_app_state (
        telegram_user_id TEXT PRIMARY KEY,
        state JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    console.log('Amoria database connected');
  }

app.listen(PORT, () => {
  console.log(`Amoria server listening on :${PORT}`);
  startTelegramPolling();
});
}

start().catch(error => {
  console.error('Startup error:', error);
  process.exit(1);
});
