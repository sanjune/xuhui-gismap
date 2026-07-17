<template>
  <div class="panel w-64 max-h-[60vh] overflow-y-auto">
    <div class="flex items-center justify-between mb-3">
      <h3 class="font-semibold text-slate-700">区域列表</h3>
      <span class="text-xs text-slate-400">{{ store.records.length }} 个</span>
    </div>

    <div v-if="store.records.length === 0" class="text-sm text-slate-400 text-center py-8">
      暂无区域,开始绘制吧
    </div>

    <div class="flex flex-col gap-2">
      <div
        v-for="record in store.records"
        :key="record.id"
        :class="[
          'p-3 rounded-lg border cursor-pointer transition-colors',
          store.selectedId === record.id
            ? 'panel-selected'
            : 'border-slate-100 hover:border-slate-300 bg-white',
        ]"
        @click="store.selectRecord(record.id)"
      >
        <div class="flex items-center gap-2 mb-1">
          <!-- 颜色色块 + 弹出色板 -->
          <div class="relative shrink-0">
            <button
              class="w-3.5 h-3.5 rounded-full border border-slate-300 shadow-sm transition-transform hover:scale-125"
              :style="{ backgroundColor: record.style.fillColor }"
              title="更改颜色"
              @click.stop="togglePalette(record.id)"
            />
            <div
              v-if="openPaletteId === record.id"
              class="absolute left-0 top-5 z-20 p-2 bg-white rounded-lg shadow-lg border border-slate-100 flex gap-1.5"
            >
              <button
                v-for="c in PRESET_COLORS"
                :key="c"
                class="w-5 h-5 rounded-full border-2 transition-transform hover:scale-110"
                :class="record.style.strokeColor === c
                  ? 'border-[#1677ff]'
                  : 'border-white shadow'"
                :style="{ backgroundColor: c }"
                :title="c"
                @click.stop="pickColor(record.id, c)"
              />
            </div>
          </div>

          <input
            v-model="record.name"
            class="font-medium text-sm bg-transparent outline-none flex-1 min-w-0"
            @click.stop
            @blur="handleNameChange(record.id, record.name)"
          />
          <button
            class="ml-1 text-slate-400 hover:text-red-500 transition-colors shrink-0"
            title="删除"
            @click.stop="store.removeRecord(record.id)"
          >
            ×
          </button>
        </div>
        <div class="flex gap-3 text-xs text-slate-500">
          <span>{{ formatArea(record.area) }}</span>
          <span>{{ record.path.length }} 顶点</span>
        </div>
      </div>
    </div>

    <!-- 透明遮罩:点击外部关闭色板 -->
    <div v-if="openPaletteId" class="fixed inset-0 z-10" @click="openPaletteId = null" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useBoundaryStore } from '@/stores/boundary'

const store = useBoundaryStore()

const PRESET_COLORS = ['#1677ff', '#52c41a', '#fa8c16', '#f5222d', '#722ed1', '#13c2c2']

const openPaletteId = ref<string | null>(null)

function togglePalette(id: string) {
  openPaletteId.value = openPaletteId.value === id ? null : id
}

function pickColor(id: string, c: string) {
  store.updateRecordStyle(id, { strokeColor: c, fillColor: c })
  openPaletteId.value = null
}

function formatArea(m2?: number) {
  if (m2 == null) return '-'
  if (m2 >= 1_000_000) return `${(m2 / 1_000_000).toFixed(2)} km²`
  return `${m2.toLocaleString()} m²`
}

function handleNameChange(id: string, name: string) {
  store.updateRecord(id, { name })
}
</script>
