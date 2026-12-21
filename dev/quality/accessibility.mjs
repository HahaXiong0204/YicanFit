import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const pages = {
  dayAgenda: "jumpTo('overview')",
  followingDay: "jumpTo('tomorrow')",
  historyDay: 'demoDay();selectHomeDate(shift(today(),-1))',
  calendarDay: "jumpTo('month23')",
  dayMotion: "jumpTo('dailyMotion')",
  water: "jumpTo('drink')",
  waterEntry: "jumpTo('drink');customDrink()",
  waterDaily: "jumpTo('drinkSetup')",
  waterCustom:
    "jumpTo('drinkSetup');document.querySelector('input[name=\"hGoalMode\"][value=\"custom\"]').click();presetWaterDays('12345')",
  quitAgenda: "jumpTo('smoke')",
  sportsHome: "jumpTo('sports23')",
  sportsLive: "jumpTo('resume');visit('sports')",
  notPlanned: "demoReset();state.guide=null;visit('today')",
  habitWide: 'demoDay();state.pinSmoke=false;render()',
  waterReached: "demoDay();state.water.push({day:today(),ml:750,id:'log-a',time:'14:00'});waterPlan()",
  unconfigured: 'demoReset();waterSetup()',

  liveMap: "jumpTo('liveMap')",
  expanded: "jumpTo('liveMap');routeViewer.expand()",
  historyMap: "jumpTo('pastMap')",
  pinPreview: "jumpTo('liveMap');askWorkoutFocus()",
  focusReminder: "jumpTo('motionFocus');shut();render()",
  focused: "jumpTo('motionFocus')",
  focusSettings: "jumpTo('motionFocus');focusChoices(true)",
  positioning: "visit('today');weatherPlaceSheet()",
  startRoute: "visit('sports');trackSetup('walk',5)",
  readyMeals: "jumpTo('readyMeals')",
  riceRoll: "jumpTo('riceRoll')",
  buddyAdjust: "jumpTo('adjustDemo')",
  buddySequence: "jumpTo('postponeDemo')",
  mealPrepare:
    "visit('chat');sendPreset('帮我推荐晚餐，我要自己做');document.querySelector('.buddy-ingredients').open=true",
  buddySwap: 'visit("chat");sendPreset("今天训练挪到明天")',
  picReview:
    "demoReset();visit('chat');beginPhoto(false,2);nativeEvent('photoReady','plan-food.webp');receivePhoto({path:'plan-food.webp',regions:[{group:8,box:[0.62,0.23,0.82,0.68],labels:['salmon']},{group:5,box:[.5,.16,.68,.44],labels:[]},{group:4,box:[.81,.2,.99,.67],labels:[]}]});batchCommit()",
  buddyPic:
    "demoReset();visit('chat');beginPhoto(false,2);nativeEvent('photoReady','plan-food.webp');receivePhoto({path:'plan-food.webp',regions:[{group:8,box:[0.62,0.23,0.82,0.68],labels:['salmon']},{group:5,box:[.5,.16,.68,.44],labels:[]},{group:4,box:[.81,.2,.99,.67],labels:[]}]})",
  buddyInbox: 'jumpTo("drafts")',
  inboxHome: 'jumpTo("drafts");shut();visit(\'today\')',
  inboxChat: 'jumpTo("drafts");shut();visit(\'chat\')',
  matchPhoto:
    "visit('chat');beginPhoto(false,2);nativeEvent('photoReady','plan-food.webp');receivePhoto({path:'plan-food.webp',regions:[{group:8,labels:['salmon']},{group:2,labels:[]}]})",
  buddyPhotoReceipt:
    "visit('chat');beginPhoto(true,2);nativeEvent('photoReady','plan-food.webp');receivePhoto({path:'plan-food.webp',regions:[[8,'三文鱼'],[5,'牛油果'],[4,'黄瓜'],[10,'毛豆'],[1,'生菜']].map(([group,name])=>({group,labels:[name],leaders:[name]}))})",
  buddyReminderOn: "jumpTo('remind')",
  gymPlanDetails: 'moveLibrary();previewMotion(liftPlans[0].ids[0]);liftPreview(0,liftPlans[0].ids[0])',
  buddy: 'visit("chat")',
  buddySetup: 'visit("chat");buddySettings()',
  buddyCamera: 'visit("chat");buddyAutoSettings()',
  buddyPrompt:
    'visit("chat");sendPreset("今天只有15分钟，换成室内练");sendPreset("推荐一个不吃鸡蛋的食堂晚餐")',
  buddyText: 'visit("chat");sendPreset("晚餐吃了半碗米饭和一个鸡蛋")',
  buddyMenu: 'visit("chat");sendPreset("推荐一份晚餐，外卖不要鸡肉")',
  buddyReceipt: 'visit("chat");sendPreset("晚餐吃了半碗米饭和一个鸡蛋");batchCommit()',
  buddyReminder: 'visit("chat");setReminders()',
  movementAtlas: 'moveLibrary()',
  deskClass: 'showClass("sitfive")',
  mealCook: "swapMode(0,'cook')",
  mealDelivery: "swapMode(2,'delivery')",
  liftPlan: "viewPlannedLift(plannedLift('lift:6',25,today()))",
  buddyCare: 'state.guide.care="pregnant";visit("chat");sendPreset("今天想换成20分钟有氧")',
  shortcuts: 'homeShortcuts()',
  custom: 'newBasket(3);basketCustom();document.querySelector(".meal-macros").open=true',
  restoreMeal: 'state.meals[0].day=shift(today(),-1);state.meals[0].slot=3;newBasket(3)',
  extra: 'openSportLog(shift(today(),-4))',
  multi: 'newBasket(2);$("basketQuery").value="半碗米饭、两个鸡蛋、100克藜麦、荷叶烤鱼";drawMatches()',
  quantity: "newBasket(3);queueFood(foodIndex('牛奶'),100);goBack();basketUnits(0)",
  resume: "startLesson('light',25,today());liveMinimize()",
  order: "actualBasket(2,'示例商店',22);queueFood(foodIndex('牛奶'),200);goBack()",
  welcome: "jumpTo('onboard')",
  height: "jumpTo('height')",
  age: "guideSetup();profileMeasure('age')",
  weight: 'guideSetup();guideBodyStep()',
  today: '',
  training: "jumpTo('lesson')",
  calendar: "jumpTo('plans')",
  meals: "jumpTo('diet')",
  mine: "jumpTo('mine')",
  profile: 'settings()',
  gear: 'guideSetup();equipmentStep()',
  prefs: 'guideSetup();guidePrefsStep()',
  cycle: 'guideSetup()',
  book: 'guideSetup();nextMeasure()',
  week: 'guideSetup();nextMeasure();bookWeek(0)',
  day: 'guideSetup();nextMeasure();bookDay(0)',
  grocery: 'openGrocery()',
  logged: 'openGuideMeal(1)',
  food: 'openGuideMeal(2)',
  foodList: 'mealList(1)',
  editFood: 'editMeal(state.meals[0].id)',
  search: 'newBasket(3)',
  batch: "newBasket(3);queueFood(foodIndex('鸡蛋'),50);addQueue()",
  swap: 'chooseSwap(2)',
  mealPrefs: 'openMealPrefs()',
  diary: 'journalPreferences()',
  ai: "openMealAiSettings('settings')",
  past: 'dateToPlan(shift(today(),-7))',
  choose: 'planActions()',
  gym: 'gymHub()',
  rest: 'startGym(0);checkSet(0,0)',
  class: "showClass('light')",
  active: "startLesson('light',25,today());togglePause()",
  progress: 'insightHub()',
  weightLog: 'openBodyLog()',
  manual: 'openSportLog()',
  trackTimer: "trackSetup('run');document.querySelector('.sf-option').click()",
  coach: "showClass('light');lessonOptions()",
  trackComplete:
    "trackReview({id:'test',mode:'run',metres:32.7,seconds:36,signal:'已暂停',started:Date.now(),day:today(),paused:true,path:[],laps:[]})",
  location: "trackSetup('run')",
  stats: 'historyHub()',
  quick: 'sfQuickMenu()',
  habit: "switchFeature('habits')",
  health: 'healthHub()',
};
export default async function checkAccess({ run, delay }) {
  const source = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  await run(source + '\n;void 0');
  await run(
    `document.head.insertAdjacentHTML('beforeend','<style>*{animation:none!important;transition:none!important}</style>')`
  );
  const report = [];
  for (const [name, action] of Object.entries(pages)) {
    await run('demoReset();state.workoutVoice=false;' + action + ';void 0');
    const result = await run(`(async()=>{
   const context=drawer?$('sheet'):document;
   const {violations}=await axe.run(context,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},resultTypes:['violations']});
   return violations.map(x=>({rule:x.id,impact:x.impact,count:x.nodes.length,nodes:x.nodes.slice(0,6).map(v=>[v.target.join(' '),v.failureSummary.slice(0,210),v.html.slice(0,160)])}));
  })()`);
    if (result.length) report.push({ name, result });
  }
  fs.writeFileSync('dev/checks/accessibility.json', JSON.stringify(report, null, 2));
  for (const p of report) console.log(p.name, p.result.map((x) => x.rule + ' ' + x.count).join(', '));
  console.log(Object.keys(pages).length, 'screens checked,', report.length, 'with findings');
  if (report.length) throw Error('Open accessibility findings');
}
