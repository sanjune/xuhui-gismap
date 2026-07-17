import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pc from 'polygon-clipping'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

const inputPath = path.join(rootDir, 'output', 'xq_polygon_gcj02.geojson')
const outputDir = path.join(rootDir, 'public')
const outputPath = path.join(outputDir, 'street-boundaries.json')

const raw = fs.readFileSync(inputPath, 'utf8')
const fc = JSON.parse(raw)

const groups = new Map()

for (const feature of fc.features) {
  const streetName = feature.properties?.STREET_NAM
  if (!streetName) continue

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

  if (!groups.has(streetName)) {
    groups.set(streetName, [])
  }
  groups.get(streetName).push(...polys)
}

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
  } catch (err) {
    console.error(`合并街道失败: ${streetName}`, err.message)
  }
}

const output = {
  type: 'FeatureCollection',
  features,
}

if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true })
}

fs.writeFileSync(outputPath, JSON.stringify(output, null, 2))

console.log(`已生成 ${features.length} 个街道边界 -> ${outputPath}`)
