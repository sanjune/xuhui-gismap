import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const outputPath = path.join(rootDir, 'output', 'street-boundaries-gaode.json')

const KEY = '236a657f38185922686eaa8d2fcfb76e'
const REST_BASE = 'https://restapi.amap.com/v3/config/district'

async function fetchDistricts(keyword, subdistrict = 0, extensions = 'all') {
  const url = `${REST_BASE}?key=${KEY}&keywords=${encodeURIComponent(keyword)}&subdistrict=${subdistrict}&extensions=${extensions}`
  const resp = await fetch(url)
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
  const data = await resp.json()
  if (data.status !== '1' || !Array.isArray(data.districts)) {
    throw new Error(`API error: ${data.info}`)
  }
  return data.districts
}

async function main() {
  console.log('1. 请求徐汇区下所有街镇...')
  const xuhuiList = await fetchDistricts('310104', 1, 'all')
  if (xuhuiList.length === 0) throw new Error('未找到徐汇区')

  const xuhui = xuhuiList[0]
  const streets = (xuhui.districts || []).filter(d => d.level === 'street')
  console.log(`   共 ${streets.length} 个街镇`)

  console.log('2. 逐个请求街镇详情...')
  const results = []
  for (const street of streets) {
    // 用 filter=310104 限定在徐汇区,减少同名干扰
    const url = `${REST_BASE}?key=${KEY}&keywords=${encodeURIComponent(street.name)}&subdistrict=0&extensions=all&filter=310104`
    const resp = await fetch(url)
    const data = await resp.json()

    const matches = (data.districts || []).filter(d => d.level === 'street' && d.adcode === '310104')
    const detail = matches[0] || null

    const polyline = detail?.polyline
    const vertexCount = polyline ? polyline.split(';').length : 0

    results.push({
      name: street.name,
      adcode: street.adcode,
      center: street.center,
      hasPolyline: !!polyline,
      vertexCount,
      raw: detail,
    })

    console.log(`   ${street.name}: hasPolyline=${!!polyline}, vertices=${vertexCount}`)
  }

  const output = {
    source: '高德 REST API',
    fetchedAt: new Date().toISOString(),
    district: {
      name: xuhui.name,
      adcode: xuhui.adcode,
      center: xuhui.center,
      polylineVertexCount: xuhui.polyline ? xuhui.polyline.split(';').length : 0,
    },
    streets: results,
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2))
  console.log(`\n3. 结果已保存: ${outputPath}`)

  const withBoundary = results.filter(r => r.hasPolyline)
  console.log(`\n汇总: ${withBoundary.length}/${results.length} 个街镇返回了边界多边形`)
}

main().catch(err => {
  console.error('执行失败:', err)
  process.exit(1)
})
