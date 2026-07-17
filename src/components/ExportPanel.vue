<script setup lang="ts">
import { ref, computed } from 'vue'
import { useBoundaryStore } from '@/stores/boundary'
import type { PaperSize, ExportSize } from '@/types'

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'export', size: { width: number; height: number }): void
}>()

const store = useBoundaryStore()

const pixelSizes: ExportSize[] = [
  { width: 1920, height: 1080, label: '1920×1080 (Full HD)' },
  { width: 2560, height: 1440, label: '2560×1440 (QHD)' },
  { width: 3840, height: 2160, label: '3840×2160 (4K)' },
  { width: 1280, height: 720, label: '1280×720 (HD)' },
]

const paperSizes: { size: PaperSize; label: string; width: number; height: number }[] = [
  { size: 'A4', label: 'A4 (210×297mm)', width: 2480, height: 3508 },
  { size: 'A3', label: 'A3 (297×420mm)', width: 3508, height: 4961 },
  { size: 'A2', label: 'A2 (420×594mm)', width: 4961, height: 7016 },
]

const selectedPixelSize = ref<ExportSize>(store.exportSize)
const selectedPaperSize = ref<PaperSize>(store.paperSize)
const usePixelSize = ref(true)

const exportWidth = computed(() => {
  if (usePixelSize.value) {
    return selectedPixelSize.value.width
  }
  const ps = paperSizes.find(p => p.size === selectedPaperSize.value)
  return ps?.width || 1920
})

const exportHeight = computed(() => {
  if (usePixelSize.value) {
    return selectedPixelSize.value.height
  }
  const ps = paperSizes.find(p => p.size === selectedPaperSize.value)
  return ps?.height || 1080
})

function onExport() {
  emit('export', { width: exportWidth.value, height: exportHeight.value })
}
</script>

<template>
  <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50" @click.self="emit('close')">
    <div class="bg-white rounded-lg shadow-xl w-full max-w-md mx-4 overflow-hidden">
      <div class="flex items-center justify-between px-6 py-4 border-b">
        <h3 class="text-lg font-semibold text-gray-800">导出地图</h3>
        <button 
          class="text-gray-400 hover:text-gray-600 transition-colors" 
          @click="emit('close')"
        >
          ✕
        </button>
      </div>
      
      <div class="p-6 space-y-6">
        <div class="flex gap-4">
          <label class="flex items-center gap-2 cursor-pointer">
            <input 
              type="radio" 
              v-model="usePixelSize" 
              :value="true" 
              class="w-4 h-4 text-blue-600"
            />
            <span class="text-sm font-medium text-gray-700">像素尺寸</span>
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input 
              type="radio" 
              v-model="usePixelSize" 
              :value="false" 
              class="w-4 h-4 text-blue-600"
            />
            <span class="text-sm font-medium text-gray-700">纸张尺寸 (300dpi)</span>
          </label>
        </div>
        
        <div v-if="usePixelSize" class="space-y-3">
          <label class="block text-sm font-medium text-gray-600">选择像素尺寸</label>
          <div class="grid grid-cols-2 gap-3">
            <button
              v-for="size in pixelSizes"
              :key="size.label"
              class="px-4 py-3 border rounded-lg text-sm transition-all"
              :class="selectedPixelSize.width === size.width && selectedPixelSize.height === size.height 
                ? 'border-blue-600 bg-blue-50 text-blue-700' 
                : 'border-gray-200 hover:border-gray-300 text-gray-700'"
              @click="selectedPixelSize = size"
            >
              {{ size.label }}
            </button>
          </div>
        </div>
        
        <div v-else class="space-y-3">
          <label class="block text-sm font-medium text-gray-600">选择纸张尺寸</label>
          <div class="grid grid-cols-3 gap-3">
            <button
              v-for="ps in paperSizes"
              :key="ps.size"
              class="px-4 py-3 border rounded-lg text-sm transition-all"
              :class="selectedPaperSize === ps.size 
                ? 'border-blue-600 bg-blue-50 text-blue-700' 
                : 'border-gray-200 hover:border-gray-300 text-gray-700'"
              @click="selectedPaperSize = ps.size"
            >
              {{ ps.label }}
            </button>
          </div>
        </div>
        
        <div class="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
          <span class="text-sm text-gray-600">导出尺寸</span>
          <span class="text-sm font-semibold text-blue-600">{{ exportWidth }} × {{ exportHeight }}</span>
        </div>
        
        <div class="flex items-center justify-end gap-3 pt-4 border-t">
          <button 
            class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            @click="emit('close')"
          >
            取消
          </button>
          <button 
            class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            @click="onExport"
          >
            导出 PNG
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
