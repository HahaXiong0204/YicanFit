import fs from 'node:fs';
import { frame } from './bundle.mjs';
const groups = [
  [
    '今天和接下来的安排',
    [
      ['overview', '今日总览'],
      ['tomorrow', '明天的安排'],
      ['month23', '展开月历'],
      ['dailyMotion', '运动消耗'],
      ['drink', '饮水计划'],
      ['drinkSetup', '每日提醒'],
      ['smoke', '戒烟记录'],
      ['diet', '饮食详情'],
    ],
  ],
  [
    '去运动',
    [
      ['sports23', '今日训练'],
      ['lesson', '居家跟练'],
      ['outdoor', '跑步骑行'],
      ['gym', '力量训练'],
      ['more', '运动工具'],
      ['liveMap', '健走实时地图'],
    ],
  ],
  [
    '搭子、运动记录与专注',
    [
      ['pastMap', '运动路线回看'],
      ['motionFocus', '运动专注'],
      ['today', '回到今天'],
      ['chat', '找搭子聊聊'],
      ['riceRoll', '聊天记早餐'],
      ['buddyDemo', '一句话换训练'],
      ['cameraDemo', '模拟拍照记餐'],
      ['postponeDemo', '加班顺延训练'],
      ['adjustDemo', '饭后改分量'],
      ['drafts', '多餐草稿'],
      ['remind', '三餐提醒'],
    ],
  ],
  [
    '运动与饮食',
    [
      ['atlas', '动作库'],
      ['desk', '工位 5 分钟'],
      ['choice', '食堂选餐'],
      ['readyMeals', '便利店选餐'],
      ['meal', '一餐详情'],
    ],
  ],
  [
    '计划与回顾',
    [
      ['onboard', '首次设置'],
      ['height', '身高与体重'],
      ['plans', '训练日历'],
      ['cycle', 'AI 周期演示'],
      ['week', '本机编排'],
      ['series', '专项计划'],
      ['medals', '挑战与奖牌'],
      ['stats', '吃练睡回顾'],
      ['score', '成绩卡片'],
      ['settings', '我的设置'],
    ],
  ],
  [
    '更多体验',
    [
      ['play', '动态跟练'],
      ['resume', '继续训练'],
      ['set', '单组训练'],
      ['weigh', '快速记体重'],
      ['multi', '一句话记餐'],
      ['recorded', '计划与实际'],
    ],
  ],
];
const section = ([t, v]) =>
  `<section><h3>${t}</h3><nav>${v.map(([k, n]) => `<button data-jump="${k}">${n}<svg width="16" height="16" viewBox="0 0 16 16"><path d="m5 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>`).join('')}</nav></section>`;
const list =
  groups.slice(0, 2).map(section).join('') +
  '<details><summary>搭子、首次设置和更多体验</summary>' +
  groups.slice(2).map(section).join('') +
  '</details>';
const logo = `<svg viewBox="0 0 32 32" width="32" height="32"><rect width="32" height="32" rx="10" fill="#17222b"/><path fill="#60f3bd" d="M6 19 15 6h7l-5 8h9L14 27h-4l5-8Z"/></svg>`;
const title = '一餐日记-2.3.1-交互预览.html';
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>一餐日记 · 运动和饮食</title>
 <style>
 *{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 60% 25%,#d9f8ee,transparent 64%),#f0f4f6;color:#15232f;font-family:"Microsoft YaHei","PingFang SC",sans-serif}
 main{min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;gap:clamp(38px,7vw,140px);padding:24px}
 aside{width:min(355px,39vw)}header{display:flex;align-items:center;gap:11px;font-weight:800;font-size:19px}header small{font:600 13px Arial;padding:5px 8px;border:1px solid #b9cbd0;color:#667085;border-radius:8px}h1{font-size:clamp(29px,3.3vw,40px);line-height:1.24;letter-spacing:-1.6px;margin:27px 0 23px}h1 i{font-style:normal;color:#0c8266}
 section{margin:18px 0}h3{font-size:12px;font-weight:650;color:#687785;margin:0 0 9px}
 aside{max-height:calc(100dvh - 56px);overflow-y:auto;scrollbar-width:thin;padding-right:7px}summary{font-size:14px;font-weight:600;cursor:pointer;padding:9px 0;color:#14614c}
 @media(prefers-reduced-motion:reduce){button{transition:none!important}}
 nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 button{cursor:pointer;font-family:inherit;font-size:14px;font-weight:600;border:0;background:#ffffffbf;color:#223347;border-radius:13px;display:flex;align-items:center;justify-content:space-between;text-align:left;padding:14px;transition:transform .19s,background .19s,color .19s}
 button svg{color:#719384}button:hover{background:white;transform:translateY(-2px)}button:active{transform:scale(.96)}button[aria-current="true"]{background:#17232d;color:white}button[aria-current="true"] svg{color:#55f9ba}
 figure{border:8px solid #14232b;border-radius:40px;overflow:hidden;box-shadow:0 22px 55px #19363c30,0 2px 2px #18212b2c;background:#f4f5f8;width:411px;height:min(870px,100vh - 48px);height:min(870px,100dvh - 48px);min-height:558px;margin:0;isolation:isolate}
 iframe{width:100%;height:100%;background:#f4f5f8;border:0;display:block}footer{margin-top:24px;display:flex;flex-direction:column;align-items:flex-start;font-size:12px;line-height:1.8;color:#667583}
 footer button{background:none;padding:9px 0;font-size:13px;color:#087656}footer button:hover{background:none}
 @media(max-height:770px){main{padding:14px}h1{font-size:28px;margin:14px 0}section{margin:12px 0}button{padding:10px 12px}footer{margin-top:12px}figure{height:calc(100vh - 28px)}}
 @media(max-width:760px){main{padding:0;width:100%;height:100dvh;min-height:0;display:block}aside{display:none}figure{border:none;width:100%;height:100dvh;min-height:0;border-radius:0;box-shadow:none}}
 </style></head><body><main>
 <aside><header>${logo}一餐日记 <small>2.3.1</small></header><h1>今天的训练和饮食<br><i>一眼看清</i></h1>
 ${list}<footer>使用示例日记和虚构街区，定位、餐照和 AI 均为模拟。<br>真实拍摄、语音和通知请在安卓端体验。<button id="reset">↺　重置示例</button></footer></aside>
 <figure><iframe title="一餐日记" id="app"></iframe></figure></main>
 <script>
 const viewer=document.getElementById('app'),tabs=[...document.querySelectorAll('button[data-jump]')];
 const highlight=k=>tabs.forEach(b=>b.setAttribute('aria-current',String(b.dataset.jump===k)));
 const ui=()=>viewer.contentWindow;
 function jump(k){if(!ui().jumpTo)return;ui().jumpTo(k);highlight(k)}
 document.getElementById("reset").onclick=()=>jump("overview");
 highlight("overview");
 tabs.forEach(t=>t.addEventListener('click',()=>jump(t.dataset.jump)));
 viewer.addEventListener('load',()=>{
  const doc=ui().document;if(!doc.querySelector('#page'))return;
  if(!viewer.dataset.started){viewer.dataset.started='1';const first=location.hash.slice(1);jump(tabs.some(t=>t.dataset.jump===first)?first:'overview')}const mark=()=>{const v=doc.body.dataset.view,d=doc.querySelector('#overlay').hidden?'':doc.querySelector('#sheet').dataset.view;
    const k=({'sf-drink':'drink','sf-drink-config':'drinkSetup','sf-smoke':'smoke','sf-effort':'dailyMotion','sf-running':'liveMap','sf-motion-focus':'motionFocus','sf-record':doc.querySelector('.route-window')?'pastMap':'','batch':doc.querySelector('#sheet h1,#sheet h2')?.innerText.includes('调整')?'adjustDemo':'','sf-atlas':'atlas','mealInbox':'drafts','dailyReminders':'remind','mealSwap':doc.querySelector('.pick-filters')?'readyMeals':'choice','sf-class':'desk','sf-player':'play','guideDetails':'height','guideBody':'height','sf-gym':'set','sf-quickweight':'weigh','sf-series':'series','sf-score':'score','sf-award':'medals','sf-insight':'stats','guideMeal':ui().document.querySelector('.actual-recap')?'recorded':'meal','basketSearch':'multi','sf-settings':'settings','guideSummary':'week','sf-planbook':ui().previewAI?'cycle':'week','sf-cycle':ui().previewAI?'cycle':'week','sf-weekbook':ui().previewAI?'cycle':'week','sf-planDay':ui().previewAI?'cycle':'week'})[d];
    if(k)highlight(k);else if(!d){const current=v==='chat'?(doc.querySelector('.buddy-review')?'riceRoll':doc.querySelector('.swap-calendar')?'postponeDemo':doc.querySelector('.buddy-receipt img')?'cameraDemo':doc.querySelector('.buddy-detail')?'buddyDemo':'chat'):v==='today'&&ui().document.querySelector('.sf-hero')?.innerText.includes('继续训练')?'resume':v==='today'?(doc.querySelector('.mealCal')?'month23':doc.querySelector('.agenda-head h1')?.textContent==='明天'?'tomorrow':'overview'):v==='sports'?(doc.querySelector('.sf-sportTabs button[aria-pressed=true]')?.dataset.sport||'sports23'):v==='purpose'?'onboard':v;highlight(current)}};
  new MutationObserver(mark).observe(doc.querySelector('#page'),{childList:true});new MutationObserver(mark).observe(doc.querySelector('#overlay'),{attributes:true,attributeFilter:['hidden']});
 });
 viewer.srcdoc=${JSON.stringify(frame).replaceAll('<', '\\u003c')};
 </script></body></html>`;
fs.mkdirSync('outputs', { recursive: true });
fs.writeFileSync('outputs/' + title, html);
export { html, title };
