'use strict';
// The standalone HTML demonstrates gestures without loading real tiles or reading a location.
// All streets and the moving runner here are invented and never included in the Android assets.
window.streetDemo = (() => {
  const lat0 = 22.55,
    lon0 = 114.05;
  const pos = ([x, y]) => [lat0 - y / 111300, lon0 + x / 102800];
  const loop = [
    [-218, 86],
    [-233, 54],
    [-229, 19],
    [-214, -25],
    [-212, -97],
    [-192, -131],
    [-131, -160],
    [-81, -154],
    [-38, -122],
    [7, -130],
    [87, -172],
    [139, -167],
    [192, -134],
    [201, -101],
    [176, -62],
    [140, -9],
    [124, 17],
    [128, 61],
    [169, 87],
    [218, 98],
    [262, 125],
    [270, 158],
    [239, 183],
    [156, 205],
    [87, 189],
    [24, 147],
    [-8, 126],
    [-92, 117],
    [-144, 133],
    [-172, 137],
  ];
  const route = [];
  for (let i = 1; i < loop.length; i++) {
    const a = loop[i - 1],
      b = loop[i];
    const steps = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 7);
    for (let k = 0; k < steps; k++) route.push(pos(a.map((v, j) => v + ((b[j] - v) * k) / steps)));
  }
  route.push(pos(loop.at(-1)));
  const path = route.map(([lat, lng], i) => [
    Math.round(lat * 1000000),
    Math.round(lng * 1000000),
    i === 0 ? 1 : 0,
    i * 5,
  ]);
  function draw(L, map) {
    const District = L.GridLayer.extend({
      createTile(coords) {
        const tile = document.createElement('canvas');
        const z = coords.z;
        tile.width = tile.height = 512;
        const ctx = tile.getContext('2d');
        const origin = map.project([lat0, lon0], z);
        const u = map.project(pos([100, 0]), z).subtract(origin).x / 100;
        ctx.scale(2, 2);
        ctx.fillStyle = '#edf1f1';
        ctx.fillRect(0, 0, 256, 256);
        ctx.translate(origin.x - coords.x * 256, origin.y - coords.y * 256);
        ctx.scale(u, u);
        function shape(points, fill, stroke, width) {
          ctx.beginPath();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (const [x, y] of points) ctx.lineTo(x, y);
          if (fill) {
            ctx.fillStyle = fill;
            ctx.closePath();
            ctx.fill();
          }
          if (stroke) {
            ctx.lineWidth = width;
            ctx.strokeStyle = stroke;
            ctx.stroke();
          }
        }
        function name(text, x, y, color = '#596975', size = 11) {
          if (z < 15) return;
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(1 / u, 1 / u);
          ctx.textAlign = 'center';
          ctx.font = '600 ' + size + 'px Microsoft YaHei,sans-serif';
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#ffffffac';
          ctx.strokeText(text, 0, 0);
          ctx.fillStyle = color;
          ctx.fillText(text, 0, 0);
          ctx.restore();
        }
        for (let x = -1250; x < 1250; x += 180) {
          for (let y = -1130; y < 1150; y += 130) {
            if (x > -510 && x < 365 && y > -440 && y < 235) continue;
            ctx.fillStyle = '#e0e7e9';
            for (let j = 0; j < 3; j++)
              for (let k = 0; k < 2; k++) ctx.fillRect(x + j * 51 + 20, y + 22 + k * 53, 36, 31);
          }
        }
        const green = [
          [-346, -241],
          [-280, -254],
          [-180, -226],
          [-63, -247],
          [55, -242],
          [278, -271],
          [314, -180],
          [280, -93],
          [335, 10],
          [316, 156],
          [257, 223],
          [92, 259],
          [-154, 223],
          [-271, 237],
          [-302, 101],
          [-363, -73],
        ];
        shape(green, '#ceebce', '#c2e2c4', 3);
        const lake = [
          [-176, 20],
          [-148, -76],
          [-103, -99],
          [-41, -66],
          [19, -79],
          [82, -111],
          [126, -88],
          [115, -60],
          [69, -15],
          [74, 52],
          [49, 84],
          [-2, 77],
          [-41, 41],
          [-104, 70],
          [-152, 55],
        ];
        shape(lake, '#98d5ee', '#98d5ee', 4);
        shape(
          [
            [-117, -45],
            [-108, -57],
            [-80, -65],
            [-59, -47],
            [-72, -33],
            [-106, -30],
          ],
          '#cceabd'
        );
        for (const line of [
          [
            [-1600, 339],
            [-651, 316],
            [-400, 307],
            [-84, 300],
            [318, 303],
            [592, 242],
            [1600, 323],
          ],
          [
            [-1600, -328],
            [-408, -325],
            [-100, -306],
            [177, -321],
            [430, -330],
            [1600, -335],
          ],
          [
            [-352, -1200],
            [-398, -307],
            [-420, -120],
            [-357, 121],
            [-343, 460],
            [-341, 1200],
          ],
          [
            [380, -1210],
            [371, -257],
            [384, -71],
            [427, 30],
            [502, 139],
            [607, 1550],
          ],
        ]) {
          shape(line, null, '#d6dede', 25);
          shape(line, null, '#fff', 20);
        }
        const bend = [
          [-185, 142],
          [-230, 120],
          [-239, 106],
          [-218, 86],
        ];
        for (const line of [
          loop,
          bend,
          [
            [-404, -55],
            [-214, -25],
            [-112, -20],
            [80, -4],
            [141, -9],
            [395, -24],
          ],
          [
            [6, -310],
            [7, -130],
            [42, -93],
            [85, -42],
            [140, -9],
          ],
          [
            [3, 310],
            [-8, 126],
            [-11, 54],
          ],
          [
            [129, 65],
            [201, 31],
            [261, 0],
            [258, -70],
            [201, -101],
          ],
          [
            [-131, -160],
            [-229, -214],
            [-269, -297],
          ],
        ]) {
          shape(line, null, '#a6cba9', 7);
          shape(line, null, '#fcfbef', 5);
        }
        name('湖心公园', -35, 14, '#186680', 13);
        name('北门', 12, -212);
        name('体育馆', -521, -122);
        name('滨河路', 188, 312);
        name('文体路', -136, -310);
        name('东门', 287, -25);
        name('南门', -10, 250);
        name('绿道', -293, -39, '#46785f');
        return tile;
      },
    });
    return new District({ keepBuffer: 0 }).addTo(map);
  }
  const total = (points) =>
    Math.round(points.slice(1).reduce((d, p, i) => d + trailDistance(points[i], p), 0));
  function make(count) {
    const points = path.slice(0, count);
    const seconds = points.at(-1)[3];
    return {
      id: 'sample' + uid(),
      mode: 'walk',
      day: today(),
      time: '17:30',
      title: '公园健走',
      name: '健走',
      kind: 'track',
      photo: 2,
      seconds,
      metres: total(points),
      path: points,
      fixes: points.length,
      laps: [],
      signal: '模拟定位',
      started: Date.now() - seconds * 1000,
      quiet: true,
      paused: false,
      goalMinutes: 25,
    };
  }
  let now = null,
    prevTime = 0;
  const before = nativeRun,
    action = controlRun,
    stop = endTrack;
  nativeRun = (full = false) => {
    if (!now) return before(full);
    if (!now.paused) {
      const elapsed = Math.floor((Date.now() - prevTime) / 1000);
      if (elapsed > 0) {
        now.seconds += elapsed;
        prevTime += elapsed * 1000;
        const n = Math.min(path.length, Math.floor(now.seconds / 5) + 1);
        if (n > now.fixes) {
          now.path = path.slice(0, n);
          now.metres = total(now.path);
          now.fixes = n;
        }
      }
    }
    return { ...now, path: full ? now.path : undefined };
  };
  controlRun = (a) => {
    if (!now) return action(a);
    if (a === 'voice') now.quiet = !now.quiet;
    else {
      now.paused = a === 'pause';
      prevTime = Date.now();
    }
    showTrack();
  };
  endTrack = () => {
    if (!now) return stop();
    const data = nativeRun(true);
    now = null;
    trackReview(data);
  };
  return {
    draw,
    reset() {
      now = null;
      clearInterval(trackWatch);
    },
    start(options = {}) {
      now = make(Math.round(path.length * 0.62));
      Object.assign(now, options);
      now.name = modeTypes[now.mode];
      if (options.mode) now.title = now.name + ' · 模拟路线';
      prevTime = Date.now();
      showTrack();
    },
    history() {
      const sample = make(path.length);
      sample.pinned = true;
      state.exercise.push(sample);
      save();
      recordDetail(sample.id);
    },
  };
})();
