import { ref, computed, watch, onUnmounted } from 'vue'

export interface LayerState {
  id: string
  label: string
  visible: boolean
  loading: boolean
  count: number
  error: string
}

interface LayerConfig {
  id: string
  label: string
  url: string
  type: 'points' | 'polygons'
  color?: string
  pointSize?: number
  strokeColor?: string
  fillColor?: string
  fillOpacity?: number
  strokeWeight?: number
  defaultVisible?: boolean
  offset?: [number, number]
}

const LAYERS: LayerConfig[] = [
  {
    id: 'xq-points',
    label: '小区点',
    url: '/xq_points_gcj02.geojson',
    type: 'points',
    color: '#1677ff',
    pointSize: 8,
    defaultVisible: true,
  },
  {
    id: 'mpz-points',
    label: '门牌幢点',
    url: '/mpz_points_gcj02.geojson',
    type: 'points',
    color: '#fa8c16',
    pointSize: 6,
    defaultVisible: false,
  },
  {
    id: 'xq-polygons',
    label: '小区勾边',
    url: '/xq_polygons_gcj02.geojson',
    type: 'polygons',
    strokeColor: '#ff4d4f',
    fillColor: '#ff4d4f',
    fillOpacity: 0.08,
    strokeWeight: 3,
    defaultVisible: true,
    offset: [0.004644, -0.001741],
  },
]

function createCircleDataUrl(color: string, size: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const r = size / 2
  ctx.beginPath()
  ctx.arc(r, r, r - 1, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 1
  ctx.stroke()
  return canvas.toDataURL('image/png')
}

export function useMapLayers(map: any, AMapLib: any) {
  console.log('useMapLayers called')
  console.log('map:', map)
  console.log('AMapLib:', AMapLib)
  console.log('map.add:', typeof map?.add)
  console.log('AMapLib.Polygon:', typeof AMapLib?.Polygon)
  
  const states = ref<Record<string, LayerState>>({})
  const overlays = ref<Record<string, any>>({})

  LAYERS.forEach((layer) => {
    states.value[layer.id] = {
      id: layer.id,
      label: layer.label,
      visible: layer.defaultVisible ?? false,
      loading: false,
      count: 0,
      error: '',
    }
  })

  const layerList = computed(() => LAYERS.map((l) => states.value[l.id]))

  async function fetchGeoJSON(url: string): Promise<GeoJSON.FeatureCollection | null> {
    try {
      const resp = await fetch(url)
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`)
      }
      return (await resp.json()) as GeoJSON.FeatureCollection
    } catch (e) {
      console.warn(`加载图层数据失败: ${url}`, e)
      return null
    }
  }

  function createMassMarks(layer: LayerConfig, fc: GeoJSON.FeatureCollection): any {
    if (!AMapLib.MassMarks) {
      throw new Error('当前地图环境不支持 MassMarks')
    }

    const [offsetLng = 0, offsetLat = 0] = layer.offset || [0, 0]
    const size = layer.pointSize ?? 8
    const data: any[] = []
    let count = 0

    for (const feature of fc.features) {
      const geom = feature.geometry
      if (geom?.type !== 'Point') continue
      const coords = geom.coordinates as number[]
      if (!Array.isArray(coords) || coords.length < 2) continue
      const [lng, lat] = coords
      if (!isFinite(lng) || !isFinite(lat)) continue
      data.push({
        lnglat: [lng + offsetLng, lat + offsetLat],
        style: 0,
        name: feature.properties?.SECT_NAME_ || feature.properties?.UNIT_ADDR || '',
      })
      count++
    }

    const style = {
      url: createCircleDataUrl(layer.color || '#1677ff', size),
      anchor: new AMapLib.Pixel(size / 2, size / 2),
      size: new AMapLib.Size(size, size),
    }

    const massMarks = new AMapLib.MassMarks(data, {
      zIndex: 300,
      opacity: 0.9,
      cursor: 'pointer',
      style,
    })

    massMarks.setMap(map)
    if (!states.value[layer.id].visible) {
      massMarks.hide()
    }

    return { overlay: massMarks, count }
  }

  function createPolygonLayer(layer: LayerConfig, fc: GeoJSON.FeatureCollection): any {
    let count = 0
    const polygons: any[] = []
    const [offsetLng = 0, offsetLat = 0] = layer.offset || [0, 0]

    for (const feature of fc.features) {
      const geom = feature.geometry
      if (!geom || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon')) continue

      const coords = geom.coordinates as number[][][] | number[][][][]

      const rings: number[][][] = []
      if (geom.type === 'Polygon') {
        rings.push(...(coords as number[][][]))
      } else {
        for (const polygon of coords as number[][][][]) {
          rings.push(...polygon)
        }
      }

      for (const ring of rings) {
        const path = ring
          .filter((c) => Array.isArray(c) && c.length >= 2 && isFinite(c[0]) && isFinite(c[1]))
          .map((c) => [c[0] + offsetLng, c[1] + offsetLat])
        if (path.length < 3) continue

        const polygon = new AMapLib.Polygon({
          path,
          strokeColor: layer.strokeColor,
          strokeOpacity: 1,
          strokeWeight: layer.strokeWeight ?? 1,
          fillColor: layer.fillColor,
          fillOpacity: layer.fillOpacity ?? 0.1,
          bubble: true,
          zIndex: layer.id === 'street-polygons' ? 200 : 100,
        })
        polygons.push(polygon)
        count++
      }
    }

    if (polygons.length > 0) {
      console.log('createPolygonLayer: adding', polygons.length, 'polygons to map')
      console.log('createPolygonLayer: map.add type:', typeof map.add)
      try {
        map.add(polygons)
        console.log('createPolygonLayer: polygons added successfully')
      } catch (e) {
        console.error('createPolygonLayer: map.add failed:', e)
      }
      if (!states.value[layer.id].visible) {
        polygons.forEach((p) => p.hide())
      }
    }

    return { overlay: polygons, count }
  }



  async function loadLayer(layer: LayerConfig) {
    console.log('loadLayer called:', layer.id, layer.url)
    const state = states.value[layer.id]
    if (overlays.value[layer.id]) {
      console.log('loadLayer: overlay already exists for', layer.id)
      return
    }
    if (state.loading) {
      console.log('loadLayer: already loading for', layer.id)
      return
    }

    state.loading = true
    state.error = ''

    try {
      console.log('loadLayer: fetching GeoJSON from', layer.url)
      const fc = await fetchGeoJSON(layer.url)
      if (!fc) {
        console.log('loadLayer: GeoJSON fetch failed for', layer.id)
        throw new Error('无法解析图层数据')
      }
      console.log('loadLayer: GeoJSON loaded, features:', fc.features?.length || 0)

      let result: { overlay: any; count: number }
      if (layer.type === 'points') {
        console.log('loadLayer: creating mass marks for', layer.id)
        result = createMassMarks(layer, fc)
      } else {
        console.log('loadLayer: creating polygon layer for', layer.id)
        result = createPolygonLayer(layer, fc)
      }

      console.log('loadLayer: result count:', result.count)
      overlays.value[layer.id] = result.overlay
      state.count = result.count
      state.error = ''
      console.log('loadLayer: completed successfully for', layer.id)
    } catch (e: any) {
      state.error = e?.message || '加载失败'
      console.error(`图层 ${layer.label} 加载失败:`, e)
    } finally {
      state.loading = false
    }
  }

  function setVisible(id: string, visible: boolean) {
    console.log('setVisible called:', id, visible)
    const state = states.value[id]
    if (!state) {
      console.log('setVisible: state not found for', id)
      return
    }
    state.visible = visible

    const overlay = overlays.value[id]
    if (!overlay) {
      console.log('setVisible: no overlay for', id, 'visible:', visible)
      if (visible) {
        const layer = LAYERS.find((l) => l.id === id)
        if (layer) {
          console.log('setVisible: calling loadLayer for', layer.id)
          loadLayer(layer)
        } else {
          console.log('setVisible: layer config not found for', id)
        }
      }
      return
    }

    if (Array.isArray(overlay)) {
      overlay.forEach((o) => (visible ? o.show() : o.hide()))
    } else if (typeof overlay.show === 'function' && typeof overlay.hide === 'function') {
      visible ? overlay.show() : overlay.hide()
    }
  }

  LAYERS.forEach((layer) => {
    watch(
      () => states.value[layer.id].visible,
      (visible) => setVisible(layer.id, visible),
      { immediate: true },
    )
  })

  LAYERS.forEach((layer) => {
    if (states.value[layer.id].visible) {
      loadLayer(layer)
    }
  })

  onUnmounted(() => {
    Object.values(overlays.value).forEach((overlay) => {
      if (Array.isArray(overlay)) {
        overlay.forEach((o) => {
          if (typeof o.setMap === 'function') o.setMap(null)
        })
      } else if (overlay && typeof overlay.setMap === 'function') {
        overlay.setMap(null)
      } else if (overlay && typeof overlay.clear === 'function') {
        overlay.clear()
      }
    })
    overlays.value = {}
  })

  return {
    layerList,
    states,
    toggleLayer: (id: string) => {
      const state = states.value[id]
      if (state) state.visible = !state.visible
    },
    setVisible,
  }
}
