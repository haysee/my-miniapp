import {useEffect,useMemo,useState} from 'react';
import {Heart,Coins,Gift,Check,Camera,Star,House,ClipboardList,ShoppingBag,Trophy,UserRound,ArrowRight,Plus,LockKeyhole,Bell,Image as ImageIcon} from 'lucide-react';

type Tab='home'|'tasks'|'shop'|'achievements'|'photos'|'profile';
declare global { interface Window { Telegram?: { WebApp?: { initData:string; initDataUnsafe:{user?:{id:number;first_name:string;username?:string;photo_url?:string}}; ready:()=>void; expand:()=>void; colorScheme?:string; } } } }
type Task={id:number;title:string;description:string;reward:number;tag:string;status:'new'|'pending'|'done';};
type GiftRequest={
  id:number;
  name:string;
  price:number;
  status:'pending'|'done';
  userName?:string;
};
const initialTasks:Task[]=[
{id:1,title:'Приготовить любимый кофе',description:'Небольшой ритуал для хорошего утра',reward:100,tag:'Лёгкое',status:'new'},
{id:2,title:'Отправить милое фото',description:'Поймать красивый момент сегодняшнего дня',reward:150,tag:'Нежность',status:'new'},
{id:3,title:'Устроить совместную прогулку',description:'Хотя бы 20 минут только для нас',reward:200,tag:'Вместе',status:'new'},
{id:4,title:'Написать, за что ты меня любишь',description:'Можно коротко. Главное — от сердца',reward:300,tag:'Особенное',status:'new'}
];
const initialGifts=[{id:1,name:'Букет цветов',desc:'Цветы, которые выберешь ты',price:500,emoji:'💐',type:'Подарки'},{id:2,name:'Кофе и десерт',desc:'Твой любимый заказ',price:750,emoji:'☕',type:'Подарки'},{id:3,name:'Мягкая игрушка',desc:'Маленький уютный подарок',price:1000,emoji:'🧸',type:'Подарки'},{id:4,name:'Свидание-сюрприз',desc:'Вечер, который я организую',price:1500,emoji:'🥂',type:'Желания'},{id:5,name:'Перевод денег',desc:'Денежная награда — после подтверждения',price:3000,emoji:'♡',type:'Деньги'}];
export default function App(){
const telegramName=window.Telegram?.WebApp?.initDataUnsafe?.user?.first_name || 'любимая';

const [tab,setTab]=useState<Tab>('home');
 const [balance,setBalance]=useState(1250);
 const [tasks,setTasks]=useState(initialTasks);
  const [gifts,setGifts]=useState(initialGifts);
 const [requests,setRequests]=useState<string[]>([]);
 const [cloudReady,setCloudReady]=useState(false);
  const [accessChecked,setAccessChecked]=useState(false);
const [isUnlocked,setIsUnlocked]=useState(false);
const [accessPassword,setAccessPassword]=useState('');
const [accessLoading,setAccessLoading]=useState(false);
const [accessError,setAccessError]=useState('');
 const [isAdmin,setIsAdmin]=useState(false);
const [adminOpen,setAdminOpen]=useState(false);
const [adminTasks,setAdminTasks]=useState<Task[]>([]);
const [giftRequests,setGiftRequests]=useState<GiftRequest[]>([]);
 const [newTaskTitle,setNewTaskTitle]=useState('');
const [newTaskDescription,setNewTaskDescription]=useState('');
const [newTaskReward,setNewTaskReward]=useState('100');
const [newTaskTag,setNewTaskTag]=useState('Лёгкое');
const [topUpAmount,setTopUpAmount]=useState('100');
const [newGiftName,setNewGiftName]=useState('');
const [newGiftDesc,setNewGiftDesc]=useState('');
const [newGiftPrice,setNewGiftPrice]=useState('500');
const [newGiftEmoji,setNewGiftEmoji]=useState('🎁');
const [newGiftType,setNewGiftType]=useState('Подарки');
useEffect(()=>{
  const webApp=window.Telegram?.WebApp;

  if(!webApp){
    setAccessError('Открой Amoria через Telegram ♡');
    setAccessChecked(true);
    return;
  }

  webApp.ready();
  webApp.expand();

  const initData=webApp.initData;

  if(!initData){
    setAccessError('Открой Amoria через Telegram ♡');
    setAccessChecked(true);
    return;
  }

  const checkAccess=async()=>{
    try{
      const authResponse=await fetch('/api/auth/telegram',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({initData})
      });

      if(!authResponse.ok){
        throw new Error('Не удалось проверить Telegram');
      }

      const response=await fetch('/api/state',{
        headers:{'x-telegram-init-data':initData}
      });

      if(response.status===403){
        setIsUnlocked(false);
        return;
      }

      if(!response.ok){
        throw new Error('Не удалось загрузить данные');
      }

      const data=await response.json();

      if(data.state){
        if(Number.isFinite(data.state.balance)) setBalance(data.state.balance);
        if(Array.isArray(data.state.tasks)) setTasks(data.state.tasks);
        if(Array.isArray(data.state.requests)) setRequests(data.state.requests);
        if(Array.isArray(data.state.giftRequests)) setGiftRequests(data.state.giftRequests);
        if(Array.isArray(data.state.gifts)) setGifts(data.state.gifts);
      }

      setIsUnlocked(true);
      setCloudReady(true);
    }catch(error){
      setAccessError(error instanceof Error ? error.message : 'Ошибка подключения');
    }finally{
      setAccessChecked(true);
    }
  };

  checkAccess();
},[]);

useEffect(()=>{
  if(!isUnlocked) return;

  const initData=window.Telegram?.WebApp?.initData;
  if(!initData) return;

  fetch('/api/admin/check',{
    headers:{'x-telegram-init-data':initData}
  })
    .then(response=>{
      if(response.ok) setIsAdmin(true);
    })
    .catch(error=>console.error('Admin check failed:',error));
},[isUnlocked]);


 const [filter,setFilter]=useState('Все'); const [shopFilter,setShopFilter]=useState('Все');
 const [toast,setToast]=useState('');
 const completed=tasks.filter(t=>t.status==='done').length;
 const progress=Math.min(100,Math.round((completed/5)*100));
 const showToast=(s:string)=>{setToast(s);window.setTimeout(()=>setToast(''),2300)};

const submitTask=async(id:number)=>{
  const unlockApp=async()=>{
  const initData=window.Telegram?.WebApp?.initData;
  if(!initData){setAccessError('Открой Amoria через Telegram ♡');return;}
  if(!accessPassword){setAccessError('Введи пароль');return;}
  setAccessLoading(true);
  setAccessError('');
  try{
    const response=await fetch('/api/access/unlock',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({initData,password:accessPassword})
    });
    const data=await response.json();
    if(!response.ok) throw new Error(data.error || 'Не удалось открыть Amoria');
    const stateResponse=await fetch('/api/state',{
      headers:{'x-telegram-init-data':initData}
    });
    if(!stateResponse.ok) throw new Error('Пароль принят, но не удалось загрузить данные');
    const stateData=await stateResponse.json();
    if(stateData.state){
      if(Number.isFinite(stateData.state.balance)) setBalance(stateData.state.balance);
      if(Array.isArray(stateData.state.tasks)) setTasks(stateData.state.tasks);
      if(Array.isArray(stateData.state.requests)) setRequests(stateData.state.requests);
      if(Array.isArray(stateData.state.giftRequests)) setGiftRequests(stateData.state.giftRequests);
      if(Array.isArray(stateData.state.gifts)) setGifts(stateData.state.gifts);
    }
    setIsUnlocked(true);
    setCloudReady(true);
    setAccessPassword('');
  }catch(error){
    setAccessError(error instanceof Error?error.message:'Ошибка разблокировки');
  }finally{
    setAccessLoading(false);
  }
};
  const initData=window.Telegram?.WebApp?.initData;
  if(!initData){
    showToast('Открой Amoria через Telegram ♡');
    return;
  }
  try{
    const response=await fetch(`/api/tasks/${id}/submit`,{
      method:'POST',
      headers:{'x-telegram-init-data':initData}
    });
    const data=await response.json();
    if(!response.ok) throw new Error(data.error || 'Не удалось отправить задание');
    if(data.state){
      setBalance(data.state.balance);
      setTasks(data.state.tasks);
      setRequests(data.state.requests || []);
    }
    showToast('Отправлено на проверку ♡');
  }catch(error){
    showToast(error instanceof Error ? error.message : 'Ошибка отправки');
  }
};
const loadAdminState=async()=>{
  const initData=window.Telegram?.WebApp?.initData;
  if(!initData) return;
  try{
    const response=await fetch('/api/admin/state',{
      headers:{'x-telegram-init-data':initData}
    });
    const data=await response.json();
    if(!response.ok) throw new Error(data.error || 'Ошибка загрузки');
    if(data.state){
      setAdminTasks(data.state.tasks || []);
      setGiftRequests(data.state.giftRequests || []);
      setGifts(data.state.gifts || []);
      setBalance(data.state.balance);
      setTasks(data.state.tasks || []);
      setRequests(data.state.requests || []);
    }
  }catch(error){
    showToast(error instanceof Error ? error.message : 'Ошибка загрузки');
  }
};

const approveTask=async(id:number)=>{
  const initData=window.Telegram?.WebApp?.initData;
  if(!initData) return;
  try{
    const response=await fetch(`/api/admin/tasks/${id}/approve`,{
      method:'POST',
      headers:{'x-telegram-init-data':initData}
    });
    const data=await response.json();
    if(!response.ok) throw new Error(data.error || 'Не удалось одобрить');
    if(data.state){
      setAdminTasks(data.state.tasks || []);
      setTasks(data.state.tasks || []);
      setBalance(data.state.balance);
      setRequests(data.state.requests || []);
    }
    showToast('Задание одобрено, монеты начислены ♡');
  }catch(error){
    showToast(error instanceof Error ? error.message : 'Ошибка одобрения');
  }
};
const completeGift=async(id:number)=>{
  const initData=window.Telegram?.WebApp?.initData;
  if(!initData) return;

  try{
    const response=await fetch(`/api/admin/gifts/${id}/complete`,{
      method:'POST',
      headers:{'x-telegram-init-data':initData}
    });

    const data=await response.json();
    if(!response.ok) throw new Error(data.error || 'Не удалось обновить заявку');

    setGiftRequests(data.state.giftRequests || []);
    showToast('Подарок отмечен выполненным ♡');
  }catch(error){
    showToast(error instanceof Error ? error.message : 'Ошибка обновления');
  }
};
const topUpBalance=async()=>{
  const initData=window.Telegram?.WebApp?.initData;
  const amount=Number(topUpAmount);
  if(!initData || !Number.isInteger(amount) || amount<=0){
    showToast('Укажи корректное количество монет');
    return;
  }
  try{
    const response=await fetch('/api/admin/balance',{
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'x-telegram-init-data':initData
      },
      body:JSON.stringify({amount})
    });
    const data=await response.json();
    if(!response.ok) throw new Error(data.error || 'Не удалось пополнить');
    if(data.state){
      setBalance(data.state.balance);
      setTasks(data.state.tasks || []);
      setAdminTasks(data.state.tasks || []);
      setRequests(data.state.requests || []);
    }
    showToast(`Начислено ${amount} монет ♡`);
  }catch(error){
    showToast(error instanceof Error ? error.message : 'Ошибка пополнения');
  }
};

const addTask=async()=>{
  const initData=window.Telegram?.WebApp?.initData;
  const reward=Number(newTaskReward);
  if(!initData || !newTaskTitle.trim() || !Number.isInteger(reward) || reward<=0){
    showToast('Проверь название и награду');
    return;
  }
  try{
    const response=await fetch('/api/admin/tasks',{
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'x-telegram-init-data':initData
      },
      body:JSON.stringify({
        title:newTaskTitle,
        description:newTaskDescription,
        reward,
        tag:newTaskTag
      })
    });
    const data=await response.json();
    if(!response.ok) throw new Error(data.error || 'Не удалось добавить задание');
    if(data.state){
      setTasks(data.state.tasks || []);
      setAdminTasks(data.state.tasks || []);
      setBalance(data.state.balance);
    }
    setNewTaskTitle('');
    setNewTaskDescription('');
    setNewTaskReward('100');
    showToast('Новое задание добавлено ♡');
  }catch(error){
    showToast(error instanceof Error ? error.message : 'Ошибка добавления');
  }
};

const addGift=async()=>{
  const initData=window.Telegram?.WebApp?.initData;
  const price=Number(newGiftPrice);

  if(!initData || !newGiftName.trim() || !Number.isInteger(price) || price<=0){
    showToast('Проверь название и цену подарка');
    return;
  }

  try{
    const response=await fetch('/api/admin/gifts',{
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'x-telegram-init-data':initData
      },
      body:JSON.stringify({
        name:newGiftName,
        desc:newGiftDesc,
        price,
        emoji:newGiftEmoji,
        type:newGiftType
      })
    });

    const data=await response.json();
    if(!response.ok) throw new Error(data.error || 'Не удалось добавить подарок');

    if(data.state){
      setGifts(data.state.gifts || []);
    }

    setNewGiftName('');
    setNewGiftDesc('');
    setNewGiftPrice('500');
    setNewGiftEmoji('🎁');
    setNewGiftType('Подарки');
    showToast('Новый подарок добавлен ♡');
  }catch(error){
    showToast(error instanceof Error ? error.message : 'Ошибка добавления');
  }
};
const deleteGift=async(id:number)=>{
  const initData=window.Telegram?.WebApp?.initData;
  if(!initData) return;

  if(!window.confirm('Удалить этот подарок из каталога?')) return;

  try{
    const response=await fetch(`/api/admin/gifts/${id}/delete`,{
      method:'POST',
      headers:{'x-telegram-init-data':initData}
    });

    const data=await response.json();
    if(!response.ok) throw new Error(data.error || 'Не удалось удалить подарок');

    setGifts(data.state.gifts || []);
    showToast('Подарок удалён ♡');
  }catch(error){
    showToast(error instanceof Error ? error.message : 'Ошибка удаления');
  }
};
const claimGift=async(g:typeof gifts[number])=>{
  const initData=window.Telegram?.WebApp?.initData;

  if(!initData){
    showToast('Открой Amoria через Telegram ♡');
    return;
  }

  try{
    const response=await fetch('/api/gifts/claim',{
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'x-telegram-init-data':initData
      },
      body:JSON.stringify({giftId:g.id})
    });

    const data=await response.json();

    if(!response.ok){
      throw new Error(data.error || 'Не удалось оформить заявку');
    }

    if(data.state){
      setBalance(data.state.balance);
      setTasks(data.state.tasks || []);
      setRequests(data.state.requests || []);
    }

    showToast('Заявка на подарок отправлена ♡');
  }catch(error){
    showToast(error instanceof Error ? error.message : 'Ошибка покупки');
  }
};

 const visibleTasks=useMemo(()=>tasks.filter(t=>filter==='Все'||t.tag===filter),[tasks,filter]);
 const nav=[{id:'home' as Tab,label:'Главная',icon:House},{id:'tasks' as Tab,label:'Задания',icon:ClipboardList},{id:'shop' as Tab,label:'Магазин',icon:ShoppingBag},{id:'achievements' as Tab,label:'Награды',icon:Trophy},{id:'profile' as Tab,label:'Профиль',icon:UserRound}];
if(!accessChecked || !isUnlocked){
  return <div className="app">
    <header className="header">
      <div className="brandmark"><Heart size={17}/></div>
      <div className="brand">
        <b>Amoria</b>
        <span>НАШ МАЛЕНЬКИЙ МИР</span>
      </div>
    </header>
    <main>
      <section className="welcome">
        <div className="eyebrow">ЛИЧНОЕ ПРОСТРАНСТВО</div>
        <h1>Только для нас <span>♡</span></h1>
        <p>{!accessChecked?'Проверяем доступ…':'Введи наш общий пароль, чтобы открыть Amoria.'}</p>
        {accessChecked&&(
          <>
            <input
              type="password"
              value={accessPassword}
              onChange={e=>setAccessPassword(e.target.value)}
              placeholder="Наш пароль"
            />
            <button
              className="task-action"
              onClick={unlockApp}
              disabled={accessLoading}
            >
              {accessLoading?'Проверяем…':'Открыть Amoria ♡'}
            </button>
          </>
        )}
        {accessError&&<p>{accessError}</p>}
      </section>
    </main>
  </div>;
}
  return <div className="app">
  <header className="header"><div className="brandmark"><Heart size={17}/></div><div className="brand"><b>Amoria</b><span>НАШ МАЛЕНЬКИЙ МИР</span></div><button className="icon-btn" onClick={()=>showToast('Уведомления появятся здесь')}><Bell size={18}/></button></header>
  <main>
   {tab==='home'&&<><section className="welcome"><div className="eyebrow">ТВОЁ ПРОСТРАНСТВО</div><h1>Привет, {telegramName} <span>♡</span></h1><p>Маленькие задания. Приятные сюрпризы. Много поводов улыбнуться.</p><div className="welcome-bottom"><div><small>ТВОЙ БАЛАНС</small><strong><Coins size={22}/>{balance.toLocaleString('ru-RU')} <em>монет</em></strong></div><div className="level"><span>УРОВЕНЬ 3</span><b>750 / 1 000 XP</b><div className="bar"><i style={{width:'75%'}}/></div></div></div></section>
    <div className="section-title"><div><small>ТВОЙ ПРОГРЕСС</small><h2>Каждый день — особенный</h2></div><span className="muted">{completed}/5</span></div>
    <section className="progress-card"><div className="progress-line"><span>Выполнено заданий</span><b>{completed} из 5</b></div><div className="bar"><i style={{width:progress+'%'}}/></div><p>{completed?'Ты отлично справляешься. Так держать ♡':'Начни с небольшого задания — и заработай первые монетки.'}</p></section>
    <div className="section-title"><div><small>НА СЕГОДНЯ</small><h2>Твои задания</h2></div><button className="link-btn" onClick={()=>setTab('tasks')}>Все задания <ArrowRight size={14}/></button></div>
    <div className="task-stack">{tasks.slice(0,2).map(t=><TaskCard key={t.id} task={t} onClick={()=>submitTask(t.id)}/>)}</div>
    <section className="secret"><div className="secret-icon"><Gift/></div><div><small>НЕБОЛЬШОЙ СЕКРЕТ</small><h3>Для тебя кое-что приготовлено</h3><p>Загляни в магазин, когда накопишь монетки.</p></div><span>♡</span></section>
   </>}
   {tab==='tasks'&&<><PageTitle eyebrow="ТВОИ ПРИКЛЮЧЕНИЯ" title="Задания" subtitle="Выбирай то, что хочется выполнить сегодня."/><div className="chips">{['Все','Лёгкое','Нежность','Вместе','Особенное'].map(x=><button className={filter===x?'selected':''} onClick={()=>setFilter(x)}>{x}</button>)}</div><div className="task-stack">{visibleTasks.map(t=><TaskCard key={t.id} task={t} onClick={()=>submitTask(t.id)}/>)}</div></>}
   {tab==='shop'&&<><PageTitle eyebrow="МАЛЕНЬКИЕ РАДОСТИ" title="Магазин" subtitle="Обменивай монетки на подарки и желания."/><div className="balance-strip"><Coins/><b>{balance.toLocaleString('ru-RU')}</b><span>монет доступно</span></div><div className="chips">{['Все','Подарки','Желания','Деньги'].map(x=><button className={shopFilter===x?'selected':''} onClick={()=>setShopFilter(x)}>{x}</button>)}</div><div className="gift-grid">{gifts.filter(g=>shopFilter==='Все'||g.type===shopFilter).map(g=><article className="gift-card"><div className="gift-photo">{g.emoji}</div><h3>{g.name}</h3><p>{g.desc}</p><div className="gift-foot"><b><Coins size={15}/>{g.price.toLocaleString('ru-RU')}</b><button onClick={()=>claimGift(g)}>Выбрать</button></div></article>)}</div><p className="fineprint"><LockKeyhole size={14}/> Денежные награды и подарки подтверждаются администратором вручную.</p></>}
   {tab==='achievements'&&<><PageTitle eyebrow="ТВОИ МАЛЕНЬКИЕ ПОБЕДЫ" title="Достижения" subtitle="Каждый шаг заслуживает внимания."/><div className="achievement-hero"><div className="medal"><Heart size={30}/></div><div><small>ТВОЙ ТЕКУЩИЙ УРОВЕНЬ</small><h2>Нежная душа</h2><p>Уровень 3 · 750 / 1 000 XP</p></div></div>{[{e:'✦',n:'Первые шаги',d:'Выполни 5 заданий',p:'0 / 5',r:'+100 монет'},{e:'♡',n:'Романтик',d:'Открой 10 особенных заданий',p:'2 / 10',r:'+200 монет'},{e:'✧',n:'Коллекционер моментов',d:'Добавь 5 фотографий',p:'0 / 5',r:'+300 монет'}].map(a=><div className="achievement-row"><div className="achievement-icon">{a.e}</div><div className="achievement-copy"><b>{a.n}</b><p>{a.d}</p><small>{a.p}</small></div><strong>{a.r}</strong></div>)}</>}
   {tab==='photos'&&<><PageTitle eyebrow="НАША ИСТОРИЯ" title="Наши моменты" subtitle="Место для фотографий и воспоминаний."/><div className="photo-grid"><div className="photo-tile photo-one">♡<small>наши моменты</small></div><div className="photo-tile photo-two">✿</div><div className="photo-tile photo-three">☼</div><button className="add-photo" onClick={()=>showToast('Загрузка фото появится после подключения хранилища')}><Plus/> Добавить фото</button></div></>}
   {tab==='profile'&&<><PageTitle eyebrow="ТВОЙ ПРОФИЛЬ" title="Любимая ♡" subtitle="Главный человек этой маленькой вселенной."/>{isAdmin&&(
 <>
  <button
    className="task-action"
    onClick={()=>{
      setAdminOpen(true);
      loadAdminState();
    }}
  >
    ⚙️ Админ-панель
  </button>
{adminOpen&&isAdmin&&(
  <section className="progress-card">
    <div className="section-title">
      <h2>Админ-панель</h2>
      <button className="link-btn" onClick={()=>setAdminOpen(false)}>Закрыть</button>
    </div>

    <h3>Задания на проверке</h3>
    {adminTasks.filter(t=>t.status==='pending').length ? adminTasks.filter(t=>t.status==='pending').map(t=>(
      <div className="request-row" key={t.id}>
        <div><b>{t.title}</b><p>{t.description} · {t.reward} монет</p></div>
        <button className="task-action" onClick={()=>approveTask(t.id)}>Одобрить</button>
      </div>
    )) : <p className="empty-state">Пока нет заданий на проверке ♡</p>}
<h3>Заявки на подарки</h3>
{giftRequests.length ? giftRequests.map(g=>(
 
  <div className="request-row" key={g.id}>
    <div>
      <b>{g.name}</b>
      <p>{g.price} монет · {g.userName || 'Пользователь'}</p>
    </div>
    {g.status==='pending' ? (
      <button className="task-action" onClick={()=>completeGift(g.id)}>
        Выполнено
      </button>
    ) : <span>Готово ♡</span>}
  </div>
)) : <p className="empty-state">Пока нет заявок на подарки ♡</p>}
        <div className="section-title"><h2>Добавить подарок</h2></div>
    <input value={newGiftName} onChange={e=>setNewGiftName(e.target.value)} placeholder="Название подарка"/>
    <textarea value={newGiftDesc} onChange={e=>setNewGiftDesc(e.target.value)} placeholder="Описание подарка"/>
    <input value={newGiftEmoji} onChange={e=>setNewGiftEmoji(e.target.value)} placeholder="Эмодзи"/>
    <input type="number" value={newGiftPrice} onChange={e=>setNewGiftPrice(e.target.value)} placeholder="Цена в монетах"/>
    <select value={newGiftType} onChange={e=>setNewGiftType(e.target.value)}>
      <option>Подарки</option>
      <option>Желания</option>
      <option>Деньги</option>
    </select>
    <button className="task-action" onClick={addGift}>Добавить подарок</button>

    <div className="section-title"><h2>Каталог подарков</h2></div>
    {gifts.map(g=>(
  <div className="request-row" key={g.id}>
    <div>
      <b>{g.emoji} {g.name}</b>
      <p>{g.desc} · {g.price} монет · {g.type}</p>
    </div>
    <button className="task-action" onClick={()=>deleteGift(g.id)}>
      Удалить
    </button>
  </div>
))}
    <div className="section-title"><h2>Добавить задание</h2></div>
    <input value={newTaskTitle} onChange={e=>setNewTaskTitle(e.target.value)} placeholder="Название задания"/>
    <textarea value={newTaskDescription} onChange={e=>setNewTaskDescription(e.target.value)} placeholder="Описание задания"/>
    <input type="number" value={newTaskReward} onChange={e=>setNewTaskReward(e.target.value)} placeholder="Награда в монетах"/>
    <select value={newTaskTag} onChange={e=>setNewTaskTag(e.target.value)}>
      <option>Лёгкое</option>
      <option>Нежность</option>
      <option>Вместе</option>
      <option>Особенное</option>
    </select>
    <button className="task-action" onClick={addTask}>Добавить задание</button>

    <div className="section-title"><h2>Пополнить монеты</h2></div>
    <input type="number" value={topUpAmount} onChange={e=>setTopUpAmount(e.target.value)} placeholder="Количество монет"/>
    <button className="task-action" onClick={topUpBalance}>Начислить монеты</button>
  </section>
)}
<div className="section-title"><h2>Мои подарки</h2></div>
{giftRequests.length ? giftRequests.map(g=>(
  <div className="request-row" key={g.id}>
    <Gift size={17}/>
    <div>
      <b>{g.name}</b>
      <p>{g.price} монет</p>
    </div>
    <span>{g.status==='done'?'Выполнено ♡':'Ожидает ♡'}</span>
  </div>
)) : <div className="empty-state">Пока нет заявок на подарки ♡</div>}
 </>)}<div className="profile-card"><div className="profile-avatar">♡</div><h2>{telegramName}</h2><p>Участница Kotenka с любовью</p><div className="profile-stats"><div><b>{balance.toLocaleString('ru-RU')}</b><small>монет</small></div><div><b>3</b><small>уровень</small></div><div><b>{completed}</b><small>заданий</small></div></div></div><div className="section-title"><h2>Заявки и награды</h2></div>{requests.length?requests.map(r=><div className="request-row"><Gift size={17}/>{r}<span>На проверке</span></div>):<div className="empty-state">Пока нет заявок. Самое время выбрать награду ♡</div>}</>}
  </main>
  <nav className="bottom-nav">{nav.map(n=><button className={tab===n.id?'active':''} onClick={()=>setTab(n.id)}><n.icon size={18}/><span>{n.label}</span></button>)}</nav>
  <button className="photos-shortcut" onClick={()=>setTab('photos')} aria-label="Наши фото"><ImageIcon size={17}/></button>
  {toast&&<div className="toast">{toast}</div>}
  <footer>{window.Telegram?.WebApp?.initData ? 'Telegram подключён' : 'Демо-режим'} · Создано с любовью <Heart size={12}/></footer>
 </div>
}
function PageTitle({eyebrow,title,subtitle}:{eyebrow:string;title:string;subtitle:string}){return <div className="page-title"><small>{eyebrow}</small><h1>{title} <span>♡</span></h1><p>{subtitle}</p></div>}
function TaskCard({task,onClick}:{task:Task;onClick:()=>void}){return <article className="task-card"><div className="task-thumb">{task.tag==='Лёгкое'?'☕':task.tag==='Нежность'?'♡':task.tag==='Вместе'?'☼':'✉'}</div><div className="task-info"><div className="task-meta">{task.tag} <span>·</span> <Coins size={13}/>{task.reward}</div><h3>{task.title}</h3><p>{task.description}</p><button disabled={task.status!=='new'} className={task.status==='new'?'task-action':'task-pending'} onClick={onClick}>{task.status==='new'?'Выполнено — отправить':task.status==='pending'?'На проверке':'Выполнено'} {task.status==='new'?<ArrowRight size={13}/>:<Check size={13}/>}</button></div></article>}
