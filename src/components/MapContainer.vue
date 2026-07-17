<template>
  <div class="relative w-full h-full">
    <div
      id="map-container"
      class="w-full h-full"
      :class="{ 'cursor-crosshair': store.mode === 'draw-polygon' || store.mode === 'draw-polyline' }"
    />

    <div v-if="mapLoading" class="absolute inset-0 flex items-center justify-center bg-white/80 z-[1]">
      <div class="text-slate-500">地图加载中...</div>
    </div>

    <div v-if="mapError" class="absolute inset-0 flex items-center justify-center bg-white/90 z-[1]">
      <div class="text-center">
        <div class="text-red-500 mb-2">地图加载失败</div>
        <div class="text-sm text-slate-500">{{ mapError }}</div>
        <div class="text-sm text-slate-400 mt-2">请检查高德地图 Key 配置</div>
      </div>
    </div>

    <!-- 坐标显示 -->
    <div class="absolute top-4 left-1/2 -translate-x-1/2 px-3 py-1 bg-white/90 backdrop-blur rounded-full text-xs text-slate-600 shadow z-[2]">
      {{ cursorText }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useBoundaryStore } from '@/stores/boundary'
import { useMap } from '@/composables/useMap'
import { useDrawEngine } from '@/composables/useDrawEngine'

const emit = defineEmits<{
  (e: 'engine-ready', engine: any): void
}>()

const store = useBoundaryStore()
const { loading: mapLoading, error: mapError, initMap, searchNearbyRoads } = useMap()

const engine = ref<any>(null)
const cursorText = computed(() => {
  const pos = engine.value?.cursorPosition as [number, number] | null
  if (pos) {
    return `经度: ${pos[0].toFixed(6)}  纬度: ${pos[1].toFixed(6)}`
  }
  return '经度: -  纬度: -'
})

onMounted(async () => {
  try {
    const { map: mapInstance, AMap } = await initMap('map-container')
    engine.value = useDrawEngine(mapInstance, AMap, searchNearbyRoads)
    emit('engine-ready', engine.value)
    store.load()

    document.addEventListener('keydown', handleKeydown)
    window.addEventListener('road-snap-confirm', handleRoadSnapConfirm)
  } catch (e) {
    console.error('MapContainer initialization error:', e)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('road-snap-confirm', handleRoadSnapConfirm)
})

function handleRoadSnapConfirm() {
  engine.value?.confirmRoadSnap?.()
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (store.mode === 'draw-polygon' || store.mode === 'draw-polyline' || store.mode === 'draw-rect') {
      engine.value?.closeDraw()
      store.setMode('idle')
    } else if (store.mode === 'draw-road') {
      engine.value?.closeRoadSnap?.()
      store.setMode('idle')
    } else if (store.selectedId) {
      store.selectRecord(null)
    }
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (store.selectedId) {
      store.removeRecord(store.selectedId)
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
    e.preventDefault()
    if (e.shiftKey) {
      store.redo()
    } else {
      store.undo()
    }
  }
}

watch(() => store.mode, (mode) => {
  if (!engine.value) return
  // 离开道路围合模式时清理道路覆盖物(防止残留)
  if (mode !== 'draw-road') {
    engine.value.closeRoadSnap?.()
  }
  switch (mode) {
    case 'draw-polygon':
      engine.value.startDrawPolygon()
      break
    case 'draw-polyline':
      engine.value.startDrawPolyline()
      break
    case 'draw-rect':
      engine.value.startDrawRectangle()
      break
    case 'draw-road':
      engine.value.startRoadSnap()
      break
    case 'idle':
    case 'edit':
      engine.value.closeDraw()
      break
  }
})
</script>
