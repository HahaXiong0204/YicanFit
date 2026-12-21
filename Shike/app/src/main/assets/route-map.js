'use strict';
// GPS and GPX use millionths of a degree in WGS 84. Only projected tile indices leave Android.
function routeGeometry(path) {
  const sections = [];
  let last, section;
  for (const pt of path || []) {
    if (
      !Array.isArray(pt) ||
      !Number.isFinite(pt[0]) ||
      !Number.isFinite(pt[1]) ||
      Math.abs(pt[0]) > 90000000 ||
      Math.abs(pt[1]) > 180000000
    ) {
      section = null;
      continue;
    }
    const lat = pt[0] / 1e6;
    let lng = pt[1] / 1e6;
    // Draw the short crossing when a trail passes the antimeridian.
    if (last) lng += 360 * Math.round((last[1] - lng) / 360);
    if (pt[2] || !section) {
      section = [];
      sections.push(section);
    }
    last = [lat, lng];
    section.push(last);
  }
  return { sections, start: sections[0]?.[0], last };
}
function routeMapSlot() {
  return '<div class="route-slot" id="route-slot"></div>';
}

let routeViewer = null;
function disposeRouteMap() {
  if (routeViewer) {
    routeViewer.destroy();
    routeViewer = null;
  }
}

function mountRouteMap(data, live = false) {
  const slot = $('route-slot');
  if (!slot) return;
  disposeRouteMap();
  routeViewer = new RouteViewer(slot, live);
  routeViewer.update(data);
}

function showStreetCredit() {
  if (bridge?.showMapLicense) {
    bridge.showMapLicense();
  } else {
    toast('地图数据许可见 www.openstreetmap.org/copyright');
  }
}
class RouteViewer {
  constructor(slot, live) {
    this.slot = slot;
    this.live = live;
    this.L = window.L;
    this.mode = live ? 'follow' : 'all';
    this.streets = state.streetMap !== false;
    this.demo = !bridge && window.streetDemo;
    this.shell = document.createElement('section');
    this.shell.className = 'route-window' + (live ? ' live' : '');
    this.shell.setAttribute('aria-label', live ? '实时运动地图' : '运动路线图');
    slot.append(this.shell);
    this.shell.innerHTML = `<div class="route-viewport" role="region" aria-label="街道与运动路线"></div>
      <div class="route-preparing" role="status"></div>
      <div class="route-overlay" hidden>
        <div class="route-tools">
         <button type="button" class="map-wide" data-action="expand" aria-label="全屏查看地图">${ic('fullscreen')}</button>
         <button type="button" class="map-tiles" data-action="streets" aria-label="显示街道底图">${ic('layers')}</button>
        </div>
        <div class="route-scale-zoom">
         <button type="button" data-action="plus" aria-label="放大地图">${ic('add')}</button>
         <button type="button" data-action="minus" aria-label="缩小地图">${ic('remove')}</button>
        </div>
        <div class="route-mode">
          <button type="button" data-action="all" aria-label="查看全程" aria-pressed="false">${ic('crop_free')}全程</button>
          ${live ? `<button type="button" data-action="follow" aria-label="跟随最新位置" aria-pressed="false">${ic('my_location')}跟随</button>` : ''}
        </div>
        <div class="route-tile-note" role="status" hidden></div>
        <div class="route-credit">
          ${this.demo ? '<span>示例街区</span>' : '<button type="button" data-action="credit" aria-label="地图版权与许可">© OpenStreetMap contributors</button>'}
        </div>
      </div>
      <div class="route-readout" hidden></div>`;
    this.stage = this.part('.route-viewport');
    this.empty = this.part('.route-preparing');
    this.message = this.part('.route-tile-note');
    this.panel = this.part('.route-overlay');
    this.shell.onclick = (e) => {
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action) this.handle(action);
    };
    this.stamp = 0;
    this.points = null;
    this.pins = [];
    this.lastPath = null;
  }
  part(selector) {
    return this.shell.querySelector(selector);
  }
  init() {
    const L = this.L;
    const map = (this.map = L.map(this.stage, {
      zoomControl: false,
      attributionControl: false,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
      scrollWheelZoom: false,
      trackResize: false,
      minZoom: 2,
      maxZoom: 19,
      preferCanvas: true,
      keyboard: true,
      doubleClickZoom: true,
      tapHold: false,
    }));
    L.control.scale({ imperial: false, maxWidth: 70, position: 'bottomleft' }).addTo(map);
    this.stage.setAttribute('aria-label', '地图，可拖动或使用双指缩放');
    const onUserMove = () => {
      if (this.programMove) return;
      this.mode = 'free';
      this.status();
    };
    map.on('dragstart zoomstart', onUserMove);
    map.on('zoomend', () => this.status());
    this.stage.addEventListener('keydown', (e) => {
      if (e.key.startsWith('Arrow')) onUserMove();
    });
    const line = { interactive: false, smoothFactor: 0.65, lineCap: 'round', lineJoin: 'round' };
    this.outline = L.polyline([], { ...line, color: '#ffffff', weight: 8, opacity: 0.98 }).addTo(map);
    this.line = L.polyline([], { ...line, color: '#007c5a', weight: 4.8, opacity: 1 }).addTo(map);
    this.observe = new ResizeObserver(() => this.resize());
    this.observe.observe(this.stage);
  }
  status() {
    if (!this.map) return;
    for (const key of ['all', 'follow']) {
      this.part(`[data-action="${key}"]`)?.setAttribute('aria-pressed', String(this.mode === key));
    }
    this.part('.map-tiles').setAttribute('aria-pressed', String(this.streets));
    const zoom = this.map.getZoom();
    this.part('[data-action="plus"]').disabled = zoom >= this.map.getMaxZoom();
    this.part('[data-action="minus"]').disabled = zoom <= this.map.getMinZoom();
    this.placePins();
  }
  setMessage(label, retry = false) {
    this.message.hidden = !label;
    this.message.textContent = label;
    if (retry)
      this.message.insertAdjacentHTML('beforeend', '<button type="button" data-action="retry">重试</button>');
  }
  streetLayer() {
    const map = this.map;
    if (!map) return;
    this.stamp++;
    const stamp = this.stamp;
    if (this.tiles) {
      map.removeLayer(this.tiles);
      this.tiles.off();
      this.tiles = null;
    }
    this.shell.classList.toggle('no-streets', !this.streets);
    this.part('.route-credit').hidden = !this.streets;
    this.status();
    if (!this.streets) {
      this.setMessage('仅轨迹');
      return;
    }
    if (this.demo) {
      this.tiles = this.demo.draw(this.L, map);
      this.setMessage('');
      return;
    }
    if (!bridge) {
      this.setMessage('当前仅显示轨迹');
      this.part('.route-credit').hidden = true;
      return;
    }
    const tiles = (this.tiles = this.L.tileLayer('/streets/{z}/{x}/{y}.png', {
      minZoom: 2,
      maxZoom: 19,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 1,
    }));
    let errors = 0;
    tiles.on('loading', () => {
      if (stamp !== this.stamp) return;
      errors = 0;
      if (!this.stage.querySelector('.leaflet-tile-loaded')) this.setMessage('正在加载地图');
    });
    tiles.on('tileerror', () => {
      errors++;
    });
    tiles.on('load', () => {
      if (stamp !== this.stamp) return;
      const missing = Array.from(this.stage.querySelectorAll('img.leaflet-tile')).some(
        (i) => i.complete && !i.naturalWidth
      );
      if (errors || missing) {
        const visible = Array.from(this.stage.querySelectorAll('img.leaflet-tile')).some(
          (i) => i.complete && i.naturalWidth
        );
        this.setMessage(visible ? '部分街道未加载' : '地图暂不可用', true);
      } else this.setMessage('');
    });
    tiles.addTo(map);
  }
  pin(point, kind, label) {
    const L = this.L;
    const dot = ['here', 'hold', 'weak'].includes(kind);
    const icon = L.divIcon({
      className: 'route-pin ' + kind,
      html: dot ? '<i></i>' : `<span>${label}</span>`,
      iconSize: [26, 26],
      iconAnchor: dot ? [13, 13] : [13, 27],
    });
    return L.marker(point, {
      icon,
      keyboard: false,
      interactive: false,
      title: label,
      alt: label,
      zIndexOffset: kind === 'start' ? 50 : 1000,
    }).addTo(this.map);
  }
  placePins() {
    if (!this.pins.length) return;
    const a = this.map.latLngToLayerPoint(this.points.start);
    const b = this.map.latLngToLayerPoint(this.points.last);
    const close = a.distanceTo(b) < 36;
    const single = this.points.sections.length === 1 && this.points.sections[0].length === 1;
    this.pins[0].getElement().classList.toggle('coincide', close);
    this.pins[0].getElement().hidden = single;
    this.pins[1].getElement().classList.toggle('close-finish', close && !single && !this.live);
  }
  setPins(paused, weak) {
    const kind = this.live ? (paused ? 'hold' : weak ? 'weak' : 'here') : 'finish';
    if (this.kind !== kind) {
      this.pins.forEach((p) => p.remove());
      this.pins = [
        this.pin(this.points.start, 'start', '起'),
        this.pin(
          this.points.last,
          kind,
          this.live ? (paused ? '暂停位置' : weak ? '最后定位' : '最新位置') : '终'
        ),
      ];
      this.kind = kind;
    } else {
      this.pins[0].setLatLng(this.points.start);
      this.pins[1].setLatLng(this.points.last);
    }
    this.placePins();
  }
  center() {
    if (!this.map || !this.points?.last || this.mode === 'free') return;
    this.programMove = true;
    try {
      if (this.mode === 'all') {
        const bounds = this.line.getBounds();
        this.map.fitBounds(bounds, {
          maxZoom: 18,
          paddingTopLeft: [50, 55],
          paddingBottomRight: [50, 66],
          animate: false,
        });
      } else {
        this.map.setView(this.points.last, this.map.getZoom() ?? 17, { animate: false });
      }
    } finally {
      this.programMove = false;
    }
    this.status();
  }
  resize() {
    if (!this.map || !this.stage.isConnected) return;
    this.map.invalidateSize({ animate: false, pan: true });
    this.center();
  }
  expand() {
    if (!this.map) return;
    const sheet = $('sheet');
    this.expanded = !this.expanded;
    const expand = this.expanded;
    const wide = this.part('.map-wide');
    if (expand) {
      this.slot.style.height = this.shell.offsetHeight + 'px';
      sheet.append(this.shell);
    } else {
      this.slot.append(this.shell);
      this.slot.style.height = '';
    }
    for (const child of sheet.children) if (child !== this.shell) child.inert = expand;
    this.shell.classList.toggle('expanded', expand);
    wide.innerHTML = ic(expand ? 'fullscreen_exit' : 'fullscreen');
    wide.setAttribute('aria-label', expand ? '退出全屏地图' : '全屏查看地图');
    this.part('.route-readout').hidden = !expand;
    wide.focus({ preventScroll: true });
    this.resize();
  }
  handle(action) {
    if (!this.map) return;
    switch (action) {
      case 'expand':
        this.expand();
        break;
      case 'all':
      case 'follow':
        this.mode = action;
        this.center();
        break;
      case 'plus':
      case 'minus':
        this.mode = 'free';
        this.map.setZoom(this.map.getZoom() + (action === 'plus' ? 1 : -1));
        this.status();
        break;
      case 'credit':
        showStreetCredit();
        break;
      case 'streets':
        state.streetMap = !this.streets;
        if (!save()) return;
        this.streets = state.streetMap;
        this.streetLayer();
        break;
      case 'retry':
        if (!this.streets) return;
        this.streetLayer();
        break;
    }
  }
  update(data) {
    const path = data.path || [];
    if (!path.length || !this.L) {
      const key = this.L ? (data.paused ? 'paused' : 'waiting') : 'error';
      if (this.emptyState === key) return;
      this.emptyState = key;
      if (!this.L) {
        this.empty.textContent = '地图加载失败，运动数据仍可记录。';
        return;
      }
      this.empty.innerHTML =
        '<div class="gps-halo">' +
        ic(this.live ? 'my_location' : 'location_on') +
        '</div>' +
        `<b>${this.live ? (data.paused ? '记录已暂停' : '等待 GPS 定位') : '没有可用的路线'}</b><span>${this.live ? '定位成功后，这里会显示当前位置' : '本次仅保留运动数据'}</span>`;
      return;
    }
    const first = !this.map;
    const changed = this.lastPath !== path || this.length !== path.length;
    if (first || changed) {
      const points = routeGeometry(path);
      if (!points.last) {
        this.empty.textContent = '没有可显示的轨迹点';
        return;
      }
      this.points = points;
      this.lastPath = path;
      this.length = path.length;
      this.panel.hidden = false;
      this.empty.hidden = true;
      if (first) this.init();
      this.line.setLatLngs(points.sections);
      this.outline.setLatLngs(points.sections);
      this.center();
    }
    if (first || changed || this.paused !== !!data.paused || this.weak !== !!data.weak)
      this.setPins(!!data.paused, !!data.weak);
    this.paused = !!data.paused;
    this.weak = !!data.weak;
    if (first) this.streetLayer();
    const [distance, unit] = trackDistance(data.metres || 0);
    const readout = this.part('.route-readout');
    const text =
      `${distance} ${unit}　·　${data.seconds ? formatDuration(data.seconds, true) : '路线详情'}` +
      (this.live ? '　·　' + (data.paused ? '已暂停' : data.signal || '记录中') : '');
    if (readout.textContent !== text) readout.textContent = text;
  }
  destroy() {
    this.stamp++;
    this.observe?.disconnect();
    this.map?.remove();
    this.tiles?.off();
    this.shell.remove();
    this.map = null;
  }
}
