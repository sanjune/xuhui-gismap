<template>
  <div class="relative w-72">
    <div class="flex items-center gap-1 p-1.5 bg-white/90 backdrop-blur rounded-lg shadow-lg">
      <input
        v-model="keyword"
        type="text"
        placeholder="搜索地址、道路或区域..."
        class="flex-1 min-w-0 px-2 py-1 text-sm bg-transparent outline-none text-slate-700 placeholder:text-slate-400"
        @keydown.enter="handleSearch"
        @focus="showResults = results.length > 0"
      />
      <button
        class="px-2 py-1 text-sm rounded bg-[#1677ff] text-white hover:bg-[#1366d8] disabled:opacity-50 disabled:cursor-not-allowed"
        :disabled="loading || !keyword.trim()"
        @click="handleSearch"
      >
        搜索
      </button>
    </div>

    <!-- 搜索结果下拉 -->
    <div
      v-if="showResults"
      class="absolute top-0 left-full ml-2 w-72 max-h-80 overflow-y-auto bg-white/95 backdrop-blur rounded-lg shadow-lg z-50"
    >
      <div v-if="loading" class="px-3 py-4 text-center text-sm text-slate-500">
        搜索中...
      </div>
      <div v-else-if="results.length === 0" class="px-3 py-4 text-center text-sm text-slate-500">
        未找到相关结果
      </div>
      <div
        v-for="item in results"
        :key="item.id"
        class="px-3 py-2 border-b border-slate-100 last:border-0 cursor-pointer hover:bg-slate-50"
        @click="handleSelect(item)"
      >
        <div class="flex items-center gap-2">
          <span class="text-xs px-1.5 py-0.5 rounded text-white" :class="typeClass(item.type)">
            {{ typeLabel(item.type) }}
          </span>
          <span class="text-sm font-medium text-slate-700 truncate">{{ item.name }}</span>
        </div>
        <div class="mt-0.5 text-xs text-slate-500 truncate">{{ item.address }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import type { AddressSearchResult } from '@/types'

const props = defineProps<{
  searchAddress: (keyword: string) => Promise<AddressSearchResult[]>
  locateAddress: (item: AddressSearchResult) => void
}>()

const keyword = ref('')
const results = ref<AddressSearchResult[]>([])
const loading = ref(false)
const showResults = ref(false)

const typeLabel = computed(() => (type: AddressSearchResult['type']) => {
  switch (type) {
    case 'road': return '道路'
    case 'district': return '区域'
    default: return '地点'
  }
})

const typeClass = computed(() => (type: AddressSearchResult['type']) => {
  switch (type) {
    case 'road': return 'bg-emerald-500'
    case 'district': return 'bg-amber-500'
    default: return 'bg-[#1677ff]'
  }
})

async function handleSearch() {
  const kw = keyword.value.trim()
  if (!kw) return
  loading.value = true
  showResults.value = true
  try {
    results.value = await props.searchAddress(kw)
  } finally {
    loading.value = false
  }
}

function handleSelect(item: AddressSearchResult) {
  props.locateAddress(item)
  showResults.value = false
}

function handleClickOutside(e: MouseEvent) {
  const target = e.target as HTMLElement
  const el = document.querySelector('.relative.w-72')
  if (el && !el.contains(target)) {
    showResults.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleClickOutside)
})
</script>
