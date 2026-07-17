# 徐汇地图勾边工具 — 项目规范

## 1. 项目概述

面向徐汇区地理信息勾边与边界管理的 Web 工具，基于 **Vue 3 + TypeScript + Vite + 高德地图 JS API 2.0** 构建。核心能力包括：

- 在地图上手工绘制多边形、矩形、折线；
- 通过道路围合自动生成封闭区域；
- 查询并叠加行政区/街镇边界；
- 叠加小区点、门牌幢点、小区勾边、街镇勾边等参考图层；
- 导出 GeoJSON 与 PNG 地图截图。

## 2. 功能模块划分

| 模块 | 说明 | 关键入口 |
|------|------|----------|
| **地图底座** | 高德地图加载、初始化、坐标转换、Mock 降级 | `composables/useMap.ts`、`composables/mockAMap.ts` |
| **绘制引擎** | 多边形/矩形/折线绘制、顶点编辑、道路围合、覆盖物管理 | `composables/useDrawEngine.ts` |
| **区域管理** | 区域记录增删改查、撤销重做、持久化、样式与选中状态 | `stores/boundary.ts` |
| **图层控制** | 小区点、门牌幢点、小区勾边、街镇勾边 4 类图层的加载与显隐 | `composables/useMapLayers.ts`、`components/MapLayers.vue` |
| **行政区查询** | 省市区街镇级联选择、边界查询与地图叠加 | `components/DistrictSelector.vue`、`useMap.ts` |
| **地址搜索** | 地址/POI/道路/区域关键词搜索与地图定位 | `components/AddressSearch.vue`、`useMap.ts` |
| **数据导出** | GeoJSON 导出、PNG 截图导出（像素/纸张尺寸） | `stores/boundary.ts`、`useDrawEngine.ts`、`components/ExportPanel.vue` |
| **街镇边界描图工具** | 独立页面，上传划分图、地理配准、手绘街镇边界并导出 | `trace-tool.html` |
| **数据准备脚本** | 从小区 polygon 并集生成街镇边界；高德街镇边界采样 | `scripts/generate-street-boundaries.mjs`、`fetch-street-boundaries-gaode.mjs` |

## 3. 技术栈

- **框架**：Vue 3.5+（`<script setup>` + Composition API）
- **状态管理**：Pinia 3.0+
- **构建工具**：Vite 8.1+
- **样式**：UnoCSS 66.7+（原子化 + `colors_and_type.css`）
- **地图 SDK**：高德 JS API 2.0（`@amap/amap-jsapi-loader`）
- **坐标系**：GCJ-02（火星坐标），对外部 WGS84/OSM 数据需先转换
- **类型**：TypeScript 6.0+
- **运行时依赖**：`html2canvas`、`@amap/screenshot`、`express`、`cors`
- **开发依赖**：`polygon-clipping`、`concaveman`

## 4. 项目结构

```
徐汇-地图勾边程序/
├── public/                     # 静态资源与可直接访问的数据
│   ├── xq_points_gcj02.geojson      # 小区点
│   ├── mpz_points_gcj02.geojson     # 门牌幢点
│   ├── xq_polygons_gcj02.geojson    # 小区勾边 polygon
│   └── street-boundaries.json       # 街镇边界（MultiPolygon / Polygon）
├── src/
│   ├── components/             # Vue 组件
│   │   ├── App.vue             # 页面布局与模块编排
│   │   ├── MapContainer.vue    # 地图容器、绘制引擎绑定、键盘事件
│   │   ├── Toolbar.vue         # 左侧工具栏
│   │   ├── AddressSearch.vue   # 地址搜索框
│   │   ├── PolygonList.vue     # 右侧区域列表
│   │   ├── DistrictSelector.vue# 行政区选择弹窗
│   │   ├── ExportPanel.vue     # 导出配置弹窗
│   │   ├── InfoPanel.vue       # 底部信息栏
│   │   └── MapLayers.vue       # 图层开关面板
│   ├── composables/            # 可复用逻辑
│   │   ├── useMap.ts           # 地图加载、 district/address/road 查询
│   │   ├── useDrawEngine.ts    # 绘制、编辑、道路围合、导出
│   │   ├── useMapLayers.ts     # 图层加载与显隐
│   │   └── mockAMap.ts         # 无 Key / 离线时的模拟高德对象
│   ├── stores/
│   │   └── boundary.ts         # 区域记录、撤销重做、本地持久化
│   ├── types/
│   │   ├── index.ts            # 业务类型定义
│   │   └── amap.d.ts           # 高德类型声明
│   ├── utils/
│   │   └── coordinate.ts       # WGS84/GCJ02/BD09 坐标转换
│   ├── assets/                 # 图片资源
│   ├── App.vue                 # 根组件（与 components/App.vue 实际为同一份）
│   └── main.ts                 # 应用入口
├── scripts/                    # 数据处理脚本
│   ├── generate-street-boundaries.mjs  # 小区 polygon 按街镇并集
│   └── fetch-street-boundaries-gaode.mjs # 高德街镇边界采样
├── output/                     # 原始/中间数据产物
├── Refer/                      # 参考数据与密钥文档
├── trace-tool.html             # 街镇边界描图独立页面
├── vite.config.ts
├── uno.config.ts
└── .env                        # 高德 Key 与安全码
```

> 说明：项目同时存在 `src/App.vue` 与 `src/components/App.vue`，内容一致；规范上以 `src/App.vue` 为根组件入口。

## 5. 状态管理规范（`stores/boundary.ts`）

### 5.1 核心状态

| 状态 | 类型 | 说明 |
|------|------|------|
| `mode` | `ToolMode` | 当前工具模式：idle / draw-polygon / draw-polyline / draw-rect / draw-road / edit |
| `records` | `PolygonRecord[]` | 用户绘制的区域记录 |
| `selectedId` | `string \| null` | 当前选中的记录 ID |
| `history` / `historyIndex` | `PolygonRecord[][]` / `number` | 撤销重做快照 |
| `selectedRoads` | `RoadSegment[]` | 道路围合已选道路 |
| `previewPolygon` / `previewArea` / `previewPerimeter` | — | 道路围合实时预览 |
| `exportSize` / `paperSize` | — | 导出尺寸偏好 |

### 5.2 持久化规则

- **Key**：`map-boundaries`
- **介质**：`localStorage`
- **写入时机**：`addRecord`、`removeRecord`、`updateRecord*`、`clearAll` 之后自动 `save()`。
- **读取时机**：`MapContainer.vue` 挂载完成后调用 `store.load()`。
- **过滤规则**：行政区边界（`source === 'district'` 或 `id.startsWith('district-')`）**仅显示于地图，不进入区域列表**，加载时会被过滤掉。

### 5.3 撤销重做

- 每次修改记录前调用 `pushHistory()` 保存快照。
- 最大历史深度 **50** 步。
- 快捷键：`Ctrl/Cmd + Z` 撤销，`Ctrl/Cmd + Shift + Z` 重做。

## 6. 地图绘制规范

### 6.1 工具模式

| 模式 | 触发方式 | 行为 |
|------|----------|------|
| `draw-polygon` | 工具栏「绘制多边形」 | 单击添加顶点，双击/右键闭合 |
| `draw-polyline` | 工具栏「绘制折线」 | 单击绘制折线，双击结束 |
| `draw-rect` | 工具栏「绘制矩形」 | 拖拽生成矩形 |
| `draw-road` | 工具栏「道路围合」 | 鼠标移动吸附道路，单击选中，双击/按钮确认围合 |
| `edit` | 工具栏「选择/编辑」或点击区域 | 启用 `PolygonEditor` 编辑顶点 |
| `idle` | 取消/完成 | 关闭绘制 |

### 6.2 覆盖物生命周期

- 用户绘制的区域统一使用 `AMap.Polygon`，存入 `overlays` Map（key 为记录 ID）。
- 行政区边界使用 `district-${timestamp}-${adcode}` 作为 ID，支持 `OverlayGroup` 管理多 polygon。
- **绘制新的行政区边界前必须先清除旧的 `district-*` 覆盖物**，防止叠加重复。
- 记录删除、撤销、清空时同步移除对应覆盖物。

### 6.3 样式默认值

```ts
const DEFAULT_STYLE = {
  strokeColor: '#1677ff',
  strokeOpacity: 1,
  strokeWeight: 2,
  fillColor: '#1677ff',
  fillOpacity: 0.25,
}
```

- 选中高亮：`strokeColor/fillColor = '#f59e0b'`，`fillOpacity = 0.35`，`strokeWeight = 3`。
- 道路高亮：`strokeColor = '#fa8c16'`，`strokeWeight = 4`。

## 7. 边界数据来源与优先级

### 7.1 街镇级边界

街道/镇级边界无法通过高德 JS API 获取完整 polygon，按以下优先级兜底：

1. **本地数据**：`public/street-boundaries.json`（由 `scripts/generate-street-boundaries.mjs` 基于小区 polygon 并集生成，支持 MultiPolygon）。
2. **OpenStreetMap Nominatim API**：WGS84 坐标需通过 `utils/coordinate.ts` 转换为 GCJ02。
3. **高德 REST API**：若返回 polyline 且顶点数 > 6，直接使用；否则视为简化矩形，降级到本地/OSM。
4. **Mock 数据**：4 顶点矩形兜底。

### 7.2 区级及以上边界

- 优先使用 **高德 REST API**（`https://restapi.amap.com/v3/config/district`）。
- REST 失败时回退 **高德 JS API `DistrictSearch`**。
- 仍失败则回退 Mock。

### 7.3 子区划查询

- 先 REST，再 JS API，再 Mock；非空结果缓存到 `subDistrictCache`。

## 8. 参考图层规范（`useMapLayers.ts`）

| 图层 ID | 数据文件 | 类型 | 默认显隐 | 样式 |
|---------|----------|------|----------|------|
| `xq-points` | `xq_points_gcj02.geojson` | 点 | 显示 | `#1677ff`，半径 8 |
| `mpz-points` | `mpz_points_gcj02.geojson` | 点 | 隐藏 | `#fa8c16`，半径 6 |
| `xq-polygons` | `xq_polygons_gcj02.geojson` | 面 | 显示 | `#52c41a`，fillOpacity 0.12 |
| `street-polygons` | `street-boundaries.json` | 面 | 显示 | `#722ed1`，fillOpacity 0.08，zIndex 200 |

- 点图层使用 `AMap.MassMarks` 渲染；面图层优先使用 `AMap.GeoJSON`，不支持时退化为逐个 `AMap.Polygon`。
- 首次显示时懒加载，切换显隐时不重复请求。

## 9. 组件职责

| 组件 | 职责 |
|------|------|
| `App.vue` | 全局布局：顶栏、搜索、工具栏、地图、列表、图层、弹窗编排；初始化时自动加载徐汇区边界。 |
| `MapContainer.vue` | 地图容器挂载、绘制引擎实例化、监听 `mode` 变化、处理键盘事件（Esc / Delete / 撤销重做）。 |
| `Toolbar.vue` | 工具切换、撤销重做、删除、清空、行政区查询、PNG 导出、GeoJSON 导出。 |
| `AddressSearch.vue` | 关键词搜索地址/道路/区域，结果右扩下拉避免遮挡左侧工具栏。 |
| `PolygonList.vue` | 区域列表展示、重命名、改色、删除、选中联动。 |
| `DistrictSelector.vue` | 市-区-街镇三级选择，仅展示上海/徐汇区，支持街镇多选。 |
| `ExportPanel.vue` | 选择像素尺寸或 A4/A3/A2 纸张尺寸，触发 PNG 导出。 |
| `InfoPanel.vue` | 底部状态栏：面积/周长/顶点/区域数，道路围合预览信息，顶点坐标展开。 |
| `MapLayers.vue` | 图层开关与加载状态提示。 |

## 10. 坐标系规范

- 地图底图与所有绘制数据统一使用 **GCJ-02**。
- 外部 WGS84 数据（OSM、原始 SHP）必须先调用 `wgs84ToGcj02` 转换。
- 工具函数位于 `src/utils/coordinate.ts`，支持 WGS84 ↔ GCJ02 ↔ BD09 双向转换。

## 11. Key 与配置

- 配置文件：`.env`
- 变量：
  - `VITE_AMAP_KEY`：高德 JS API Key
  - `VITE_AMAP_REST_KEY`：高德 REST API Key
  - `VITE_AMAP_SECURITY_CODE`：安全密钥
- 若 Key 为空或等于 `your_amap_key_here`，自动降级为 Mock 模式。
- 详细配置参考：`Refer/高德key.md`

## 12. 构建与脚本

### 12.1 命令

```bash
npm run dev      # 启动开发服务器
npm run build    # 类型检查 + 生产构建
npm run preview  # 预览生产包
```

### 12.2 数据处理脚本

```bash
node scripts/generate-street-boundaries.mjs   # 从 output/xq_polygon_gcj02.geojson 生成 public/street-boundaries.json
node scripts/fetch-street-boundaries-gaode.mjs # 采样高德街镇边界到 output/street-boundaries-gaode.json
```

### 12.3 输出目录

- `dist/`：Vite 生产构建产物，包含 `index.html` 与数据文件副本。
- `output/`：中间数据产物，不参与前端打包直接访问。

## 13. 关键约束与最佳实践

1. **行政区边界不进入区域列表**：绘制后仅作为地图覆盖物，不调用 `store.addRecord`；加载 localStorage 时过滤 `district` 来源。
2. **防止重复叠加**：绘制新区级边界前必须调用 `clearDistrictOverlays()`。
3. **行政区弹窗异步关闭**：`DistrictSelector` 需在异步查询完成后再关闭，避免组件销毁导致查询中断。
4. **街镇边界 MultiPolygon**：本地数据支持多个独立 polygon，渲染时不得 flat 为单一 polygon。
5. **道路围合事件捕获**：使用 `document.addEventListener(..., { capture: true })`，避免高德内部 canvas/iframe 阻止事件冒泡。
6. **高德 Key 平台限制**：REST API 可能因 Key 未开通 Web 服务返回 `USERKEY_PLAT_NOMATCH`，需本地数据兜底。
7. **Mock 降级**：无 Key 或加载失败时自动进入 Mock 模式，保证界面可演示。

## 14. 后续可维护项

- 统一 `src/App.vue` 与 `src/components/App.vue` 单入口，避免重复。
- 将 `trace-tool.html` 中内嵌的高德安全码提取到配置或环境变量。
- 为 `useDrawEngine.ts` 中大型函数（`buildEnclosedPolygon`、`drawDistrictBoundaries`）增加单元测试。
- 评估是否将参考图层数据迁移到独立 CDN 或按需切片，减少首次加载体积。
