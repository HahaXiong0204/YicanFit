import fs from 'node:fs';
export default async function board({ size, run, call, delay, shot }) {
  fs.mkdirSync('outputs', { recursive: true });
  await size(390, 845, 2);
  const shots = {};
  for (const k of [
    'overview',
    'tomorrow',
    'dailyMotion',
    'drink',
    'drinkSetup',
    'smoke',
    'month23',
    'sports23',
    'chat',
    'postponeDemo',
    'adjustDemo',
    'buddyDemo',
    'cameraDemo',
    'choice',
    'readyMeals',
    'remind',
    'drafts',
    'atlas',
    'desk',
    'multi',
    'recorded',
    'resume',
    'settings',
    'size',
    'set',
    'play',
    'diet',
    'today',
    'plans',
    'lesson',
    'meal',
    'cycle',
    'grid',
    'session',
    'applied',
    'agenda',
    'allmeals',
    'liftday',
    'realLift',
    'liveMap',
    'mapFull',
    'pastMap',
    'motionFocus',
  ]) {
    await run(`demoReset();state.workoutVoice=false;weightUnit='kg'`);
    if (k === 'mapFull') await run("jumpTo('liveMap');routeViewer.handle('all');routeViewer.expand()");
    else if (k === 'size') await run(`guideSetup();guideBodyDetails()`);
    else if (['agenda', 'allmeals', 'liftday', 'realLift'].includes(k)) {
      await run(
        `jumpTo("cycle");guideDraft.gym='gym';guideDraft.goal='gain';guideDraft.cycleWeeks=8;guideDraft.autoWeeks=false;recommendGuide();nextMeasure()`
      );
      for (let n = 0; n < 75 && !(await run('drawer==="sf-planbook"')); n++) await delay(65);
      if (k === 'agenda') await run('bookWeek(0)');
      if (k === 'allmeals') await run('bookWeek(0,false,true)');
      if (k === 'liftday') await run('bookDay(0);document.querySelector(".cycle-course").open=true');
      if (k === 'realLift')
        await run(
          'applyCycle();clearTimeout(toastTimer);$("toast").className="";beginPlannedLift();indoorLive.used=44;gymTick()'
        );
    } else if (['grid', 'session', 'applied'].includes(k)) {
      await run(`jumpTo("cycle");nextMeasure()`);
      for (let n = 0; n < 75 && !(await run('drawer==="sf-planbook"')); n++) await delay(65);
      await run('if(!planJob?.complete)throw Error("cycle preview failed")');
      if (k === 'session') await run('bookDay(15)');
      if (k === 'applied') await run('applyCycle();$("toast").className="";dateToPlan(shift(today(),15))');
    } else await run(`jumpTo('${k}')`);
    if (k === 'play') await run(`indoorLive.used=88;timerPulse()`);
    if (k === 'set') await run(`indoorLive.used=107;changeRep('kg',15);gymTick()`);
    await delay(k === 'cameraDemo' ? 1350 : 426);
    if (k === 'play' || k === 'set' || k === 'realLift') {
      await run(
        `(async()=>{let v=document.querySelector('video');v.pause();v.currentTime=v.duration*${k === 'set' ? 0.38 : 0.25};return true})()`
      );
      await delay(258);
    }
    shots[k] = (await call('Page.captureScreenshot', { format: 'png' })).data;
  }
  await run('demoReset();clearTimeout(toastTimer)');
  async function showBoard(title, tag, items, path) {
    let doc = `<!doctype html><meta charset="UTF-8">
   <style>*{box-sizing:border-box}body{margin:0;padding:42px 46px 40px;color:#142630;font-family:"Microsoft YaHei",sans-serif;background:radial-gradient(ellipse at 22% 0%,#dcf9f0,transparent 53%),#eef2f4}
   header{display:flex;justify-content:space-between;align-items:center;margin:0 3px 32px}
   h1{font-size:30px;font-weight:750;letter-spacing:1px;margin:0;display:flex;gap:14px;align-items:center}h1 span{font-size:24px;font-weight:450;color:#456565;letter-spacing:0}
   header aside{font-size:16px;letter-spacing:1px;color:#536e6d}main{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:28px}
   section{display:flex;align-items:baseline;gap:12px;margin:0 1px 15px}i{font:bold 16px Arial;color:#638778;letter-spacing:1px}
   h2{font-size:19px;margin:0;font-weight:650;letter-spacing:.4px}
   article{border-radius:34px;background:#14252d;padding:6px;box-shadow:0 17px 30px #304f5f19,0 5px 12px #304f5f12}
   img{border-radius:28px;display:block;width:100%;height:auto}</style>
   <header><h1><svg viewBox="0 0 32 32" width="41" height="41"><rect width="32" height="32" rx="10" fill="#17222b"/><path fill="#60f3bd" d="M6 19 15 6h7l-5 8h9L14 27h-4l5-8Z"/></svg>一餐日记 <span> /　${title}</span></h1><aside>${tag}　 ·　 Android 2.3.1</aside></header>
   <main>${items.map(([k, h], n) => `<div><section><i>0${n + 1}</i><h2>${h}</h2></section><article><img src="data:image/png;base64,${shots[k]}"></article></div>`).join('')}</main>`;
    await size(1520, 920, 1.1);
    await run('document.open();document.write(' + JSON.stringify(doc) + ');document.close()');
    await delay(330);
    const h = await run('Math.round(document.body.getBoundingClientRect().height)+8');
    await size(1520, h, 1.1);
    await shot('outputs/' + path + '.png');
  }
  await showBoard(
    '今天的运动和饮食',
    '应用界面 · 示例数据',
    [
      ['overview', '今日总览'],
      ['tomorrow', '点一下看明天'],
      ['sports23', '训练和户外运动'],
      ['drink', '提醒与饮水记录'],
    ],
    '一餐日记-2.3.1-今日与运动'
  );
  await showBoard(
    '按作息安排每一天',
    '应用界面 · 示例数据',
    [
      ['month23', '展开月历选日期'],
      ['dailyMotion', '查看运动消耗'],
      ['drinkSetup', '自定义每日提醒'],
      ['smoke', '戒烟记录与应对'],
    ],
    '一餐日记-2.3.1-日期与习惯'
  );
  await showBoard(
    '运动地图与专注',
    '模拟定位 · 示例街区',
    [
      ['liveMap', '健走实时地图'],
      ['mapFull', '全程与当前位置'],
      ['pastMap', '回看与高德导航'],
      ['motionFocus', '运动专注'],
    ],
    '一餐日记-2.3.1-地图与专注'
  );
  await showBoard(
    '和小团一起吃练',
    '示例日记 · 餐照模拟',
    [
      ['today', '今天的安排'],
      ['buddyDemo', '一句话换课、选餐'],
      ['cameraDemo', '拍照后整餐入账'],
      ['atlas', '按部位找动作'],
    ],
    '一餐日记-2.3.1-搭子'
  );
  await showBoard(
    '临时有变，随时调整',
    '应用界面预览',
    [
      ['chat', '随时开口或拍照'],
      ['postponeDemo', '加班时顺延训练'],
      ['adjustDemo', '米饭只吃了半碗'],
      ['desk', '工位也能练 5 分钟'],
    ],
    '一餐日记-2.3.1-调整与跟练'
  );
  await showBoard(
    '从点餐到记录',
    '应用界面预览',
    [
      ['readyMeals', '便利店也能搭一餐'],
      ['choice', '在食堂按食材挑选'],
      ['drafts', '按日期补记'],
      ['remind', '到点提醒拍照'],
    ],
    '一餐日记-2.3.1-选餐和提醒'
  );
  await showBoard(
    '接着练，顺手记一餐',
    '应用界面预览',
    [
      ['resume', '从暂停的动作继续'],
      ['cycle', '直接调整周期和偏好'],
      ['multi', '一句话录入多道菜'],
      ['recorded', '先看实际，再看计划'],
    ],
    '一餐日记-2.3.1-体验改进'
  );
  await showBoard(
    '按周期安排训练和饮食',
    'AI 交互示例',
    [
      ['cycle', '采用推荐或自定周数'],
      ['grid', '查看整个训练周期'],
      ['session', '点日期看训练和餐单'],
      ['applied', '确认后写入日历'],
    ],
    '一餐日记-2.3.1-计划周期'
  );
  await showBoard(
    '健身房的一周',
    'AI 交互示例',
    [
      ['agenda', '整周训练表'],
      ['allmeals', '整周餐单'],
      ['liftday', '点开查看动作和组数'],
      ['realLift', '从今天的第一组开始'],
    ],
    '一餐日记-2.3.1-每周安排'
  );
  await showBoard(
    '快捷操作',
    '应用界面预览',
    [
      ['size', '填一项身体数据'],
      ['set', '完成当前这一组'],
      ['play', '看动作跟练'],
      ['diet', '查看餐单与摄入'],
    ],
    '一餐日记-2.3.1-界面'
  );
  await showBoard(
    '每天怎么练、怎么吃',
    '应用界面预览',
    [
      ['today', '打开就能练'],
      ['lesson', '选择课程'],
      ['plans', '安排训练和三餐'],
      ['meal', '核对食材和份量'],
    ],
    '一餐日记-2.3.1-运动饮食'
  );
}
