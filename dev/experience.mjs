export default async function experience({ run, check, delay }) {
  await run(`window.fresh=()=>{demoReset();state.messages=[];state.meals=[];visit('chat');save()};
 window.sayText=s=>sendPreset(s);
 window.lastCard=()=>state.messages.at(-1).card;
 window.tapLast=op=>buddyCardTap(state.messages.length-1,op);
 window.t=today();window.t2=shift(t,1);window.t3=shift(t,2);
 window.testSwap=()=>{fresh();state.motionEdits={[t]:{kind:'lesson',id:'light',minutes:20},[t2]:{kind:'rest',id:'rest',minutes:0}};save()};
 window.reloadTest=()=>{shut();state=JSON.parse(storedState);mealBatch=null;restoreBasket();visit('chat')};
 window.fingerprint=()=>JSON.stringify(state.motionEdits);
 window.clickText=(selector,name)=>[...document.querySelectorAll(selector)].find(x=>x.textContent.trim()===name).click();
 testSwap();window.before=fingerprint();sayText('今天加班，把训练挪到明天')`);
  await check(
    `lastCard()?.kind==='swap'&&document.querySelectorAll('.swap-calendar').length===2&&before===fingerprint()`,
    '调换训练前先展示两天，不自行覆盖'
  );
  await run(`sayText('确认调换');reloadTest()`);
  await check(
    `trainingOn(t).kind==='rest'&&trainingOn(t2).id==='light'&&trainingOn(t2).minutes===20&&lastCard().status==='applied'`,
    '用聊天确认调换后，两天重开保持'
  );
  await run(`editTraining(t3,'lesson','coreup',15);visit('chat');tapLast('undo')`);
  await check(
    `trainingOn(t).id==='light'&&trainingOn(t2).kind==='rest'&&trainingOn(t3).id==='coreup'`,
    '撤销调换不影响第三天'
  );
  await run(`testSwap();sayText('今天和明天的训练对调');editTraining(t2,'lesson','walk',10);tapLast('use')`);
  await check(`trainingOn(t2).id==='walk'&&trainingOn(t).id==='light'`, '中途手动改了计划不会被旧建议覆盖');
  await run(
    `testSwap();sayText('今天训练推迟一天');tapLast('use');editTraining(t2,'lesson','walk',10);tapLast('undo')`
  );
  await check(`trainingOn(t2).id==='walk'&&trainingOn(t).kind==='rest'`, '调换后有新修改时拦截不完整的撤销');
  await run(
    `testSwap();sayText('今天训练挪到明天');startLesson('light',20,t);liveMinimize();visit('chat');tapLast('use')`
  );
  await check(`trainingOn(t2).kind==='rest'&&trainingOn(t).id==='light'`, '已开练时不能执行老调换');
  await run(`testSwap();sayText('今天训练改到室内，只有15分钟')`);
  await check(`lastCard()?.kind==='motion'&&trainingOn(t2).kind==='rest'`, '室内和时长要求不会触发日期调换');
  await run(
    `testSwap();state.guide.care='nursing';window.original=fingerprint();sayText('今天训练挪到明天')`
  );
  await check(`lastCard()?.kind==='link'&&fingerprint()===original`, '记录模式下不能调换训练');
  await run(`window.makeReceipt=()=>{fresh();beginPhoto(true,1);nativeEvent('photoReady','plan-food.webp');receivePhoto({path:'plan-food.webp',regions:[{group:12,labels:['rice'],leaders:['rice']},{group:9,labels:['boiled egg'],leaders:['boiled egg']}]});window.firstGrams=meals()[0].g;window.keep=JSON.stringify(state.meals)};
  makeReceipt();sayText('米饭只吃了半碗')`);
  await check(
    `mealBatch.replaces&&mealBatch.rows[0].g===75&&JSON.stringify(state.meals)===keep&&$('sheet').innerText.includes('更新午餐')`,
    '告诉搭子米饭半碗只在原餐草稿预填'
  );
  await run(`batchCommit();reloadTest()`);
  await check(
    `meals().length===2&&meals()[0].g===75&&meals()[1].g===50&&meals()[0].photo==='plan-food.webp'`,
    '更新午餐保留原图和另一道菜，清单不重复'
  );
  await run(`sayText('还喝了一杯牛奶')`);
  await check(
    `mealBatch.slot===1&&mealBatch.rows.length===3&&mealBatch.rows.at(-1).g===250&&meals().length===2`,
    '刚记完补一杯牛奶时沿用原餐次'
  );
  await run(`batchCommit();reloadTest();sayText('我这顿只吃了一半')`);
  await check(
    `mealBatch.rows.map(x=>x.g).join()==='37.5,25,125'&&meals().length===3&&meals()[2].g===250`,
    '整餐减半预览保留小数克数'
  );
  await run(`shut();discardBasket();reloadTest()`);
  await check(`!mealBatch&&meals().length===3&&meals()[0].g===75`, '放弃修改保留原餐');
  await run(`makeReceipt();sayText('米饭改成80克');batchCommit()`);
  await check(`meals().length===2&&meals()[0].g===80`, '用克数更新单品');
  await run(`reloadTest()`);
  await check(
    `lastCard().beforeMeal?.length===2&&$('chatlog').textContent.includes('撤销修改')`,
    '更正后重启提供撤销修改'
  );
  await run(`tapLast('remove');tapLast('remove');reloadTest()`);
  await check(
    `JSON.stringify(state.meals)===keep&&lastCard().restored&&receiptIntact(lastCard())`,
    '连续点撤销修改只恢复原餐，不删记录'
  );
  await run(`makeReceipt();sayText('这餐只吃了一半');batchCommit();sayText('撤销修改');reloadTest()`);
  await check(`JSON.stringify(state.meals)===keep`, '聊天撤销整餐分量修改保留原始照片与数据');
  await run(`makeReceipt();sayText('撤销训练')`);
  await check(`JSON.stringify(state.meals)===keep`, '撤销运动不会误删上一条饮食记录');
  await run(`makeReceipt();sayText('可以撤销吗？')`);
  await check(`JSON.stringify(state.meals)===keep`, '询问撤销不会触发删除');
  await run(
    `makeReceipt();sayText('米饭改成90克');batchCommit();state.meals.push(newMeal(estimate(0,100),3));tapLast('remove')`
  );
  await check(
    `state.meals.length===3&&state.meals[2].slot===3&&state.meals[0].g===firstGrams`,
    '撤销更正不影响稍后记录的加餐'
  );
  await run(
    `makeReceipt();sayText('米饭改成80克');batchCommit();sayText('米饭改成60克');batchCommit();tapLast('remove')`
  );
  await check(
    `state.meals.length===2&&state.meals[0].g===80&&lastCard().beforeMeal==null`,
    '第二次更正只还原到紧邻的已保存版本'
  );
  await run(`makeReceipt();sayText('苹果只吃了一半')`);
  await check(
    `mealBatch.rows[0].g===firstGrams&&mealBatch.rows.length===2&&JSON.stringify(state.meals)===keep`,
    '菜名不匹配时原份量不变'
  );
  await run(`makeReceipt();sayText('这餐只吃一半可以吗？')`);
  await check(`!mealBatch&&JSON.stringify(state.meals)===keep`, '提问不修改原餐');
  await run(
    `fresh();window.customTest=draftFromRecord({name:'自定义',g:200,k:300,p:25,c:32,f:8});scaleBatchRow(customTest,100)`
  );
  await check(
    `customTest.g===100&&customTest.k===150&&customTest.p===12.5&&customTest.c===16&&customTest.f===4`,
    '调整自定义份量同步营养数据'
  );
  await run(
    `window.fullTomorrow=()=>{testSwap();state.motionEdits[t2]={kind:'lesson',id:'coreup',minutes:15};state.motionEdits[t3]={kind:'rest',id:'rest',minutes:0};window.untouched=fingerprint();};fullTomorrow();sayText('我今天加班，训练推迟一天')`
  );
  await check(
    `lastCard()?.dates?.length===3&&document.querySelectorAll('.swap-calendar').length===3&&fingerprint()===untouched`,
    '连续训练日顺延到休息日之前先展示所有改动'
  );
  await run(`sayText('确认顺延');reloadTest()`);
  await check(
    `trainingOn(t).kind==='rest'&&trainingOn(t2).id==='light'&&trainingOn(t3).id==='coreup'`,
    '推迟当天空出来，后续训练不丢失'
  );
  await run(`sayText('撤销')`);
  await check(`fingerprint()===untouched`, '整次顺延一并还原');
  await run(`fullTomorrow();sayText('明天的训练推迟一天');tapLast('use')`);
  await check(
    `trainingOn(t).id==='light'&&trainingOn(t2).kind==='rest'&&trainingOn(t3).id==='coreup'`,
    '从明天起推迟一天不修改今天'
  );
  await run(`fullTomorrow();sayText('我想把今天和明天的训练对调');tapLast('use')`);
  await check(
    `trainingOn(t).id==='coreup'&&trainingOn(t2).id==='light'&&trainingOn(t3).kind==='rest'`,
    '明确对调仍只影响两天'
  );
  await run(`fullTomorrow();sayText('今天训练挪到明天');editTraining(t3,'lesson','walk',10);tapLast('use')`);
  await check(
    `trainingOn(t3).id==='walk'&&trainingOn(t).id==='light'&&trainingOn(t2).id==='coreup'`,
    '原休息日已改变则整次顺延失效'
  );
  await run(`fullTomorrow();sayText('今天和明天都改成休息');sayText('今天不要把训练挪到明天')`);
  await check(`fingerprint()===untouched`, '跨日和否定说法不直接改计划');
  await run(`testSwap();sayText('今天改成5分钟冥想')`);
  await check(`getClass(trainingOn(t).id).group==='冥想'&&trainingOn(t).minutes===5`, '替换为指定冥想课');
  await run(`testSwap();sayText('推荐跑步前热身')`);
  await check(`lastCard()?.choice.id==='runprep'&&trainingOn(t).id==='light'`, '跑前热身不误推荐跑步');
  await run(`testSwap();state.guide.experience='regular';sayText('今天改成跳绳12分钟')`);
  await check(
    `lastCard()?.choice.id==='rope'&&lastCard().status==='preview'&&trainingOn(t).id==='light'`,
    '跳绳需二次确认，不以其他课程替代'
  );
  await run(`testSwap();sayText('改成游泳训练');tapLast('link')`);
  await check(`tab==='sports'&&trainingOn(t).id==='light'`, '无对应课程的运动进入运动页，原计划保留');
  await run(
    `fresh();moveLibrary();atlasQuery='踏步';moveLibrary('view',true);document.querySelector('.motion-card-main').click();document.querySelector('#sheet .sf-class-row').click();document.querySelector('#sheet .sf-pill').click();goBack()`
  );
  await check(`drawer==='sf-action'`, '课程选择返回当前动作');
  await run(`goBack()`);
  await check(`drawer==='sf-atlas'&&atlasQuery==='踏步'`, '保留动作库搜索');
  await run(
    `fresh();moveLibrary();previewMotion(liftPlans[0].ids[0]);document.querySelector('[onclick*="liftPreview("]').click();document.querySelector('[onclick*="template"]').click();goBack()`
  );
  await check(`drawer==='sf-lift-preview'`, '器械训练返回预览');
  await run(`goBack();goBack()`);
  await check(`drawer==='sf-atlas'`, '多层返回保留器械动作库');
  await check(
    `groupChoices.flat().every(x=>byName.has(x))&&regionDraft({group:12,labels:['quinoa']}).name==='藜麦饭（熟）'`,
    '所有候选对应现有营养条目，藜麦与米饭区分'
  );
  await run(
    `fresh();beginPhoto(false,1);nativeEvent('photoReady','plan-food.webp');receivePhoto({path:'plan-food.webp',regions:[{group:12,labels:[]}]});mealBatch.rows[0].suggestions=[{name:'糙米饭',idx:byName.get('糙米饭')}];persistBasket();reloadTest();batchSheet();batchCommit()`
  );
  await check(
    `mealBatch.rows[0].idx==null&&[...document.querySelectorAll('.food-option')].some(x=>x.innerText==='藜麦饭（熟）')`,
    '升级前的待确认餐照也能使用新版菜名，保留原判断'
  );
  await run(`clickText('.food-option','藜麦饭（熟）')`);
  await check(
    `mealBatch.rows[0].idx===byName.get('藜麦饭（熟）')&&!state.meals.length`,
    '跨版本核对候选指向正确食物，保存前不计入日记'
  );
  await run(
    `fresh();beginPhoto(false,1);nativeEvent('photoReady','plan-food.webp');receivePhoto({path:'plan-food.webp',regions:[{group:5,labels:[],box:[.48,.18,.7,.62]},{group:4,labels:[],box:[.81,.28,.99,.61]}]})`
  );
  await delay(200);
  await check(
    `document.querySelectorAll('.meal-crop').length===2&&parseFloat(document.querySelector('.meal-crop img').style.width)>100&&!$('sheet').innerText.includes('是苹果')`,
    '待核对逐项放大餐盘原图，不猜品种'
  );
  await run(`batchCommit();clickText('.food-option','牛油果')`);
  await check(
    `drawer==='batchDetail'&&$('sheet').innerText.includes('蔬菜')`,
    '认领第一道自动进入下一道蔬菜'
  );
  await run(`clickText('.food-option','黄瓜')`);
  await check(
    `drawer==='batch'&&mealBatch.touched&&!document.querySelector('.photo-match')`,
    '手动选好后不会被整份推荐盖掉'
  );
  await run(`batchCommit();reloadTest()`);
  await check(`document.querySelectorAll('.buddy-receipt li').length===2`, '核对两道实餐后能从搭子重新查看');
  await run(`tapLast('zoom')`);
  await check(`!!document.querySelector('.receipt-zoom')`, '从回执放大当餐照片');
  await run(
    `fresh();swapMode(1,'canteen');window.topNames=[...document.querySelectorAll('.recipeTile b')].map(x=>x.innerText)`
  );
  await check(
    `topNames.length>=6&&new Set(topNames.slice(0,6).map(x=>dishTile(recipeByName(x)))).size===6&&topNames[0]===browsing.recipes[0].name`,
    '候选首屏配图有区别，保留最优推荐'
  );
  await run(`$('findRecipe').value='鱼';drawRecipes()`);
  await check(
    `!!document.querySelector('.recipeTile b')&&[...document.querySelectorAll('.recipeTile b')].every(x=>menuIncludes(menuProfile(recipeByName(x.innerText)),'鱼')&&!x.innerText.includes('鱼香茄子'))`,
    '搜鱼只找食材含鱼的搭配'
  );
  await run(`fresh();sayText('推荐午餐，想吃藜麦')`);
  await check(
    `lastCard()?.kind==='meal'&&menuIncludes(menuProfile(recipeByName(lastCard().choice.name)),'藜麦')`,
    '按主食推荐午餐'
  );
  await run(`fresh();sayText('晚餐换成食堂，不吃鸡肉')`);
  await check(
    `lastCard()?.kind==='meal'&&!menuIncludes(menuProfile(recipeByName(lastCard().choice.name)),'鸡肉')`,
    '新鸡肉菜品也遵守临时忌口'
  );
  await check(
    `['mixed','veg','plant'].every(diet=>slots.every((s,i)=>guideCandidates({...state.guide,diet,avoid:pantryAvoid.map(a=>a[0])},i,true).length>=(i===1||i===2?2:1)))`,
    '各用餐方式在多重忌口后保留候选'
  );
  await run(`fresh();sayText('今晚不想自己做，推荐便利店能买到的晚餐，预算15块，不吃辣')`);
  await check(
    `lastCard()?.choice?.mode==='buy'&&lastCard().options.mild&&lastCard().options.cheap&&lastCard().note.includes('15 元')&&!!document.querySelector('.buddy-ingredients')`,
    '明确便利店优先，按预算和不辣偏好推荐'
  );
  await run(
    `document.querySelector('.buddy-ingredients').open=true;document.querySelector('.buddy-prompt').click()`
  );
  await check(
    `drawer==='mealSwap'&&browsing.mode==='buy'&&browsing.s===2`,
    '搭子推荐可直接切到这顿的场景选餐'
  );
  await check(
    `browsing.recipes.length>=12&&browsing.recipes.every(r=>readyToBuy(r)&&r.readyTile!=null&&!/橄榄油|豆腐|生鸡肉/.test(menuText(r)))`,
    '便利店午晚餐不列出需要厨房的组合'
  );
  await check(
    `document.querySelectorAll('.dishAtlas.ready').length>=8&&new Set(browsing.recipes.map(r=>dishTile(r))).size>=12`,
    '便利店清单有多种即食餐配图'
  );
  await check(
    `['mixed','plant','veg'].every(diet=>slots.every((label,s)=>rankMeals({...state.guide,diet,avoid:pantryAvoid.map(x=>x[0])},t,s,'buy').length>=(s===1||s===2?2:1)))`,
    '纯素叠加全部忌口仍然有免烹饪选项'
  );
  await run(
    `fresh();state.dining.modes=['buy','buy','buy'];window.workMenus=[];for(let i=0;i<7;i++)buildLocalMenus(state.guide,shift(t,i),workMenus);`
  );
  await check(
    `workMenus.flat().every(name=>readyToBuy(recipeByName(name)))&&new Set(workMenus.flat()).size===28`,
    '连续一周买现成可完成完整餐单，普通示例 28 餐不重复'
  );
  await check(
    `slots.every((label,s)=>diningChoices(state.guide,t,s,'buy').every(readyToBuy))`,
    '老版本餐单也只推荐即食组合'
  );
  await run(`fresh();sayText('晚餐不点外卖，换成在家做')`);
  await check(`lastCard()?.choice?.mode==='cook'&&lastCard().status==='applied'`, '避免把否定的场景当成需求');
  await run(`fresh();sayText('帮我推荐晚餐，不想做饭，想吃鸡肉');tapLast('more')`);
  await check(
    `lastCard()?.choice?.mode==='delivery'&&menuIncludes(menuProfile(recipeByName(lastCard().title)),'鸡肉')`,
    '外卖食材条件在换一份时保持'
  );
  await run(
    `fresh();state.guide.avoid=['fish'];sayText('推荐晚餐，食堂不吃鸡肉，预算15元');tapLast('browse')`
  );
  await check(
    `!!document.querySelector('.pick-filters')&&browsing.recipes.length>3&&browsing.recipes.every(r=>!matchesAvoid(r,['fish','chicken']))&&browsing.request.budget===15`,
    '手动挑选继续尊重搭子临时要求和固定忌口'
  );
  await run(`clickText('.menu-modes button','买现成')`);
  await check(
    `browsing.mode==='buy'&&browsing.recipes.every(r=>readyToBuy(r)&&!matchesAvoid(r,['fish','chicken']))`,
    '切换买现成不丢忌口'
  );
  await run(`document.querySelector('.pick-filters button').click()`);
  await check(
    `!browsing.request&&browsing.recipes.some(r=>matchesAvoid(r,['chicken']))&&browsing.recipes.every(r=>!matchesAvoid(r,['fish']))`,
    '只清除聊天的筛选条件，保留长期忌口'
  );
  await run(`jumpTo('adjustDemo')`);
  await check(
    `!!mealBatch?.replaces&&mealBatch.rows[0].g===75&&mealBatch.rows.length===3`,
    '原餐调整演示只改米饭'
  );
  await run(`jumpTo('postponeDemo')`);
  await check(`lastCard().dates.length===3&&lastCard().postpone`, '顺延演示包含后续训练');
  await check(
    `guideRecipes.every(r=>{let m=recipeMeal(r,t,{早:0,正:1,点:3}[r.group]);return m.recipe===r&&m.items.every(x=>Number.isFinite(x.g)&&x.g>0)&&m.kcal===round(sum(m.items,'k'))&&m.protein===round(sum(m.items,'p'))})`,
    '全量菜谱重量、热量和蛋白质与食材一致'
  );
}
