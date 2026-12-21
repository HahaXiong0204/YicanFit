export default async function testEdges({ run, check, delay, size, errs }) {
  await run(
    `window.g=()=>state.guide;window.once=(code)=>{demoReset();return eval(code)};state.workoutVoice=false;window.sess=()=>state.exercise.at(-1);window.f=()=>nutritionDay(today());window.t=(i=0)=>trainingOn(shift(today(),i))`
  );
  await check(
    `(()=>{const out=[]; for(const k in seriesDB){const plan=seriesDB[k]; for(let i=0;i<plan.span;i++){const w=buildWeek(k,i); if(w.length!==7||w.some(x=>x&&(!x.minutes||x.kind==='lesson'&&!getClass(x.id))))out.push([k,i]);}}return !out.length})()`,
    '8 programs, all 27 weeks have valid days and lessons'
  );
  await check(
    `JSON.stringify(runPattern.map((s,w)=>[0,1,2].map(n=>legTotal(runLegs(w,n))/60)))===JSON.stringify([[28.5,28.5,28.5],[29,29,29],[25,25,25],[31.5,31.5,31.5],[31,31,30],[34,33,35],[35,35,35],[38,38,38],[40,40,40]])`,
    'all 27 NHS walk-run durations'
  );
  await run(
    `window.mealBefore=JSON.stringify(f());allSeries();seriesPreview('road',0);confirmSeries('road',0,today());applySeries('road',0,today());`
  );
  await check(
    `t().minutes===28.5&&t(1).kind==='rest'&&t(60).minutes===40&&!t(63).legs&&JSON.stringify(f())===mealBefore`,
    'calendar dates and meal preservation'
  );
  await run(`trainingLand(today());outdoorDraft.quiet=true;beginTrack();indoorLive.used=301;timerPulse()`);
  await check(
    `indoorLive.target===1710&&$('timerProgress').innerText.includes('轻松跑')`,
    'timed run stage after warm-up'
  );
  await run(
    `indoorLive.used=376;timerPulse();window.hint=$('timerProgress').innerText;togglePause();restoreLive();resumeLive()`
  );
  await check(
    `hint.includes("步行")&&indoorLive.paused&&indoorLive.legs.length===17`,
    'timed walk recovery and resume'
  );
  await run(`indoorLive.used=1711;finishIndoor();commitSession()`);
  await check(`wasCompleted(t(),[sess()])&&sess().legs.length===17`, 'guided completion');
  await run(`swapTraining(today(),shift(today(),1));seriesPreview('road',1)`);
  await check(`t().kind==='rest'&&t(1).legs.length===17`, 'swap retains interval schedule');
  await run(
    `demoReset();window.tmp='<gpx version="1.1"><trk><name>江畔 &amp; 城市</name><trkseg><trkpt lat="31.2300" lon="121.47"/><trkpt lat="31.231" lon="121.47"/></trkseg><trkseg><trkpt lat="31.40" lon="122.01"/><trkpt lat="31.401" lon="122.01"/></trkseg></trk></gpx>';window.a1=parseTrail(tmp);window.b1=parseTrail(trailXml(a1))`
  );
  await check(
    'b1.metres===222&&JSON.stringify(a1)===JSON.stringify(b1)',
    'GPX round trip with pause segment, escaped names'
  );
  await check(
    `["<gpx/>",tmp.replace("31.2300","95"),tmp.replace("31.2300","oops"),'<!DOCTYPE gpx>'+tmp].every(s=>{try{parseTrail(s);return false}catch{return true}})`,
    'reject malformed tracks'
  );
  await run('routeBook();previewTrailText(tmp);saveTrail();showTrail(0);setTrailDistance(0)');
  await check(
    `outdoorDraft.metres===222&&state.trails[0].path.length===4&&drawer==='sf-setuptrack'`,
    'saved route as distance goal'
  );
  await run(`demoReset();shareActivity('o2',2)`);
  await check(
    `$('sf-poster').toDataURL().startsWith('data:image/png;base64,iVBOR')&&!$('sheet').innerText.includes('121.47')`,
    'shareable scorecard PNG'
  );
  await run(
    `demoReset();healthHub();acceptDeviceValue(today()+'|rhr|62.43');acceptDeviceValue(shift(today(),-1)+'|rhr|88');acceptDeviceValue(today()+'|sleep|99')`
  );
  await check(
    `$('health-rhr').value==='62.4'&&$('health-sleep').value=='7.5'&&!state.vitals[today()].rhr`,
    'health data needs matching day and explicit save'
  );
  await run(
    `demoReset();g().avoid=['dairy','eggs','nuts','beef'];g().diet='mixed';initializeGuide();prepareGuide();window.inputs=planAiInputs()`
  );
  await check(
    `inputs.menu.every(m=>m.choices.every(([i,n])=>!matchesAvoid(guideRecipes[i-1],g().avoid)))&&Array.from({length:55},(_,i)=>nutritionDay(shift(today(),i))).every(v=>v.every(m=>!matchesAvoid(m.recipe,g().avoid)))`,
    'avoid list applied to 55 days and model choices'
  );
  await run(
    `window.validWeek={days:inputs.week.map((w,i)=>({meals:inputs.menu.map((m,s)=>m.choices[(i+s)%m.choices.length][0]),workout:w.workouts[0],minutes:w.durations[0]}))};window.aiTest=validateAiWeek(validWeek,inputs)`
  );
  await check(
    `aiTest.days.length===7&&!validateAiWeek({days:validWeek.days.slice(1)},inputs)&&!validateAiWeek({days:validWeek.days.map(r=>({...r,minutes:999}))},inputs)`,
    'validate AI plan structure and limits'
  );
  await run(
    `demoReset();g().diet='plant';openMealPrefs();prefsDraft.avoid=['soy','nuts','dairy','fish','eggs','beef','chicken','tomato','mush'];saveMealPrefs()`
  );
  await check(
    `drawer!=='mealPrefs'&&g().avoid.length===9&&f().length===4&&f().every(m=>!matchesAvoid(m.recipe,g().avoid)&&!m.items.some(x=>plantExcluded.has(x.name)))&&f()[1].recipe.name!==f()[2].recipe.name`,
    'new plant recipes support all listed exclusions without relaxing any'
  );
  // Simulate a catalogue with just one eligible main course. The app must reject it without modifying data.
  await run(`demoReset();openMealPrefs();prefsDraft.avoid=['soy'];window.originalGuide=JSON.stringify(g());window.allCandidates=guideCandidates;
 try{guideCandidates=(p,s,all)=>s===1?allCandidates(p,s,all).slice(0,1):allCandidates(p,s,all);saveMealPrefs()}finally{guideCandidates=allCandidates}`);
  await check(
    `drawer==='mealPrefs'&&JSON.stringify(g())===originalGuide&&f().length===4`,
    'conflicting choices keep previous plan'
  );
  await run(
    `demoReset();state.trainingDays=[0,1,2,3,4,5,6];window.fixed=Array.from({length:14},(_,i)=>getClass(t(i).id)?.group==='力量')`
  );
  await check(
    `fixed.filter(Boolean).length===4&&fixed.every((x,i)=>!x||!fixed[i+1])`,
    'training days distribute strength workouts'
  );
  await run(
    `demoReset();state.workoutVoice=false;startLesson('light',25,today());indoorLive.used=305;timerPulse();finishIndoor();commitSession()`
  );
  await check(
    '!wasCompleted(t(),[sess()])&&sess().effort.kcal>0&&sess().seconds===301',
    'partial session does not complete goal'
  );
  await run(
    `demoReset();state.workoutVoice=false;startLesson('light',25,today());indoorLive.used=1800;timerPulse();commitSession()`
  );
  await check(
    'wasCompleted(t(),[sess()])&&sess().seconds===1500&&sess().effort.kcal>1&&goalFuel()===state.goal',
    'full session logged without food offsets'
  );
  await run(
    `demoReset();jumpTo('onboard');beginPurpose('gain');$('guideHeight').value=169;nextMeasure();$('guideAge').value=24;nextMeasure();guideDraft.weight=64;advanceGuideWeight(true);nextMeasure();bookDay(3);window.titleTest=$('.none')||document.querySelector('.sf-draft-class h2').innerText;applyCycle()`
  );
  await check(`titleTest===t(3).title&&state.guide.goal==='gain'`, 'shortcut proposal matches saved day 4');
  await run(
    `demoReset();guideSetup();guidePrefsStep();document.querySelector('.sf-avoid .sf-pill').click();applyGuidePrefs();nextMeasure();applyCycle()`
  );
  await check(`g().avoid.includes('dairy')&&g().times.length===4`, 'meal preferences survive save');
}
