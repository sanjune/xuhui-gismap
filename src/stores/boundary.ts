import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { PolygonRecord, ToolMode, RoadSegment, PolygonStyle, DistrictInfo, PaperSize, ExportSize } from '@/types'

const STORAGE_KEY = 'map-boundaries'

function cloneRecords(records: PolygonRecord[]): PolygonRecord[] {
  return JSON.parse(JSON.stringify(records))
}

export const useBoundaryStore = defineStore('boundary', () => {
  const mode = ref<ToolMode>('idle')
  const records = ref<PolygonRecord[]>([])
  const selectedId = ref<string | null>(null)
  const history = ref<PolygonRecord[][]>([])
  const historyIndex = ref(-1)

  const selectedRoads = ref<RoadSegment[]>([])
  const previewPolygon = ref<[number, number][] | null>(null)
  const previewArea = ref(0)
  const previewPerimeter = ref(0)
  const hoveredRoadId = ref<string | null>(null)
  const roadSnapError = ref('')

  const selectedDistrict = ref<DistrictInfo | null>(null)
  const districtPolygon = ref<any | null>(null)

  const exportSize = ref<ExportSize>({ width: 1920, height: 1080, label: '1920×1080' })
  const paperSize = ref<PaperSize>('A4')

  const selectedRecord = computed(() =>
    records.value.find(r => r.id === selectedId.value) || null
  )

  const canUndo = computed(() => historyIndex.value > 0)
  const canRedo = computed(() => historyIndex.value < history.value.length - 1)

  function pushHistory() {
    const snapshot = cloneRecords(records.value)
    if (historyIndex.value < history.value.length - 1) {
      history.value = history.value.slice(0, historyIndex.value + 1)
    }
    history.value.push(snapshot)
    if (history.value.length > 50) {
      history.value.shift()
    } else {
      historyIndex.value++
    }
  }

  function undo() {
    if (!canUndo.value) return
    historyIndex.value--
    records.value = cloneRecords(history.value[historyIndex.value])
  }

  function redo() {
    if (!canRedo.value) return
    historyIndex.value++
    records.value = cloneRecords(history.value[historyIndex.value])
  }

  function addRecord(record: PolygonRecord) {
    pushHistory()
    records.value.push(record)
    save()
  }

  function removeRecord(id: string) {
    pushHistory()
    records.value = records.value.filter(r => r.id !== id)
    if (selectedId.value === id) {
      selectedId.value = null
      mode.value = 'idle'
    }
    save()
  }

  function updateRecord(id: string, updates: Partial<PolygonRecord>) {
    pushHistory()
    const idx = records.value.findIndex(r => r.id === id)
    if (idx !== -1) {
      records.value[idx] = { ...records.value[idx], ...updates }
    }
    save()
  }

  function updateRecordStyle(id: string, style: Partial<PolygonStyle>) {
    pushHistory()
    const idx = records.value.findIndex(r => r.id === id)
    if (idx !== -1) {
      records.value[idx] = {
        ...records.value[idx],
        style: { ...records.value[idx].style, ...style },
      }
    }
    save()
  }

  function selectRecord(id: string | null) {
    selectedId.value = id
    mode.value = id ? 'edit' : 'idle'
  }

  function addRoad(road: RoadSegment) {
    if (selectedRoads.value.some(r => r.id === road.id)) return
    selectedRoads.value.push(road)
  }

  function removeRoad(id: string) {
    selectedRoads.value = selectedRoads.value.filter(r => r.id !== id)
  }

  function clearRoads() {
    selectedRoads.value = []
    previewPolygon.value = null
    previewArea.value = 0
    previewPerimeter.value = 0
    hoveredRoadId.value = null
  }

  function setPreview(polygon: [number, number][] | null, area: number, perimeter: number) {
    previewPolygon.value = polygon
    previewArea.value = area
    previewPerimeter.value = perimeter
  }

  function setHoveredRoad(id: string | null) {
    hoveredRoadId.value = id
  }

  function setRoadSnapError(msg: string) {
    roadSnapError.value = msg
  }

  function setSelectedDistrict(district: DistrictInfo | null) {
    selectedDistrict.value = district
  }

  function setDistrictPolygon(polygon: any | null) {
    districtPolygon.value = polygon
  }

  function setExportSize(size: ExportSize) {
    exportSize.value = size
  }

  function setPaperSize(size: PaperSize) {
    paperSize.value = size
  }

  function setMode(newMode: ToolMode) {
    mode.value = newMode
    if (newMode !== 'edit') {
      selectedId.value = null
    }
    if (newMode !== 'draw-road') {
      clearRoads()
    }
  }

  function clearAll() {
    pushHistory()
    records.value = []
    selectedId.value = null
    mode.value = 'idle'
    clearRoads()
    save()
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records.value))
  }

  function load() {
    try {
      const data = localStorage.getItem(STORAGE_KEY)
      if (data) {
        const parsed = JSON.parse(data) as PolygonRecord[]
        // 行政区边界仅用于地图显示，不进入区域列表
        records.value = parsed.filter(r => r.source !== 'district' && !r.id.startsWith('district-'))
        history.value = [cloneRecords(records.value)]
        historyIndex.value = 0
      }
    } catch {
      // ignore
    }
  }

  function exportGeoJSON(): GeoJSON.FeatureCollection {
    const features: GeoJSON.Feature[] = records.value.map(r => ({
      type: 'Feature',
      properties: {
        id: r.id,
        name: r.name,
        area: r.area,
        perimeter: r.perimeter,
        createdAt: r.createdAt,
        vertexCount: r.path.length,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[...r.path, r.path[0]]],
      },
    }))
    return { type: 'FeatureCollection', features }
  }

  function downloadGeoJSON() {
    const geojson = exportGeoJSON()
    const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `boundaries_${new Date().toISOString().slice(0, 10)}.geojson`
    a.click()
    URL.revokeObjectURL(url)
  }

  return {
    mode,
    records,
    selectedId,
    selectedRecord,
    canUndo,
    canRedo,
    addRecord,
    removeRecord,
    updateRecord,
    updateRecordStyle,
    selectRecord,
    setMode,
    clearAll,
    undo,
    redo,
    save,
    load,
    exportGeoJSON,
    downloadGeoJSON,
    selectedRoads,
    previewPolygon,
    previewArea,
    previewPerimeter,
    hoveredRoadId,
    roadSnapError,
    addRoad,
    removeRoad,
    clearRoads,
    setPreview,
    setHoveredRoad,
    setRoadSnapError,
    selectedDistrict,
    districtPolygon,
    exportSize,
    paperSize,
    setSelectedDistrict,
    setDistrictPolygon,
    setExportSize,
    setPaperSize,
  }
})