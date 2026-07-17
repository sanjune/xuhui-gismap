<template>
  <div class="panel min-w-[320px] max-w-[90vw]">
    <!-- 道路围合模式 -->
    <template v-if="store.mode === 'draw-road'">
      <div class="flex items-center gap-4 text-sm text-slate-700">
        <div class="flex items-center gap-2">
          <span class="text-slate-400">已选道路:</span>
          <span class="font-mono font-medium">{{ store.selectedRoads.length }}</span>
        </div>
        <div class="w-px h-4 bg-slate-200" />
        <div class="flex items-center gap-2">
          <span class="text-slate-400">预览面积:</span>
          <span class="font-mono font-medium">{{ formatArea(store.previewArea) }}</span>
        </div>
        <div class="w-px h-4 bg-slate-200" />
        <div class="flex items-center gap-2">
          <span class="text-slate-400">预览周长:</span>
          <span class="font-mono font-medium">{{ formatLength(store.previewPerimeter) }}</span>
        </div>
        <div class="flex-1" />
        <button
          class="px-3 py-1 text-xs font-medium text-white bg-[#1677ff] rounded-md hover:bg-[#0958d9] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          :disabled="!store.previewPolygon"
          @click="onConfirm"
        >
          确认围合
        </button>
        <div class="text-slate-500">双击或点按钮确认,Esc 取消</div>
      </div>
      <div v-if="store.roadSnapError" class="mt-2 text-sm text-[#fa8c16]">
        {{ store.roadSnapError }}
      </div>
    </template>

    <!-- 选中区域时 -->
    <template v-else-if="store.selectedRecord">
      <div class="flex flex-col gap-3">
        <!-- 第一行:可编辑名称 + 面积/周长/顶点 -->
        <div class="flex items-center gap-4 flex-wrap">
          <input
            v-model="nameModel"
            class="font-medium text-sm bg-transparent outline-none border-b border-transparent focus:border-[#1677ff] transition-colors min-w-[120px] px-1 py-0.5"
            @blur="commitName"
            @keydown.enter="commitName"
          />
          <div class="w-px h-4 bg-slate-200" />
          <div class="flex items-center gap-2 text-sm">
            <span class="text-slate-400">面积:</span>
            <span class="font-mono font-medium">{{ formatArea(store.selectedRecord.area) }}</span>
          </div>
          <div class="flex items-center gap-2 text-sm">
            <span class="text-slate-400">周长:</span>
            <span class="font-mono font-medium">{{ formatLength(store.selectedRecord.perimeter) }}</span>
          </div>
          <div class="flex items-center gap-2 text-sm">
            <span class="text-slate-400">顶点:</span>
            <span class="font-mono font-medium">{{ store.selectedRecord.path.length }}</span>
          </div>
        </div>

        <!-- 第二行:6 色色板 -->
        <div class="flex items-center gap-2">
          <span class="text-xs text-slate-400">颜色:</span>
          <button
            v-for="c in PRESET_COLORS"
            :key="c"
            class="w-5 h-5 rounded-full border-2 transition-transform hover:scale-110"
            :class="store.selectedRecord?.style.strokeColor === c
              ? 'border-[#1677ff] ring-2 ring-[#1677ff]/30'
              : 'border-white shadow'"
            :style="{ backgroundColor: c }"
            :title="c"
            @click="onPickColor(c)"
          />
        </div>

        <!-- 第三行:可展开顶点坐标列表 -->
        <div class="border-t border-slate-100 pt-2">
          <button
            class="text-xs text-[#1677ff] hover:underline transition-colors"
            @click="showVertices = !showVertices"
          >
            {{ showVertices ? '收起顶点' : '查看顶点' }} ({{ store.selectedRecord.path.length }})
          </button>
          <div
            v-if="showVertices"
            class="mt-2 max-h-32 overflow-y-auto grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono text-slate-600"
          >
            <div v-for="(p, i) in (store.selectedRecord?.path ?? [])" :key="i">
              <span class="text-slate-400 mr-1">{{ i + 1 }}.</span>{{ p[0].toFixed(6) }}, {{ p[1].toFixed(6) }}
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- 未选中且非道路模式:简洁横向条 -->
    <template v-else>
      <div class="flex items-center gap-6 text-sm text-slate-700">
        <div class="flex items-center gap-2">
          <span class="text-slate-400">面积:</span>
          <span class="font-mono font-medium">-</span>
        </div>
        <div class="w-px h-4 bg-slate-200" />
        <div class="flex items-center gap-2">
          <span class="text-slate-400">周长:</span>
          <span class="font-mono font-medium">-</span>
        </div>
        <div class="w-px h-4 bg-slate-200" />
        <div class="flex items-center gap-2">
          <span class="text-slate-400">顶点:</span>
          <span class="font-mono font-medium">-</span>
        </div>
        <div class="w-px h-4 bg-slate-200" />
        <div class="flex items-center gap-2">
          <span class="text-slate-400">区域数:</span>
          <span class="font-mono font-medium">{{ store.records.length }}</span>
        </div>
        <div class="flex-1" />
        <div class="text-slate-500">
          <template v-if="store.mode === 'draw-polygon'">单击添加顶点,双击或右键闭合</template>
          <template v-else-if="store.mode === 'draw-polyline'">单击绘制折线,双击结束</template>
          <template v-else-if="store.mode === 'draw-rect'">拖拽绘制矩形</template>
          <template v-else-if="store.mode === 'edit'">拖拽顶点编辑形状</template>
          <template v-else>选择工具开始绘制</template>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useBoundaryStore } from '@/stores/boundary'

const store = useBoundaryStore()

const PRESET_COLORS = ['#1677ff', '#52c41a', '#fa8c16', '#f5222d', '#722ed1', '#13c2c2']

const showVertices = ref(false)

// 直接改 store 引用(响应式),blur 时持久化(参考 PolygonList 做法)
const nameModel = computed({
  get: () => store.selectedRecord?.name ?? '',
  set: (v: string) => {
    if (store.selectedRecord) {
      store.selectedRecord.name = v
    }
  },
})

function commitName() {
  if (store.selectedId && store.selectedRecord) {
    store.updateRecord(store.selectedId, { name: store.selectedRecord.name })
  }
}

function onPickColor(c: string) {
  if (store.selectedRecord) {
    store.updateRecordStyle(store.selectedRecord.id, { strokeColor: c, fillColor: c })
  }
}

function onConfirm() {
  window.dispatchEvent(new CustomEvent('road-snap-confirm'))
}

function formatArea(m2?: number) {
  if (m2 == null) return '-'
  if (m2 === 0) return '0 m²'
  if (m2 >= 1_000_000) return `${(m2 / 1_000_000).toFixed(2)} km²`
  return `${m2.toLocaleString()} m²`
}

function formatLength(m?: number) {
  if (m == null) return '-'
  if (m === 0) return '0 m'
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`
  return `${m.toLocaleString()} m`
}
</script>
