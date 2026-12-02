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
const AMORIA_PASSWORD = process.env.AMORIA_PASSWORD || '';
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

const ACCESS_SESSION_SECONDS = 7 * 24 * 60 * 60;

function createAccessSignature(userId, expires) {
  return crypto
    .createHmac('sha256', BOT_TOKEN)
    .update(`amoria:${userId}:${expires}`)
    .digest('hex');
}

function hasValidAccessSession(req, user) {
  const cookies = req.headers.cookie || '';
  const match = cookies.match(/(?:^|;\s*)amoria_access=([^;]+)/);
  if (!match) return false;

  const parts = match[1].split('.');
  if (parts.length !== 3) return false;

  const [userId, expiresText, signature] = parts;
  const expires = Number(expiresText);

  if (userId !== String(user.id) || !Number.isInteger(expires)) return false;
  if (expires <= Math.floor(Date.now() / 1000)) return false;

  const expected = createAccessSignature(userId, expires);
  const a = Buffer.from(signature, 'hex');
  const b = Buffer.from(expected, 'hex');

  return a.length === b.length && crypto.timingSafeEqual(a, b);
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

app.post('/api/access/unlock', (req, res) => {
  const user = validateTelegramInitData(req.body?.initData, BOT_TOKEN);

  if (!user) {
    return res.status(401).json({ok:false,error:'Открой Amoria через Telegram'});
  }

  if (!AMORIA_PASSWORD) {
    return res.status(503).json({ok:false,error:'Пароль не настроен на сервере'});
  }

  const submitted = Buffer.from(String(req.body?.password || ''), 'utf8');
  const expected = Buffer.from(AMORIA_PASSWORD, 'utf8');

  if (
    submitted.length !== expected.length ||
    !crypto.timingSafeEqual(submitted, expected)
  ) {
    return res.status(401).json({ok:false,error:'Неверный пароль'});
  }

  const expires = Math.floor(Date.now() / 1000) + ACCESS_SESSION_SECONDS;
  const userId = String(user.id);
  const signature = createAccessSignature(userId, expires);

  res.setHeader(
    'Set-Cookie',
    `amoria_access=${userId}.${expires}.${signature}; Max-Age=${ACCESS_SESSION_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Strict`
  );

  res.json({ok:true});
});
function requireTelegram(req, res, next) {
  const initData = req.get('x-telegram-init-data') || '';
  const user = validateTelegramInitData(initData, BOT_TOKEN);

  if (!user) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }

  if (!hasValidAccessSession(req, user)) {
    return res.status(403).json({
      ok: false,
      locked: true,
      error: 'Password required'
    });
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

const SHARED_ID = 'amoria_shared';

const DEFAULT_STATE = {
  balance: 0,
  tasks: [
    {id:1,title:'Приготовить любимый кофе',description:'Небольшой ритуал для хорошего утра',reward:100,tag:'Лёгкое',status:'new'},
    {id:2,title:'Отправить милое фото',description:'Поймать красивый момент сегодняшнего дня',reward:150,tag:'Нежность',status:'new'},
    {id:3,title:'Устроить совместную прогулку',description:'Хотя бы 20 минут только для нас',reward:200,tag:'Вместе',status:'new'},
    {id:4,title:'Написать, за что ты меня любишь',description:'Можно коротко. Главное — от сердца',reward:300,tag:'Особенное',status:'new'}
  ],
   requests: [],
  giftRequests: [],
  gifts: [
  {id:1,name:'Букет цветов',desc:'Цветы, которые выберешь ты',price:500,emoji:'💐',type:'Подарки'},
  {id:2,name:'Кофе и десерт',desc:'Твой любимый заказ',price:750,emoji:'☕',type:'Подарки'},
  {id:3,name:'Мягкая игрушка',desc:'Маленький уютный подарок',price:1000,emoji:'🧸',type:'Подарки'},
  {id:4,name:'Свидание-сюрприз',desc:'Вечер, который я организую',price:1500,emoji:'🥂',type:'Желания'},
  {id:5,name:'Перевод денег',desc:'Денежная награда — после подтверждения',price:3000,emoji:'♡',type:'Деньги'}
],
};

async function updateSharedState(change) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'SELECT state FROM user_app_state WHERE telegram_user_id = $1 FOR UPDATE',
      [SHARED_ID]
    );
    const current = result.rows[0]?.state ?? DEFAULT_STATE;
    const updated = await change(current);

    await client.query(
      `INSERT INTO user_app_state (telegram_user_id, state)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (telegram_user_id)
       DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
      [SHARED_ID, JSON.stringify(updated)]
    );
    await client.query('COMMIT');
    return updated;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

app.get('/api/admin/check', requireTelegram, requireAdmin, (req, res) => {
  res.json({ok:true,isAdmin:true});
});

app.get('/api/state', requireTelegram, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT state FROM user_app_state WHERE telegram_user_id = $1',
      [SHARED_ID]
    );
    res.json({ok:true,state:result.rows[0]?.state ?? DEFAULT_STATE});
  } catch (error) {
    res.status(500).json({ok:false,error:'Could not load state'});
  }
});

app.post('/api/tasks/:id/submit', requireTelegram, async (req, res) => {
  try {
    const state = await updateSharedState(current => {
      const task = current.tasks.find(t => t.id === Number(req.params.id));
      if (!task || task.status !== 'new') {
        const error = new Error('Задание уже отправлено или не найдено');
        error.status = 400;
        throw error;
      }
      task.status = 'pending';
      return current;
    });
    res.json({ok:true,state});
  } catch (error) {
    res.status(error.status || 500).json({ok:false,error:error.message});
  }
});



app.post('/api/gifts/claim', requireTelegram, async (req, res) => {
  try {
    const state = await updateSharedState(current => {
      current.gifts ||= [];

      const gift = current.gifts.find(
        g => g.id === Number(req.body?.giftId)
      );

      if (!gift) {
        const error = new Error('Подарок не найден');
        error.status = 404;
        throw error;
      }

      if (current.balance < gift.price) {
        const error = new Error('Пока не хватает монет');
        error.status = 400;
        throw error;
      }

      current.giftRequests ||= [];

      const id = Math.max(
        0,
        ...current.giftRequests.map(r => Number(r.id) || 0)
      ) + 1;

      current.balance -= gift.price;

      current.giftRequests.push({
        id,
        giftId: gift.id,
        name: gift.name,
        price: gift.price,
        status: 'pending',
        createdAt: new Date().toISOString(),
        userName: req.telegramUser.first_name
      });

      return current;
    });

    res.json({ok:true,state});
  } catch (error) {
    res.status(error.status || 500).json({
      ok:false,
      error:error.message || 'Не удалось оформить заявку'
    });
  }
});app.post('/api/admin/gifts/:id/complete', requireTelegram, requireAdmin, async (req, res) => {
  try {
    const state = await updateSharedState(current => {
      current.giftRequests ||= [];

      const gift = current.giftRequests.find(
        g => g.id === Number(req.params.id)
      );

      if (!gift) {
        const error = new Error('Заявка не найдена');
        error.status = 404;
        throw error;
      }

      gift.status = 'done';
      gift.completedAt = new Date().toISOString();

      return current;
    });

    res.json({ok:true,state});
  } catch (error) {
    res.status(error.status || 500).json({
      ok:false,
      error:error.message || 'Не удалось обновить заявку'
    });
  }
});
app.post('/api/admin/gifts', requireTelegram, requireAdmin, async (req, res) => {
  const {name, desc, price, emoji, type} = req.body || {};

  if (
    typeof name !== 'string' || !name.trim() ||
    typeof desc !== 'string' ||
    !Number.isInteger(price) || price < 1 || price > 1000000 ||
    typeof emoji !== 'string' ||
    !['Подарки', 'Желания', 'Деньги'].includes(type)
  ) {
    return res.status(400).json({ok:false,error:'Проверь поля подарка'});
  }

  try {
    const state = await updateSharedState(current => {
      current.gifts ||= [];

      const id = Math.max(0, ...current.gifts.map(g => Number(g.id) || 0)) + 1;

      current.gifts.push({
        id,
        name: name.trim(),
        desc: desc.trim(),
        price,
        emoji: emoji.trim() || '♡',
        type
      });

      return current;
    });

    res.json({ok:true,state});
  } catch (error) {
    res.status(500).json({ok:false,error:'Не удалось добавить подарок'});
  }
});


app.post('/api/admin/gifts/:id/delete', requireTelegram, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ok:false,error:'Некорректный ID подарка'});
  }

  try {
    const state = await updateSharedState(current => {
      current.gifts ||= [];
      const exists = current.gifts.some(g => Number(g.id) === id);

      if (!exists) {
        throw new Error('Подарок не найден');
      }

      current.gifts = current.gifts.filter(g => Number(g.id) !== id);
      return current;
    });

    res.json({ok:true,state});
  } catch (error) {
    res.status(500).json({ok:false,error:'Не удалось удалить подарок'});
  }
});

app.get('/api/admin/state', requireTelegram, requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT state FROM user_app_state WHERE telegram_user_id = $1',
      [SHARED_ID]
    );
    res.json({ok:true,state:result.rows[0]?.state ?? DEFAULT_STATE});
  } catch (error) {
    res.status(500).json({ok:false,error:'Could not load admin state'});
  }
});

app.post('/api/admin/tasks', requireTelegram, requireAdmin, async (req, res) => {
  const {title,description,reward,tag} = req.body || {};
  if (
    typeof title !== 'string' || !title.trim() ||
    typeof description !== 'string' ||
    !Number.isInteger(reward) || reward < 1 || reward > 100000 ||
    typeof tag !== 'string' || !tag.trim()
  ) {
    return res.status(400).json({ok:false,error:'Проверь поля задания'});
  }

  try {
    const state = await updateSharedState(current => {
      const id = Math.max(0,...current.tasks.map(t => Number(t.id) || 0)) + 1;
      current.tasks.push({id,title:title.trim(),description:description.trim(),reward,tag:tag.trim(),status:'new'});
      return current;
    });
    res.json({ok:true,state});
  } catch (error) {
    res.status(500).json({ok:false,error:'Could not add task'});
  }
});

app.post('/api/admin/tasks/:id/approve', requireTelegram, requireAdmin, async (req, res) => {
  try {
    const state = await updateSharedState(current => {
      const task = current.tasks.find(t => t.id === Number(req.params.id));
      if (!task || task.status !== 'pending') {
        const error = new Error('Задание не ожидает проверки');
        error.status = 400;
        throw error;
      }
      task.status = 'done';
      current.balance += task.reward;
      return current;
    });
    res.json({ok:true,state});
  } catch (error) {
    res.status(error.status || 500).json({ok:false,error:error.message});
  }
});

app.post('/api/admin/balance', requireTelegram, requireAdmin, async (req, res) => {
  const amount = req.body?.amount;
  if (!Number.isInteger(amount) || amount < 1 || amount > 1000000) {
    return res.status(400).json({ok:false,error:'Укажи корректное количество монет'});
  }

  try {
    const state = await updateSharedState(current => {
      current.balance += amount;
      return current;
    });
    res.json({ok:true,state});
  } catch (error) {
    res.status(500).json({ok:false,error:'Could not update balance'});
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
