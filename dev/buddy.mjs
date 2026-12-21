export default async function testCompanion({ run, check, delay }) {
  await run(`
 window.dialog=()=>state.messages.at(-1)?.card;
 window.lastText=()=>state.messages.at(-1)?.text||'';
 window.sayIt=q=>{if(tab!=='chat')visit('chat');$('say').value=q;buddyTyping();sendChat()};
 window.resetBuddy=()=>{demoReset();state.meals=[];state.messages=[];visit('chat');save()};
 window.tapBuddy=(op,i=state.messages.length-1)=>buddyCardTap(i,op);
 window.buddyReload=()=>{shut();state=JSON.parse(storedState);mealBatch=null;restoreBasket();visit('chat')};
 window.pics=[
 {group:12,labels:['rice'],leaders:['rice']},
 {group:9,labels:['boiled egg'],leaders:['boiled egg']},
 {group:2,labels:['broccoli'],leaders:['broccoli']}
 ];
 window.picStart=(camera=true,s=1,path='plan-food.webp')=>{beginPhoto(camera,s);nativeEvent('photoReady',path)};
 window.picFinish=(regions=pics,path='plan-food.webp')=>nativeEvent('photo',JSON.stringify({path,regions}));
 window.picSend=(regions=pics,camera=true,s=1,path='plan-food.webp')=>{picStart(camera,s,path);picFinish(regions,path)};
 window.todayPlan=()=>trainingOn(today());
 window.night=()=>guideMeal(state.guide,today(),2).recipe;
 window.tomorrow=shift(today(),1);
 window.beforePlan=JSON.stringify(todayPlan());
 window.lastIndex=()=>state.messages.length-1;
 `);
  await actions({ run, check });
  await foods({ run, check });
  await photo({ run, check, delay });
  await mealInbox({ run, check });
  await reminders({ run, check });
  await extras({ run, check });
}
async function mealInbox({ run, check }) {
  await run(
    `resetBuddy();sayIt('昨天晚餐吃了120克番茄');shut();window.firstDraft=mealBatch.draftId;nativeEvent('reminderTab','buddy1')`
  );
  await check(
    `document.querySelector('.buddy-cue').innerText.includes('拍照记午餐')&&mealBatch.draftId===firstDraft`,
    'today notification takes precedence over a previous evening draft'
  );
  await run(`beginPhoto(true,1);nativeEvent('photoCancel','');buddyReload()`);
  await check(
    `mealBatch.draftId===firstDraft&&mealBatch.rows[0].g===120`,
    'cancelling capture keeps the earlier draft'
  );
  await run(`picSend(pics,false,1);shut();buddyReload();openMealInbox()`);
  await check(
    `mealDrafts().length===2&&drawer==='mealInbox'&&document.querySelectorAll('#sheet .sf-row').length===2&&!meals().length`,
    'two unfinished meals are available by date after restart'
  );
  await run(`document.querySelectorAll('#sheet .sf-row')[1].click();shut();sayIt('还吃了一个鸡蛋')`);
  await check(
    `mealBatch.draftId===firstDraft&&mealBatch.rows.length===2&&mealBatch.rows[1].g===50&&mealBatch.rows[1].idx===foodIndex('鸡蛋')&&mealDrafts().length===2`,
    'follow-up adds to the selected meal retaining the previous day'
  );
  await run(`batchCommit();buddyReload()`);
  await check(
    `meals(shift(today(),-1)).length===2&&mealBatch.slot===1&&mealDrafts().length===1&&mealBatch.path==='plan-food.webp'`,
    'saving a draft only advances the other draft'
  );
  await run(`picSend(pics,true,1,'meal2.webp');shut();visit('today')`);
  await check(
    `mealDrafts().length===2&&!meals().length&&document.querySelector('.buddy-talk')`,
    'same meal photos are not silently auto-counted and chat remains accessible'
  );
  await run(
    `document.querySelector('.buddy-talk').click();openMealInbox();reviewMealDraft(mealBatch);discardBasket();buddyReload()`
  );
  await check(
    `mealDrafts().length===1&&mealBatch.path==='plan-food.webp'&&tab==='chat'`,
    'discarding one draft retains the other'
  );
  await run(`picSend(pics,true,2,'dinner.webp');buddyReload()`);
  await check(
    `meals().length===3&&meals().every(x=>x.slot===2)&&mealDrafts().length===1&&mealBatch.slot===1`,
    'an unrelated earlier draft does not block automatic dinner logging'
  );
  await run(`newBasket(0);leaveSearch();buddyReload()`);
  await check(
    `mealBatch.path==='plan-food.webp'&&mealDrafts().length===1`,
    'leaving empty food search preserves older drafts'
  );
}
async function actions({ run, check }) {
  await run(`demoReset();document.querySelector('.buddy-home').click()`);
  await check(
    `tab==='chat'&&$('nav').hidden&&!!$('say')&&document.querySelectorAll('.buddy-welcome .sf-row').length===3`,
    'home opens a focused companion with one conversation field'
  );
  await run(`$('say').value='稍后发送';buddyTyping();render();goBack()`);
  await check(`tab==='today'&&!$('nav').hidden`, 'Android back from chat goes back to home');
  await run(
    `visit('chat');$('say').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}))`
  );
  await check(
    `$('say').value==='稍后发送'&&!state.messages.length`,
    'draft survives refresh and IME composition Enter does not send'
  );
  await run(`resetBuddy();sayIt('今天只有十五分钟，改成室内练')`);
  await check(
    `todayPlan().minutes===15&&todayPlan().kind==='lesson'&&quietClass(getClass(todayPlan().id))&&dialog().status==='applied'&&$('say').value===''`,
    'explicit indoor request changes the actual workout and clears input'
  );
  await run(`window.switched=todayPlan().id;buddyReload();tapBuddy('view')`);
  await check(
    `classDraft.id===switched&&classDraft.n===15&&classDraft.d===today()`,
    'persisted chat workout opens the updated class at the right duration'
  );
  await run(`shut();sayIt('改成十分钟')`);
  await check(
    `todayPlan().minutes===10&&todayPlan().id===switched`,
    'changing just the duration keeps the same course'
  );
  await run(`tapBuddy('undo');`);
  await check(
    `todayPlan().minutes===15&&todayPlan().id===switched`,
    'undo restores previous manual duration'
  );
  await run(`tapBuddy('undo',1)`);
  await check(
    `JSON.stringify(todayPlan())===beforePlan`,
    'undo restores original plan, including removal of manual override'
  );
  await run(`resetBuddy();sayIt('推荐一个5分钟坐着练的运动')`);
  await check(
    `dialog().status==='preview'&&dialog().choice.minutes===5&&getClass(dialog().choice.id).ids.every(x=>x.startsWith('sit'))&&JSON.stringify(todayPlan())===beforePlan`,
    'a suggestion is a preview for a seated class, never a write'
  );
  await run(`window.oldId=dialog().choice.id;sayIt('再换一个')`);
  await check(
    `dialog().choice.id!==oldId&&dialog().choice.minutes===5`,
    'second suggestion preserves constraints and changes lesson'
  );
  await run(`sayIt('就这个')`);
  await check(
    `todayPlan().id===dialog().choice.id&&todayPlan().minutes===5`,
    'confirming the suggested workout applies it'
  );
  await check(
    `state.messages.filter(m=>m.card?.status==='applied').length===1&&document.querySelectorAll('.buddy-btn[onclick*="undo"]').length===1`,
    'accepting with a message keeps just one undo control'
  );
  await run(`resetBuddy();sayIt('今天不练了')`);
  await check(
    `todayPlan().kind==='rest'&&dialog().status==='applied'`,
    'skipping an exercise means a rest day, not a past workout'
  );
  await run(`resetBuddy();sayIt('今天没有运动，今天不想练了，可以休息吗？')`);
  await check(
    `dialog().status==='preview'&&JSON.stringify(todayPlan())===beforePlan`,
    'rest question is offered without modifying the plan'
  );
  await run(`resetBuddy();sayIt('明天改成健身房练下肢，25分钟')`);
  await check(
    `trainingOn(tomorrow).id==='lift:6'&&trainingOn(tomorrow).kind==='gym'&&JSON.stringify(todayPlan())===beforePlan`,
    'gym lower body targets only tomorrow'
  );
  await run(`sayIt('今天改成休息');buddyReload()`);
  await check(
    `todayPlan().kind==='rest'&&todayPlan().minutes===0&&trainingOn(tomorrow).id==='lift:6'`,
    'rest one day leaves tomorrow untouched'
  );
  await run(`sayIt('撤销')`);
  await check(`JSON.stringify(todayPlan())===beforePlan`, 'conversational undo works after re-opening');
  await run(`sayIt('改成20分钟的室内单车')`);
  await check(
    `todayPlan().kind==='track'&&todayPlan().id==='spin'&&todayPlan().minutes===20`,
    'indoor bike connects to the real timer'
  );
  await run(
    `resetBuddy();sayIt('如果今天只有10分钟，改成室内练好吗？');sayIt('今天不要调整运动计划');sayIt('每天帮我改成跑步');sayIt('昨天改成跑步');sayIt('膝盖疼，今天改成力量运动');sayIt('吃多了，帮我安排运动补偿')`
  );
  await check(
    `JSON.stringify(todayPlan())===beforePlan&&!state.motionEdits`,
    'questions, negation, past, multiple dates, discomfort and compensation do not change workouts'
  );
  await run(
    `resetBuddy();sayIt('推荐10分钟拉伸');editTraining(today(),'lesson','coreup',18);tapBuddy('use')`
  );
  await check(
    `todayPlan().id==='coreup'&&todayPlan().minutes===18`,
    'older suggestion cannot overwrite later manual workout'
  );
  await run(`resetBuddy();sayIt('换成10分钟有氧');editTraining(today(),'lesson','core',20);tapBuddy('undo')`);
  await check(`todayPlan().id==='core'&&todayPlan().minutes===20`, 'old undo cannot overwrite newer edits');
  await run(
    `resetBuddy();startLesson('light',25,today());liveMinimize();visit('chat');sayIt('今天改成休息')`
  );
  await check(
    `!!currentLive()&&todayPlan().kind!=='rest'&&lastText().includes('没结束')`,
    'active workout cannot be replaced'
  );
  await run(
    `resetBuddy();state.exercise.push({kind:'lesson',course:todayPlan().id,finished:true,seconds:2220,day:today(),id:'x'});sayIt('今天换成室内训练')`
  );
  await check(`!state.motionEdits&&lastText().includes('已')`, 'completed workout cannot be replaced');
  await run(`resetBuddy();state.guide.care='nursing';sayIt('今天换成力量训练');sayIt('帮我把晚餐换成外卖')`);
  await check(
    `!state.motionEdits&&Object.keys(state.guide.picks).length===0&&lastText().includes('记录模式')`,
    'record-only status blocks workout and menu changes'
  );
}
async function foods({ run, check }) {
  await run(
    `resetBuddy();state.guide.avoid=['beef','nuts'];window.oldMeal=night().name;sayIt('推荐晚餐，食堂不要鸡蛋和海鲜')`
  );
  await check(
    `dialog().kind==='meal'&&dialog().choice.mode==='canteen'&&!matchesAvoid(recipeByName(dialog().title),['eggs','fish','nuts','beef'])&&night().name===oldMeal&&dialog().note.includes('窗口')`,
    'combines temporary exclusions, saved preferences and canteen choice'
  );
  await run(`window.firstMenu=dialog().title;tapBuddy('more')`);
  await check(
    `dialog().title!==firstMenu&&dialog().choice.mode==='canteen'&&!matchesAvoid(recipeByName(dialog().title),['eggs','fish','nuts','beef'])`,
    'more meals keeps all constraints'
  );
  await run(`tapBuddy('use');buddyReload()`);
  await check(
    `night().name===dialog().title&&mealMode(state.guide,today(),2)==='canteen'`,
    'one-tap choice persists as dinner in actual plan'
  );
  await run(`tapBuddy('undo')`);
  await check(`night().name===oldMeal`, 'undo restores previous meal');
  await run(`resetBuddy();window.oldMeal=night().name;sayIt('帮我把晚餐换成外卖，不要鸡肉')`);
  await check(
    `dialog().status==='applied'&&dialog().note.includes('关键词')&&night().name!==oldMeal&&!matchesAvoid(night(),['chicken'])`,
    'direct menu edit returns relevant ordering details'
  );
  await run(`sayIt('晚餐换个纯素的搭配')`);
  await check(
    `night().items.every(x=>!plantExcluded.has(FOODS[x.idx][0]))`,
    'pure plant request excludes animal ingredients'
  );
  await run(`resetBuddy();sayIt('明天早餐换成自己做，花生过敏')`);
  await check(
    `dialog().link==='prefs'&&!Object.keys(state.guide.picks).length`,
    'allergy statement does not silently approve a meal'
  );
  await run(
    `resetBuddy();sayIt('推荐晚餐');state.meals.push(newMeal(estimate(0,150),2));tapBuddy('use');sayIt('晚餐换一个')`
  );
  await check(
    `!Object.keys(state.guide.picks).length&&meals().length===1&&dialog().link==='logged'`,
    'current and stale card paths respect already logged dinner'
  );
  await run(`resetBuddy();sayIt('午餐吃了半碗米饭和一个鸡蛋')`);
  await check(
    `drawer==='batch'&&mealBatch.rows.map(x=>x.g).join()==='75,50'&&mealBatch.slot===1&&!state.meals.length`,
    'text recognizes portion units and puts several foods into one review'
  );
  await run(`batchCommit();buddyReload()`);
  await check(
    `tab==='chat'&&dialog().kind==='receipt'&&state.meals.length===2&&new Set(state.meals.map(x=>x.mealGroup)).size===1`,
    'grouped chat meal committed once with saved receipt'
  );
  await run(`sayIt('我今天吃了什么？')`);
  await check(
    `lastText().includes('水煮鸡蛋')&&lastText().includes('午餐')&&lastText().includes(energy(today()))`,
    'daily summary uses actual records'
  );
  await run(`tapBuddy('remove',1)`);
  await check(`!state.meals.length`, 'chat meal undo deletes this group only');
  await run(`sayIt('我没吃午饭');sayIt('明天想吃鸡蛋');sayIt('我今天吃了100克米饭，摄入多少热量？')`);
  await check(
    `!mealBatch&&!state.meals.length&&lastText().includes('千卡')`,
    'hypothetical, skipped and nutrition questions never log'
  );
  await run(`sayIt('昨天晚餐吃了200克米饭和荷叶烤鱼');batchCommit()`);
  await check(
    `mealBatch.day===shift(today(),-1)&&mealBatch.rows.length===2&&mealBatch.rows[1].idx==null&&!state.meals.length&&drawer==='batchDetail'`,
    'unknown foods remain to confirm on the correct date'
  );
  await run(`resetBuddy();foodFor(today(),2);document.querySelector('.recipe-pin').click();chooseSwap(1)`);
  await check(
    `state.savedRecipes.includes(oldMeal)&&document.querySelector('#dishTags').textContent.includes('收藏')`,
    'like a recipe and see favorite filter'
  );
  await run(`browsing.category='收藏';drawRecipes()`);
  await check(
    `document.querySelectorAll('.recipeTile b').length>0&&[...document.querySelectorAll('.recipeTile b')].every(b=>state.savedRecipes.includes(b.innerText))`,
    'saved recipes filter has only matching dishes'
  );
  await run(`swapMode(0,'cook');browsing.category='10 分钟内';drawRecipes()`);
  await check(
    `document.querySelectorAll('.recipeTile').length>4&&[...document.querySelectorAll('.recipeTile b')].every(b=>recipeByName(b.innerText).minutes<=10)`,
    'quick breakfast only lists short recipes'
  );
  await check(
    `guideRecipes.length===184&&new Set(guideRecipes.map(r=>r.name)).size===184&&guideRecipes.every(r=>r.items.every(x=>FOODS[x.idx]&&x.grams>0))`,
    'all 184 recipes map to known ingredients with portions'
  );
  await check(
    `(()=>{let rows=[];for(let i=0;i<7;i++)buildLocalMenus(state.guide,shift(today(),i),rows);return new Set(rows.flat()).size===28})()`,
    'sample seven days do not repeat a dish'
  );
}
async function photo({ run, check, delay }) {
  await run(`resetBuddy();picSend()`);
  await check(
    `meals().length===3&&meals().every(x=>x.estimatedPhoto&&x.slot===1)&&dialog().auto&&receiptIntact(dialog())&&!state.mealDraft&&!mealBatch&&!drawer`,
    'camera recognizes three foods, one reversible group at reference amounts'
  );
  await run(`picFinish();batchCommit();buddyReload()`);
  await check(
    `meals().length===3&&receiptIntact(dialog())`,
    'late results and double submission do not duplicate'
  );
  await run(`tapBuddy('redo');basketUnits(0);$('portionG').value=80;changePortion(0);shut();buddyReload()`);
  await check(
    `mealBatch.replaces&&mealBatch.rows[0].g===80&&meals()[0].g!==80`,
    'draft correction survives without modifying original entries'
  );
  await run(`batchSheet();batchCommit();buddyReload()`);
  await check(
    `meals().length===3&&meals()[0].g===80&&!mealBatch&&dialog().kind==='receipt'&&!dialog().auto`,
    'correction atomically replaces, never appends'
  );
  await run(`state.meals[0].g=75;tapBuddy('remove')`);
  await check(`meals().length===3&&!receiptIntact(dialog())`, 'undo skips user-modified receipts');
  await run(`resetBuddy();picSend();sayIt('撤销')`);
  await check(`!meals().length`, 'spoken undo clears the meal');
  await run(`resetBuddy();picSend(pics,false);shut();buddyReload()`);
  await check(
    `!state.meals.length&&mealBatch.rows.length===3&&dialog().kind==='draft'`,
    'gallery is always a recoverable draft'
  );
  await run(`resetBuddy();state.autoMeal=false;picSend()`);
  await check(`!meals().length&&mealBatch&&drawer==='batch'`, 'opt-out keeps all photos for review');
  await run(`resetBuddy();state.meals.push(newMeal(estimate(0,120),1));picSend()`);
  await check(
    `state.meals.length===1&&mealBatch?.rows.length===3`,
    'second photo for an already logged slot cannot count twice'
  );
  await run(`resetBuddy();picSend([pics[0],{...pics[1],leaders:[]}]);shut();buddyReload();tapBuddy('draft')`);
  await check(
    `state.meals.length===0&&drawer==='batch'&&mealBatch.rows.length===2&&!mealBatch.reading`,
    'one low-confidence region keeps whole photo out of totals, with draft after restart'
  );
  await check(
    `document.querySelector('.photo-match')&&!document.querySelectorAll('.buddy-btn[onclick*="draft"]').length`,
    'one review shortcut for uncertain photo and planned portion action'
  );
  await run(`document.querySelector('.photo-match').click()`);
  await check(
    `!meals().length&&mealBatch.rows.map(x=>x.g).join()===guideMeal(state.guide,today(),1).items.map(x=>x.g).join()&&!document.querySelector('.photo-match')`,
    'using planned amounts is explicit and does not directly log'
  );
  await run(`document.querySelector('.undoAction').click()`);
  await check(
    `mealBatch.rows.length===2&&!mealBatch.touched&&document.querySelector('.photo-match')`,
    'undo returns the photo candidates'
  );
  await run(`copyPhotoPlan();shut();sayIt('今天吃了什么');batchSheet();batchCommit();buddyReload()`);
  await check(
    `dialog().kind==='receipt'&&!dialog().auto&&state.messages.every(m=>m.card?.kind!=='draft')&&meals().length===guideMeal(state.guide,today(),1).items.length`,
    'newest message confirms a previously open draft, with one group'
  );
  await run(
    `resetBuddy();picSend([],false);shut();visit('today');document.querySelector('.buddy-home').click()`
  );
  await check(
    `drawer==='batch'&&mealBatch.path&&document.querySelector('.photo-match')`,
    'home opens an unresolved meal in one tap'
  );
  await run(
    `resetBuddy();state.guide.flexSlot=1;state.guide.flexDay=new Date(today()+'T12:00:00').getDay();picSend([],false)`
  );
  await check(`!document.querySelector('.photo-match')`, 'flexible meals do not advertise a planned portion');
  await run(`resetBuddy();picSend([{group:2,labels:['apple','broccoli'],leaders:['apple']}])`);
  await check(
    `!meals().length&&mealBatch.rows[0].name==='西兰花'`,
    'family and classifier disagreement requires review'
  );
  await run(`resetBuddy();picSend([pics[1],pics[1]])`);
  await check(
    `!meals().length&&mealBatch.rows.length===2`,
    'duplicate uncertain regions not automatically counted'
  );
  await run(
    `resetBuddy();picStart();mealBatch.rows.push({idx:0,g:160,name:'白米饭',manual:true,suggestions:[]});mealBatch.touched=true;picFinish()`
  );
  await check(
    `!state.meals.length&&mealBatch.moreLocal.length===3&&mealBatch.rows[0].g===160`,
    'manual entry during photo processing is preserved'
  );
  await run(`resetBuddy();picStart();mealBatch.aiRequest=5;picFinish()`);
  await check(
    `!state.meals.length&&mealBatch.rows.length===3`,
    'a second review in progress prevents auto-commit'
  );
  await run(`resetBuddy();day=shift(today(),-1);picSend()`);
  await check(`!state.meals.length&&mealBatch?.day===shift(today(),-1)`, 'past dates require a check');
  await run(`resetBuddy();picStart();picFinish(pics,'unrelated.jpg')`);
  await check(`!state.meals.length&&mealBatch.reading`, 'wrong paths are ignored');
  await run(`resetBuddy();beginPhoto(true,null);nativeEvent('photoCancel','')`);
  await check(`!photoPending&&!photoContext&&!mealBatch`, 'camera cancellation drops capture intent');
  await run(`resetBuddy();visit('today');picSend()`);
  await check(
    `tab==='today'&&state.meals.length===3&&document.querySelector('.buddy-home').innerText.includes('自动记录')`,
    'home photo returns to home, with a shortcut to its receipt'
  );
  await run(`$('toast').querySelector('button').click()`);
  await check(`!state.meals.length`, 'home shortcut undo works');
  await run(`resetBuddy();buddyCamera()`);
  await delay(1120);
  await check(
    `tab==='chat'&&dialog()?.auto&&meals().length===6`,
    'interactive offline sample uses bundled local multi-item meal'
  );
}
async function reminders({ run, check }) {
  await run(`resetBuddy();buddySettings();setReminders();$('on_buddy').click();keepReminders()`);
  await check(
    `state.schedules.buddy&&state.schedules.mealTimes.join()===state.guide.times.slice(0,3).join()&&!state.schedules.meal`,
    'meal prompts follow all three meal times, suppressing standalone alert'
  );
  await run(
    `state.guide.times[1]='11:57';syncCompanionReminder();visit('today');nativeEvent('reminderTab','buddy1')`
  );
  await check(
    `state.schedules.mealTimes[1]==='11:57'&&tab==='chat'&&buddyReminder.s===1&&document.querySelector('.buddy-cue').innerText.includes('午餐')`,
    'notification deep link targets the planned meal'
  );
  await run(`goBack();state.meals.push(newMeal(estimate(0,100),1));nativeEvent('reminderTab','buddy1')`);
  await check(`tab==='diet'&&!buddyReminder`, 'completed reminder opens diary instead of duplicating');
  await run(
    `setReminders();$('on_buddy').click();$('on_meal').click();$('at_meal').value='11:08';keepReminders()`
  );
  await check(
    `!state.schedules.buddy&&state.schedules.meal==='11:08'`,
    'custom reminder remains available without companion prompts'
  );
}
async function extras({ run, check }) {
  await run(
    `resetBuddy();sayIt('<img src=x onerror=hello>');$('say').value='</textarea><b>unsafe</b>';buddyTyping();render()`
  );
  await check(
    `!document.querySelector('img[src="x"]')&&$('say').value.includes('</textarea>')`,
    'untrusted chat text and draft escaped'
  );
  await run(`resetBuddy();state.meals=[];state.guide.avoid=['fish'];sayIt('帮我推荐明天午餐，想吃鱼')`);
  await check(
    `dialog()?.link==='menu'&&!Object.keys(state.guide.picks).length`,
    'conflicting diet cannot force unsuitable recipe'
  );
  await run(
    `resetBuddy();window.bak=writeLocalJournal;writeLocalJournal=()=>{throw new Error('simulated write failure')};sayIt('把今天运动改成休息');writeLocalJournal=bak`
  );
  await check(`!state.motionEdits&&todayPlan().kind!=='rest'`, 'failed save does not change the plan');
  await run(
    `resetBuddy();picStart();writeLocalJournal=()=>{throw new Error('simulated write failure')};picFinish();writeLocalJournal=bak`
  );
  await check(
    `!state.meals.length&&!!mealBatch&&mealBatch.rows.length===3`,
    'failed automatic log still keeps the editable batch'
  );
  await run(`resetBuddy();sayIt('明天只有15分钟，换成居家有氧');nativeEvent('answer','我已修改所有计划')`);
  await check(
    `Object.keys(state.motionEdits).length===1&&!dialog()`,
    'free text model response cannot execute an action'
  );
}
