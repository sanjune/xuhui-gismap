export interface PolygonStyle {
  strokeColor: string
  strokeOpacity: number
  strokeWeight: number
  fillColor: string
  fillOpacity: number
}

export interface PolygonRecord {
  id: string
  name: string
  path: [number, number][]
  area: number
  perimeter: number
  createdAt: string
  style: PolygonStyle
  source?: 'manual' | 'road' | 'district'
  sourceInfo?: {
    adcode?: string
    level?: DistrictLevel
  }
}

export type ToolMode = 'idle' | 'draw-polygon' | 'draw-polyline' | 'draw-rect' | 'draw-road' | 'edit'

export interface RoadSegment {
  id: string
  name: string
  path: [number, number][]  // 折线坐标点数组
}

export interface RoadSnapState {
  hoveredRoadId: string | null
  selectedRoads: RoadSegment[]
  previewPolygon: [number, number][] | null
  previewArea: number
  previewPerimeter: number
}

export interface DrawState {
  mode: ToolMode
  currentPolygon: any | null
  selectedId: string | null
  records: PolygonRecord[]
  history: PolygonRecord[][]
  historyIndex: number
}

export type DistrictLevel = 'province' | 'city' | 'district' | 'street'

export interface AddressSearchResult {
  id: string
  name: string
  address: string
  location: [number, number]
  type: 'poi' | 'road' | 'district'
}

export interface DistrictInfo {
  adcode: string
  name: string
  level: DistrictLevel
  center: [number, number]
  boundaries: [number, number][][]
  children?: DistrictInfo[]
}

export type PaperSize = 'A4' | 'A3' | 'A2'

export interface ExportSize {
  width: number
  height: number
  label: string
}