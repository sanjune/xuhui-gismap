import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

const pointsPath = path.join(rootDir, 'public', 'xq_points_gcj02.geojson')
const polygonsPath = path.join(rootDir, 'public', 'xq_polygons_gcj02.geojson')
const outputDir = path.join(rootDir, 'output')

function loadGeoJSON(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8')
  return JSON.parse(content)
}

function coordToGaodeString(coord) {
  return `${coord[0]},${coord[1]}`
}

function ringToGaodePolyline(ring) {
  return ring.map(coordToGaodeString).join(';')
}

function extractPolygonsFromGeometry(geometry) {
  const polygons = []
  
  if (geometry.type === 'Polygon') {
    polygons.push(geometry.coordinates)
  } else if (geometry.type === 'MultiPolygon') {
    for (const polygon of geometry.coordinates) {
      polygons.push(polygon)
    }
  }
  
  return polygons
}

function polygonToGaodePolylines(polygon) {
  const outerRing = polygon[0]
  const innerRings = polygon.slice(1)
  
  return {
    outer: ringToGaodePolyline(outerRing),
    inners: innerRings.map(ringToGaodePolyline)
  }
}

function main() {
  console.log('加载小区点数据...')
  const pointsFC = loadGeoJSON(pointsPath)
  console.log(`  共 ${pointsFC.features.length} 个小区点`)

  console.log('加载小区边界数据...')
  const polygonsFC = loadGeoJSON(polygonsPath)
  console.log(`  共 ${polygonsFC.features.length} 个小区边界`)

  const pointMap = new Map()
  for (const f of pointsFC.features) {
    const xqid = f.properties?.XQID
    if (xqid) pointMap.set(xqid, f)
  }

  const results = []
  let matchedCount = 0
  let pointOnlyCount = 0
  let polygonOnlyCount = 0

  const processedXQIDs = new Set()

  for (const polyFeature of polygonsFC.features) {
    const props = polyFeature.properties || {}
    const xqid = props.XQID
    processedXQIDs.add(xqid)

    const pointFeature = pointMap.get(xqid)
    
    let center = null
    if (pointFeature?.geometry?.type === 'Point') {
      center = coordToGaodeString(pointFeature.geometry.coordinates)
      matchedCount++
    } else {
      const polygons = extractPolygonsFromGeometry(polyFeature.geometry)
      if (polygons.length > 0 && polygons[0].length > 0) {
        const ring = polygons[0][0]
        let sumLng = 0, sumLat = 0, count = 0
        for (const coord of ring) {
          sumLng += coord[0]
          sumLat += coord[1]
          count++
        }
        if (count > 0) {
          center = coordToGaodeString([sumLng / count, sumLat / count])
        }
      }
      polygonOnlyCount++
    }

    const gaodePolygons = []
    const polygons = extractPolygonsFromGeometry(polyFeature.geometry)
    for (const polygon of polygons) {
      gaodePolygons.push(polygonToGaodePolylines(polygon))
    }

    results.push({
      id: xqid,
      name: props.SECT_NAME_ || '',
      address: props.SECT_ADDR_ || '',
      street: props.STREET_NAM || '',
      kind: props.SECT_KIND || '',
      type: props.SECT_TYPE || '',
      center,
      polyline: gaodePolygons.length > 0 ? gaodePolygons[0].outer : '',
      polylineVertexCount: gaodePolygons.length > 0 ? gaodePolygons[0].outer.split(';').length : 0,
      hasInnerRings: gaodePolygons.length > 0 && gaodePolygons[0].inners.length > 0,
      innerPolylines: gaodePolygons.length > 0 ? gaodePolygons[0].inners : [],
      multiPolygonCount: gaodePolygons.length,
      allPolylines: gaodePolygons.map(p => p.outer),
      area: props.SHAPE_AREA || null,
      perimeter: props.SHAPE_LEN || null,
      source: 'xuhui-gis',
      coordinateSystem: 'GCJ-02',
    })
  }

  for (const pointFeature of pointsFC.features) {
    const props = pointFeature.properties || {}
    const xqid = props.XQID
    if (processedXQIDs.has(xqid)) continue
    if (pointFeature.geometry?.type !== 'Point') continue

    pointOnlyCount++
    results.push({
      id: xqid,
      name: props.SECT_NAME_ || '',
      address: props.SECT_ADDR_ || '',
      street: props.STREET_NAM || '',
      kind: props.SECT_KIND || '',
      type: props.SECT_TYPE || '',
      center: coordToGaodeString(pointFeature.geometry.coordinates),
      polyline: '',
      polylineVertexCount: 0,
      hasInnerRings: false,
      innerPolylines: [],
      multiPolygonCount: 0,
      allPolylines: [],
      area: null,
      perimeter: null,
      hasBoundary: false,
      source: 'xuhui-gis',
      coordinateSystem: 'GCJ-02',
    })
  }

  console.log(`\n统计:`)
  console.log(`  总计: ${results.length} 个小区`)
  console.log(`  点+边界匹配: ${matchedCount}`)
  console.log(`  仅有点: ${pointOnlyCount}`)
  console.log(`  仅有边界: ${polygonOnlyCount}`)

  const output = {
    source: '徐汇区小区GIS数据',
    coordinateSystem: 'GCJ-02 (高德坐标系)',
    generatedAt: new Date().toISOString(),
    total: results.length,
    withBoundary: results.filter(r => r.polyline).length,
    pointOnly: results.filter(r => !r.polyline).length,
    communities: results,
  }

  fs.mkdirSync(outputDir, { recursive: true })

  const outputPath = path.join(outputDir, 'xq-gaode-format.json')
  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2), 'utf-8')
  console.log(`\n已导出完整数据: ${outputPath}`)

  const simpleResults = results.map(r => ({
    id: r.id,
    name: r.name,
    center: r.center,
    polyline: r.polyline || '',
  }))

  const simpleOutput = {
    source: '徐汇区小区GIS数据',
    coordinateSystem: 'GCJ-02',
    generatedAt: new Date().toISOString(),
    total: simpleResults.length,
    communities: simpleResults,
  }

  const simpleOutputPath = path.join(outputDir, 'xq-gaode-simple.json')
  fs.writeFileSync(simpleOutputPath, JSON.stringify(simpleOutput, null, 2), 'utf-8')
  console.log(`已导出精简版: ${simpleOutputPath}`)

  const centerOnly = results.map(r => ({
    id: r.id,
    name: r.name,
    address: r.address,
    street: r.street,
    center: r.center,
  }))

  const centerOutputPath = path.join(outputDir, 'xq-centers-gaode.json')
  fs.writeFileSync(centerOutputPath, JSON.stringify({
    source: '徐汇区小区GIS数据',
    coordinateSystem: 'GCJ-02',
    generatedAt: new Date().toISOString(),
    total: centerOnly.length,
    communities: centerOnly,
  }, null, 2), 'utf-8')
  console.log(`已导出仅中心点: ${centerOutputPath}`)

  const boundaryOnly = results.filter(r => r.polyline).map(r => ({
    id: r.id,
    name: r.name,
    center: r.center,
    polyline: r.polyline,
    polylineVertexCount: r.polylineVertexCount,
  }))

  const boundaryOutputPath = path.join(outputDir, 'xq-boundaries-gaode.json')
  fs.writeFileSync(boundaryOutputPath, JSON.stringify({
    source: '徐汇区小区GIS数据',
    coordinateSystem: 'GCJ-02',
    generatedAt: new Date().toISOString(),
    total: boundaryOnly.length,
    communities: boundaryOnly,
  }, null, 2), 'utf-8')
  console.log(`已导出仅边界: ${boundaryOutputPath}`)

  console.log('\n导出完成！')
}

main().catch(err => {
  console.error('导出失败:', err)
  process.exit(1)
})
