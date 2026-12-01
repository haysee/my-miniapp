import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import pg from 'pg';

const app = express();
const PORT = Number(process.env.PORT || 3001);
const BOT_TOKEN = process.env.BOT_TOKEN || '';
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
app.get('/api/health',(_req,res)=>res.json({ok:true,telegramConfigured:Boolean(BOT_TOKEN)}));
app.post('/api/auth/telegram',(req,res)=>{
  const user=validateTelegramInitData(req.body?.initData,BOT_TOKEN);
  if(!user) return res.status(401).json({ok:false,error:'Invalid or expired Telegram initData'});
  return res.json({ok:true,user});
});
if(process.env.NODE_ENV==='production'){
  const dist=path.resolve(__dirname,'../dist');
  app.use(express.static(dist));
  app.get(/.*/,(_req,res)=>res.sendFile(path.join(dist,'index.html')));
}
app.listen(PORT,()=>console.log(`Amoria server listening on :${PORT}`));
