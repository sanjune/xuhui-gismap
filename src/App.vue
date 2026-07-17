<script setup lang="ts">
import { ref, computed } from 'vue'
import MapContainer from '@/components/MapContainer.vue'
import Toolbar from '@/components/Toolbar.vue'
import AddressSearch from '@/components/AddressSearch.vue'
import InfoPanel from '@/components/InfoPanel.vue'
import PolygonList from '@/components/PolygonList.vue'
import DistrictSelector from '@/components/DistrictSelector.vue'
import ExportPanel from '@/components/ExportPanel.vue'
import { useMap } from '@/composables/useMap'
import MapLayers from '@/components/MapLayers.vue'
import type { DistrictInfo } from '@/types'

const showDistrictSelector = ref(false)
const showExportPanel = ref(false)
const engineRef = ref<any>(null)

const mapService = useMap()
const mapInstance = computed(() => mapService.map.value)
const amapLib = computed(() => mapService.AMapLib.value)

function handleOpenDistrict() {
  showDistrictSelector.value = true
}

function handleCloseDistrict() {
  showDistrictSelector.value = false
}

function handleDistrictSelected(districts: DistrictInfo[]) {
  engineRef.value?.drawDistrictBoundaries?.(districts)
  showDistrictSelector.value = false
}

function handleOpenExport() {
  showExportPanel.value = true
}

function handleCloseExport() {
  showExportPanel.value = false
}

function handleExport({ width, height }: { width: number; height: number }) {
  engineRef.value?.downloadMapPNG?.(width, height)
  showExportPanel.value = false
}

async function setEngineRef(engine: any) {
  engineRef.value = engine

  // 初始状态加载并定位到徐汇区边界
  const district = await mapService.searchDistrict('徐汇区', 'district')
  if (district) {
    engine.drawDistrictBoundaries?.([district])
  }
}
</script>

<template>
  <div class="h-screen w-screen flex flex-col overflow-hidden bg-slate-50">
    <!-- 顶部栏 -->
    <header class="h-12 flex items-center px-4 bg-white shadow-sm z-20">
      <h1 class="text-lg font-semibold text-[#1677ff]">地图勾边工具</h1>
      <div class="ml-auto flex items-center gap-3">
        <a
          href="./trace-tool.html"
          target="_blank"
          class="px-3 py-1.5 text-xs rounded-md bg-[#1677ff] text-white hover:bg-[#1366d8] transition-colors"
        >
          街镇边界描图工具
        </a>
        <div class="text-xs text-slate-400">基于高德地图 JS API 2.0</div>
      </div>
    </header>

    <!-- 主区域 -->
    <div class="flex-1 relative flex overflow-hidden">
      <!-- 左上角地址搜索 -->
      <div class="absolute left-16 top-4 z-10">
        <AddressSearch
          :search-address="mapService.searchAddress"
          :locate-address="mapService.locateAddress"
        />
      </div>

      <!-- 左侧工具栏 -->
      <div class="absolute left-4 top-24 z-10">
        <Toolbar 
          @open-district="handleOpenDistrict" 
          @open-export="handleOpenExport" 
        />
      </div>

      <!-- 地图容器 -->
      <MapContainer @engine-ready="setEngineRef" />

      <!-- 右侧区域列表 -->
      <div class="absolute right-4 top-4 z-10">
        <PolygonList />
      </div>

      <!-- 右下角图层控制 -->
      <div class="absolute right-4 bottom-24 z-10">
        <MapLayers v-if="mapInstance && amapLib" :map="mapInstance" :AMapLib="amapLib" />
      </div>
    </div>

    <!-- 底部信息栏 -->
    <div class="absolute bottom-4 left-1/2 -translate-x-1/2 z-10">
      <InfoPanel />
    </div>

    <!-- 行政区选择器弹窗 -->
    <DistrictSelector 
      v-if="showDistrictSelector" 
      :get-sub-districts="mapService.getSubDistricts"
      :search-district="mapService.searchDistrict"
      @close="handleCloseDistrict"
      @select="handleDistrictSelected"
    />

    <!-- 导出配置弹窗 -->
    <ExportPanel 
      v-if="showExportPanel" 
      @close="handleCloseExport"
      @export="handleExport"
    />
  </div>
</template>

<style>
html, body, #app {
  height: 100%;
  width: 100%;
  overflow: hidden;
}
</style>
