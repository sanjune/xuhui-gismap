import { readFileSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

function convertFeature(feature) {
  const newFeature = { ...feature }
  if (feature.geometry) {
    newFeature.geometry = {
      ...feature.geometry,
      coordinates: feature.geometry.coordinates
    }
  }
  return newFeature
}

const inputPath = join(__dirname, '../Refer/xq_polyon.geojsonl')
const outputPath = join(__dirname, '../public/xq_polygons_gcj02.geojson')

console.log(`Reading input file: ${inputPath}`)

const content = readFileSync(inputPath, 'utf-8')
const lines = content.trim().split('\n')

console.log(`Total features: ${lines.length}`)

const features = []
for (let i = 0; i < lines.length; i++) {
  try {
    const line = lines[i].trim()
    if (!line) continue
    const feature = JSON.parse(line)
    const converted = convertFeature(feature)
    features.push(converted)
  } catch (e) {
    console.warn(`Error parsing line ${i + 1}:`, e)
  }
}

const geojson = {
  type: 'FeatureCollection',
  features
}

console.log(`Converted ${features.length} features (no coordinate transformation)`)

writeFileSync(outputPath, JSON.stringify(geojson, null, 2), 'utf-8')
console.log(`Output saved to: ${outputPath}`)
