import fs from 'node:fs';
fs.mkdirSync('dev/checks', { recursive: true });
const base = 'Shike/app/src/main/assets/';
const get = (f) => fs.readFileSync(base + f, 'utf8');
const data = (f) =>
  'data:' +
  (f.endsWith('.ttf') ? 'font/ttf' : 'image/' + f.split('.').pop()) +
  ';base64,' +
  fs.readFileSync(base + f).toString('base64');
const media = Object.fromEntries(
  fs
    .readdirSync(base)
    .filter(
      (f) =>
        !['dish-atlas.png', 'dish-fresh.png', 'dish-ready.png', 'poses.webp'].includes(f) &&
        f !== 'outdoor-scenes.png' &&
        !f.startsWith('training') &&
        /\.(png|webp)$/.test(f)
    )
    .map((f) => [f, data(f)])
);
const clips = Object.fromEntries(
  fs
    .readdirSync(base + 'films')
    .filter((f) => f.endsWith('.mp4'))
    .map((f) => [f.slice(0, -4), fs.readFileSync(base + 'films/' + f).toString('base64')])
);
const vars = `<script>
window.exerciseClips=${JSON.stringify(clips)};
window.diningSample={places:[
 {name:'禾田小馆（示例）',kind:'家常菜',delivery:'yes',avg:22,meters:350,lat:31,lon:121,rating:4.6},
 {name:'小满面家（示例）',kind:'面馆',delivery:'no',meters:570,avg:20,lat:31,lon:121},
 {name:'南街粥铺（示例）',kind:'粥店',delivery:'yes',meters:650,avg:19,lat:31,lon:121},
 {name:'四季轻食（示例）',kind:'简餐',delivery:'yes',avg:27,meters:810,lat:31,lon:121},
 {name:'林间咖啡（示例）',kind:'咖啡简餐',meters:1060,lat:31,lon:121}
]};
const localMedia=${JSON.stringify(media)};
const fixMedia=()=>{for(const i of document.querySelectorAll('img')){const src=i.getAttribute('src');if(localMedia[src])i.src=localMedia[src]}};
new MutationObserver(fixMedia).observe(document.body,{childList:true,subtree:true});
</script>`;
import vm from 'node:vm';
const names = [...get('index.html').matchAll(/script src="([^"]+)"/g)].map((m) => m[1]);
new vm.Script(names.map(get).join('\n'));
const init = `
${fs.readFileSync('dev/map-sample.js', 'utf8')}
state.guide={goal:'loss',age:26,height:167,sex:'f',level:0,diet:'mixed',flexDay:-1,flexSlot:2,times:[...defaultGuideTimes],routine:'takeout',care:'standard',gym:'home',experience:'new',duration:25,weight:75,manualTraining:true,maintenance:2150,kcalRange:null,kcal:1900,targetWeight:71.3,mode:'inside',starterSchedule:true,start:today(),swaps:{},sessionOverride:null,picks:{},startWeight:75,rulesVersion:2,reviewedTarget:'',aiWeek:null};
state.useGoal='loss';
state.guide.maintenance=maintenanceEnergy(state.guide.age,state.guide.height,state.guide.weight,false,state.guide.level);
state.guide.kcal=guideCalories(state.guide);state.guide.customPlanTarget=0;
state.dining={role:'office',modes:['buy','canteen','delivery'],budget:25};
function sampleWeather(name='深圳·宝安'){
 state.weatherPlace={name,mode:'city',lat:22.5547,lon:113.8831};
 const dayList=Array.from({length:16},(_,i)=>shift(today(),i));
 state.weatherData={at:Date.now(),current:{time:today()+'T12:00',apparent_temperature:19,weather_code:1,wind_speed_10m:7},daily:{time:dayList,temperature_2m_max:dayList.map((_,i)=>15+i%4),temperature_2m_min:dayList.map(()=>7),weather_code:dayList.map((_,i)=>[1,0,51,1][i%4]),wind_speed_10m_max:dayList.map(()=>8)}}
}
sampleWeather();
state.goal=state.guide.kcal;state.safetySeen=true;
state.exercise=[{day:shift(today(),-1),title:'全身轻有氧',name:'有氧',seconds:900,minutes:15,time:'18:40',id:'o1',course:'light',actions:14,skipped:0,kind:'lesson',photo:0,feel:'ok'},{day:shift(today(),-2),title:'哑铃上肢',name:'力量训练',seconds:1620,minutes:27,time:'19:20',id:'o2',sets:[{exercise:'row',kg:8,reps:10},{exercise:'curl',kg:6,reps:12}],volume:152,kind:'gym',photo:1,feel:'ok'}];
state.body=[{day:today(),time:'08:00',id:'b1',kg:75}];
state.steps={[today()]:3610};
state.vitals={[today()]:{sleep:7.5}};
for(const n of [0,1])state.meals.push(...guideMeal(state.guide,today(),n).items.map(it=>({...newMeal(it,n,'',state.guide.times[n]),fromGuide:true})));
state.safetySeen=true;
const fixture=JSON.stringify(state);
window.demoReset=()=>{streetDemo.reset();resetPlanJob();window.previewAI=false;stopSpeech();indoorLive=null;pendingReport=null;mealBatch=null;buddyInput='';buddyReminder=null;forgetCamera();state=JSON.parse(fixture);guideDayOffset=0;fuelScreen='plan';calendarMonth='';classFilter='精选';sportMode='outdoor';save();visit('today')};
storedState=JSON.stringify(state);
useTrainingLocation=()=>toast('预览不读取手机位置');
// Simulate the callback contract with local sample artwork. No permission or network is needed here.
window.demoPhoto=(camera)=>{
 const context=photoContext, path='plan-food.webp';
 if(!context)return;
 if(camera&&!buddyReminder&&meals(context.day).some(x=>x.slot===context.slot)){
   const open=[2,1,0,3].find(s=>!meals(context.day).some(x=>x.slot===s));
   if(open!=null)context.slot=open;
 }
 if(state.guide?.times?.[context.slot])context.time=state.guide.times[context.slot];
 const rows=[[8,'三文鱼'],[12,'藜麦饭（熟）'],[5,'牛油果'],[4,'黄瓜'],[10,'毛豆'],[1,'生菜']];
 nativeEvent('photoBusy','');
 setTimeout(()=>{
   if(context!==photoContext)return;
   nativeEvent('photoReady',path);
   const draft=mealBatch;
   setTimeout(()=>{
    if(draft!==mealBatch)return;
    nativeEvent('photo',JSON.stringify({path,regions:rows.map(([group,label])=>({group,labels:[label],leaders:camera?[label]:[]}))}));
    if(draft===mealBatch)toast('示例餐照 · 核对后保存');
   },520);
 },280);
};
refreshForecast=()=>toast('预览使用示例天气');
// Offline, explicitly labelled simulation. Only bundled into the separate HTML preview.
window.previewAI=false;
const androidConfig=planConfig;
planConfig=()=>window.previewAI?{endpoint:"preview",preview:true}:androidConfig();
sendPlanChunk=(raw,id)=>{
 const x=JSON.parse(raw);
 const days=x.week.map((w,i)=>{
  const n=(x.firstWeek-1)*7+i;
  let choices=w.workouts.filter(key=>key.startsWith('lift:'));
  if(!choices.length)choices=w.workouts.filter(key=>key.startsWith('lesson:'));
  if(!choices.length)choices=w.workouts;
  const workout=choices[(n+Math.floor(n/7)+Math.floor(n/3))%choices.length];
  return {date:w.date,workout,minutes:w.durations[0],meals:x.menu.map((s,k)=>s.choices[(n+k*4)%s.choices.length][0])};
 });
 setTimeout(()=>planAdviceResult(JSON.stringify({id,week:{days}})),320)
};
window.demoDay=()=>{
  demoReset();
  const now=today();
  state.water=['08:20','10:10','13:40'].map((time,i)=>({id:'cup'+i,day:now,ml:250,time}));
  [1200,1400,1500,1150,1600,1300].forEach((ml,i)=>{
    const day=shift(now,i-6);
    for(let n=0;n<Math.ceil(ml/250);n++)state.water.push({id:'prevCup'+i+'-'+n,day,time:digits(8+n*2)+':00',ml:Math.min(ml-250*n,250)});
  });
  state.hydration={...waterConfig(),on:true,quiet:true};
  state.exercise.push({id:'walkday',day:now,time:'07:00',minutes:20,name:'散步'});
  state.quit={date:shift(now,-6),baseline:10,trigger:'饭后',strategy:'walk',logs:{},events:[]};
  for(let i=1;i<=6;i++)state.quit.logs[shift(now,-i)]={cigarettes:0,clean:true};
  save();visit('today');
};
window.jumpTo=function(k){
 streetDemo.reset();
 if(k!=='onboard'&&(!state.guide||needsPurpose()))demoReset();
 if(indoorLive&&!indoorLive.ended){freezeClock();saveLive()}
 shut();stopSpeech();render();
 switch(k){
  case 'overview':demoDay();break;
  case 'tomorrow':demoDay();selectHomeDate(shift(today(),1));break;
  case 'month23':demoDay();toggleHomeMonth();break;
  case 'drink':demoDay();waterPlan();break;
  case 'drinkSetup':demoDay();waterPlan();waterSetup();break;
  case 'dailyMotion':demoDay();effortDetails(today());break;
  case 'smoke':demoDay();smokeOverview();break;
  case 'sports23':demoDay();setSportMode('outdoor');visit('sports');break;
  case 'more':setSportMode('more');visit('sports');break;
  case 'chat':visit('chat');break;
  case 'riceRoll':
    demoReset();state.meals=state.meals.filter(x=>x.day!==today());state.messages=[];visit('chat');
    sendPreset('早上吃了肠粉，肉的');break;
  case 'buddyDemo':
    demoReset();visit('chat');
    sendPreset('今天只有15分钟，改成室内练');
    sendPreset('帮我推荐晚餐，食堂想吃牛肉');
    break;
  case 'cameraDemo':
    demoReset();visit('chat');buddyReminder={s:2,d:today()};buddyCamera();break;
  case 'readyMeals':
    demoReset();visit('chat');sendPreset('推荐晚餐，便利店买，预算15元');buddyCardTap(state.messages.length-1,'browse');break;
  case 'postponeDemo':
    demoReset();state.motionEdits={[today()]:{kind:'lesson',id:'light',minutes:20},[shift(today(),1)]:{kind:'lesson',id:'coreup',minutes:15},[shift(today(),2)]:{kind:'rest',id:'rest',minutes:0}};
    visit('chat');sendPreset('今天加班，把训练挪到明天');break;
  case 'adjustDemo':
    demoReset();visit('chat');sendPreset('晚餐吃了一碗米饭和一个鸡蛋和100克西兰花');mealBatch.time='18:30';batchCommit();
    sendPreset('米饭只吃了半碗');break;
  case 'atlas':switchFeature('sports');moveLibrary();break;
  case 'desk':switchFeature('sports');showClass('sitfive');break;
  case 'choice':openDietAt(today());swapMode(2,'canteen');break;
  case 'remind':visit('chat');setReminders();if(!$('on_buddy').checked)$('on_buddy').click();break;
  case 'drafts':
    demoReset();visit('chat');sendPreset('昨天晚餐吃了半碗米饭和一份西兰花');shut();
    sendPreset('加餐吃了一个苹果');shut();openMealInbox();break;
  case 'height': window.jumpTo('onboard');beginPurpose('loss');break;
  case 'set':if(indoorLive?.kind==='gym')drawGym();else{indoorLive=null;state.sfLive=null;startGym(0)}break;
  case 'weigh':openBodyLog();break;
  case 'onboard':demoReset();state={...appDefaults,meals:[],exercise:[],body:[],messages:[],goal:0,useGoal:'',guide:null};visit('today');break;
  case 'week':window.previewAI=false;guideSetup();break;
  case 'cycle':window.previewAI=true;guideSetup();break;
  case 'series':switchFeature('sports');allSeries();break;
  case 'score':visit('mine');shareActivity('o2');break;
  case 'lesson':setSportMode('lesson');visit('sports');break;
  case 'play':if(indoorLive?.kind==='lesson')resumeLive();else{indoorLive=null;state.sfLive=null;startLesson('light',15,today())}break;
  case 'motionFocus':demoReset();state.focusReminder=true;
    for(const n of [2,3])state.meals.push(...guideMeal(state.guide,today(),n).items.map(it=>({...newMeal(it,n,'',state.guide.times[n]),fromGuide:true})));
    state.meals.push(...guideMeal(state.guide,today(),3).items.map(it=>newMeal(it,3,'','20:30')));
    state.goal=Math.max(1200,energy(today())-128);
    save();visit('today');focusChoices();break;
  case 'liveMap':demoReset();setSportMode('outdoor');visit('sports');streetDemo.start();break;
  case 'pastMap':demoReset();setSportMode('outdoor');visit('sports');streetDemo.history();break;
  case 'outdoor':setSportMode('outdoor');visit('sports');break;
  case 'gym':setSportMode('gym');visit('sports');break;
  case 'meal':openDietAt(today());openGuideMeal(2);break;
  case 'multi':openDietAt(today());newBasket(2);if(drawer==='basketSearch'){$('basketQuery').value='半碗米饭、两个鸡蛋、100 克西兰花、荷叶烤鱼';drawMatches()}break;
  case 'recorded':openDietAt(today());openGuideMeal(1);break;
  case 'resume':
    if(!indoorLive){state.workoutVoice=false;startLesson('light',15,today());indoorLive.used=78;timerPulse();liveMinimize()}
    visit('today');break;
  case 'settings':visit('mine');settings();break;
  case 'stats':visit('mine');insightHub();break;
  case 'medals':visit('mine');medalHub();break;
  default:switchFeature(k);
 }
};
render();
`;
export const frame = get('index.html')
  .replace(/<link rel="preload"[^>]*>/g, '')
  .replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/, '')
  .replace(
    /<link rel="stylesheet" href="([^"]+)"\s*\/?>/g,
    (_, f) =>
      '<style>' +
      get(f).replace(/url\(([^)]+)\)/g, (_, src) =>
        f.startsWith('vendor/') ? 'none' : 'url(' + data(src.trim().replace(/^["']|["']$/g, '')) + ')'
      ) +
      '</style>'
  )
  .replace(
    '</head>',
    '<style>html,.flow-scroll,#sheet{scrollbar-width:none}::-webkit-scrollbar{width:0}body{font-family:"Microsoft YaHei",sans-serif}</style></head>'
  )
  .replace('<script src="foods.js">', () => vars + '<script src="foods.js">')
  .replace(/<script src="([^"]+\.js)"><\/script>/g, (_, file) => {
    let src = get(file);
    if (file === 'outdoor.js') {
      src = src
        .replace(
          'if (!bridge?.startTrack)',
          'if (!bridge && window.streetDemo) return streetDemo.start(options);if (!bridge?.startTrack)'
        )
        .replace('GPS 距离与路线', '模拟距离与路线');
    }
    if (file === 'core.js') {
      src = src
        .replace(/localStorage\.getItem\(\s*["']daily-journal["']\s*\)/, 'null')
        .replace(/localStorage\.setItem\(\s*["']daily-journal["']\s*,\s*blob\s*\)/, 'void 0');
      if (/localStorage\.(getItem|setItem)/.test(src)) throw Error('The preview must not touch saved data.');
    }
    return '<script>' + src.replace(/<\/script/gi, '<\\/script') + '\n</script>';
  })
  .replace('</body>', () => '<script>' + init + '</script></body>');
fs.writeFileSync('dev/checks/frame.html', frame);
