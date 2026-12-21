export default async function agendaTests({ run, check, call, size, shot }) {
  await size(390, 845);
  await run(`
   window.by=s=>document.querySelector(s);
   window.press=s=>{const b=by(s);if(!b||b.disabled)throw Error('Missing action '+s);b.click()};
   window.editValue=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('input',{bubbles:true}))};
   window.sundayClock=class extends Date{
     constructor(...args){super(...(args.length?args:['2026-12-20T15:15:00']))}
     static now(){return new this().valueOf()}
   };
   window.trueDate=Date;
   window.Date=sundayClock; lastToday=today(); demoDay();
   state.guide.start=today();state.guide.manualTraining=true;
   state.motionEdits={[today()]:{kind:'lesson',id:'light',minutes:20}};
   state.meals.forEach(x=>x.day=today());state.body[0].day=today();save();visit('today')
 `);
  await check(
    `$('nav').childElementCount===3&&[...$('nav').children].map(x=>x.getAttribute('aria-label')).join(',')==='今日,运动,我的'`,
    'navigation is limited to Today, Exercise, Me'
  );
  await check(
    `weekday(today())==='周日'&&by('.agenda-week [aria-pressed=true]').nextElementSibling.dataset.date==='2026-12-21'&&by('.agenda-week [aria-pressed=true]').nextElementSibling.innerText.includes('明天')`,
    'Sunday shows Monday immediately to its right'
  );
  await check(
    `['.agenda-work .sf-hero','.habit-pair .water-shortcut','.habit-pair .smoke-shortcut','.agenda-meal-tools','.sf-meal-list','.day-energy','.buddy-home'].every(s=>by(s))`,
    'same-day agenda, actual totals and shortcuts visible together'
  );
  await shot('dev/checks/agenda-sunday.png');
  await run(`press('.agenda-week [data-date="2026-12-21"]')`);
  await check(
    `homeDate()===guideDate()&&homeDate()==='2026-12-21'&&!by('.day-energy')&&!by('.habit-pair')&&!by('.agenda-camera')&&by('.sf-meal-list')&&by('.agenda-work')`,
    'only schedule and planned meals on future dates'
  );
  await run(`press('.agenda-work .sf-title button')`);
  await check(
    `tab==='plans'&&by('.calDays [aria-pressed=true]').dataset.date===homeDate()&&by('.calDays [aria-pressed=true]').nextElementSibling.dataset.date==='2026-12-22'`,
    'overview opens on selected Monday with Tuesday visible'
  );
  await run(`goBack();press('.agenda-root [onclick^="openDietAt"]')`);
  await check(
    `tab==='diet'&&guideDate()==='2026-12-21'&&!by('.sf-food-actions')`,
    'nutrition opens on the selected date'
  );
  await run(
    `goBack();press('.agenda-date');press('[aria-label="下一月"]');press('[data-date="2027-01-10"]')`
  );
  await check(
    `homeDate()==='2027-01-10'&&guideDate()===homeDate()&&!calendarMonth&&by('.agenda-back')`,
    'selecting across a year works and collapses the calendar'
  );
  await run(`press('.agenda-back');press('.agenda-date');goBack()`);
  await check(
    `!calendarMonth&&homeDate()===today()&&tab==='today'`,
    'Android Back collapses an expanded month'
  );
  const strip = await run(
    `(()=>{const r=by('.agenda-week').getBoundingClientRect();return {x:r.x+0.66*r.width,y:r.y+r.height/2}})()`
  );
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  for (const [type, delta] of [
    ['touchStart', 0],
    ['touchMove', -40],
    ['touchMove', -115],
    ['touchEnd', -115],
  ]) {
    await call('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: strip.x + delta, y: strip.y }],
    });
  }
  await call('Emulation.setTouchEmulationEnabled', { enabled: false });
  await check(
    `homeDate()==='2026-12-27'&&guideDate()===homeDate()`,
    'real touch swipe moves exactly seven days without ghost taps'
  );
  await run(
    `by('.agenda-week button[aria-pressed=true]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))`
  );
  await check(
    `homeDate()==='2026-12-28'&&document.activeElement.dataset.date===homeDate()`,
    'keyboard day movement keeps focus'
  );
  await run(`selectHomeDate('2026-12-19')`);
  await check(
    `!by('.water-shortcut')&&!by('.sf-hero')&&by('.agenda-camera')&&day==='2026-12-19'&&by('.day-energy')`,
    'past day permits backfill only, without today controls'
  );
  await run(`
    state.water=[{day:homeDate(),ml:250},{day:homeDate(),ml:125},{day:today(),ml:500}];
    state.quit={date:homeDate(),logs:{[homeDate()]:{clean:true,cigarettes:0}}};
    state.exercise=[];render()
  `);
  await check(
    `by('.habit-recap').innerText.includes('375 ml')&&by('.habit-recap').innerText.includes('已记无烟')&&!by('.habit-recap button')&&by('.agenda-work').querySelectorAll('button').length===1`,
    'past date shows a read-only habit recap and just one backfill button'
  );
  await run(`toggleHomeMonth()`);
  await check(
    `by('.calDays .selected.tracked').getAttribute('aria-label').includes('有记录')`,
    'monthly calendar marks habit-only days'
  );
  await run(`state.pinWater=state.pinSmoke=false;toggleHomeMonth()`);
  await check(
    `!by('.habit-recap')&&!by('.agenda-week .is-logged[aria-pressed=true]')`,
    'hidden habits stay private in history and calendar'
  );
  await run(`goBack();window.Date=trueDate;lastToday=today();demoReset()`);
  await check(
    `dailyEffort(today()).kcal===0&&dailyEffort(today()).known&&energy(today())===Number(by('.day-food-count b').firstChild.data)&&by('.day-move-count b').innerText.startsWith('0')`,
    'unperformed classes and steps add no calories'
  );
  await run(
    `press('.day-move-count');press('.flow-footer button');press('.sf-activity-name');press('[onclick="pickExercise(0)"]');editValue('minutes',20);press('.flow-footer button')`
  );
  await check(
    `state.exercise.at(-1).name==='散步'&&dailyEffort(today()).kcal===63&&state.exercise.at(-1).effort.kg===75&&by('.day-move-count').innerText.includes('63')`,
    'actual manual effort updates home using active METs'
  );
  await run(
    `state.body.push({day:today(),kg:85});state.exercise.push({id:'xtra',day:today(),name:'其他',minutes:15},{id:'same',day:today(),kind:'gym',minutes:20,effort:{kcal:70}});render()`
  );
  await check(
    `dailyEffort(today()).kcal===133&&dailyEffort(today()).missing===1&&by('.day-move-count').innerText.includes('部分')&&state.goal===state.guide.kcal`,
    'actuals counted once with partial estimate and no meal adjustment'
  );
  await run(`press('.day-move-count');press('.sf-effort .sf-row, [data-view="sf-effort"] .sf-row')`);
  await check(`drawer==='sf-record'&&by('.sf-burn')`, 'per-activity estimate is inspectable');
  await run(`goBack()`);
  await check(`drawer==='sf-effort'`, 'activity returns to daily energy details');
  await run(`shut();state.guide.age=65;render()`);
  await check(
    `!dailyEffort(today()).known&&by('.day-move-count b').textContent==='—'`,
    'avoid inappropriate MET estimates for older users'
  );
  await run(`demoReset();state.guide.care='pregnant';render()`);
  await check(
    `!drinkingGoal()&&!dailyEffort(today()).known&&!goalFuel()`,
    'record-only mode does not impose general targets'
  );
  await run(`demoReset();state.meals=[newMeal(estimate(foodIndex('香蕉'),100),0,'','07:25')];render()`);
  await check(
    `by('.agenda-eaten').textContent.includes('香蕉')&&by('.agenda-eaten').textContent.includes('07:25')&&energy(today())===89`,
    'replacement breakfast shows actual name, timestamp and energy'
  );
  await run(`press('.agenda-eaten')`);
  await check(`drawer==='mealList'`, 'actual meal opens for editing');
  await run(`demoReset();press('#nav button[aria-label="运动"]')`);
  await check(
    `by('.training-spotlight .sf-hero-info b').textContent===trainingOn(today()).title&&by('.sf-sportTabs').children.length===4&&!by('.sf-outdoor,.sf-resume')&&document.querySelectorAll('.sport-track').length===4`,
    'single training cover and four outdoor photo shortcuts'
  );
  for (const [i, mode] of ['run', 'walk', 'cycle', 'hike'].entries()) {
    await run(`press('.sport-track:nth-child(${i + 1})')`);
    await check(
      `outdoorDraft.mode==='${mode}'&&!!drawer&&$('sheet').innerText.includes('精确')`,
      mode + ' shortcut opens its own precise-location setup'
    );
    await run(`shut()`);
  }
  for (const [id, target] of [
    ['lesson', '.discover-tools'],
    ['gym', '[onclick="startGym(-1)"]'],
    ['more', '.sf-row'],
    ['outdoor', '.sport-track'],
  ]) {
    await run(`press('[data-sport="${id}"]')`);
    await check(
      `!!by('.sport-body ${target}')&&by('.sf-sportTabs [aria-pressed=true]').dataset.sport==='${id}'&&by('.training-spotlight')`,
      id + ' keeps current training visible'
    );
  }
  await run(`jumpTo('resume');switchFeature('sports')`);
  await check(
    `by('.sf-ongoing .sf-play').innerText.includes('继续训练')&&!by('.sf-resume')&&document.querySelectorAll('.sf-hero').length===1`,
    'active session replaces cover without another start'
  );
  await run(`demoReset();state.guide.sex='';render()`);
  await check(
    `!drinkingGoal()&&drinkingAdvice().includes('1500–1700')`,
    'unspecified category never forces one hydration goal'
  );
  await run(`state.guide.sex='m'`);
  await check('drinkingGoal()===1700', 'male reference');
  await run(`state.guide.level=2`);
  await check('drinkingGoal()===0', 'heavy activity needs a personal reference');
  await run(`demoReset();press('.habit-add')`);
  await check(
    `drunkOn(today())===250&&drinkingGoal()===1500&&by('.water-shortcut b').textContent.includes('250')`,
    'female reference and fast logging'
  );
  await run(`press('.undoAction')`);
  await check(`drunkOn(today())===0`, 'undo one cup');
  await run(
    `press('.water-shortcut .habit-main');press('.drink-cups button:last-child');editValue('drinkMl',375);press('.flow-footer button')`
  );
  await check(
    `drawer==='sf-drink'&&drunkOn(today())===375&&by('.drink-level strong').innerText==='25%'`,
    'custom volume and visual fill match'
  );
  await run(`press('.water-line button');press('.undoAction')`);
  await check(`drunkOn(today())===375`, 'undo removal restores the exact entry');
  await run(
    `press('.drink-alert button');press('#hOn');press('#hQuiet');press('input[name=hEvery][value="60"]');press('.water-presets button:nth-child(2)');press('input[name=hCup][value="350"]');press('input[name=hGoalMode][value=custom]');editValue('hGoal',725)`
  );
  await check(
    `by('#waterPreview').textContent.includes('11 次')&&!by('#waterPreview').textContent.includes('12:00')&&by('#waterPreview').textContent.includes('14:00')`,
    'live schedule skips lunch and includes the end of quiet time'
  );
  await run(`editValue('hQuietEnd','10:00');press('.flow-footer button')`);
  await check(
    `drawer==='sf-drink-config'&&by('#waterPreview').textContent.includes('免打扰')`,
    'invalid quiet window rejected'
  );
  await run(`editValue('hQuietEnd','14:00');presetWaterDays('');press('.flow-footer button')`);
  await check(`drawer==='sf-drink-config'&&!state.hydration`, 'empty weekly pattern cannot save');
  await run(`presetWaterDays('12345');press('.flow-footer button');state=JSON.parse(storedState)`);
  await check(
    `drawer==='sf-drink'&&waterConfig().days.join('')==='12345'&&waterConfig().interval===60&&waterConfig().cup===350&&drinkingGoal()===725`,
    'saved settings and navigation survive reload'
  );
  await check(
    `dateKey(nextWaterTime(waterConfig(),new Date('2026-12-20T16:10:00')))==='2026-12-21'`,
    'weekday reminders roll through Sunday'
  );
  await run(`press('.water-next button')`);
  await check(
    `waterConfig().mutedOn===today()&&waterPaused(waterConfig(),today())&&!waterPaused(waterConfig(),shift(today(),1))`,
    'mute has no effect on tomorrow'
  );
  await run(`press('.water-next button');goBack();press('.habit-add')`);
  await check(
    `drunkOn(today())===725&&waterPaused(waterConfig(),today())&&JSON.parse(waterPayload(waterConfig(),today())).loggedMl===725`,
    'personal cup reaches target and updates the native payload'
  );
  await run(`press('.undoAction')`);
  await check(`!waterPaused(waterConfig(),today())`, 'undo below goal re-enables reminders');
  await run(
    `nativeEvent('reminderTab','water');press('.drink-alert button');editValue('hStart','09:05');nativeEvent('resume','');nativeEvent('reminderTab','water')`
  );
  await check(
    `drawer==='sf-drink-config'&&$('hStart').value==='09:05'`,
    'opening a notification cannot clobber an active editor'
  );
  await run(
    `goBack();goBack();setReminders();press('#on_move');editValue('at_move','18:25');waterSetup();goBack()`
  );
  await check(
    `drawer==='dailyReminders'&&$('on_move').checked&&$('at_move').value==='18:25'`,
    'other unsaved reminder fields survive hydration settings'
  );
  await run(
    `shut();state.schedules={water:'11:25'};delete state.hydration;waterSetup();press('.flow-footer button')`
  );
  await check(
    `state.hydration.on&&waterSlots(waterConfig()).join('')==='11:25'&&!state.schedules.water`,
    'old once-daily reminder migrates without doubling'
  );
  await run(
    `demoDay();press('.smoke-shortcut');press('[onclick="smokeLog()"]');editValue('smokeCount',0);press('.flow-footer button')`
  );
  await check(
    `state.quit.logs[today()].clean&&by('.smoke-shortcut').innerText.includes('已记无烟')`,
    'smoking log status updates only after a real entry'
  );
  await run(`state.pinSmoke=false;state.pinWater=false;save();visit('today')`);
  await check(`!by('.habit-pair')`, 'explicit home visibility preferences are retained');
}
