import { frame } from './bundle.mjs';
export default async function testRouteFocus({ run, check, shot, call, delay }) {
  await run(
    `window.el=s=>document.querySelector(s);window.mapButton=a=>el('[data-action="'+a+'"]');window.tapMap=a=>mapButton(a).click();demoReset()`
  );
  await check(
    `usablePosition({lat:22.552459,lon:114.049862,accuracy:4,ageMs:22})`,
    'high resolution device fix accepted'
  );
  await check(
    `![undefined,0,1/0,500,31,-1].some(accuracy=>usablePosition({lat:22,lon:114,accuracy,ageMs:0}))`,
    'unknown or coarse accuracy rejected'
  );
  await check(
    `![undefined, -1,12001,1/0,NaN].some(ageMs=>usablePosition({lat:22,lon:114,accuracy:3,ageMs}))`,
    'expired and non-finite times rejected'
  );
  await check(
    `![[91,2],[22,-181],[1,NaN],['23',11]].some(([lat,lon])=>usablePosition({lat,lon,accuracy:5,ageMs:0}))`,
    'malformed coordinates rejected'
  );
  await run(
    `state.followWeather=true;state.weatherPlace={name:'旧网格',lat:22.5,lon:114.1};forgetOldPosition()`
  );
  await check(
    `state.weatherPlace.mode==='device'&&state.weatherPlace.lat==null&&state.weatherData===null`,
    'upgrade drops cached grid and old weather'
  );
  await run(`weatherPlaceSheet()`);
  await check(
    `$('sheet').innerText.includes('精确定位')&&!$('sheet').innerText.includes('大致')`,
    'weather asks for precise position'
  );
  await run(`quickPlace(0)`);
  await check(
    `state.weatherPlace.mode==='city'&&!state.followWeather&&!isLocalOrigin()`,
    'user-selected city cannot replace a device fix'
  );
  await run(`clearPlace()`);
  await check(
    `!state.weatherPlace&&!state.weatherData&&state.weatherDisabled&&!nearbyOrigin`,
    'turning weather off clears position and prevents auto lookup'
  );
  await check(
    `Math.abs(routeGeometry([[100,179999990,1],[100,-179999990,0]]).last[1]-180.00001)<1e-7`,
    'antimeridian crossing uses the short arc'
  );
  await check(
    `routeGeometry([[1,1,1],[2,2],[4,4,1],[5,5],[1,NaN],[8,8]]).sections.map(s=>s.length).join()==='2,2,1'`,
    'pause and invalid point split polylines'
  );
  await check(
    `routeGeometry([null,[99999999,0,0],[4,190000000,0]]).sections.length===0`,
    'broken GPX data does not make markers'
  );
  await run(`jumpTo('liveMap');window.liveId=routeViewer.id;window.stableMap=routeViewer.map;true`);
  await delay(700);
  await check(
    `routeViewer.mode==='follow'&&routeViewer.line.getLatLngs().length>=1&&el('.route-pin.here')&&el('.route-pin.start')&&el('.leaflet-control-scale')`,
    'walk map has a scale, start, current fix and route'
  );
  await check(
    `el('.route-window .leaflet-tile')&&el('.route-credit').innerText.includes('示例')&&!el('img.leaflet-tile')`,
    'offline preview uses labeled local sample'
  );
  await check(
    `routeViewer.map===stableMap && !el('.route-readout').offsetHeight`,
    'tick preserves current map, no duplicate stats'
  );
  await shot('dev/checks/demo220-live.png');
  await run(`tapMap('all');window.overviewZoom=routeViewer.map.getZoom()`);
  await check(
    `routeViewer.mode==='all'&&routeViewer.map.getBounds().contains(routeViewer.line.getBounds())`,
    'whole trip fits in map'
  );
  await run(`tapMap('plus')`);
  await check(
    `routeViewer.mode==='free'&&routeViewer.map.getZoom()===overviewZoom+1`,
    'manual zoom disables auto centering'
  );
  await run(`tapMap('minus');tapMap('follow')`);
  await check(
    `routeViewer.mode==='follow'&&mapButton('follow').getAttribute('aria-pressed')==='true'&&routeViewer.map.getCenter().distanceTo(routeViewer.points.last)<10`,
    'follow returns to last valid point'
  );
  await run(
    `routeViewer.map.fire('dragstart');window.centerBefore=routeViewer.map.getCenter();paintRun(nativeRun(true))`
  );
  await check(
    `routeViewer.mode==='free'&&routeViewer.map.getCenter().equals(centerBefore)`,
    'drag does not snap back on next tick'
  );
  await run(`tapMap('all');tapMap('expand')`);
  await check(
    `routeViewer.expanded&&el('.route-readout').offsetHeight&&el('.flow-scroll').inert&&routeViewer.map===stableMap`,
    'expanded map hides controls underneath without restarting'
  );
  await shot('dev/checks/demo220-full.png');
  await run(`goBack()`);
  await check(
    `drawer==='sf-running'&&!routeViewer.expanded&&!el('.flow-scroll').inert&&routeViewer.map===stableMap`,
    'system back collapses full screen first'
  );
  await run(`tapMap('streets')`);
  await check(
    `!state.streetMap&&!routeViewer.tiles&&routeViewer.line.getLatLngs().length&&el('.route-pin.here')`,
    'switching to route only keeps path'
  );
  await run(`tapMap('streets');tapMap('all')`);
  await check(
    `state.streetMap&&routeViewer.tiles&&routeViewer.map===stableMap`,
    'street imagery restores without resetting workout'
  );
  await run(`paintRun({...nativeRun(true),weak:true,signal:'信号较弱'})`);
  await check(
    `el('.route-pin.weak')&&!el('.route-pin.here')`,
    'last known fix is marked as stale when signal drops'
  );
  await run(`askWorkoutFocus()`);
  await check(
    `$('motion-preview')&&$('motion-preview').textContent.includes('退出专注')`,
    'focus preview has a visible exit'
  );
  await run(`controlRun('pause')`);
  await check(
    `routeViewer.map===stableMap&&el('.route-pin.hold')&&!pinPreview&&!$('motion-preview')&&!el('.motion-pin')`,
    'pause releases focus and holds map'
  );
  await run(`controlRun('resume');controlRun('voice');askWorkoutFocus()`);
  await check(
    `routeViewer.map===stableMap&&el('.route-pin.here')&&$('motion-preview')`,
    'resume and voice switch preserve map'
  );
  await run(`endTrack()`);
  await check(
    `drawer==='sf-review'&&routeViewer.map!==stableMap&&!pinPreview&&el('.route-pin.finish')&&pendingReport.path.length>10`,
    'finish exits focus and displays route'
  );
  await run(`commitSession()`);
  await check(
    `drawer==='sf-record'&&state.exercise.at(-1).id===liveId&&routeViewer.mode==='all'`,
    'committed route opens in detail'
  );
  await run(
    `window.dest=null;window.origRoute=route;route=x=>dest=x;toTrackStart(liveId);route=origRoute;true`
  );
  await check(
    `dest.lat===state.exercise.at(-1).path[0][0]/1e6&&dest.lon===state.exercise.at(-1).path[0][1]/1e6`,
    'navigation uses exact saved start'
  );
  await run(`shut()`);
  await check(`!routeViewer&&!el('.leaflet-container')`, 'dismissal removes map and listeners');
  await run(`jumpTo('pastMap')`);
  await shot('dev/checks/demo220-history.png');
  await check(
    `el('.route-pin.finish')&&el('.route-pin.start')&&!mapButton('follow')&&$('sheet').innerText.includes('高德导航到起点')`,
    'history has start, finish and navigation'
  );
  await run(`jumpTo('liveMap');jumpTo('diet')`);
  await check(`!currentLive()&&!routeViewer&&!drawer`, 'sample workout ends when changing preview chapter');
  await run(`jumpTo('today');trackSetup('walk',5)`);
  await shot('dev/checks/demo220-setup.png');
  await check(
    `$('sheet').innerText.includes('街道地图')&&$('sheet').innerText.includes('精确位置')`,
    'setup explains location and map choices'
  );
  await run('beginTrack()');
  await check(
    "drawer==='sf-running' && activeTrack.mode==='walk' && activeTrack.goalMinutes===5 && activeTrack.signal==='模拟定位'",
    'preview follows the normal outdoor start button'
  );
  await run("jumpTo('today');trackSetup('cycle');beginTrack()");
  await check("activeTrack.mode==='cycle' && !!routeViewer?.map", 'preview also covers cycling');
  await run(
    "jumpTo('today');window.demoSave=window.streetDemo;window.streetDemo=null;trackSetup('cycle');beginTrack()"
  );
  await check(
    "drawer==='sf-trackIssue' && $('sheet').innerText.includes('仅计时')",
    'no GPS service offers timer'
  );
  await run('window.streetDemo=demoSave;demoReset()');
  await reminderChecks({ run, check, shot });
  await positionRequests({ run, check, call, delay, shot });
}
async function reminderChecks({ run, check, shot }) {
  await run(`demoReset();window.daily=energy(today());state.goal=daily-1;render()`);
  await check(
    `!focusVisible()&&!el('.motion-nudge')&&!pinRequested`,
    'reminders opt in and never pin on meal logging'
  );
  await run(`focusChoices(true);flipFocus();shut();render()`);
  await check(
    `focusVisible()&&el('.motion-nudge')&&!pinRequested`,
    'over reference produces one inline entry only'
  );
  await run(`state.goal=daily;render()`);
  await check(`!focusVisible()&&!el('.motion-nudge')`, 'exactly on reference does not trigger');
  await run(`state.goal=daily-1;state.guide.care='recovery';render()`);
  await check(`!focusVisible()&&!el('.motion-nudge')`, 'no high intake prompt in record-only mode');
  await run(`state.guide.care='standard';state.guide.age=17;render()`);
  await check(`!focusVisible()`, 'no high intake prompt for minors');
  await run(`state.guide.age=26;state.goal=0;state.guide.kcal=0;render()`);
  await check(`!focusVisible()`, 'no reminder without reference');
  await run(`jumpTo('motionFocus')`);
  await check(
    `drawer==='sf-motion-focus'&&focusVisible()&&$('sheet').innerText.includes('今天休息')&&$('sheet').innerText.includes('核对今日饮食')`,
    'meal review and quiet day available'
  );
  await shot('dev/checks/demo220-focus.png');
  await run(`el('.flow-footer button').click()`);
  await check(
    `!drawer&&!focusVisible()&&state.focusQuietDay===today()&&!currentLive()`,
    'rest never requires a workout'
  );
  await run(`state.focusQuietDay=shift(today(),-1);render()`);
  await check(
    `focusVisible()&&!focusVisible(shift(today(),-1))`,
    'reminder resets on next day and never targets history'
  );
  await run(`focusChoices();el('.flow-scroll .sf-row').click()`);
  await check(`tab==='diet'&&fuelScreen==='log'&&!drawer`, 'checking servings opens the actual meal log');
  await run(`state.meals=[];save();render()`);
  await check(`!focusVisible()&&!el('.motion-nudge')`, 'correcting intake removes prompt');
  await run(
    `demoReset();state.workoutVoice=false;startLesson('sitfive',5);askWorkoutFocus();indoorLive.used=42;timerPulse()`
  );
  await check(`drawer==='sf-player'&&pinPreview&&el('.motion-tools')`, 'indoor movement has focus');
  await run(`togglePause()`);
  await check(`!pinPreview&&!el('.motion-preview')&&indoorLive.paused`, 'indoor pause releases focus');
  await run(`demoReset();trackSetup('timer',5);beginTrack();askWorkoutFocus();releaseWorkoutFocus()`);
  await check(`drawer==='sf-timer'&&!pinPreview&&!indoorLive.paused`, 'user exit does not interrupt timer');
  await run(`demoReset();startGym(0);askWorkoutFocus();liveMinimize()`);
  await check(`!drawer&&!pinPreview&&currentLive()`, 'minimizing strength also releases focus');
  await run(`demoReset()`);
}

async function positionRequests({ run, check, call, delay, shot }) {
  // Reuse the production handlers with a recording phone adapter. No real network or data.
  const html = frame
    .replace('const bridge = window.Phone;', 'let bridge = null;')
    .replace(/(?:refreshForecast|useTrainingLocation)=\(\)=>toast\([^\n]+/g, '')
    .replace('const diningDemo = window.diningSample;', 'const diningDemo = null;');
  await call('Page.navigate', { url: 'about:blank?location-qa' });
  await delay(120);
  await run('document.open();document.write(' + JSON.stringify(html) + ');document.close()');
  await delay(240);
  await run(`window.calls=[];window.fine=false;
  window.fix={name:'城市 · 区',lat:22.552459,lon:114.049862,accuracy:4,ageMs:0};
  window.response=(v,id=positionSeq)=>weatherEvent('place',JSON.stringify({...fix,...v,id}));
  bridge=new Proxy({
    hasWeatherPermission:()=>fine,save:()=>true,track:()=>'{}',aiName:()=>'',modelInfo:()=>'{}',
    weatherLocation:(id,ask)=>calls.push(['request',id,ask]),
    weatherAt:(...args)=>calls.push(['weather',...args]),nearDining:(...args)=>calls.push(['near',...args])},
    {get:(target,name)=>target[name]||(()=>null)});
  state.weatherPlace=null;state.weatherData=null;state.followWeather=true;lastAutoPlace=0;autoWeather();`);
  await check(`!calls.length&&!!positionNotice&&!nearbyOrigin`, 'coarse grant never starts auto weather');
  await run(`weatherPlaceSheet();askPlace();response({})`);
  await check(
    `calls.length===1&&calls[0][0]==='request'&&calls[0][2]&&!nearbyOrigin`,
    'accurate numbers still require permission'
  );
  await run(`fine=true;askPlace();response({accuracy:1500})`);
  await check(`!nearbyOrigin&&!calls.some(c=>c[0]==='weather')`, 'bad accuracy blocks weather');
  await run(`askPlace();response({},positionSeq-1)`);
  await check(`locationContext==='place'&&!nearbyOrigin`, 'stale callback ignored');
  await run(`response({})`);
  await check(
    `calls.at(-1)[0]==='weather'&&calls.at(-1)[1]===fix.lat&&calls.at(-1)[2]===fix.lon`,
    'weather receives both original coordinates'
  );
  await check(
    `state.weatherPlace.mode==='device'&&state.weatherPlace.lat==null&&!storedState.includes('22.552459')&&!storedState.includes('114.049862')`,
    'no weather fix in diary'
  );
  await run(`weatherBusy=false;lastAutoPlace=Date.now()-1860000;autoWeather()`);
  await check(
    `calls.at(-1)[0]==='request'&&!calls.at(-1)[2]`,
    'periodic refresh requests new fix without dialog'
  );
  await run(`state.weatherData={at:Date.now()-900000,current:{time:today()+'T10:00',weather_code:1,apparent_temperature:19,wind_speed_10m:3},daily:{time:[today()]}};
    window.expiredPosition=positionSeq;positionTimedOut(expiredPosition);response({},expiredPosition)`);
  await check(
    `!nearbyOrigin && !locationContext && !!positionNotice && !weatherFor(today()) && !!cachedWeather() && weatherChip().includes('上次')`,
    'indoor timeout keeps a labelled weather report, never a route or dining origin'
  );
  await run(`weatherPlaceSheet()`);
  await shot('dev/checks/indoor-fallback.png');
  await run(`askPlace()`);
  await check(
    `$('sheet').innerText.includes('取消定位') && $('sheet').innerText.includes('上次天气')`,
    'indoor refresh can be cancelled and keeps last weather time visible'
  );
  await run(`window.late=positionSeq;askPlace();response({},late);`);
  await check(
    `!locationContext&&!nearbyOrigin&&$('sheet').innerText.includes('已停止定位')`,
    'cancel ignores late native position'
  );
  await run(`fine=false`);
  await check(
    `!cachedWeather()&&!weatherChip().includes('上次')`,
    'revoked precise grant hides cached weather'
  );
  await run(`fine=true;state.weatherData.at=Date.now()-7*3600000`);
  await check(`!cachedWeather()`, 'old indoor weather expires');
  await run(`askPlace();response({accuracy:27,ageMs:4000});openDietAt(today());startNearby()`);
  await check(
    `calls.at(-1)[0]==='near'&&calls.at(-1)[1]===fix.lat&&calls.at(-1)[2]===fix.lon`,
    'nearby search uses original coordinates'
  );
  await run(`near.busy='';nearbyOrigin.at=Date.now()-16000;searchNearby()`);
  await check(
    `calls.at(-1)[0]==='request'&&locationContext==='nearDining'&&!near.origin`,
    'no stale reuse for nearby places'
  );
  await run(`fine=false;response({})`);
  await check(
    `near.permissionError&&!near.origin&&!near.places.length&&!isLocalOrigin()`,
    'permission lost while near request pending'
  );
  await check('!nearbyOrigin', 'failed location invalidates former fix');
  await run(
    "shut();visit('today');weatherBusy=false;lastAutoPlace=Date.now();autoWeather();fine=true;autoWeather()"
  );
  await check(
    "locationContext==='autoWeather' && !calls.at(-1)[2]",
    'exact permission restored resumes weather without waiting'
  );
  await run("response({});shut();trackSetup('run');beginTrack()");
  await check("drawer==='sf-setuptrack'&&!routeViewer", 'native adapter never starts a simulated route');
  await run('shut();openDietAt(today());fine=false;startNearby();');
  await check(
    "locationContext==='nearDining'&&calls.at(-1)[2]&&!near.origin",
    'first nearby visit requests exact location'
  );
  await run('response({});positionSettings(true);fine=true;resumePosition();');
  await check(
    "locationContext==='nearDining'&&calls.at(-1)[0]==='request'&&!pendingPositionReturn",
    'return from settings retries the active lookup'
  );
  await run(
    "response({});fine=false;diningEvent('nearbyList',JSON.stringify({id:near.id,places:[{name:'stale'}]}));"
  );
  await check(
    'near.permissionError&&!near.origin&&!nearbyOrigin&&!near.places.length',
    'ignore in-flight stores if permission is withdrawn'
  );
  await run(
    "shut();state.weatherPlace=null;state.followWeather=false;positionNotice='';state.weatherDisabled=false;visit('today');document.querySelector('.sf-weather').click()"
  );
  await check(
    "locationContext==='main'&&calls.at(-1)[0]==='request'",
    'home weather opens location directly'
  );
  await run('fine=true;response({});weatherBusy=false;');
  await offlineStreets({ run, check, delay });
}
async function offlineStreets({ run, check, delay }) {
  await run(`shut();window.view=document.querySelector.bind(document);
  window.emptyTest={id:'route-test',mode:'walk',path:[],metres:0,seconds:1,signal:'定位中',quiet:true,paused:false};
  showTrack(emptyTest); clearInterval(trackWatch);
  window.unset=view('.route-preparing b'); routeViewer.update(emptyTest)`);
  await check(
    "!routeViewer.map && unset===view('.route-preparing b') && unset.innerText.includes('等待')",
    'no tiles and no repeated announcements before first fix'
  );
  await run('routeViewer.update({...emptyTest,paused:true});');
  await check(
    "!routeViewer.map && view('.route-preparing b').innerText.includes('暂停')",
    'pausing before the first fix'
  );
  await run(`window.sourceTiles=L.tileLayer; window.outage=2; window.countTiles=0;
    const img=document.createElement('canvas').toDataURL();
    const mock=L.TileLayer.extend({
      getTileUrl(){return outage===2 || (outage===1 && countTiles++%2) ? 'data:image/png;base64,AA==' : img}
    });
    L.tileLayer=(url,opts)=>new mock(url,opts);
    window.sampleData={...emptyTest,path:[[22552459,114049862,1],[22552523,114049862,0]]};
    routeViewer.update(sampleData);window.oldMap=routeViewer.map;true`);
  await delay(390);
  await check(
    "routeViewer.message.innerText.includes('暂不可用') && routeViewer.line.getLatLngs()[0].length===2 && view('[data-action=retry]')",
    'offline retains GPS geometry and retry'
  );
  await run("window.previous=routeViewer.tiles;outage=1;view('[data-action=retry]').click()");
  await delay(330);
  await check(
    "routeViewer.message.innerText.includes('部分街道') && !oldMap.hasLayer(previous)",
    'partial tiles and replacement'
  );
  await run(
    "outage=0;view('[data-action=retry]').click();previous.fire('tileerror');previous.fire('load');true"
  );
  await delay(300);
  await check(
    "routeViewer.message.hidden && routeViewer.map===oldMap && view('.route-pin.here')",
    'street data retry preserves position'
  );
  await run("for(let n=0;n<6;n++)routeViewer.handle('streets');L.tileLayer=sourceTiles;true");
  await delay(300);
  await check(
    "view('.leaflet-pane') && document.querySelectorAll('.leaflet-tile-pane .leaflet-layer').length===1 && routeViewer.message.hidden",
    'repeated map toggles leave one layer'
  );
  await run(
    "shut();trackReview({...emptyTest,name:'健走',kind:'track',day:today(),time:'12:00',laps:[]});true"
  );
  await check(
    "!routeViewer && view('.trip-no-fix') && !view('.trip-actions')",
    'finished without a location keeps the timer only'
  );
}
