const launch = `
window.first=s=>document.querySelector(s);
window.tap=s=>{const el=first(s);if(!el||el.disabled)throw Error('not actionable '+s);el.click()};
window.fill=(id,n)=>{$(id).value=n;$(id).dispatchEvent(new Event('input',{bubbles:true}))};
window.setupStep=(id,n)=>{fill(id,n);tap('.flow-footer .sf-cta')};
window.reopen=()=>{shut();state=JSON.parse(storedState);guideDraft=undefined;indoorLive=null;mealBatch=null;restoreBasket();resetPlanJob();visit('today')};
window.runTestSession=()=>{demoReset();state.workoutVoice=false;tap('.sf-play');indoorLive.used=78;timerPulse();liveMinimize()};
`;
async function exercise({ run, check, shot }) {
  await run(launch + 'runTestSession()');
  await check(
    `first('.sf-play').innerText.includes('继续训练')&&!first('.sf-resume')&&!$('page').innerText.includes('开始训练')`,
    'home shows one resume instead of a second conflicting start'
  );
  await shot('dev/checks/ux-resume.png');
  await run(`tap('.sf-play')`);
  await check(
    `drawer==='sf-player'&&indoorLive.paused&&liveElapsed()>=78`,
    'resume opens the same paused session safely'
  );
  await run(`liveMinimize();tap('.agenda-work .sf-title button')`);
  await check(`!!first('.sf-resume')&&!first('.sf-course-go')`, 'no conflicting play on active calendar');
  await run(
    `tap('.sf-resume');togglePause();indoorLive.used=1800;timerPulse();commitSession();shut();switchFeature('today')`
  );
  await check(
    "first('.sf-hero').innerText.includes('查看运动记录')",
    'finish replaces launch with actual record'
  );
  await run(`tap('.sf-play')`);
  await check(
    "drawer==='sf-record'&&$('sheet').innerText.includes('25:00')",
    'day opens the completed session record'
  );
  await run(
    `goBack();dateToPlan(shift(today(),15));tap('.hub-header button');tap('.agenda-root [onclick^="openDietAt"]')`
  );
  await check(
    `tab==='diet'&&guideDate()===shift(today(),15)&&!first('.sf-food-actions')`,
    'selected date crosses month and tab, no future logging'
  );
  await run(`tap('.hub-header button');tap('.agenda-work .sf-title button')`);
  await check(
    `tab==='plans'&&guideDate()===shift(today(),15)`,
    'selected meal day leads back to matching training day'
  );
}
async function food({ run, check, shot }) {
  await run(
    `demoReset();state.meals=[newMeal(estimate(foodIndex('香蕉'),100),1)];save();switchFeature('diet');openGuideMeal(1);recordGuideMeal(1)`
  );
  await check(
    `drawer==='mealList'&&energy(today())===89&&state.meals.length===1`,
    'manual meal cannot be counted again by tapping the plan'
  );
  await run(`openGuideMeal(1)`);
  await check(
    `!$('guideG0')&&first('.actual-recap').innerText.includes('89')`,
    'plan amounts become read-only beside actual record'
  );
  await shot('dev/checks/ux-logged.png');
  await run(`tap('.meal-actions .sf-cta');tap('.foodrow');fill('grams',150);commitMeal()`);
  await check(
    `drawer==='mealList'&&state.meals[0].g===150&&state.meals.length===1`,
    'edit quantity returns to the meal without duplicate items'
  );
  await run(`tap('.foodrow');confirmRemove();tap('.danger');tap('.undoAction')`);
  await check(`state.meals[0].g===150`, 'delete can be undone');
  await run(`openGuideMeal(2);fill('guideG0',75);tap('.meal-actions .sf-cta');tap('.undoAction')`);
  await check(
    `state.meals.length===1&&meals()[0].slot===1`,
    'undo affects only the planned meal just logged'
  );
  await run(
    `openGuideMeal(2);tap('.meal-actions .sf-soft');queueFood(foodIndex('鸡蛋'),50);queueFood(foodIndex('牛奶'),160);addQueue();batchCommit();tap('.undoAction')`
  );
  await check(
    `state.meals.length===1&&!state.mealDraft`,
    'undo grouped food basket without touching older entries'
  );
}
async function planning({ run, check, shot }) {
  await run(
    `jumpTo('height');setupStep('guideHeight',167);setupStep('guideAge',29);reopen();tap('.sf-play')`
  );
  await check(
    `drawer==='guideBody'&&guideDraft.age===29&&guideDraft.height===167`,
    'resume initial setup after process loss'
  );
  await run(`setupStep('guideWeightNumber',70)`);
  await check(
    `drawer==='sf-cycle'&&document.querySelectorAll('.cycle-edit').length===3`,
    'goal, equipment and meal preferences available on cycle screen'
  );
  await shot('dev/checks/ux-cycle.png');
  await run(
    `tap('.cycle-edit:nth-child(2)');document.querySelector('input[name=gymAccess][value=gym]').click();applyGuideEquipment()`
  );
  await check(`drawer==='sf-cycle'&&guideDraft.gym==='gym'`, 'editing equipment returns to duration');
  await run(
    `tap('.cycle-edit:nth-child(3)');document.querySelector('input[name=gRoutine][value=takeout]').click();applyGuidePrefs();nextMeasure();applyCycle()`
  );
  await check(
    `!state.firstSetup&&!!state.guide.cycle&&state.guide.routine==='takeout'&&state.guide.gym==='gym'`,
    'applied plan uses explicit workday and gym settings'
  );
  await run(`window.plans=[];sendPlanChunk=(raw,id)=>plans.push({input:JSON.parse(raw),id});
 window.reply=i=>{const {id,input}=plans[i];nativeEvent('planAiResult',JSON.stringify({id,week:{days:input.week.map((w,j)=>({date:w.date,workout:w.workouts[0],minutes:w.durations[0],meals:input.menu.map((m,k)=>m.choices[(j+k)%m.choices.length][0])}))}}))};
 window.old=JSON.stringify(state.guide);jumpTo('cycle');setupStep('cycleWeeks',5);reply(0);goBack();reply(1)`);
  await check(
    `state.cyclePause?.cycle.days.length===14&&drawer==='sf-cycle'&&!planJob&&JSON.stringify(state.guide)===old`,
    'pause keeps only validated weeks, stale results do not replace active plan'
  );
  await run(`reopen();switchFeature('plans');tap('[onclick="openSavedDraft()"]')`);
  await check(
    `first('.sf-cta').innerText.includes('第 3 周')&&plans.length===2`,
    'saved AI draft visible after restart without silent requests'
  );
  await run(`nextMeasure();reply(2);reply(3)`);
  await check(
    `plans[2].input.firstWeek===3&&plans[3].input.firstWeek===5&&planJob.complete&&planJob.cycle.days.length===35`,
    'resume starts at week 3 and generates 5 full weeks'
  );
  await run(
    `applyCycle();state.meals.push(newMeal(estimate(foodIndex('牛奶'),100),1));save();reopen();switchFeature('plans');planActions();tap('[onclick="offerRestorePlan()"]');tap('.sf-cta')`
  );
  await check(
    `JSON.stringify(state.guide)===old&&state.meals.length===1&&!state.previousPlan&&!state.cyclePause`,
    'rollback restores plan, keeping new logs'
  );
}
async function realLife({ run, check, shot }) {
  await run(
    `demoReset();state.meals=[];state.stars=[];switchFeature('diet');newBasket(0);queueFood(foodIndex('牛奶'),180);queueFood(foodIndex('鸡蛋'),55);goBack()`
  );
  await check(
    `drawer==='batch'&&mealBatch.rows.length===2&&JSON.parse(storedState).mealDraft.rows.length===2`,
    'multiple food choices survive the Android back button'
  );
  await run(`goBack();reopen();switchFeature('diet')`);
  await check(
    `mealBatch.rows.length===2&&$('page').innerText.includes('继续核对早餐')`,
    'basket draft survives restart'
  );
  await run(
    `discardBasket();newBasket(1);fill('basketQuery','豆乳杯');basketCustom();fill('bcG','100');fill('bcK',200);fill('bcp',5);fill('bcc',25);fill('bcf',9);fill('bcG',120);batchUseCustom(0);batchCommit()`
  );
  await check(
    `state.meals[0].name==='豆乳杯'&&state.meals[0].k===240&&state.meals[0].p===6&&state.meals[0].c===30&&state.meals[0].f===10.8`,
    'custom meal scales known nutrients and energy with its weight'
  );
  await run(`editMeal(state.meals[0].id);fill('grams',50);fill('customK',90);fill('grams',100);commitMeal()`);
  await check(
    `meals()[0].k===180&&meals()[0].p===5&&meals()[0].c===25&&meals()[0].f===9`,
    'manual calorie correction becomes a stable reference during editing'
  );
  await run(
    `shut();window.earlier=shift(today(),-1);Object.assign(state.meals[0],{day:earlier,time:'01:41',order:{name:'Test',cost:'12'},photo:'old.png'});state.meals.push({...newMeal(estimate(foodIndex('鸡蛋'),55),1),day:earlier});save();newBasket(1)`
  );
  await check(
    `!!first('.recent-meal')&&searchDatabase('',1).ids.length===0`,
    'reuse yesterday’s meal without making it a favorite'
  );
  await shot('dev/checks/ux-reuse.png');
  await run(`tap('.recent-meal button');basketUnits(0);fill('portionG',150);changePortion(0);batchCommit()`);
  await check(
    `meals().length===2&&meals()[0].day===today()&&meals()[0].k===270&&meals()[0].p===7.5&&!meals()[0].order&&!meals()[0].photo&&meals(earlier)[0].k===180`,
    'repeat meal creates editable portions without reusing receipts or photos'
  );
  await run(`newBasket(1)`);
  await check(`!first('.recent-meal')`, 'no repeat shortcut when intake is already recorded');
  await run(`demoReset();switchFeature('diet');openGuideMeal(2);fill('guideG0','');recordGuideMeal(2)`);
  await check(
    `drawer==='guideMeal'&&$('guideEnergy').textContent.includes('核对')&&!meals().some(x=>x.slot===2)`,
    'an empty ingredient amount cannot silently become zero'
  );
  await run(`shut();dateToPlan(earlier);openSportLog(earlier);setupStep('minutes',23)`);
  await check(
    `!drawer&&movesOn(earlier).some(x=>x.minutes===23)&&!movesOn(today()).some(x=>x.minutes===23)`,
    'backfill exercise under the selected past date'
  );
  await run(
    `switchFeature('diet');switchFeature('mine');settings();homeShortcuts();if(!state.pinWater)tap('[role="switch"]')`
  );
  await check(
    `day===today()&&state.pinWater&&first('[role="switch"]').getAttribute('aria-checked')==='true'&&$('page').inert&&$('nav').inert`,
    'settings use today and prevent taps behind dialogs'
  );
  await run(`goBack();goBack()`);
  await check(
    `!drawer&&!$('sheet').childElementCount&&!$('page').inert&&!$('nav').inert`,
    'closing a sheet clears obsolete fields and releases the background'
  );
  await run(`switchFeature('today')`);
  await check(
    `!!first('.water-shortcut .habit-add')&&first('.water-shortcut').innerText.includes('饮水')`,
    'home shortcut is applied immediately'
  );
  await run(
    `demoReset();lastToday=earlier;day=earlier;guideDayOffset=-4;window.selected=guideDate();openSportLog(earlier);nativeEvent('resume','')`
  );
  await check(
    `day===earlier&&guideDate()===selected&&!!$('minutes')`,
    'midnight does not retarget an open log'
  );
  await run(`shut();syncDay()`);
  await check(
    `lastToday===today()&&day===today()&&guideDate()===selected`,
    'midnight rolls today forward without moving an explicit date'
  );
  await run(
    `demoReset();lastToday=earlier;guideDayOffset=0;day=earlier;photoPending=true;syncDay();nativeEvent('photoReady','local-test');syncDay()`
  );
  await check(
    `mealBatch.day===earlier&&lastToday===earlier`,
    'returning from camera keeps the original date'
  );
  await run(`discardBasket();syncDay();demoReset()`);
}
async function draftCases({ run, check }) {
  await run(
    `reopen();window.plans=[];jumpTo('cycle');setupStep('cycleWeeks',5);reply(0);window.pausedDraft=JSON.parse(storedState).cyclePause`
  );
  await check(
    `pausedDraft.cycle.days.length===14&&planJob.pending`,
    'valid weeks persist before an interruption'
  );
  await run(
    `reopen();reply(1);switchFeature('plans');window.currentDraft=state.cyclePause.profile;window.priorAvoid=state.guide.avoid;state.guide.avoid=['花生']`
  );
  await check(
    `!pausedFor(currentDraft)&&!pendingSetup()`,
    'new dietary exclusions invalidate earlier drafts'
  );
  await run(
    `state.guide.avoid=priorAvoid;openSavedDraft();nextMeasure();Object.defineProperty(document,'hidden',{value:true,configurable:true});reply(2);delete document.hidden`
  );
  await check(
    `plans.length===3&&state.cyclePause.cycle.days.length===28&&!planJob&&drawer==='sf-cycle'`,
    'backgrounding preserves the current block and stops further AI requests'
  );
  await run(
    `demoReset();jumpTo('cycle');setupStep('cycleWeeks',3);window.finalRequest=plans.length-1;window.previewAI=false;reply(finalRequest)`
  );
  await check(
    `!planJob&&!state.cyclePause&&drawer==='sf-cycle'`,
    'a reply after changing providers cannot update a draft'
  );
  await run(`demoReset()`);
}
async function foodText({ run, check, shot }) {
  await run(
    `demoReset();state.meals=[];newBasket(1);fill('basketQuery','半碗米饭、两个鸡蛋、100 克西兰花、荷叶烤鱼')`
  );
  await check(
    `document.querySelectorAll('.parsed-item').length===4&&$('basketFoot').innerText.includes('1 项待确认')&&$('customDishAction').hidden`,
    'multi-dish input visibly preserves an unrecognized item'
  );
  await shot('dev/checks/ux-text.png');
  await run(`tap('#basketFoot button');batchCommit()`);
  await check(
    `drawer==='batchDetail'&&!state.meals.length&&mealBatch.rows.map(x=>x.g).join()=='75,100,100,100'`,
    'meal must be reviewed, unmatched foods cannot be silently skipped'
  );
  await run(`batchCustom(3);fill('bcG',100);fill('bcK',126);batchUseCustom(3);batchCommit()`);
  await check(
    `meals().length===4&&meals().every(x=>x.mealGroup===meals()[0].mealGroup)&&meals()[3].name==='荷叶烤鱼'`,
    'custom dish and known ingredients save as one meal'
  );
  await run(`tap('.undoAction')`);
  await check(`meals().length===0`, 'one undo reverses a multi-item meal');
  await check(
    `['鹰嘴豆','希腊酸奶','芦笋','藜麦','莲藕','鸡腿','鸡翅','五花肉','鳕鱼','金针菇','豌豆','蛋黄酱','小米饭','油豆腐','樱桃','车厘子'].every(q=>searchDatabase(q).ids.length>0)&&indexes.length>=265`,
    'Chinese labels and aliases resolve to catalog records'
  );
  await check(
    `readMealText('莲藕半斤，200g鹰嘴豆+鸡腿三两').map(x=>x.g).join()==='250,200,150'&&readMealText('一瓶牛奶、3个米饭').every(x=>x.idx==null)`,
    'weighed food units work and questionable portions stay pending'
  );
  await run(`newBasket(1);fill('basketQuery','100克莲藕、100克希腊酸奶');fill('basketQuery','西红柿炒蛋')`);
  await check(
    `!$('customDishAction').hidden&&!first('.parsed-item')&&$('foodList').innerText.includes('番茄炒蛋')`,
    'compound dish names and single-food search stay intact'
  );
  await run(`demoReset()`);
}
async function trackCases({ run, check }) {
  await run(
    `demoReset();trackSetup('run');window.switchTrail=()=>first('.sf-option');window.runLogQA={id:'gps-test',mode:'run',metres:32.7,seconds:36,signal:'已暂停',started:Date.now(),day:today(),paused:true,path:[],laps:[]}`
  );
  await check(
    `switchTrail().getAttribute('aria-checked')==='true'&&first('.sf-switch').offsetWidth>=40`,
    'GPS option is visible and announces its initial state'
  );
  await run(`switchTrail().click()`);
  await check(
    `outdoorDraft.manual&&switchTrail().getAttribute('aria-checked')==='false'&&!$('sheet').innerText.includes('语音播报')`,
    'timer mode hides options that require GPS'
  );
  await run(`switchTrail().click();showTrack(runLogQA);window.paceShown=trackRate(runLogQA)[0]`);
  await check(
    `first('.sf-giant').innerText.includes('米')&&first('.sf-stats').innerText.includes(paceShown)`,
    'short GPS segments use metre units and a measured pace'
  );
  await run(`trackReview(runLogQA)`);
  await check(
    `pendingReport.metres===32.7&&first('.sf-stats').innerText.includes(paceShown)`,
    'pace in the summary is consistent with the run before rounding'
  );
  await run(`window.bikeQA={...runLogQA,metres:1000,seconds:200,mode:'cycle'};trackReview(bikeQA)`);
  await check(
    `first('.sf-stats').innerText.includes('均速')&&first('.sf-stats').innerText.includes('km/h')&&trackRate(bikeQA)[0]===18`,
    'cycling keeps speed units in its summary'
  );
  await run(`demoReset()`);
}
export default async function main(api) {
  await api.size(390, 844);
  await exercise(api);
  await food(api);
  await foodText(api);
  await realLife(api);
  await planning(api);
  await draftCases(api);
  await trackCases(api);
}
