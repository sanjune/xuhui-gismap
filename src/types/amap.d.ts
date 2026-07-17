declare namespace AMap {
  class Map {
    constructor(container: string | HTMLElement, opts?: any)
    add(overlays: any | any[]): void
    remove(overlays: any | any[]): void
    addControl(control: any): void
    plugin(plugins: string[], callback?: () => void): void
    on(event: string, callback: (...args: any[]) => void): void
    off(event: string, callback: (...args: any[]) => void): void
    setCenter(center: [number, number] | LngLat): void
    setZoom(zoom: number): void
    setFitView(overlay?: any): void
    destroy(): void
    getBounds(): Bounds
    getZoom(): number
    getCenter(): LngLat
    getContainer(): HTMLElement
  }

  class LngLat {
    constructor(lng: number, lat: number)
    getLng(): number
    getLat(): number
    toString(): string
  }

  class Bounds {
    constructor(southWest: LngLat, northEast: LngLat)
    getSouthWest(): LngLat
    getNorthEast(): LngLat
  }

  class MouseTool {
    constructor(map: Map)
    polygon(opts?: any): void
    polyline(opts?: any): void
    rectangle(opts?: any): void
    circle(opts?: any): void
    close(clear?: boolean): void
    on(event: string, callback: (...args: any[]) => void): void
  }

  class Polygon {
    constructor(opts?: any)
    getPath(): LngLat[]
    setPath(path: any[]): void
    setOptions(opts: any): void
    on(event: string, callback: (...args: any[]) => void): void
    off(event: string, callback: (...args: any[]) => void): void
  }

  class Polyline {
    constructor(opts?: any)
    getPath(): LngLat[]
    setPath(path: any[]): void
    setOptions(opts: any): void
    on(event: string, callback: (...args: any[]) => void): void
    off(event: string, callback: (...args: any[]) => void): void
  }

  class Marker {
    constructor(opts?: any)
    setPosition(position: LngLat | [number, number]): void
    getPosition(): LngLat
    setMap(map: Map | null): void
    on(event: string, callback: (...args: any[]) => void): void
    off(event: string, callback: (...args: any[]) => void): void
  }

  class PolygonEditor {
    constructor(map: Map, polygon: Polygon)
    open(): void
    close(): void
    on(event: string, callback: (...args: any[]) => void): void
  }

  class Scale {
    constructor(opts?: any)
  }

  class ToolBar {
    constructor(opts?: any)
  }

  class PlaceSearch {
    constructor(opts?: {
      type?: string
      pageSize?: number
      radius?: number
      extensions?: string
    })
    searchNearBy(keyword: string, center: [number, number] | LngLat, radius: number, callback?: (status: string, result: any) => void): void
    search(keyword: string, callback?: (status: string, result: any) => void): void
  }

  class DistrictSearch {
    constructor(opts?: {
      extensions?: string
      level?: string
      subdistrict?: number
    })
    search(keyword: string, callback?: (status: string, result: any) => void): void
  }

  class Geolocation {
    constructor(opts?: any)
    getCurrentPosition(callback?: (status: string, result: any) => void): void
    on(event: string, callback: (...args: any[]) => void): void
  }

  namespace GeometryUtil {
    function ringArea(path: [number, number][]): number
    function distanceOfLine(path: [number, number][]): number
    function distance(p1: [number, number], p2: [number, number]): number
    function isPointInRing(point: [number, number], ring: [number, number][]): boolean
    function closestPointOnSegment(point: [number, number], segment: [[number, number], [number, number]]): [number, number]
    function mid(point1: [number, number], point2: [number, number]): [number, number]
  }

  namespace Event {
    function addListener(instance: any, event: string, callback: (...args: any[]) => void): any
    function removeListener(listener: any): void
  }

  function convertFrom(lnglats: [number, number][] | LngLat[], type: string, callback: (status: string, result: any) => void): void

  class Screenshot {
    constructor(map: Map)
    toCanvas(): Promise<HTMLCanvasElement>
    toDataURL(type?: 'image/png' | 'image/jpeg'): Promise<string>
    download(opts?: { filename?: string; type?: 'image/png' | 'image/jpeg' }): Promise<boolean>
    destroy(): void
  }
}

declare module '@amap/screenshot' {
  export class Screenshot {
    constructor(map: any)
    toCanvas(): Promise<HTMLCanvasElement>
    toDataURL(type?: 'image/png' | 'image/jpeg'): Promise<string>
    download(opts?: { filename?: string; type?: 'image/png' | 'image/jpeg' }): Promise<boolean>
    destroy(): void
  }
}

declare namespace GeoJSON {
  interface Feature {
    type: 'Feature'
    properties: Record<string, any>
    geometry: Geometry
  }

  interface Geometry {
    type: string
    coordinates: any
  }

  interface FeatureCollection {
    type: 'FeatureCollection'
    features: Feature[]
  }
}
