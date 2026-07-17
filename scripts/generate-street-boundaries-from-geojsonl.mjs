import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'
import pc from 'polygon-clipping'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

const inputPath = path.join(rootDir, 'Refer', 'xq_polyon.geojsonl')
const outputPath = path.join(rootDir, 'output', 'street-boundaries-from-geojsonl.json')

// WGS84 -> GCJ-02（火星坐标系）
const PI = Math.PI
const A = 6378245.0
const EE = 0.00669342162296594323

function transformLat(lng, lat) {
  let ret = -100.0 + 2.0 * lng + 3.0 * lat + 0.2 * lat * lat + 0.1 * lng * lat + 0.2 * Math.sqrt(Math.abs(lng))
  ret += (20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0 / 3.0
  ret += (20.0 * Math.sin(lat * PI) + 40.0 * Math.sin(lat / 3.0 * PI)) * 2.0 / 3.0
  ret += (160.0 * Math.sin(lat / 12.0 * PI) + 320 * Math.sin(lat * PI / 30.0)) * 2.0 / 3.0
  return ret
}

function transformLng(lng, lat) {
  let ret = 300.0 + lng + 2.0 * lat + 0.1 * lng * lng + 0.1 * lng * lat + 0.1 * Math.sqrt(Math.abs(lng))
  ret += (20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0 / 3.0
  ret += (20.0 * Math.sin(lng * PI) + 40.0 * Math.sin(lng / 3.0 * PI)) * 2.0 / 3.0
  ret += (150.0 * Math.sin(lng / 12.0 * PI) + 300 * Math.sin(lng / 30.0 * PI)) * 2.0 / 3.0
  return ret
}

function wgs84ToGcj02(lng, lat) {
  if (!(72.004 <= lng && lng <= 137.8347 && 0.8293 <= lat && lat <= 55.8271)) {
    return [lng, lat]
  }
  let dLat = transformLat(lng - 105.0, lat - 35.0)
  let dLng = transformLng(lng - 105.0, lat - 35.0)
  const radLat = lat / 180.0 * PI
  const magic = 1 - EE * Math.sin(radLat) ** 2
  const sqrtMagic = Math.sqrt(magic)
  dLat = (dLat * 180.0) / ((A * (1 - EE)) / (magic * sqrtMagic) * PI)
  dLng = (dLng * 180.0) / (A / sqrtMagic * Math.cos(radLat) * PI)
  return [lng + dLng, lat + dLat]
}

// 街道名归一化：把原始数据里的别名统一到现有边界使用的名称
const streetNameMap = {
  '凌云街道': '凌云路街道',
  '华泾街道': '华泾镇',
  '康健街道': '康健新村街道',
  '枫林街道': '枫林路街道',
  '田林新村街道': '田林街道',
}

function normalizeStreetName(name) {
  if (!name || typeof name !== 'string') return null
  const trimmed = name.trim()
  return streetNameMap[trimmed] || trimmed
}

function convertPoint(point) {
  const [lng, lat] = point
  return wgs84ToGcj02(lng, lat)
}

function convertRing(ring) {
  return ring.map(convertPoint)
}

function convertPolygon(polygon) {
  // polygon: [outerRing, ...holes]
  return polygon.map(convertRing)
}

async function main() {
  const groups = new Map()
  let total = 0
  let skipped = 0
  let noName = 0

  const fileStream = fs.createReadStream(inputPath, { encoding: 'utf8' })
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity })

  for await (const line of rl) {
    if (!line.trim()) continue
    total++

    let feature
    try {
      feature = JSON.parse(line)
    } catch (err) {
      console.error(`解析 JSON 失败，已跳过: ${err.message}`)
      skipped++
      continue
    }

    const streetName = normalizeStreetName(feature.properties?.STREET_NAM)
    if (!streetName) {
      noName++
      continue
    }

    const geom = feature.geometry
    if (!geom || !geom.coordinates) continue

    let polys = []
    if (geom.type === 'Polygon') {
      polys.push(geom.coordinates)
    } else if (geom.type === 'MultiPolygon') {
      polys.push(...geom.coordinates)
    } else {
      continue
    }

    const convertedPolys = polys.map(convertPolygon)

    if (!groups.has(streetName)) {
      groups.set(streetName, [])
    }
    groups.get(streetName).push(...convertedPolys)
  }

  console.log(`读取完成: 共 ${total} 条, 无街道名 ${noName} 条, JSON 解析失败 ${skipped} 条`)

  const features = []

  for (const [streetName, polys] of groups) {
    if (polys.length === 0) continue

    try {
      const unioned = pc.union(...polys)
      const geometry =
        unioned.length === 1
          ? { type: 'Polygon', coordinates: unioned[0] }
          : { type: 'MultiPolygon', coordinates: unioned }

      features.push({
        type: 'Feature',
        properties: { name: streetName },
        geometry,
      })
      console.log(`  ${streetName}: ${polys.length} 个 polygon -> ${geometry.type}`)
    } catch (err) {
      console.error(`合并街道失败: ${streetName}`, err.message)
    }
  }

  const output = {
    type: 'FeatureCollection',
    features,
  }

  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2))
  console.log(`\n已生成 ${features.length} 个街道边界 -> ${outputPath}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
