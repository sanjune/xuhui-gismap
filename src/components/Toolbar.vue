<template>
  <div class="flex flex-col gap-2 p-2 bg-white/90 backdrop-blur rounded-lg shadow-lg">
    <div v-for="tool in tools" :key="tool.mode" class="relative group">
      <button
        :class="store.mode === tool.mode ? 'btn-tool-active' : 'btn-tool'"
        @click="handleClick(tool.mode)"
      >
        <span class="text-lg">{{ tool.icon }}</span>
      </button>
      <span class="tooltip">{{ tool.label }}</span>
    </div>

    <div class="h-px bg-slate-200 my-1" />

    <div class="relative group">
      <button
        :class="store.canUndo ? 'btn-tool' : 'btn-tool opacity-40 cursor-not-allowed'"
        @click="store.undo"
      >
        <span class="text-lg">↩️</span>
      </button>
      <span class="tooltip">撤销 (Ctrl+Z)</span>
    </div>
    <div class="relative group">
      <button
        :class="store.canRedo ? 'btn-tool' : 'btn-tool opacity-40 cursor-not-allowed'"
        @click="store.redo"
      >
        <span class="text-lg">↪️</span>
      </button>
      <span class="tooltip">重做 (Ctrl+Shift+Z)</span>
    </div>

    <div class="h-px bg-slate-200 my-1" />

    <div class="relative group">
      <button
        class="btn-tool"
        :disabled="!store.selectedId"
        :class="!store.selectedId ? 'opacity-40 cursor-not-allowed' : ''"
        @click="handleDelete"
      >
        <span class="text-lg">🗑️</span>
      </button>
      <span class="tooltip">删除选中</span>
    </div>
    <div class="relative group">
      <button
        class="btn-tool hover:text-red-600"
        @click="handleClear"
      >
        <span class="text-lg">🧹</span>
      </button>
      <span class="tooltip">清空全部</span>
    </div>

    <div class="h-px bg-slate-200 my-1" />

    <div class="relative group">
      <button
        class="btn-tool"
        @click="$emit('openDistrict')"
      >
        <span class="text-lg">📍</span>
      </button>
      <span class="tooltip">行政区查询</span>
    </div>
    <div class="relative group">
      <button
        class="btn-tool"
        @click="$emit('openExport')"
      >
        <span class="text-lg">🖼️</span>
      </button>
      <span class="tooltip">导出 PNG</span>
    </div>
    <div class="relative group">
      <button
        class="btn-tool"
        @click="store.downloadGeoJSON"
      >
        <span class="text-lg">💾</span>
      </button>
      <span class="tooltip">导出 GeoJSON</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useBoundaryStore } from '@/stores/boundary'
import type { ToolMode } from '@/types'

const store = useBoundaryStore()

const tools: { mode: ToolMode; label: string; icon: string }[] = [
  { mode: 'draw-polygon', label: '绘制多边形', icon: '⬡' },
  { mode: 'draw-polyline', label: '绘制折线', icon: '〰️' },
  { mode: 'draw-rect', label: '绘制矩形', icon: '▭' },
  { mode: 'draw-road', label: '道路围合', icon: '🛣️' },
  { mode: 'edit', label: '选择/编辑', icon: '✋' },
]

function handleClick(mode: ToolMode) {
  if (store.mode === mode) {
    store.setMode('idle')
  } else {
    store.setMode(mode)
  }
}

function handleDelete() {
  if (store.selectedId) {
    store.removeRecord(store.selectedId)
  }
}

function handleClear() {
  if (confirm('确定要清空所有区域吗？')) {
    store.clearAll()
  }
}
</script>
