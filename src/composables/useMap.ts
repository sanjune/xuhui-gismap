import { ref } from 'vue'
import AMapLoader from '@amap/amap-jsapi-loader'
import { createMockAMap, getMockRoads, getMockDistricts, searchMockDistrict, searchMockAddress } from './mockAMap'
import type { RoadSegment, DistrictInfo, DistrictLevel, AddressSearchResult } from '@/types'

const DEFAULT_KEY = import.meta.env.VITE_AMAP_KEY || ''
const DEFAULT_REST_KEY = import.meta.env.VITE_AMAP_REST_KEY || DEFAULT_KEY
const DEFAULT_SECURITY = import.meta.env.VITE_AMAP_SECURITY_CODE || ''
const IS_MOCK = !DEFAULT_KEY || DEFAULT_KEY === 'your_amap_key_here'

const REST_BASE = 'https://restapi.amap.com/v3/config/district'

const map = ref<AMap.Map | null>(null)
const AMapLib = ref<any>(null)
const loading = ref(false)
const error = ref<string | null>(null)
const isMockMode = ref(IS_MOCK)
let loadPromise: Promise<any> | null = null
let searchMarker: AMap.Marker | null = null

async function ensureAMapLoaded(): Promise<any> {
  if (isMockMode.value) {
    const MockAMap = createMockAMap()
    AMapLib.value = MockAMap
    return MockAMap
  }

  if (AMapLib.value) {
    return AMapLib.value
  }

  if (loadPromise) {
    return loadPromise
  }

  loadPromise = (async () => {
    if (DEFAULT_SECURITY) {
      (window as any)._AMapSecurityConfig = {
        securityJsCode: DEFAULT_SECURITY,
      }
    }

    try {
      const AMap = await Promise.race([
        AMapLoader.load({
          key: DEFAULT_KEY,
          version: '2.0',
          plugins: [
            'AMap.MouseTool',
            'AMap.PolygonEditor',
            'AMap.Scale',
            'AMap.ToolBar',
            'AMap.GeometryUtil',
            'AMap.PlaceSearch',
            'AMap.DistrictSearch',
            'AMap.Geolocation',
            'AMap.AutoComplete',
            'AMap.MassMarks',
            'AMap.GeoJSON',
          ],
        }),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error('高德地图加载超时，请检查网络或 Key 白名单')),
            10000,
          ),
        ),
      ])

      AMapLib.value = AMap
      return AMap
    } catch (e) {
      console.warn('高德地图加载失败，已降级到模拟模式:', e)
      isMockMode.value = true
      const MockAMap = createMockAMap()
      AMapLib.value = MockAMap
      return MockAMap
    }
  })()

  return loadPromise
}

function parseGeoJsonBoundaries(geometry: any): [number, number][][] {
  const boundaries: [number, number][][] = []
  if (!geometry || !geometry.coordinates) return boundaries

  const { type, coordinates } = geometry

  if (type === 'Polygon') {
    for (const ring of coordinates) {
      const path: [number, number][] = ring.map((c: number[]) => [c[0], c[1]] as [number, number])
      if (path.length > 0) boundaries.push(path)
    }
  } else if (type === 'MultiPolygon') {
    for (const polygon of coordinates) {
      for (const ring of polygon) {
        const path: [number, number][] = ring.map((c: number[]) => [c[0], c[1]] as [number, number])
        if (path.length > 0) boundaries.push(path)
      }
    }
  }

  return boundaries
}

function parseCenter(center: string | undefined): [number, number] {
  if (!center) return [0, 0]
  const [lng, lat] = center.split(',').map(parseFloat)
  return [isNaN(lng) ? 0 : lng, isNaN(lat) ? 0 : lat]
}

function parsePolyline(polyline?: string): [number, number][][] {
  if (!polyline) return []
  const boundaries: [number, number][][] = []
  const rings = polyline.split('|')
  for (const ring of rings) {
    const path: [number, number][] = []
    const coords = ring.split(';')
    for (const coord of coords) {
      const [lng, lat] = coord.split(',').map(parseFloat)
      if (!isNaN(lng) && !isNaN(lat)) {
        path.push([lng, lat])
      }
    }
    if (path.length > 0) boundaries.push(path)
  }
  return boundaries
}

interface RestDistrictItem {
  adcode: string
  name: string
  level: string
  center: string
  polyline?: string
  districts?: RestDistrictItem[]
}

async function fetchDistrictsRest(
  keyword: string,
  subdistrict: number,
  extensions: 'base' | 'all' = 'base',
): Promise<RestDistrictItem[]> {
  if (!DEFAULT_REST_KEY || isMockMode.value) return []

  try {
    const url = `${REST_BASE}?key=${DEFAULT_REST_KEY}&keywords=${encodeURIComponent(keyword)}&subdistrict=${subdistrict}&extensions=${extensions}`
    const resp = await fetch(url, { headers: { 'Accept': 'application/json' } })
    if (!resp.ok) {
      console.warn('高德 REST API 请求失败:', resp.status)
      return []
    }
    const data = await resp.json()
    if (data.status !== '1' || !Array.isArray(data.districts)) {
      console.warn('高德 REST API 返回异常:', data.info)
      return []
    }
    return data.districts
  } catch (e) {
    console.warn('高德 REST API 调用异常:', e)
    return []
  }
}

async function searchDistrictViaRest(
  keyword: string,
  level: DistrictLevel,
): Promise<DistrictInfo | null> {
  const list = await fetchDistrictsRest(keyword, 0, 'all')
  if (list.length === 0) return null
  let d = list[0]
  for (const item of list) {
    if (item.name === keyword) {
      d = item
      break
    }
  }

  const boundaries = parsePolyline(d.polyline)

  // 街道级边界:高德 REST API 返回的 polyline 通常是简化矩形(约 5 个顶点),
  // 顶点过少时优先使用 OSM,最后回退 mock
  const totalVertices = boundaries.reduce((sum, ring) => sum + ring.length, 0)
  const useOsmForStreet = level === 'street' && (boundaries.length === 0 || totalVertices <= 6)

  if (useOsmForStreet) {
    const osmResult = await searchStreetViaOSM(keyword, '上海')
    if (osmResult && osmResult.boundaries.length > 0) {
      return {
        ...osmResult,
        adcode: d.adcode || osmResult.adcode,
      }
    }

    const mockResult = searchMockDistrict(keyword, level)
    if (mockResult && mockResult.boundaries.length > 0) {
      return {
        ...mockResult,
        adcode: d.adcode || mockResult.adcode,
        name: d.name || mockResult.name,
        center: d.center ? parseCenter(d.center) : mockResult.center,
      }
    }
  }

  return {
    adcode: d.adcode || '',
    name: d.name || '',
    level,
    center: parseCenter(d.center),
    boundaries,
  }
}

async function getSubDistrictsViaRest(parentAdcode: string): Promise<DistrictInfo[]> {
  const keyword = parentAdcode || '中国'
  const list = await fetchDistrictsRest(keyword, 1, 'base')
  if (list.length === 0) return []
  const first = list[0]
  const subDistricts = first.districts || []
  return subDistricts.map((d: RestDistrictItem) => ({
    adcode: d.adcode || '',
    name: d.name || '',
    level: d.level as DistrictLevel,
    center: parseCenter(d.center),
    boundaries: [],
  }))
}

const subDistrictCache = new Map<string, DistrictInfo[]>()

async function getSubDistrictsViaJS(parentAdcode: string): Promise<DistrictInfo[]> {
  try {
    const AMap = await ensureAMapLoaded()
    return new Promise((resolve) => {
      const keyword = parentAdcode || '中国'
      let settled = false
      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        console.warn('高德 DistrictSearch 查询子区划超时:', keyword)
        resolve([])
      }, 5000)

      const districtSearch = new AMap.DistrictSearch({
        extensions: 'all',
        subdistrict: 1,
      })
      districtSearch.search(keyword, (status: string, result: any) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (status !== 'complete' || !result || result.status === '0' || !result.districtList || !result.districtList[0]) {
          console.warn('高德 DistrictSearch 查询失败或结果异常:', keyword, status, result)
          resolve([])
          return
        }
        const firstDistrict = result.districtList[0]
        // 子区划可能位于不同字段
        const subDistricts = firstDistrict.districtList || firstDistrict.districts || firstDistrict.children || []
        const resultList: DistrictInfo[] = []
        for (const d of subDistricts) {
          resultList.push({
            adcode: d.adcode || '',
            name: d.name || '',
            level: d.level as DistrictLevel,
            center: d.center ? (typeof d.center.getLng === 'function' ? [d.center.getLng(), d.center.getLat()] : parseCenter(d.center)) : [0, 0],
            boundaries: [],
          })
        }
        resolve(resultList)
      })
    })
  } catch (e) {
    console.warn('高德 DistrictSearch 调用异常:', e)
    return []
  }
}

/**
 * WGS84 坐标转 GCJ02(火星坐标系,高德/腾讯使用)。
 * OSM 返回的是 WGS84,需转换才能与高德地图底图对齐。
 */
const PI = Math.PI
const A = 6378245.0
const EE = 0.00669342162296594323

function outOfChina(lng: number, lat: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271
}

function transformLat(x: number, y: number): number {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0
  ret += (20.0 * Math.sin(y * PI) + 40.0 * Math.sin(y / 3.0 * PI)) * 2.0 / 3.0
  ret += (160.0 * Math.sin(y / 12.0 * PI) + 320 * Math.sin(y * PI / 30.0)) * 2.0 / 3.0
  return ret
}

function transformLng(x: number, y: number): number {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0
  ret += (20.0 * Math.sin(x * PI) + 40.0 * Math.sin(x / 3.0 * PI)) * 2.0 / 3.0
  ret += (150.0 * Math.sin(x / 12.0 * PI) + 300.0 * Math.sin(x / 30.0 * PI)) * 2.0 / 3.0
  return ret
}

function wgs84ToGcj02(lng: number, lat: number): [number, number] {
  if (outOfChina(lng, lat)) return [lng, lat]
  let dLat = transformLat(lng - 105.0, lat - 35.0)
  let dLng = transformLng(lng - 105.0, lat - 35.0)
  const radLat = lat / 180.0 * PI
  let magic = Math.sin(radLat)
  magic = 1 - EE * magic * magic
  const sqrtMagic = Math.sqrt(magic)
  dLat = (dLat * 180.0) / ((A * (1 - EE)) / (magic * sqrtMagic) * PI)
  dLng = (dLng * 180.0) / (A / sqrtMagic * Math.cos(radLat) * PI)
  return [lng + dLng, lat + dLat]
}

/**
 * 通过 OpenStreetMap Nominatim API 获取街道级边界 GeoJSON。
 * OSM 提供街道/乡镇级边界数据（高德/DataV 均不支持）。
 * 坐标已从 WGS84 转换为 GCJ02 以对齐高德底图。
 */
async function searchStreetViaOSM(
  keyword: string,
  parentName: string
): Promise<DistrictInfo | null> {
  try {
    // 标准化街道名:去除"街道"后缀以提升匹配率("湖南路街道" -> "湖南路街道")
    const query = `${keyword} ${parentName} 上海`
    const url = `https://nominatim.openstreetmap.org/search.php?q=${encodeURIComponent(query)}&format=jsonv2&polygon_geojson=1&addressdetails=1&limit=5`

    const resp = await fetch(url, {
      headers: { 'Accept-Language': 'zh-CN' },
    })
    if (!resp.ok) {
      console.warn('OSM API 请求失败:', resp.status)
      return null
    }
    const list = await resp.json() as any[]
    if (!Array.isArray(list) || list.length === 0) {
      console.warn('OSM 未找到匹配结果:', query)
      return null
    }

    // 优先匹配 name 包含 keyword 或 keyword 去掉"街道"后缀的结果
    const kw = keyword.replace(/街道$/, '')
    let best: any = null
    for (const item of list) {
      const n = item.name || ''
      if (n === keyword || n === kw || n.includes(keyword) || n.includes(kw)) {
        best = item
        break
      }
    }
    if (!best) best = list[0]

    if (!best.geojson) {
      console.warn('OSM 结果无 geojson 字段:', best.display_name)
      return null
    }

    const rawBoundaries = parseGeoJsonBoundaries(best.geojson)
    if (rawBoundaries.length === 0) return null

    // WGS84 -> GCJ02 转换,使边界与高德底图对齐
    const boundaries = rawBoundaries.map(ring =>
      ring.map(([lng, lat]) => wgs84ToGcj02(lng, lat))
    )
    const [cLng, cLat] = wgs84ToGcj02(parseFloat(best.lon) || 0, parseFloat(best.lat) || 0)
    const center: [number, number] = [cLng, cLat]
    console.info('OSM 获取街道边界成功(已转GCJ02):', best.name, '边界数:', boundaries.length)
    return {
      adcode: String(best.osm_id || ''),
      name: best.name || keyword,
      level: 'street' as DistrictLevel,
      center,
      boundaries,
    }
  } catch (e) {
    console.warn('OSM API 调用异常:', e)
    return null
  }
}

export function useMap() {
  const service = {
    map,
    AMapLib,
    loading,
    error,
    isMockMode,
  }
  Object.defineProperty(window, '__mapService', {
    get: () => service,
    configurable: true,
    enumerable: true,
  })

  async function initMap(containerId: string) {
    loading.value = true
    error.value = null

    try {
      const AMap = await ensureAMapLoaded()

      const instance = new AMap.Map(containerId, {
        viewMode: '2D',
        zoom: 12,
        center: [121.4402, 31.1801],
        mapStyle: 'amap://styles/normal',
        WebGLParams: {
          preserveDrawingBuffer: true,
        },
      })

      instance.addControl(new AMap.Scale())
      instance.addControl(new AMap.ToolBar({ position: 'RT' }))

      map.value = instance
      return { AMap, map: instance }
    } catch (e) {
      console.error('地图初始化失败:', e)
      let message = '地图加载失败'
      if (e instanceof Error) {
        message = e.message
      } else if (typeof e === 'string') {
        message = e
      }
      error.value = message
      throw e
    } finally {
      loading.value = false
    }
  }

  function getCurrentLocation(): Promise<{ lng: number; lat: number; address: string } | null> {
    if (isMockMode.value || !AMapLib.value) {
      return Promise.resolve({ lng: 116.397428, lat: 39.90923, address: '北京市' })
    }

    return new Promise((resolve) => {
      const AMap = AMapLib.value
      AMap.plugin(['AMap.Geolocation'], () => {
        const geolocation = new AMap.Geolocation({
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        })
        geolocation.getCurrentPosition((status: string, result: any) => {
          if (status !== 'complete') {
            resolve(null)
            return
          }
          resolve({
            lng: result.position.getLng(),
            lat: result.position.getLat(),
            address: result.formattedAddress || '',
          })
        })
      })
    })
  }

  function setMapCenter(lng: number, lat: number) {
    if (map.value) {
      map.value.setCenter([lng, lat])
    }
  }

  function setMapZoom(zoom: number) {
    if (map.value) {
      map.value.setZoom(zoom)
    }
  }

  function zoomToFit(overlay: any) {
    if (map.value) {
      map.value.setFitView(overlay)
    }
  }

  /**
   * 解析高德 POI 类型,粗略归类为 poi / road / district。
   */
  function inferAddressType(typecode: string | undefined, typeName: string | undefined): AddressSearchResult['type'] {
    const code = (typecode || '').trim()
    const name = (typeName || '').trim()
    if (code.startsWith('19') || name.includes('道路')) return 'road'
    if (code.startsWith('19')) return 'road'
    if (name.includes('地名') || name.includes('区域')) return 'district'
    return 'poi'
  }

  /**
   * 地址/POI 关键词搜索。
   * 真实模式:使用 AMap.PlaceSearch 搜索并返回候选结果。
   * mock 模式:返回本地预设的模拟地址。
   */
  function searchAddress(keyword: string): Promise<AddressSearchResult[]> {
    if (isMockMode.value || !AMapLib.value) {
      return Promise.resolve(searchMockAddress(keyword))
    }

    return new Promise((resolve) => {
      const AMap = AMapLib.value
      const mapInstance = map.value as any
      mapInstance.plugin(['AMap.PlaceSearch'], () => {
        const placeSearch = new AMap.PlaceSearch({
          pageSize: 10,
          extensions: 'all',
        })
        placeSearch.search(keyword, (status: string, result: any) => {
          if (status !== 'complete' || !result || !result.poiList || !result.poiList.pois) {
            resolve([])
            return
          }
          const pois = result.poiList.pois as any[]
          const items: AddressSearchResult[] = pois.map((poi) => {
            const loc = poi.location
            const location: [number, number] = loc
              ? [loc.getLng(), loc.getLat()]
              : [0, 0]
            return {
              id: poi.id || String(Math.random()),
              name: poi.name || '',
              address: poi.address || poi.pname || '',
              location,
              type: inferAddressType(poi.typecode, poi.type),
            }
          })
          resolve(items)
        })
      })
    })
  }

  /**
   * 将地图定位到指定搜索结果,并放置标记。
   */
  function locateAddress(item: AddressSearchResult, zoom = 16) {
    if (!map.value || !AMapLib.value) return
    const AMap = AMapLib.value

    if (searchMarker) {
      map.value.remove(searchMarker)
      searchMarker = null
    }

    const position = item.location
    map.value.setCenter(position)
    map.value.setZoom(zoom)

    searchMarker = new AMap.Marker({
      position,
      title: item.name,
      anchor: 'bottom-center',
    })
    map.value.add(searchMarker)
  }

  /**
   * 搜索指定经纬度附近的道路。
   * 真实模式:用 AMap.PlaceSearch 类型 060000,按 name 分组把 POI 点连成近似折线。
   * mock 模式:直接返回预设网格道路。
   */
  function searchNearbyRoads(lngLat: [number, number]): Promise<RoadSegment[]> {
    if (isMockMode.value || !map.value || !AMapLib.value) {
      return Promise.resolve(getMockRoads())
    }

    return new Promise((resolve) => {
      const mapInstance = map.value as any
      const AMap = AMapLib.value
      mapInstance.plugin(['AMap.PlaceSearch'], () => {
        const placeSearch = new AMap.PlaceSearch({
          type: '060000', // 道路附属设施/道路
          pageSize: 30,
          radius: 500,
          extensions: 'all',
        })
        const [lng, lat] = lngLat
        placeSearch.searchNearBy('', [lng, lat], 500, (status: string, result: any) => {
          if (status !== 'complete' || !result || !result.poiList || !result.poiList.pois) {
            resolve([])
            return
          }
          const pois = result.poiList.pois as any[]
          // 按 name 分组,把每组的 location 点连成近似折线
          const grouped = new Map<string, [number, number][]>()
          pois.forEach((poi) => {
            const name = poi.name || '未知道路'
            const loc = poi.location
            if (!loc) return
            const p: [number, number] = [loc.getLng(), loc.getLat()]
            if (!grouped.has(name)) grouped.set(name, [])
            grouped.get(name)!.push(p)
          })
          const roads: RoadSegment[] = []
          let idx = 0
          grouped.forEach((path, name) => {
            if (path.length < 1) return
            roads.push({
              id: `road-${idx++}`,
              name,
              path,
            })
          })
          resolve(roads)
        })
      })
    })
  }

  async function searchDistrict(keyword: string, level: DistrictLevel): Promise<DistrictInfo | null> {
    if (isMockMode.value) {
      return searchMockDistrict(keyword, level)
    }

    const restResult = await searchDistrictViaRest(keyword, level)
    if (restResult) {
      return restResult
    }

    // 街道级边界:高德 REST API 可能因 Key 平台限制返回空,
    // 尝试 OSM,最后回退 mock
    if (level === 'street') {
      const osmResult = await searchStreetViaOSM(keyword, '上海')
      if (osmResult && osmResult.boundaries.length > 0) {
        return osmResult
      }
    }

    console.warn('行政区查询失败，回退到mock数据:', keyword)
    return searchMockDistrict(keyword, level)
  }

  async function getSubDistricts(parentAdcode: string): Promise<DistrictInfo[]> {
    if (isMockMode.value) {
      return getMockDistricts(parentAdcode)
    }

    const cacheKey = parentAdcode || 'root'
    const cached = subDistrictCache.get(cacheKey)
    if (cached && cached.length > 0) {
      return cached
    }

    // 优先尝试 REST API;当前 key 为 JS API key 时可能因平台不匹配失败,再回退 JS API
    let result = await getSubDistrictsViaRest(parentAdcode)
    if (result.length === 0) {
      result = await getSubDistrictsViaJS(parentAdcode)
    }
    if (result.length === 0) {
      console.warn('行政区子区划查询失败，回退到mock数据:', parentAdcode)
      result = getMockDistricts(parentAdcode)
    }

    // 只缓存非空结果,避免空数据污染后续请求
    if (result.length > 0) {
      subDistrictCache.set(cacheKey, result)
    }
    return result
  }

  return {
    map: map,
    AMapLib: AMapLib,
    loading,
    error,
    isMockMode,
    initMap,
    searchNearbyRoads,
    searchAddress,
    locateAddress,
    searchDistrict,
    getSubDistricts,
    getCurrentLocation,
    setMapCenter,
    setMapZoom,
    zoomToFit,
  }
}