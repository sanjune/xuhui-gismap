/**
 * 模拟高德地图模式
 * 用于在没有 Key 时预览 UI 和交互
 */

import type { RoadSegment, DistrictInfo, DistrictLevel, AddressSearchResult } from '@/types'

const MOCK_ROADS: RoadSegment[] = [
  { id: 'road-h1', name: '北三环', path: [[116.30, 40.00], [116.50, 40.00]] },
  { id: 'road-h2', name: '北二环', path: [[116.30, 39.95], [116.50, 39.95]] },
  { id: 'road-h3', name: '长安街', path: [[116.30, 39.90], [116.50, 39.90]] },
  { id: 'road-h4', name: '南二环', path: [[116.30, 39.85], [116.50, 39.85]] },
  { id: 'road-v1', name: '西二环', path: [[116.35, 39.80], [116.35, 40.00]] },
  { id: 'road-v2', name: '中轴线', path: [[116.40, 39.80], [116.40, 40.00]] },
  { id: 'road-v3', name: '东二环', path: [[116.45, 39.80], [116.45, 40.00]] },
  { id: 'road-v4', name: '东三环', path: [[116.50, 39.80], [116.50, 40.00]] },
  // L 形道路(3 段):从西南向东北转折
  { id: 'road-l1', name: '西直门北大街', path: [[116.30, 39.92], [116.40, 39.92], [116.40, 39.98]] },
  { id: 'road-l2', name: '崇文门外大街', path: [[116.45, 39.98], [116.45, 39.88], [116.50, 39.88]] },
  { id: 'road-l3', name: '广渠门内大街', path: [[116.42, 39.83], [116.42, 39.88], [116.50, 39.88]] },
  { id: 'road-l4', name: '阜成门外大街', path: [[116.30, 39.93], [116.38, 39.93], [116.38, 39.88]] },
  // U 形道路(4 段):围成小区/地块形状
  { id: 'road-u1', name: '团结湖路', path: [[116.43, 39.93], [116.47, 39.93], [116.47, 39.89], [116.43, 39.89]] },
  { id: 'road-u2', name: '展览路', path: [[116.32, 39.95], [116.36, 39.95], [116.36, 39.91], [116.32, 39.91]] },
]

export function getMockRoads(): RoadSegment[] {
  return MOCK_ROADS
}

class MockLngLat {
  lng: number
  lat: number
  constructor(lng: number, lat: number) {
    this.lng = lng
    this.lat = lat
  }
  getLng() { return this.lng }
  getLat() { return this.lat }
}

class MockPolygon {
  path: MockLngLat[] = []
  options: any = {}
  listeners: Record<string, Function[]> = {}
  el: SVGElement | null = null
  visible = true
  map: MockMap | null = null

  constructor(opts?: any) {
    this.options = opts || {}
    if (opts?.path) {
      this.path = opts.path.map((p: any) =>
        Array.isArray(p) ? new MockLngLat(p[0], p[1]) : p
      )
    }
  }

  getPath() { return this.path }
  setPath(path: any[]) {
    this.path = path.map((p: any) =>
      Array.isArray(p) ? new MockLngLat(p[0], p[1]) : p
    )
  }
  setOptions(opts: any) { Object.assign(this.options, opts) }
  on(event: string, cb: Function) {
    if (!this.listeners[event]) this.listeners[event] = []
    this.listeners[event].push(cb)
  }
  off(event: string, cb: Function) {
    if (!this.listeners[event]) return
    this.listeners[event] = this.listeners[event].filter(f => f !== cb)
  }
  emit(event: string, ...args: any[]) {
    this.listeners[event]?.forEach(cb => cb(...args))
  }
  show() {
    this.visible = true
    if (this.el) this.el.style.display = 'block'
  }
  hide() {
    this.visible = false
    if (this.el) this.el.style.display = 'none'
  }
  setMap(map: MockMap | null) {
    if (this.map && this.map !== map) {
      this.map.remove(this)
    }
    this.map = map
    if (map && this.path.length > 0 && !this.el) {
      map.add(this)
    }
  }
}

class MockPolyline {
  path: MockLngLat[] = []
  options: any = {}
  listeners: Record<string, Function[]> = {}
  el: SVGElement | null = null
  visible = true
  map: MockMap | null = null

  constructor(opts?: any) {
    if (opts?.path) {
      this.path = opts.path.map((p: any) =>
        Array.isArray(p) ? new MockLngLat(p[0], p[1]) : p
      )
    }
    this.options = opts || {}
  }

  getPath() { return this.path }
  setPath(path: any[]) {
    this.path = path.map((p: any) =>
      Array.isArray(p) ? new MockLngLat(p[0], p[1]) : p
    )
  }
  setOptions(opts: any) { Object.assign(this.options, opts) }
  on(event: string, cb: Function) {
    if (!this.listeners[event]) this.listeners[event] = []
    this.listeners[event].push(cb)
  }
  off(event: string, cb: Function) {
    if (!this.listeners[event]) return
    this.listeners[event] = this.listeners[event].filter(f => f !== cb)
  }
  emit(event: string, ...args: any[]) {
    this.listeners[event]?.forEach(cb => cb(...args))
  }
  show() {
    this.visible = true
    if (this.el) this.el.style.display = 'block'
  }
  hide() {
    this.visible = false
    if (this.el) this.el.style.display = 'none'
  }
  setMap(map: MockMap | null) {
    if (this.map && this.map !== map) {
      this.map.remove(this)
    }
    this.map = map
    if (map && this.path.length > 0 && !this.el) {
      map.add(this)
    }
  }
}

class MockMouseTool {
  drawing = false
  mode: 'polygon' | 'polyline' | 'rectangle' = 'polygon'
  points: [number, number][] = []
  tempLine: HTMLDivElement | null = null
  listeners: Record<string, Function[]> = {}
  private clickCb: Function | null = null
  private dblClickCb: Function | null = null
  private moveCb: Function | null = null
  private previewEl: SVGElement | null = null
  private map: MockMap

  constructor(map: MockMap) {
    this.map = map
  }

  polygon(opts?: any) {
    this.mode = 'polygon'
    this.options = opts || {}
    this.startDraw()
  }
  polyline(opts?: any) {
    this.mode = 'polyline'
    this.options = opts || {}
    this.startDraw()
  }
  rectangle(opts?: any) {
    this.mode = 'rectangle'
    this.options = opts || {}
    this.startDraw()
  }

  private startDraw() {
    this.drawing = true
    this.points = []
    this.map.setCursor('crosshair')
    this.map.drawMode = true

    this.clickCb = (e: any) => {
      const lnglat = e.lnglat as MockLngLat
      this.addPoint(lnglat.getLng(), lnglat.getLat())
    }
    this.dblClickCb = () => {
      this.finishDraw()
    }
    this.moveCb = (e: any) => {
      if (this.points.length > 0) {
        const lnglat = e.lnglat as MockLngLat
        this.renderPreview(lnglat.getLng(), lnglat.getLat())
      }
    }

    this.map.on('click', this.clickCb)
    this.map.on('dblclick', this.dblClickCb)
    this.map.on('mousemove', this.moveCb)
  }

  close(clear = false) {
    this.drawing = false
    this.map.setCursor('default')
    this.map.drawMode = false
    if (this.clickCb) this.map.off('click', this.clickCb)
    if (this.dblClickCb) this.map.off('dblclick', this.dblClickCb)
    if (this.moveCb) this.map.off('mousemove', this.moveCb)
    this.clickCb = null
    this.dblClickCb = null
    this.moveCb = null
    this.clearPreview()
    if (clear) this.points = []
  }

  on(event: string, cb: Function) {
    if (!this.listeners[event]) this.listeners[event] = []
    this.listeners[event].push(cb)
  }

  emit(event: string, ...args: any[]) {
    this.listeners[event]?.forEach(cb => cb(...args))
  }

  addPoint(lng: number, lat: number) {
    this.points.push([lng, lat])
    this.renderPreview()
  }

  finishDraw() {
    if (this.points.length < (this.mode === 'polygon' ? 3 : 2)) {
      this.close()
      return
    }
    if (this.mode === 'polygon' || this.mode === 'rectangle') {
      const polygon = new MockPolygon({
        path: [...this.points],
        ...this.options,
      })
      this.emit('draw', { obj: polygon })
    } else {
      // polyline 也转为 polygon 以便统一处理
      const polygon = new MockPolygon({
        path: [...this.points],
        ...this.options,
      })
      this.emit('draw', { obj: polygon })
    }
    this.points = []
    this.clearPreview()
    this.close()
  }

  private options: any = {}

  private renderPreview(currentLng?: number, currentLat?: number) {
    if (this.previewEl && this.previewEl.parentNode) {
      this.previewEl.parentNode.removeChild(this.previewEl)
    }
    if (this.points.length < 1) return

    const rect = this.map.container.getBoundingClientRect()
    const allPoints = [...this.points]
    if (currentLng != null && currentLat != null) {
      allPoints.push([currentLng, currentLat])
    }

    const pointsStr = allPoints.map(([lng, lat]) => {
      const x = ((lng - 121.35) / 0.15) * rect.width
      const y = (1 - (lat - 31.10) / 0.15) * rect.height
      return `${x},${y}`
    }).join(' ')

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:3;'
    svg.setAttribute('width', '100%')
    svg.setAttribute('height', '100%')

    const strokeColor = this.options.strokeColor || '#1677ff'
    const fillColor = this.options.fillColor || '#1677ff'

    // 十字辅助线(跟随鼠标)
    if (currentLng != null && currentLat != null) {
      const cx = ((currentLng - 121.35) / 0.15) * rect.width
      const cy = (1 - (currentLat - 31.10) / 0.15) * rect.height
      const vLine = document.createElementNS('http://www.w3.org/2000/svg', 'line')
      vLine.setAttribute('x1', String(cx))
      vLine.setAttribute('y1', '0')
      vLine.setAttribute('x2', String(cx))
      vLine.setAttribute('y2', String(rect.height))
      vLine.setAttribute('stroke', '#1677ff')
      vLine.setAttribute('stroke-width', '1')
      vLine.setAttribute('stroke-dasharray', '4 4')
      vLine.setAttribute('opacity', '0.5')
      svg.appendChild(vLine)

      const hLine = document.createElementNS('http://www.w3.org/2000/svg', 'line')
      hLine.setAttribute('x1', '0')
      hLine.setAttribute('y1', String(cy))
      hLine.setAttribute('x2', String(rect.width))
      hLine.setAttribute('y2', String(cy))
      hLine.setAttribute('stroke', '#1677ff')
      hLine.setAttribute('stroke-width', '1')
      hLine.setAttribute('stroke-dasharray', '4 4')
      hLine.setAttribute('opacity', '0.5')
      svg.appendChild(hLine)
    }

    if (this.mode === 'polygon' || this.mode === 'rectangle') {
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon')
      poly.setAttribute('points', pointsStr)
      poly.setAttribute('fill', fillColor)
      poly.setAttribute('fill-opacity', '0.15')
      poly.setAttribute('stroke', strokeColor)
      poly.setAttribute('stroke-width', '2')
      poly.setAttribute('stroke-dasharray', '4 4')
      svg.appendChild(poly)
    } else {
      const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline')
      polyline.setAttribute('points', pointsStr)
      polyline.setAttribute('fill', 'none')
      polyline.setAttribute('stroke', strokeColor)
      polyline.setAttribute('stroke-width', '2')
      polyline.setAttribute('stroke-dasharray', '4 4')
      svg.appendChild(polyline)
    }

    // 顶点圆点 + 序号
    this.points.forEach(([lng, lat], idx) => {
      const x = ((lng - 121.35) / 0.15) * rect.width
      const y = (1 - (lat - 31.10) / 0.15) * rect.height
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
      circle.setAttribute('cx', String(x))
      circle.setAttribute('cy', String(y))
      circle.setAttribute('r', '4')
      circle.setAttribute('fill', '#1677ff')
      svg.appendChild(circle)

      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text')
      text.setAttribute('x', String(x + 8))
      text.setAttribute('y', String(y - 8))
      text.setAttribute('fill', '#1677ff')
      text.setAttribute('font-size', '12')
      text.setAttribute('font-weight', 'bold')
      text.textContent = String(idx + 1)
      svg.appendChild(text)
    })

    // 当前绘制段长度文本(最后一点 → 当前鼠标点)
    if (currentLng != null && currentLat != null && this.points.length > 0) {
      const last = this.points[this.points.length - 1]
      const dx = currentLng - last[0]
      const dy = currentLat - last[1]
      const meters = Math.sqrt(dx * dx + dy * dy) * 100000
      const x1 = ((last[0] - 121.35) / 0.15) * rect.width
      const y1 = (1 - (last[1] - 31.10) / 0.15) * rect.height
      const x2 = ((currentLng - 121.35) / 0.15) * rect.width
      const y2 = (1 - (currentLat - 31.10) / 0.15) * rect.height
      const mx = (x1 + x2) / 2
      const my = (y1 + y2) / 2
      const label = meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`
      const segText = document.createElementNS('http://www.w3.org/2000/svg', 'text')
      segText.setAttribute('x', String(mx + 6))
      segText.setAttribute('y', String(my - 6))
      segText.setAttribute('fill', '#fa8c16')
      segText.setAttribute('font-size', '11')
      segText.setAttribute('font-weight', 'bold')
      segText.textContent = label
      svg.appendChild(segText)
    }

    this.map.container.appendChild(svg)
    this.previewEl = svg
  }

  private clearPreview() {
    if (this.previewEl && this.previewEl.parentNode) {
      this.previewEl.parentNode.removeChild(this.previewEl)
    }
    this.previewEl = null
  }
}

class MockPolygonEditor {
  constructor(_map: MockMap, _polygon: MockPolygon) {}
  open() {}
  close() {}
  on() {}
}

class MockMap {
  container: HTMLElement
  overlays: any[] = []
  listeners: Record<string, Function[]> = {}
  drawMode = false
  private clickHandler: ((e: MouseEvent) => void) | null = null
  private dblClickHandler: ((e: MouseEvent) => void) | null = null

  constructor(containerId: string) {
    const el = document.getElementById(containerId)
    if (!el) throw new Error('Map container not found')
    this.container = el
    this.initMockMap()
  }

  private initMockMap() {
    this.container.style.background = '#e5e7eb'
    this.container.style.position = 'relative'
    this.container.style.overflow = 'hidden'

    // 添加网格背景
    const grid = document.createElement('div')
    grid.style.cssText = `
      position: absolute; inset: 0;
      background-image:
        linear-gradient(to right, #d1d5db 1px, transparent 1px),
        linear-gradient(to bottom, #d1d5db 1px, transparent 1px);
      background-size: 40px 40px;
      opacity: 0.5;
    `
    this.container.appendChild(grid)

    // 添加提示标签
    const label = document.createElement('div')
    label.style.cssText = `
      position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
      color: #9ca3af; font-size: 14px; pointer-events: none;
      text-align: center;
    `
    label.innerHTML = '<div>🗺️ 模拟地图模式</div><div style="font-size:12px;margin-top:4px">未配置高德地图 Key，仅用于 UI 预览</div>'
    this.container.appendChild(label)

    // 绑定点击事件
    this.clickHandler = (e) => {
      const rect = this.container.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      const lng = 121.35 + x / rect.width * 0.15
      const lat = 31.10 + (1 - y / rect.height) * 0.15
      this.emit('click', { lnglat: new MockLngLat(lng, lat), pixel: { x, y } })
    }

    this.dblClickHandler = (e) => {
      e.stopPropagation()
      this.emit('dblclick', {})
    }

    const moveHandler = (e: MouseEvent) => {
      const rect = this.container.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      const lng = 121.35 + x / rect.width * 0.15
      const lat = 31.10 + (1 - y / rect.height) * 0.15
      this.emit('mousemove', { lnglat: new MockLngLat(lng, lat), pixel: { x, y } })
    }
    this.container.addEventListener('mousemove', moveHandler)

    this.container.addEventListener('click', this.clickHandler)
    this.container.addEventListener('dblclick', this.dblClickHandler)
  }

  add(overlays: any | any[]) {
    const list = Array.isArray(overlays) ? overlays : [overlays]
    list.forEach(o => {
      this.overlays.push(o)
      if (o && typeof o.getPath === 'function' && o.options && o.options.fillColor !== undefined) {
        this.renderPolygon(o)
      } else if (o && typeof o.getPath === 'function') {
        this.renderPolyline(o)
      }
    })
  }

  /**
   * 将经纬度转换为容器像素坐标(模拟高德 lngLatToContainer)
   * 使用徐汇区坐标范围: 经度 121.35-121.50, 纬度 31.10-31.25
   */
  lngLatToContainer(lng: number, lat: number): { x: number; y: number } {
    const rect = this.container.getBoundingClientRect()
    const x = ((lng - 121.35) / 0.15) * rect.width
    const y = (1 - (lat - 31.10) / 0.15) * rect.height
    return { x, y }
  }

  private renderPolyline(polyline: MockPolyline) {
    const path = polyline.getPath()
    if (path.length < 2) return

    const rect = this.container.getBoundingClientRect()
    const points = path.map((p: MockLngLat) => {
      const x = ((p.getLng() - 121.35) / 0.15) * rect.width
      const y = (1 - (p.getLat() - 31.10) / 0.15) * rect.height
      return `${x},${y}`
    }).join(' ')

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:2;'
    svg.setAttribute('width', '100%')
    svg.setAttribute('height', '100%')

    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline')
    poly.setAttribute('points', points)
    poly.setAttribute('fill', 'none')
    poly.setAttribute('stroke', polyline.options.strokeColor || '#1677ff')
    poly.setAttribute('stroke-width', String(polyline.options.strokeWeight ?? 2))
    poly.setAttribute('stroke-opacity', String(polyline.options.strokeOpacity ?? 1))
    const pe = polyline.options.pointerEvents ?? 'auto'
    poly.style.pointerEvents = pe
    poly.style.cursor = pe === 'auto' ? 'pointer' : 'default'
    if (pe === 'auto') {
      poly.addEventListener('click', (e) => {
        e.stopPropagation()
        polyline.emit('click')
      })
    }

    svg.appendChild(poly)
    this.container.appendChild(svg)
    polyline.el = svg
  }

  remove(overlays: any | any[]) {
    const list = Array.isArray(overlays) ? overlays : [overlays]
    list.forEach(o => {
      const idx = this.overlays.indexOf(o)
      if (idx > -1) this.overlays.splice(idx, 1)
      if (o.el && o.el.parentNode) {
        o.el.parentNode.removeChild(o.el)
      }
    })
  }

  private renderPolygon(polygon: MockPolygon) {
    const path = polygon.getPath()
    if (path.length < 2) return

    const rect = this.container.getBoundingClientRect()
    const points = path.map((p: MockLngLat) => {
      const x = ((p.getLng() - 121.35) / 0.15) * rect.width
      const y = (1 - (p.getLat() - 31.10) / 0.15) * rect.height
      return `${x},${y}`
    }).join(' ')

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:2;'
    svg.setAttribute('width', '100%')
    svg.setAttribute('height', '100%')

    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon')
    poly.setAttribute('points', points)
    poly.setAttribute('fill', polygon.options.fillColor || '#1677ff')
    poly.setAttribute('fill-opacity', String(polygon.options.fillOpacity ?? 0.25))
    poly.setAttribute('stroke', polygon.options.strokeColor || '#1677ff')
    poly.setAttribute('stroke-width', String(polygon.options.strokeWeight ?? 2))
    const pe = polygon.options.pointerEvents ?? 'auto'
    poly.style.pointerEvents = pe
    poly.style.cursor = pe === 'auto' ? 'pointer' : 'default'
    if (pe === 'auto') {
      poly.addEventListener('click', (e) => {
        e.stopPropagation()
        polygon.emit('click')
      })
    }

    svg.appendChild(poly)
    this.container.appendChild(svg)
    polygon.el = svg
  }

  addMarker(lng: number, lat: number) {
    const rect = this.container.getBoundingClientRect()
    const x = ((lng - 116.3) / 0.2) * rect.width
    const y = (1 - (lat - 39.8) / 0.2) * rect.height

    const dot = document.createElement('div')
    dot.style.cssText = `
      position: absolute; left: ${x - 4}px; top: ${y - 4}px;
      width: 8px; height: 8px; border-radius: 50%;
      background: #0ea5e9; z-index: 3;
    `
    this.container.appendChild(dot)
  }

  addControl() {}
  plugin(_plugins: string[], cb?: () => void) { if (cb) cb() }

  on(event: string, cb: Function) {
    if (!this.listeners[event]) this.listeners[event] = []
    this.listeners[event].push(cb)
  }
  off(event: string, cb: Function) {
    if (!this.listeners[event]) return
    this.listeners[event] = this.listeners[event].filter(f => f !== cb)
  }
  emit(event: string, ...args: any[]) {
    this.listeners[event]?.forEach(cb => cb(...args))
  }

  setCursor(cursor: string) {
    this.container.style.cursor = cursor
  }

  destroy() {
    if (this.clickHandler) this.container.removeEventListener('click', this.clickHandler)
    if (this.dblClickHandler) this.container.removeEventListener('dblclick', this.dblClickHandler)
  }
}

const MockGeometryUtil = {
  ringArea(path: [number, number][]) {
    // 简化的多边形面积计算（平面近似）
    if (path.length < 3) return 0
    let area = 0
    for (let i = 0; i < path.length; i++) {
      const j = (i + 1) % path.length
      area += path[i][0] * path[j][1]
      area -= path[j][0] * path[i][1]
    }
    return Math.round(Math.abs(area) * 1000000)
  },
  distanceOfLine(path: [number, number][]) {
    let dist = 0
    for (let i = 1; i < path.length; i++) {
      const dx = path[i][0] - path[i - 1][0]
      const dy = path[i][1] - path[i - 1][1]
      dist += Math.sqrt(dx * dx + dy * dy)
    }
    return Math.round(dist * 100000)
  },
  distance(p1: [number, number], p2: [number, number]) {
    const dx = p2[0] - p1[0]
    const dy = p2[1] - p1[1]
    return Math.sqrt(dx * dx + dy * dy) * 100000
  },
  isPointInRing() { return false }
}

const MockEvent = {
  addListener(instance: any, event: string, callback: Function) {
    instance.on(event, callback)
    return { instance, event, callback }
  },
  removeListener(listener: any) {
    if (listener) {
      listener.instance.off(listener.event, listener.callback)
    }
  }
}

const MOCK_DISTRICTS: DistrictInfo[] = [
  {
    adcode: '110000',
    name: '北京市',
    level: 'province',
    center: [116.4074, 39.9042],
    boundaries: [[[116.0, 39.6], [116.8, 39.6], [116.8, 40.3], [116.0, 40.3], [116.0, 39.6]]],
    children: [
      {
        adcode: '110100',
        name: '北京市',
        level: 'city',
        center: [116.4074, 39.9042],
        boundaries: [[[116.0, 39.6], [116.8, 39.6], [116.8, 40.3], [116.0, 40.3], [116.0, 39.6]]],
        children: [
          {
            adcode: '110105',
            name: '朝阳区',
            level: 'district',
            center: [116.4778, 39.9371],
            boundaries: [[[116.35, 39.85], [116.55, 39.85], [116.55, 40.0], [116.35, 40.0], [116.35, 39.85]]],
            children: [
              { adcode: '110105001', name: '建国路街道', level: 'street', center: [116.45, 39.91], boundaries: [[[116.42, 39.89], [116.48, 39.89], [116.48, 39.93], [116.42, 39.93], [116.42, 39.89]]] },
              { adcode: '110105002', name: '三里屯街道', level: 'street', center: [116.47, 39.94], boundaries: [[[116.44, 39.92], [116.50, 39.92], [116.50, 39.96], [116.44, 39.96], [116.44, 39.92]]] },
              { adcode: '110105003', name: '望京街道', level: 'street', center: [116.47, 39.99], boundaries: [[[116.44, 39.97], [116.50, 39.97], [116.50, 40.01], [116.44, 40.01], [116.44, 39.97]]] },
            ],
          },
          {
            adcode: '110101',
            name: '东城区',
            level: 'district',
            center: [116.4085, 39.9289],
            boundaries: [[[116.36, 39.90], [116.42, 39.90], [116.42, 39.96], [116.36, 39.96], [116.36, 39.90]]],
            children: [
              { adcode: '110101001', name: '东华门街道', level: 'street', center: [116.39, 39.93], boundaries: [[[116.37, 39.91], [116.41, 39.91], [116.41, 39.95], [116.37, 39.95], [116.37, 39.91]]] },
              { adcode: '110101002', name: '交道口街道', level: 'street', center: [116.41, 39.96], boundaries: [[[116.39, 39.94], [116.43, 39.94], [116.43, 39.98], [116.39, 39.98], [116.39, 39.94]]] },
            ],
          },
          {
            adcode: '110102',
            name: '西城区',
            level: 'district',
            center: [116.3654, 39.925],
            boundaries: [[[116.32, 39.90], [116.38, 39.90], [116.38, 39.96], [116.32, 39.96], [116.32, 39.90]]],
            children: [
              { adcode: '110102001', name: '金融街街道', level: 'street', center: [116.35, 39.92], boundaries: [[[116.33, 39.90], [116.37, 39.90], [116.37, 39.94], [116.33, 39.94], [116.33, 39.90]]] },
            ],
          },
        ],
      },
    ],
  },
  {
    adcode: '310000',
    name: '上海市',
    level: 'province',
    center: [121.4737, 31.2304],
    boundaries: [[[121.0, 30.8], [122.0, 30.8], [122.0, 31.5], [121.0, 31.5], [121.0, 30.8]]],
    children: [
      {
        adcode: '310100',
        name: '上海市',
        level: 'city',
        center: [121.4737, 31.2304],
        boundaries: [[[121.0, 30.8], [122.0, 30.8], [122.0, 31.5], [121.0, 31.5], [121.0, 30.8]]],
        children: [
          {
            adcode: '310104',
            name: '徐汇区',
            level: 'district',
            center: [121.4402, 31.1801],
            boundaries: [[[121.38, 31.12], [121.48, 31.12], [121.48, 31.22], [121.38, 31.22], [121.38, 31.12]]],
            children: [
              { adcode: '310104001', name: '湖南路街道', level: 'street', center: [121.44, 31.205], boundaries: [[[121.42, 31.19], [121.46, 31.19], [121.46, 31.22], [121.42, 31.22], [121.42, 31.19]]] },
              { adcode: '310104002', name: '天平路街道', level: 'street', center: [121.435, 31.19], boundaries: [[[121.41, 31.175], [121.46, 31.175], [121.46, 31.195], [121.41, 31.195], [121.41, 31.175]]] },
              { adcode: '310104003', name: '枫林路街道', level: 'street', center: [121.45, 31.18], boundaries: [[[121.43, 31.165], [121.47, 31.165], [121.47, 31.19], [121.43, 31.19], [121.43, 31.165]]] },
              { adcode: '310104004', name: '徐家汇街道', level: 'street', center: [121.43, 31.17], boundaries: [[[121.40, 31.15], [121.46, 31.15], [121.46, 31.19], [121.40, 31.19], [121.40, 31.15]]] },
              { adcode: '310104005', name: '斜土路街道', level: 'street', center: [121.45, 31.16], boundaries: [[[121.42, 31.145], [121.48, 31.145], [121.48, 31.17], [121.42, 31.17], [121.42, 31.145]]] },
              { adcode: '310104006', name: '长桥街道', level: 'street', center: [121.45, 31.13], boundaries: [[[121.42, 31.11], [121.48, 31.11], [121.48, 31.15], [121.42, 31.15], [121.42, 31.11]]] },
              { adcode: '310104007', name: '田林街道', level: 'street', center: [121.41, 31.16], boundaries: [[[121.38, 31.145], [121.43, 31.145], [121.43, 31.175], [121.38, 31.175], [121.38, 31.145]]] },
              { adcode: '310104008', name: '虹梅路街道', level: 'street', center: [121.40, 31.14], boundaries: [[[121.37, 31.125], [121.42, 31.125], [121.42, 31.155], [121.37, 31.155], [121.37, 31.125]]] },
              { adcode: '310104009', name: '康健新村街道', level: 'street', center: [121.41, 31.14], boundaries: [[[121.38, 31.12], [121.44, 31.12], [121.44, 31.15], [121.38, 31.15], [121.38, 31.12]]] },
              { adcode: '310104010', name: '凌云路街道', level: 'street', center: [121.44, 31.135], boundaries: [[[121.41, 31.12], [121.47, 31.12], [121.47, 31.15], [121.41, 31.15], [121.41, 31.12]]] },
              { adcode: '310104011', name: '龙华街道', level: 'street', center: [121.455, 31.16], boundaries: [[[121.435, 31.14], [121.48, 31.14], [121.48, 31.175], [121.435, 31.175], [121.435, 31.14]]] },
              { adcode: '310104012', name: '漕河泾街道', level: 'street', center: [121.42, 31.17], boundaries: [[[121.39, 31.155], [121.45, 31.155], [121.45, 31.18], [121.39, 31.18], [121.39, 31.155]]] },
              { adcode: '310104013', name: '华泾镇', level: 'street', center: [121.45, 31.10], boundaries: [[[121.41, 31.08], [121.49, 31.08], [121.49, 31.12], [121.41, 31.12], [121.41, 31.08]]] },
            ],
          },
          {
            adcode: '310101',
            name: '黄浦区',
            level: 'district',
            center: [121.4916, 31.238],
            boundaries: [[[121.46, 31.20], [121.52, 31.20], [121.52, 31.26], [121.46, 31.26], [121.46, 31.20]]],
          },
        ],
      },
    ],
  },
]

export function getMockDistricts(parentAdcode?: string): DistrictInfo[] {
  if (!parentAdcode || parentAdcode === '') {
    return MOCK_DISTRICTS
  }
  function findChildren(adcode: string, districts: DistrictInfo[]): DistrictInfo[] {
    for (const d of districts) {
      if (d.adcode === adcode) {
        return d.children || []
      }
      if (d.children) {
        const found = findChildren(adcode, d.children)
        if (found.length > 0) return found
      }
    }
    return []
  }
  return findChildren(parentAdcode, MOCK_DISTRICTS)
}

export function searchMockDistrict(keyword: string, level: DistrictLevel): DistrictInfo | null {
  function search(districts: DistrictInfo[]): DistrictInfo | null {
    for (const d of districts) {
      if (d.name.includes(keyword) && d.level === level) {
        return d
      }
      if (d.children) {
        const found = search(d.children)
        if (found) return found
      }
    }
    return null
  }
  return search(MOCK_DISTRICTS)
}

const MOCK_ADDRESSES: AddressSearchResult[] = [
  { id: 'addr-1', name: '上海市人民政府', address: '上海市黄浦区人民大道200号', location: [121.4737, 31.2304], type: 'poi' },
  { id: 'addr-2', name: '徐汇区政府', address: '上海市徐汇区漕溪北路336号', location: [121.4402, 31.1801], type: 'poi' },
  { id: 'addr-3', name: '虹桥路', address: '上海市徐汇区/长宁区', location: [121.4200, 31.1900], type: 'road' },
  { id: 'addr-4', name: '徐家汇', address: '上海市徐汇区', location: [121.4374, 31.1955], type: 'poi' },
  { id: 'addr-5', name: '漕河泾开发区', address: '上海市徐汇区宜山路', location: [121.4000, 31.1700], type: 'poi' },
]

export function searchMockAddress(keyword: string): AddressSearchResult[] {
  if (!keyword.trim()) return []
  const kw = keyword.trim().toLowerCase()
  return MOCK_ADDRESSES.filter(item =>
    item.name.toLowerCase().includes(kw) || item.address.toLowerCase().includes(kw)
  )
}

export function createMockAMap() {
  return {
    __isMock: true as const,
    Map: MockMap,
    Polygon: MockPolygon,
    Polyline: MockPolyline,
    MouseTool: MockMouseTool,
    PolygonEditor: MockPolygonEditor,
    LngLat: MockLngLat,
    Scale: class { constructor() {} },
    ToolBar: class { constructor() {} },
    GeometryUtil: MockGeometryUtil,
    Event: MockEvent,
  }
}

export type MockAMapType = ReturnType<typeof createMockAMap>
