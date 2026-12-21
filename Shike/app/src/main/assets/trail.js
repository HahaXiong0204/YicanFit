'use strict';
let trailPreview = null;
const trailList = () => state.trails || [];
function routeBook() {
  const logs = state.exercise.filter((x) => x.path?.length > 1 && x.pinned);
  const files = trailList();
  const cards =
    files
      .map((x, i) =>
        panel(
          trackPath(x.path, true) +
            sfRow(x.title, '已导入 · 约 ' + kilo(x.metres) + ' 公里', `showTrail(${i})`)
        )
      )
      .join('') +
    logs
      .map((x) =>
        panel(
          trackPath(x.path, true) +
            sfRow(x.title, shortDay(x.day) + ' · ' + kilo(x.metres) + ' 公里', `recordDetail('${x.id}')`)
        )
      )
      .join('');
  sfShow(
    '路线',
    `<input hidden type="file" id="sf-gpx" accept=".gpx,application/gpx+xml" onchange="readRouteFile(this.files[0])">` +
      sfTitle('附近运动地点') +
      `<div class="sf-grid-3">${['公园跑道', '绿道', '体育场'].map((k, i) => entry(['directions_run', 'directions_bike', 'place'][i], k, `route({name:'附近${k}'})`, ['', 'blue', 'violet'][i])).join('')}</div>` +
      `<p class="note">在高德地图搜索附近的场地和入口。</p>` +
      sfTitle('我的路线', `<small>${files.length + logs.length} 条</small>`) +
      (cards ||
        sfEmpty(
          '还没有收藏路线',
          '完成一次户外运动后，可以收藏轨迹或导入 GPX 文件。',
          softTo('查看历史记录', 'historyHub()')
        )),
    'sf-book',
    'shut()',
    callTo('导入 GPX 路线', 'chooseTrailFile()', 'add')
  );
}
function chooseTrailFile() {
  if (bridge?.importTrail) bridge.importTrail();
  else $('sf-gpx').click();
}
async function readRouteFile(f) {
  if (!f) return;
  if (f.size > 3000000) return toast('请选择 3 MB 以内的 GPX 文件');
  try {
    previewTrailText(await f.text());
  } catch {
    toast('文件读取失败，请重试。');
  }
}
function trailDistance(a, b) {
  const k = Math.PI / 180000000,
    dy = ((b[0] - a[0]) * k) / 2,
    dx = ((b[1] - a[1]) * k) / 2;
  return (
    12742000 *
    Math.asin(
      Math.min(1, Math.sqrt(Math.sin(dy) ** 2 + Math.cos(a[0] * k) * Math.cos(b[0] * k) * Math.sin(dx) ** 2))
    )
  );
}
function parseTrail(text) {
  if (typeof text !== 'string' || text.length > 3000000 || /<!DOCTYPE|<!ENTITY/i.test(text))
    throw Error('格式不支持，请使用标准 GPX');
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.documentElement.localName !== 'gpx' || doc.getElementsByTagName('parsererror').length)
    throw Error('需要可读的 GPX 路线文件');
  const nodes = (node, tag) => Array.from(node.getElementsByTagNameNS('*', tag));
  const segments = nodes(doc, 'trkseg'),
    groups = segments.length ? segments : nodes(doc, 'rte');
  if (groups.length > 256) throw Error('路线分段太多，请先简化轨迹');
  let path = [],
    metres = 0,
    count = 0;
  for (const seg of groups) {
    let first = true;
    for (const p of nodes(seg, segments.length ? 'trkpt' : 'rtept')) {
      if (++count > 50000) throw Error('路线点过多，请先简化轨迹');
      const s = p.getAttribute('lat'),
        t = p.getAttribute('lon');
      if (
        !s?.trim() ||
        !t?.trim() ||
        !Number.isFinite(+s) ||
        !Number.isFinite(+t) ||
        Math.abs(+s) > 90 ||
        Math.abs(+t) > 180
      )
        throw Error('请检查 GPX 中的经纬度');
      const point = [Math.round(+s * 1e6), Math.round(+t * 1e6), first ? 1 : 0, 0];
      if (!first) metres += trailDistance(path.at(-1), point);
      path.push(point);
      first = false;
    }
  }
  if (path.length < 2 || metres < 1) throw Error('文件中没有可用的连续轨迹');
  const stride = Math.max(1, Math.ceil(path.length / 1800));
  path = path.filter((p, i, all) => p[2] || i % stride === 0 || i === all.length - 1 || all[i + 1][2]);
  const title = (nodes(doc, 'name')[0]?.textContent || '导入的路线').trim().slice(0, 32);
  return { title, path, metres: round(metres) };
}
function previewTrailText(text) {
  if (drawer !== 'sf-book') return;
  try {
    trailPreview = parseTrail(text);
    showTrail(-1);
  } catch (e) {
    toast(e.message);
  }
}
function showTrail(i) {
  const r = i < 0 ? trailPreview : trailList()[i];
  if (!r) return;
  const d = round(r.metres / 1000, 2);
  sfShow(
    i < 0 ? '核对路线' : '路线详情',
    routeMapSlot() +
      `<h2>${esc(r.title)}</h2><p class="sf-copy">约 ${d} 公里　·　${r.path.length} 个轨迹点</p>` +
      (i < 0
        ? textLabel('路线名称', 'trail-title', r.title, 'text', 'maxlength="32"')
        : panel(
            sfRow('高德导航到起点', '打开前请先核对目的地', `goTrail(${i})`, markIcon('near_me')) +
              sfRow(
                '按这个距离开始跑步',
                '设为距离目标',
                `setTrailDistance(${i})`,
                markIcon('directions_run', 'blue')
              )
          )) +
      `<p class="note">轨迹是路线参考，出行前请核实现场通行情况。</p>` +
      (i < 0 ? '' : button('移除路线', `removeTrail(${i})`, 'link wide')),
    'sf-routeInfo',
    'routeBook()',
    i < 0
      ? callTo('收藏到我的路线', 'saveTrail()', 'star_border')
      : softTo('导出 GPX 文件', `askExportTrail('',${i})`)
  );
  mountRouteMap(r);
}
function goTrail(i) {
  const t = trailList()[i];
  if (!t) return;
  route({ name: t.title + ' 起点', lat: t.path[0][0] / 1e6, lon: t.path[0][1] / 1e6 });
}
function saveTrail() {
  if (!trailPreview || !$('trail-title')) return;
  state.trails ??= [];
  if (state.trails.length >= 30) return toast('最多收藏 30 条导入路线');
  state.trails.unshift({ ...trailPreview, title: $('trail-title').value.trim() || '导入的路线' });
  if (save()) {
    trailPreview = null;
    routeBook();
  }
}
function removeTrail(i) {
  const old = state.trails.splice(i, 1)[0];
  if (save()) {
    routeBook();
    offerUndo('已移除路线', () => {
      state.trails.splice(i, 0, old);
      if (save()) routeBook();
    });
  }
}
function setTrailDistance(i) {
  const t = trailList()[i];
  if (!t || liveConflict()) return;
  if (t.metres < 100 || t.metres > 500000) return toast('当前支持 0.1 到 500 公里');
  trackSetup('run');
  outdoorDraft.metres = t.metres;
  setTrackGoal('metres');
}
function askExportTrail(id, index = -1) {
  sheet(
    '导出路线',
    `<p class="sf-copy">文件包含精确位置和起终点。请留意住址、工作地点等信息，再决定保存位置。</p>` +
      callTo('选择保存位置', `exportTrail('${id}',${index})`) +
      button('返回', id ? `recordDetail('${id}')` : `showTrail(${index})`, 'link wide'),
    'trailExport'
  );
}
function trailXml(t) {
  let xml =
    '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="一餐日记" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>' +
    esc(t.title || '路线') +
    '</name><trkseg>';
  for (const [i, p] of t.path.entries()) {
    if (i && p[2]) xml += '</trkseg><trkseg>';
    xml += `<trkpt lat="${(p[0] / 1e6).toFixed(6)}" lon="${(p[1] / 1e6).toFixed(6)}"/>`;
  }
  return xml + '</trkseg></trk></gpx>';
}
function exportTrail(id, index) {
  const t = id ? state.exercise.find((x) => x.id === id) : trailList()[index];
  if (!t?.path?.length) return;
  const xml = trailXml(t);
  if (bridge) bridge.exportTrail(xml);
  else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([xml], { type: 'application/gpx+xml' }));
    a.download = '路线.gpx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  if (id) recordDetail(id);
  else routeBook();
}
