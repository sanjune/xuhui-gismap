import { ref, watch } from 'vue'
import type { PolygonRecord, PolygonStyle, RoadSegment, DistrictInfo } from '@/types'
import { useBoundaryStore } from '@/stores/boundary'

const DEFAULT_STYLE: PolygonStyle = {
  strokeColor: '#1677ff',
  strokeOpacity: 1,
  strokeWeight: 2,
  fillColor: '#1677ff',
  fillOpacity: 0.25,
}

const HOVER_COLOR = '#fa8c16'
const SELECT_COLOR = '#1677ff'
const SNAP_THRESHOLD_PX = 30

export function useDrawEngine(
  map: AMap.Map,
  AMapLib: any,
  roadProvider?: (lngLat: [number, number]) => Promise<RoadSegment[]>,
) {
  const store = useBoundaryStore()
  const isMock = !!(AMapLib as any)?.__isMock

  const mouseTool = ref<any>(null)
  const polygonEditor = ref<any>(null)
  const overlays = ref<Map<string, any>>(new Map())
  const currentOverlay = ref<any>(null)
  const cursorPosition = ref<[number, number] | null>(null)

  // ===== Road snap state (Task 2) =====
  const hoveredRoadOverlay = ref<any>(null)
  const selectedRoadOverlays = ref<Map<string, any>>(new Map())
  const previewOverlay = ref<any>(null)
  let roadMoveCb: ((e: any) => void) | null = null
  let roadClickCb: ((e: any) => void) | null = null
  let roadDblClickCb: ((e: any) => void) | null = null
  let cachedRoads: RoadSegment[] = []
  let lastRoadFetchAt = 0
  let pendingRoadFetch = false
  let lastRoadMouseLngLat: [number, number] | null = null

  // 兼容设置鼠标样式:mock 用 setCursor,真实高德用 setDefaultCursor
  function setMapCursor(cursor: string) {
    const m = map as any
    try {
      if (isMock) m.setCursor?.(cursor)
      else m.setDefaultCursor?.(cursor)
    } catch { /* ignore */ }
  }

  // ===== Crosshair overlay (Task 6, real mode) =====
  let crosshairOverlay: HTMLDivElement | null = null
  let crosshairVLine: SVGLineElement | null = null
  let crosshairHLine: SVGLineElement | null = null

  function initMouseTool() {
    if (!map || !AMapLib) return
    mouseTool.value = new AMapLib.MouseTool(map)

    AMapLib.Event.addListener(mouseTool.value, 'draw', (event: any) => {
      const overlay = event.obj as AMap.Polygon
      currentOverlay.value = overlay
      finalizePolygon(overlay)
    })
  }

  function startDrawPolygon(style?: Partial<PolygonStyle>) {
    if (!mouseTool.value) initMouseTool()
    if (!mouseTool.value) return

    closeEditor()
    mouseTool.value.close(false)
    mouseTool.value.polygon({
      ...DEFAULT_STYLE,
      ...style,
      bubble: true,
    })
  }

  function startDrawPolyline() {
    if (!mouseTool.value) initMouseTool()
    if (!mouseTool.value) return
    closeEditor()
    mouseTool.value.close(false)
    mouseTool.value.polyline({
      strokeColor: SELECT_COLOR,
      strokeOpacity: 1,
      strokeWeight: 2,
    })
  }

  function startDrawRectangle() {
    if (!mouseTool.value) initMouseTool()
    if (!mouseTool.value) return
    closeEditor()
    mouseTool.value.close(false)
    mouseTool.value.rectangle({
      ...DEFAULT_STYLE,
      bubble: true,
    })
  }

  function closeDraw() {
    if (mouseTool.value) {
      mouseTool.value.close(false)
    }
  }

  function finalizePolygon(overlay: AMap.Polygon) {
    const path = overlay.getPath().map((p: any) => [p.getLng(), p.getLat()] as [number, number])
    if (path.length < 3) {
      map.remove(overlay)
      return
    }

    const area = Math.round(AMapLib.GeometryUtil.ringArea(path))
    const perimeter = Math.round(AMapLib.GeometryUtil.distanceOfLine(path))

    const record: PolygonRecord = {
      id: Math.random().toString(36).substring(2, 10),
      name: `区域 ${store.records.length + 1}`,
      path,
      area,
      perimeter,
      createdAt: new Date().toISOString(),
      style: { ...DEFAULT_STYLE },
    }

    store.addRecord(record)
    overlays.value.set(record.id, overlay)

    overlay.on('click', () => {
      store.selectRecord(record.id)
    })

    store.setMode('idle')
  }

  function startEdit(recordId: string) {
    closeEditor()
    const overlay = overlays.value.get(recordId)
    // OverlayGroup 或多个 polygon 组成的行政区边界暂不支持顶点编辑
    if (!overlay || !AMapLib || typeof overlay.getPath !== 'function') return

    map.plugin(['AMap.PolygonEditor'], () => {
      const editor = new AMapLib.PolygonEditor(map, overlay)
      editor.open()
      polygonEditor.value = editor

      editor.on('adjust', () => {
        const newPath = overlay.getPath().map((p: any) => [p.getLng(), p.getLat()] as [number, number])
        const area = Math.round(AMapLib.GeometryUtil.ringArea(newPath))
        const perimeter = Math.round(AMapLib.GeometryUtil.distanceOfLine(newPath))
        store.updateRecord(recordId, { path: newPath, area, perimeter })
      })
    })
  }

  function closeEditor() {
    if (polygonEditor.value) {
      polygonEditor.value.close()
      polygonEditor.value = null
    }
  }

  function removeOverlayFromMap(overlay: any) {
    if (!overlay) return
    if (typeof overlay.setMap === 'function') {
      overlay.setMap(null)
    } else {
      map.remove(overlay)
    }
  }

  function removeOverlay(recordId: string) {
    const overlay = overlays.value.get(recordId)
    if (overlay) {
      removeOverlayFromMap(overlay)
      overlays.value.delete(recordId)
    }
    closeEditor()
  }

  function clearAllOverlays() {
    overlays.value.forEach(o => removeOverlayFromMap(o))
    overlays.value.clear()
    closeEditor()
  }

  function renderRecords(records: PolygonRecord[]) {
    clearAllOverlays()
    records.forEach(record => {
      const polygon = new AMapLib.Polygon({
        path: record.path,
        ...record.style,
        bubble: true,
      })
      map.add(polygon)
      overlays.value.set(record.id, polygon)

      polygon.on('click', () => {
        store.selectRecord(record.id)
      })
    })
  }

  function highlightRecord(recordId: string | null) {
    overlays.value.forEach((overlay, id) => {
      if (typeof overlay.setOptions !== 'function') return
      if (id === recordId) {
        overlay.setOptions({
          strokeColor: '#f59e0b',
          fillColor: '#f59e0b',
          fillOpacity: 0.35,
          strokeWeight: 3,
        })
      } else {
        const record = store.records.find(r => r.id === id)
        if (record) {
          overlay.setOptions({
            ...record.style,
            strokeWeight: 2,
          })
        }
      }
    })
  }

  watch(() => store.selectedId, (id) => {
    highlightRecord(id)
    if (id) {
      startEdit(id)
    } else {
      closeEditor()
    }
  })

  watch(() => store.records, (records) => {
    const currentIds = new Set(overlays.value.keys())
    const recordIds = new Set(records.map(r => r.id))

    currentIds.forEach(id => {
      if (!recordIds.has(id)) {
        const overlay = overlays.value.get(id)
        if (overlay) removeOverlayFromMap(overlay)
        overlays.value.delete(id)
      }
    })

    records.forEach(record => {
      if (!overlays.value.has(record.id)) {
        const polygon = new AMapLib.Polygon({
          path: record.path,
          ...record.style,
          bubble: true,
        })
        map.add(polygon)
        overlays.value.set(record.id, polygon)
        polygon.on('click', () => store.selectRecord(record.id))
      } else {
        const overlay = overlays.value.get(record.id)!
        if (typeof overlay.setPath === 'function') {
          overlay.setPath(record.path)
          overlay.setOptions({ ...record.style })
        }
      }
    })
  }, { deep: true })

  // ===== Utility: pixel conversion (Task 2) =====
  function toPixel(lngLat: [number, number]): { x: number; y: number } {
    if (isMock) {
      return (map as any).lngLatToContainer(lngLat[0], lngLat[1])
    }
    return (map as any).lngLatToContainer(new AMapLib.LngLat(lngLat[0], lngLat[1]))
  }

  // Native DOM event helpers (AMap 2.0 map.on('mousemove') may not fire reliably)
  function getMapContainer(): HTMLElement | null {
    if (isMock) return (map as any).container as HTMLElement
    const m = map as any
    const c = (m.getContainer?.() as HTMLElement) || (m.container as HTMLElement) || document.getElementById('map-container')
    return c
  }

  function pixelToLngLat(x: number, y: number): { getLng: () => number; getLat: () => number } | null {
    if (isMock) {
      const c = getMapContainer()
      if (!c) return null
      const rect = c.getBoundingClientRect()
      const lng = 116.3 + x / rect.width * 0.2
      const lat = 39.8 + (1 - y / rect.height) * 0.2
      return { getLng: () => lng, getLat: () => lat }
    }
    // Try AMap's built-in conversion
    try {
      if (AMapLib.Pixel) {
        const pixel = new AMapLib.Pixel(x, y)
        const lnglat = (map as any).containerToLngLat?.(pixel)
        if (lnglat && typeof lnglat.getLng === 'function') return lnglat
      }
    } catch { /* try next */ }
    try {
      if (AMapLib.Pixel) {
        const lnglat = (map as any).pixelToLngLat?.(new AMapLib.Pixel(x, y))
        if (lnglat && typeof lnglat.getLng === 'function') return lnglat
      }
    } catch { /* try fallback */ }
    // Fallback: use map bounds
    try {
      const bounds = (map as any).getBounds()
      if (bounds) {
        const sw = bounds.getSouthWest()
        const ne = bounds.getNorthEast()
        const c = getMapContainer()
        if (!c) return null
        const rect = c.getBoundingClientRect()
        const lng = sw.getLng() + (x / rect.width) * (ne.getLng() - sw.getLng())
        const lat = sw.getLat() + (1 - y / rect.height) * (ne.getLat() - sw.getLat())
        return { getLng: () => lng, getLat: () => lat }
      }
    } catch { /* give up */ }
    return null
  }

  function domToAMapEvent(e: MouseEvent): { lnglat: any; pixel: { x: number; y: number }; type: string } | null {
    const c = getMapContainer()
    if (!c) return null
    const rect = c.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const lnglat = pixelToLngLat(x, y)
    if (!lnglat) return null
    return { lnglat, pixel: { x, y }, type: e.type }
  }

  function pointToSegmentDistance(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1
    const dy = y2 - y1
    const len2 = dx * dx + dy * dy
    if (len2 === 0) return Math.hypot(px - x1, py - y1)
    let t = ((px - x1) * dx + (py - y1) * dy) / len2
    t = Math.max(0, Math.min(1, t))
    const cx = x1 + t * dx
    const cy = y1 + t * dy
    return Math.hypot(px - cx, py - cy)
  }

  function pixelDistance(pointLngLat: [number, number], roadPath: [number, number][]): number {
    const p = toPixel(pointLngLat)
    let min = Infinity
    if (roadPath.length === 1) {
      const a = toPixel(roadPath[0])
      return Math.hypot(p.x - a.x, p.y - a.y)
    }
    for (let i = 0; i < roadPath.length - 1; i++) {
      const a = toPixel(roadPath[i])
      const b = toPixel(roadPath[i + 1])
      const d = pointToSegmentDistance(p.x, p.y, a.x, a.y, b.x, b.y)
      if (d < min) min = d
    }
    return min
  }

  // ===== Intersection & enclosure (Task 2) =====
  function computePolylineIntersections(a: [number, number][], b: [number, number][]): [number, number][] {
    const result: [number, number][] = []
    const eps = 1e-10
    for (let i = 0; i < a.length - 1; i++) {
      const p1 = a[i], p2 = a[i + 1]
      const d1x = p2[0] - p1[0], d1y = p2[1] - p1[1]
      for (let j = 0; j < b.length - 1; j++) {
        const p3 = b[j], p4 = b[j + 1]
        const d2x = p4[0] - p3[0], d2y = p4[1] - p3[1]
        const denom = d1x * d2y - d1y * d2x
        if (Math.abs(denom) < eps) continue // parallel
        const s = ((p3[0] - p1[0]) * d2y - (p3[1] - p1[1]) * d2x) / denom
        const t = ((p3[0] - p1[0]) * d1y - (p3[1] - p1[1]) * d1x) / denom
        if (s >= -eps && s <= 1 + eps && t >= -eps && t <= 1 + eps) {
          const ix = p1[0] + s * d1x
          const iy = p1[1] + s * d1y
          if (!result.some(p => Math.abs(p[0] - ix) < 1e-7 && Math.abs(p[1] - iy) < 1e-7)) {
            result.push([ix, iy])
          }
        }
      }
    }
    return result
  }

  function convexHull(points: [number, number][]): [number, number][] {
    const pts = [...points].sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]))
    if (pts.length <= 1) return pts
    const cross = (O: [number, number], A: [number, number], B: [number, number]) =>
      (A[0] - O[0]) * (B[1] - O[1]) - (A[1] - O[1]) * (B[0] - O[0])
    const lower: [number, number][] = []
    for (const p of pts) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop()
      lower.push(p)
    }
    const upper: [number, number][] = []
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i]
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop()
      upper.push(p)
    }
    lower.pop()
    upper.pop()
    return lower.concat(upper)
  }

  function buildEnclosedPolygon(roads: RoadSegment[]): { polygon: [number, number][] | null; reason?: string } {
    function pointKey(p: [number, number]): string {
      return `${p[0].toFixed(7)},${p[1].toFixed(7)}`
    }

    function pointsEqual(a: [number, number], b: [number, number]): boolean {
      return Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7
    }

    const allIntersections: Map<string, [number, number]> = new Map()
    for (let i = 0; i < roads.length; i++) {
      for (let j = i + 1; j < roads.length; j++) {
        const pts = computePolylineIntersections(roads[i].path, roads[j].path)
        for (const p of pts) {
          const key = pointKey(p)
          if (!allIntersections.has(key)) {
            allIntersections.set(key, p)
          }
        }
      }
    }

    if (allIntersections.size < 2) {
      return { polygon: null, reason: '当前道路无法围合,请选择相交的道路' }
    }

    interface Segment {
      start: [number, number]
      end: [number, number]
      roadId: string
    }

    const allSegments: Segment[] = []

    for (const road of roads) {
      let path: [number, number][] = [...road.path]

      for (const p of allIntersections.values()) {
        for (let i = 0; i < path.length - 1; i++) {
          const a = path[i]
          const b = path[i + 1]
          const dx = b[0] - a[0]
          const dy = b[1] - a[1]
          const len = Math.hypot(dx, dy)
          if (len < 1e-7) continue

          const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (len * len)
          if (t >= -1e-7 && t <= 1 + 1e-7) {
            const ix = a[0] + t * dx
            const iy = a[1] + t * dy
            if (!pointsEqual(a, [ix, iy]) && !pointsEqual(b, [ix, iy])) {
              const newPath: [number, number][] = []
              for (let j = 0; j <= i; j++) newPath.push(path[j])
              newPath.push([ix, iy])
              for (let j = i + 1; j < path.length; j++) newPath.push(path[j])
              path = newPath
              break
            }
          }
        }
      }

      for (let i = 0; i < path.length - 1; i++) {
        allSegments.push({
          start: path[i],
          end: path[i + 1],
          roadId: road.id,
        })
      }
    }

    const nodeMap = new Map<string, [number, number][]>()
    for (const seg of allSegments) {
      const startKey = pointKey(seg.start)
      const endKey = pointKey(seg.end)
      if (!nodeMap.has(startKey)) nodeMap.set(startKey, [])
      if (!nodeMap.has(endKey)) nodeMap.set(endKey, [])
      nodeMap.get(startKey)!.push(seg.end)
      nodeMap.get(endKey)!.push(seg.start)
    }

    const validNodes = Array.from(nodeMap.entries())
      .filter(([, neighbors]) => neighbors.length >= 2)
      .map(([key]) => nodeMap.get(key)!)

    if (validNodes.length < 3) {
      return { polygon: null, reason: '当前道路无法围合,请选择相交的道路' }
    }

    const allPoints: [number, number][] = []
    for (const road of roads) {
      for (const p of road.path) {
        if (!allPoints.some(q => pointsEqual(p, q))) {
          allPoints.push(p)
        }
      }
    }
    for (const p of allIntersections.values()) {
      if (!allPoints.some(q => pointsEqual(p, q))) {
        allPoints.push(p)
      }
    }

    if (allPoints.length < 3) {
      return { polygon: null, reason: '当前道路无法围合,请选择相交的道路' }
    }

    const hull = convexHull(allPoints)
    if (hull.length < 3) {
      return { polygon: null, reason: '当前道路无法围合,请选择相交的道路' }
    }

    function findPathAlongRoads(a: [number, number], b: [number, number]): [number, number][] | null {
      const aKey = pointKey(a)

      for (const road of roads) {
        const path = road.path
        let aIdx = -1
        let bIdx = -1

        for (let i = 0; i < path.length; i++) {
          if (pointsEqual(path[i], a)) aIdx = i
          if (pointsEqual(path[i], b)) bIdx = i
        }

        if (aIdx >= 0 && bIdx >= 0) {
          if (aIdx <= bIdx) {
            return path.slice(aIdx, bIdx + 1)
          } else {
            return [...path.slice(bIdx, aIdx + 1)].reverse()
          }
        }
      }

      const visited = new Set<string>()
      const queue: { point: [number, number]; path: [number, number][] }[] = []
      queue.push({ point: a, path: [a] })
      visited.add(aKey)

      while (queue.length > 0) {
        const { point, path: currentPath } = queue.shift()!

        for (const seg of allSegments) {
          if (pointsEqual(seg.start, point)) {
            const endKey = pointKey(seg.end)
            if (!visited.has(endKey)) {
              visited.add(endKey)
              const newPath = [...currentPath, seg.end]
              if (pointsEqual(seg.end, b)) {
                return newPath
              }
              queue.push({ point: seg.end, path: newPath })
            }
          } else if (pointsEqual(seg.end, point)) {
            const startKey = pointKey(seg.start)
            if (!visited.has(startKey)) {
              visited.add(startKey)
              const newPath = [...currentPath, seg.start]
              if (pointsEqual(seg.start, b)) {
                return newPath
              }
              queue.push({ point: seg.start, path: newPath })
            }
          }
        }
      }

      return null
    }

    const fullPolygon: [number, number][] = []

    for (let i = 0; i < hull.length; i++) {
      const a = hull[i]
      const b = hull[(i + 1) % hull.length]

      const path = findPathAlongRoads(a, b)
      if (path && path.length >= 2) {
        for (let j = 0; j < path.length; j++) {
          if (j === 0 && fullPolygon.length > 0) {
            const lastPoly = fullPolygon[fullPolygon.length - 1]
            if (pointsEqual(lastPoly, path[j])) continue
          }
          fullPolygon.push(path[j])
        }
      } else {
        if (fullPolygon.length === 0 || !pointsEqual(fullPolygon[fullPolygon.length - 1], a)) {
          fullPolygon.push(a)
        }
      }
    }

    if (fullPolygon.length >= 3) {
      const first = fullPolygon[0]
      const last = fullPolygon[fullPolygon.length - 1]
      if (!pointsEqual(first, last)) {
        fullPolygon.push(first)
      }
      return { polygon: fullPolygon }
    }

    return { polygon: hull }
  }

  // ===== Road overlay rendering (Task 2) =====
  function clearHoveredRoadOverlay() {
    if (hoveredRoadOverlay.value) {
      map.remove(hoveredRoadOverlay.value)
      hoveredRoadOverlay.value = null
    }
  }

  function clearSelectedRoadOverlays() {
    selectedRoadOverlays.value.forEach(o => map.remove(o))
    selectedRoadOverlays.value.clear()
  }

  function clearPreviewOverlay() {
    if (previewOverlay.value) {
      map.remove(previewOverlay.value)
      previewOverlay.value = null
    }
  }

  function clearRoadOverlays() {
    clearHoveredRoadOverlay()
    clearSelectedRoadOverlays()
    clearPreviewOverlay()
  }

  function renderHoveredRoad(road: RoadSegment) {
    clearHoveredRoadOverlay()
    const line = new AMapLib.Polyline({
      path: road.path,
      strokeColor: HOVER_COLOR,
      strokeWeight: 4,
      strokeOpacity: 1,
      pointerEvents: 'none',
    })
    map.add(line)
    hoveredRoadOverlay.value = line
  }

  function renderSelectedRoad(road: RoadSegment) {
    if (selectedRoadOverlays.value.has(road.id)) return
    const line = new AMapLib.Polyline({
      path: road.path,
      strokeColor: SELECT_COLOR,
      strokeWeight: 4,
      strokeOpacity: 1,
      pointerEvents: 'none',
    })
    map.add(line)
    selectedRoadOverlays.value.set(road.id, line)
  }

  function renderPreviewPolygon(polygon: [number, number][]) {
    clearPreviewOverlay()
    const poly = new AMapLib.Polygon({
      path: polygon,
      strokeColor: SELECT_COLOR,
      strokeWeight: 2,
      fillColor: SELECT_COLOR,
      fillOpacity: 0.2,
      pointerEvents: 'none',
    })
    map.add(poly)
    previewOverlay.value = poly
  }

  function updatePreview() {
    if (store.selectedRoads.length < 2) {
      clearPreviewOverlay()
      store.setPreview(null, 0, 0)
      store.setRoadSnapError('')
      return
    }
    const { polygon, reason } = buildEnclosedPolygon(store.selectedRoads)
    if (!polygon) {
      clearPreviewOverlay()
      store.setPreview(null, 0, 0)
      store.setRoadSnapError(reason || '当前道路无法围合')
      return
    }
    const area = Math.round(AMapLib.GeometryUtil.ringArea(polygon))
    const perimeter = Math.round(AMapLib.GeometryUtil.distanceOfLine(polygon))
    store.setPreview(polygon, area, perimeter)
    store.setRoadSnapError('')
    renderPreviewPolygon(polygon)
  }

  async function refreshRoads(lngLat: [number, number]) {
    if (!roadProvider) return
    const now = Date.now()
    if (pendingRoadFetch || now - lastRoadFetchAt < 1200) return
    pendingRoadFetch = true
    lastRoadFetchAt = now
    try {
      const roads = await roadProvider(lngLat)
      cachedRoads = roads
      if (lastRoadMouseLngLat) {
        processRoadHover(lastRoadMouseLngLat)
      }
    } catch {
      // ignore
    } finally {
      pendingRoadFetch = false
    }
  }

  function findNearestRoad(lngLat: [number, number]): RoadSegment | null {
    let best: RoadSegment | null = null
    let bestDist = SNAP_THRESHOLD_PX
    for (const road of cachedRoads) {
      const d = pixelDistance(lngLat, road.path)
      if (d < bestDist) {
        bestDist = d
        best = road
      }
    }
    return best
  }

  function processRoadHover(lngLat: [number, number]) {
    const nearest = findNearestRoad(lngLat)
    if (nearest) {
      store.setHoveredRoad(nearest.id)
      renderHoveredRoad(nearest)
    } else {
      store.setHoveredRoad(null)
      clearHoveredRoadOverlay()
    }
  }

  // ===== Road snap mode (Task 2) =====
  function confirmRoadSnap() {
    if (!store.previewPolygon) return
    const polygon = store.previewPolygon
    const record: PolygonRecord = {
      id: Math.random().toString(36).substring(2, 10),
      name: `区域 ${store.records.length + 1}`,
      path: polygon,
      area: store.previewArea,
      perimeter: store.previewPerimeter,
      createdAt: new Date().toISOString(),
      style: { ...DEFAULT_STYLE },
    }
    store.addRecord(record)
    const poly = new AMapLib.Polygon({
      path: polygon,
      ...DEFAULT_STYLE,
      bubble: true,
    })
    map.add(poly)
    overlays.value.set(record.id, poly)
    poly.on('click', () => store.selectRecord(record.id))
    store.setMode('idle')
  }

  function startRoadSnap() {
    closeDraw()
    closeEditor()
    clearRoadOverlays()

    store.setRoadSnapError('')
    cachedRoads = []
    lastRoadFetchAt = 0
    lastRoadMouseLngLat = null

    setMapCursor('crosshair')

    if (isMock && roadProvider) {
      const defaultLngLat: [number, number] = [116.40, 39.90]
      roadProvider(defaultLngLat).then(roads => {
        cachedRoads = roads
      })
    }

    roadMoveCb = ((e: Event) => {
      if (!isInsideMap(e as MouseEvent)) return
      const synthetic = domToAMapEvent(e as MouseEvent)
      if (!synthetic) return
      const lng = synthetic.lnglat.getLng()
      const lat = synthetic.lnglat.getLat()
      const lngLat: [number, number] = [lng, lat]
      lastRoadMouseLngLat = lngLat
      refreshRoads(lngLat)
      processRoadHover(lngLat)
    }) as any

    roadClickCb = ((e: Event) => {
      if (!isInsideMap(e as MouseEvent)) return
      const hoveredId = store.hoveredRoadId
      if (!hoveredId) return
      const road = cachedRoads.find(r => r.id === hoveredId)
      if (!road) return
      store.addRoad(road)
      renderSelectedRoad(road)
      updatePreview()
    }) as any

    roadDblClickCb = ((e: Event) => {
      if (!isInsideMap(e as MouseEvent)) return
      e.preventDefault()
      e.stopPropagation()
      confirmRoadSnap()
    }) as any

    document.addEventListener('mousemove', roadMoveCb as any, { capture: true })
    document.addEventListener('click', roadClickCb as any, { capture: true })
    document.addEventListener('dblclick', roadDblClickCb as any, { capture: true })
  }

  function closeRoadSnap() {
    if (roadMoveCb) document.removeEventListener('mousemove', roadMoveCb as any, { capture: true })
    if (roadClickCb) document.removeEventListener('click', roadClickCb as any, { capture: true })
    if (roadDblClickCb) document.removeEventListener('dblclick', roadDblClickCb as any, { capture: true })
    roadMoveCb = null
    roadClickCb = null
    roadDblClickCb = null
    clearRoadOverlays()
    store.clearRoads()
    store.setRoadSnapError('')
    lastRoadMouseLngLat = null
    setMapCursor('default')
  }

  // ===== Crosshair overlay (Task 6, real mode only) =====
  function ensureCrosshair() {
    if (crosshairOverlay) return
    const container: HTMLElement | null = isMock
      ? (map as any).container
      : ((map as any).getContainer?.() as HTMLElement | null)
    if (!container) return
    const div = document.createElement('div')
    div.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5;display:none;'
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.style.cssText = 'position:absolute;inset:0;'
    svg.setAttribute('width', '100%')
    svg.setAttribute('height', '100%')
    const v = document.createElementNS('http://www.w3.org/2000/svg', 'line')
    v.setAttribute('stroke', SELECT_COLOR)
    v.setAttribute('stroke-width', '1')
    v.setAttribute('stroke-dasharray', '4 4')
    v.setAttribute('opacity', '0.5')
    const h = document.createElementNS('http://www.w3.org/2000/svg', 'line')
    h.setAttribute('stroke', SELECT_COLOR)
    h.setAttribute('stroke-width', '1')
    h.setAttribute('stroke-dasharray', '4 4')
    h.setAttribute('opacity', '0.5')
    svg.appendChild(v)
    svg.appendChild(h)
    div.appendChild(svg)
    container.appendChild(div)
    crosshairOverlay = div
    crosshairVLine = v
    crosshairHLine = h
  }

  function updateCrosshair(pixel: { x: number; y: number } | undefined, show: boolean) {
    if (isMock) return // mock handles its own crosshair inside MockMouseTool
    if (!crosshairOverlay) return
    if (!show || !pixel) {
      crosshairOverlay.style.display = 'none'
      return
    }
    crosshairOverlay.style.display = 'block'
    const container: HTMLElement = (map as any).getContainer?.()
    const rect = container.getBoundingClientRect()
    if (crosshairVLine) {
      crosshairVLine.setAttribute('x1', String(pixel.x))
      crosshairVLine.setAttribute('x2', String(pixel.x))
      crosshairVLine.setAttribute('y1', '0')
      crosshairVLine.setAttribute('y2', String(rect.height))
    }
    if (crosshairHLine) {
      crosshairHLine.setAttribute('x1', '0')
      crosshairHLine.setAttribute('x2', String(rect.width))
      crosshairHLine.setAttribute('y1', String(pixel.y))
      crosshairHLine.setAttribute('y2', String(pixel.y))
    }
  }

  // Global mousemove: cursor position + crosshair during draw modes
  // Attach to document with capture=true so we catch events before AMap's internal canvas/iframe can intercept.
  // AMap 2.0 uses internal layers (canvas + iframe) that may stopPropagation on mousemove during bubble phase.
  function isInsideMap(e: MouseEvent): boolean {
    const c = getMapContainer()
    if (!c) return false
    const rect = c.getBoundingClientRect()
    return e.clientX >= rect.left && e.clientX <= rect.right &&
           e.clientY >= rect.top && e.clientY <= rect.bottom
  }
  document.addEventListener('mousemove', (e: MouseEvent) => {
    if (!isInsideMap(e)) return
    const synthetic = domToAMapEvent(e)
    if (!synthetic) return
    cursorPosition.value = [synthetic.lnglat.getLng(), synthetic.lnglat.getLat()]
    const m = store.mode
    if (m === 'draw-polygon' || m === 'draw-polyline' || m === 'draw-rect') {
      if (!isMock) {
        ensureCrosshair()
        updateCrosshair(synthetic.pixel, true)
      }
    } else {
      updateCrosshair(undefined, false)
    }
  }, { capture: true })

  async function exportMapAsPNG(width: number, height: number): Promise<string> {
    if (isMock) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return ''
      ctx.fillStyle = '#f5f5f5'
      ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = '#909399'
      ctx.font = '14px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('地图预览', width / 2, height / 2)
      return canvas.toDataURL('image/png')
    }

    const mapCanvas = document.querySelector('.amap-layer') as HTMLCanvasElement
    if (!mapCanvas) {
      console.warn('无法获取地图canvas')
      return ''
    }

    try {
      const dataUrl = mapCanvas.toDataURL('image/png')
      if (!dataUrl || dataUrl.length < 100) {
        console.warn('canvas.toDataURL返回无效数据')
        return ''
      }

      const img = new Image()
      img.src = dataUrl
      await new Promise((resolve, reject) => {
        img.onload = resolve
        img.onerror = reject
      })

      const exportCanvas = document.createElement('canvas')
      exportCanvas.width = width
      exportCanvas.height = height
      const ctx = exportCanvas.getContext('2d')
      if (!ctx) {
        return dataUrl
      }

      ctx.fillStyle = '#f5f5f5'
      ctx.fillRect(0, 0, width, height)

      const scale = Math.min(width / img.width, height / img.height)
      const x = (width - img.width * scale) / 2
      const y = (height - img.height * scale) / 2
      ctx.drawImage(img, x, y, img.width * scale, img.height * scale)

      return exportCanvas.toDataURL('image/png')
    } catch (e) {
      console.warn('导出失败:', e)
      return ''
    }
  }

  async function downloadMapPNG(width: number, height: number, filename?: string) {
    const dataUrl = await exportMapAsPNG(width, height)
    if (!dataUrl) return
    const link = document.createElement('a')
    link.href = dataUrl
    link.download = filename || `map_export_${new Date().toISOString().slice(0, 10)}.png`
    link.click()
  }

  function clearDistrictOverlays() {
    overlays.value.forEach((overlay, id) => {
      if (id.startsWith('district-')) {
        removeOverlayFromMap(overlay)
        overlays.value.delete(id)
      }
    })
  }

  function drawDistrictBoundary(district: DistrictInfo) {
    closeDraw()
    closeEditor()
    clearDistrictOverlays()

    if (!district.boundaries || district.boundaries.length === 0) {
      return
    }

    const allPaths: [number, number][] = []
    district.boundaries.forEach(boundary => {
      allPaths.push(...boundary)
    })

    if (allPaths.length < 3) {
      return
    }

    const polygon = new AMapLib.Polygon({
      ...DEFAULT_STYLE,
      path: allPaths,
      bubble: true,
    })

    map.add(polygon)

    const id = `district-${Date.now()}`
    overlays.value.set(id, polygon)

    map.setFitView([polygon])
  }

  function drawDistrictBoundaries(districts: DistrictInfo[]) {
    closeDraw()
    closeEditor()
    clearDistrictOverlays()

    const allPolygons: any[] = []

    for (const district of districts) {
      if (!district.boundaries || district.boundaries.length === 0) {
        continue
      }

      const districtPolygons: any[] = []
      district.boundaries.forEach(boundary => {
        if (boundary.length < 3) return
        const polygon = new AMapLib.Polygon({
          ...DEFAULT_STYLE,
          path: boundary,
          bubble: true,
        })
        districtPolygons.push(polygon)
        allPolygons.push(polygon)
      })

      if (districtPolygons.length === 0) continue

      const id = `district-${Date.now()}-${district.adcode}`

      // 多个独立 polygon 时使用 OverlayGroup,避免 flat 成单一 polygon 出现跳跃连线
      const supportsGroup = !!(AMapLib as any).OverlayGroup
      const group = supportsGroup
        ? new (AMapLib as any).OverlayGroup(districtPolygons)
        : districtPolygons[0]

      if (supportsGroup) {
        map.add(group)
      } else {
        districtPolygons.forEach(p => map.add(p))
      }
      overlays.value.set(id, group)
    }

    if (allPolygons.length > 0) {
      map.setFitView(allPolygons)
    }
  }

  return {
    mouseTool,
    currentOverlay,
    cursorPosition,
    roadSnapError: store.roadSnapError,
    hoveredRoadOverlay,
    selectedRoadOverlays,
    previewOverlay,
    initMouseTool,
    startDrawPolygon,
    startDrawPolyline,
    startDrawRectangle,
    closeDraw,
    startEdit,
    closeEditor,
    removeOverlay,
    clearAllOverlays,
    renderRecords,
    highlightRecord,
    startRoadSnap,
    closeRoadSnap,
    confirmRoadSnap,
    exportMapAsPNG,
    downloadMapPNG,
    drawDistrictBoundary,
    drawDistrictBoundaries,
  }
}
