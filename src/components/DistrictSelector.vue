<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, nextTick } from 'vue'
import type { DistrictInfo, DistrictLevel } from '@/types'

const props = defineProps<{
  getSubDistricts: (parentAdcode: string) => Promise<DistrictInfo[]>
  searchDistrict: (keyword: string, level: DistrictLevel) => Promise<DistrictInfo | null>
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', districts: DistrictInfo[]): void
}>()

const cities = ref<DistrictInfo[]>([])
const districts = ref<DistrictInfo[]>([])
const streets = ref<DistrictInfo[]>([])

const selectedCity = ref<DistrictInfo | null>(null)
const selectedDistrict = ref<DistrictInfo | null>(null)
const selectedStreetNames = ref<Set<string>>(new Set())

const loading = ref(false)

const SHANGHAI_ADCODE = '310000'
const XUHUI_ADCODE = '310104'

const isAllSelected = computed(() => {
  return streets.value.length > 0 && selectedStreetNames.value.size === streets.value.length
})

const selectedCount = computed(() => selectedStreetNames.value.size)

const isStreetDropdownOpen = ref(false)
const streetDropdownRef = ref<HTMLElement | null>(null)
const isProgrammaticChange = ref(false)

const selectedStreetNamesList = computed(() => {
  return streets.value
    .filter(s => selectedStreetNames.value.has(s.name))
    .map(s => s.name)
})

const streetDisplayText = computed(() => {
  if (selectedStreetNamesList.value.length === 0) {
    return '请选择街镇'
  }
  if (isAllSelected.value) {
    return `全选 (${selectedCount.value})`
  }
  return selectedStreetNamesList.value.join('、')
})

function toggleSelectAll() {
  if (isAllSelected.value) {
    selectedStreetNames.value.clear()
  } else {
    streets.value.forEach(s => selectedStreetNames.value.add(s.name))
  }
}

function toggleStreet(name: string) {
  if (selectedStreetNames.value.has(name)) {
    selectedStreetNames.value.delete(name)
  } else {
    selectedStreetNames.value.add(name)
  }
  isStreetDropdownOpen.value = false
}

function closeStreetDropdown(event?: MouseEvent) {
  if (!event || !streetDropdownRef.value?.contains(event.target as Node)) {
    isStreetDropdownOpen.value = false
  }
}

function toggleStreetDropdown() {
  isStreetDropdownOpen.value = !isStreetDropdownOpen.value
}

async function loadCities() {
  try {
    loading.value = true
    const allProvinces = await props.getSubDistricts('')
    const shanghai = allProvinces.find(p => p.adcode === SHANGHAI_ADCODE)
    if (shanghai) {
      selectedCity.value = shanghai
      cities.value = [shanghai]
      let allDistricts = await props.getSubDistricts(shanghai.adcode)
      const shanghaiCity = allDistricts.find(d => d.adcode === '310100')
      if (shanghaiCity) {
        allDistricts = await props.getSubDistricts(shanghaiCity.adcode)
      }
      districts.value = allDistricts.filter(d => d.adcode === XUHUI_ADCODE)
      if (districts.value.length > 0) {
        // 先加载街镇数据,再赋值 selectedDistrict,避免 change 事件竞争导致 streets 被清空
        const district = districts.value[0]
        const streetList = await props.getSubDistricts(district.adcode)
        streets.value = streetList
        isProgrammaticChange.value = true
        selectedDistrict.value = district
        await nextTick()
        isProgrammaticChange.value = false
      }
    }
  } catch (e) {
    console.error('loadCities error:', e)
  } finally {
    loading.value = false
  }
}

async function onCityChange() {
  if (isProgrammaticChange.value) return
  selectedDistrict.value = null
  selectedStreetNames.value.clear()
  districts.value = []
  streets.value = []

  if (selectedCity.value) {
    loading.value = true
    let allDistricts = await props.getSubDistricts(selectedCity.value.adcode)
    const shanghaiCity = allDistricts.find(d => d.adcode === '310100')
    if (shanghaiCity) {
      allDistricts = await props.getSubDistricts(shanghaiCity.adcode)
    }
    districts.value = allDistricts.filter(d => d.adcode === XUHUI_ADCODE)
    if (districts.value.length > 0) {
      const district = districts.value[0]
      const streetList = await props.getSubDistricts(district.adcode)
      streets.value = streetList
      isProgrammaticChange.value = true
      selectedDistrict.value = district
      await nextTick()
      isProgrammaticChange.value = false
    }
    loading.value = false
  }
}

async function onDistrictChange() {
  if (isProgrammaticChange.value) return
  selectedStreetNames.value.clear()
  streets.value = []
  isStreetDropdownOpen.value = false

  if (selectedDistrict.value) {
    loading.value = true
    streets.value = await props.getSubDistricts(selectedDistrict.value.adcode)
    loading.value = false
  }
}

async function handleConfirm() {
  if (selectedStreetNames.value.size === 0) return

  isStreetDropdownOpen.value = false
  loading.value = true
  const selectedStreets = streets.value.filter(s => selectedStreetNames.value.has(s.name))
  const results: DistrictInfo[] = []

  for (const street of selectedStreets) {
    const district = await props.searchDistrict(street.name, 'street')
    if (district) {
      results.push(district)
    }
  }

  loading.value = false

  if (results.length > 0) {
    emit('select', results)
  }
  emit('close')
}

onMounted(() => {
  loadCities()
  document.addEventListener('click', closeStreetDropdown)
})

onUnmounted(() => {
  document.removeEventListener('click', closeStreetDropdown)
})
</script>

<template>
  <div id="district-selector-modal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50" @click.self="emit('close')">
    <div class="bg-white rounded-lg shadow-xl w-full max-w-3xl mx-4 max-h-[80vh] overflow-hidden flex flex-col">
      <div class="flex items-center justify-between px-6 py-4 border-b flex-shrink-0">
        <h3 class="text-lg font-semibold text-gray-800">选择行政区</h3>
        <button 
          class="text-gray-400 hover:text-gray-600 transition-colors" 
          @click="emit('close')"
        >
          ✕
        </button>
      </div>
      
      <div class="p-6 flex-1">
        <div class="grid grid-cols-3 gap-4 mb-6">
          <div>
            <label class="block text-sm font-medium text-gray-600 mb-2">市</label>
            <select
              v-model="selectedCity"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              @change="onCityChange"
            >
              <option 
                v-for="c in cities" 
                :key="c.adcode" 
                :value="c"
              >
                {{ c.name }}
              </option>
            </select>
          </div>
          
          <div>
            <label class="block text-sm font-medium text-gray-600 mb-2">区</label>
            <select
              v-model="selectedDistrict"
              :disabled="!selectedCity"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none disabled:bg-gray-100"
              @change="onDistrictChange"
            >
              <option 
                v-for="d in districts" 
                :key="d.adcode" 
                :value="d"
              >
                {{ d.name }}
              </option>
            </select>
          </div>
          
          <div ref="streetDropdownRef" class="relative">
            <label class="block text-sm font-medium text-gray-600 mb-2">街镇</label>
            <button
              type="button"
              :disabled="streets.length === 0"
              class="w-full flex items-center justify-between px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none disabled:bg-gray-100"
              @click="toggleStreetDropdown"
            >
              <span 
                class="text-sm truncate"
                :class="selectedStreetNames.size === 0 ? 'text-gray-400' : 'text-gray-700'"
              >
                {{ streetDisplayText }}
              </span>
              <svg 
                class="w-4 h-4 text-gray-400 transition-transform flex-shrink-0 ml-2"
                :class="{ 'rotate-180': isStreetDropdownOpen }"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            
            <div
              v-if="isStreetDropdownOpen"
              class="absolute left-0 right-0 top-full mt-1 z-50 bg-white border border-gray-300 rounded-lg shadow-lg max-h-32 overflow-y-auto"
            >
              <div 
                class="sticky top-0 bg-white border-b border-gray-200 px-3 py-2 flex items-center gap-2 cursor-pointer hover:bg-gray-50"
                @click="toggleSelectAll"
              >
                <input 
                  type="checkbox" 
                  :checked="isAllSelected"
                  :disabled="streets.length === 0"
                  class="rounded text-blue-600 focus:ring-blue-500"
                  @click.stop
                  @change="toggleSelectAll"
                />
                <span class="text-sm font-medium text-gray-700">全选</span>
              </div>
              
              <label
                v-for="s in streets"
                :key="s.name"
                class="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-blue-50 transition-colors"
                :class="{ 'bg-blue-50': selectedStreetNames.has(s.name) }"
              >
                <input
                  type="checkbox"
                  :checked="selectedStreetNames.has(s.name)"
                  @change="toggleStreet(s.name)"
                  class="rounded text-blue-600 focus:ring-blue-500"
                  @click.stop
                />
                <span class="text-sm text-gray-700">{{ s.name }}</span>
              </label>
            </div>
          </div>
        </div>
        
        <div v-if="loading" class="flex items-center justify-center py-8">
          <span class="text-blue-600">加载中...</span>
        </div>
        
        <div v-else-if="streets.length === 0" class="text-center py-8 text-gray-400">
          请先选择区
        </div>
      </div>
      
      <div class="relative z-20 flex items-center justify-end gap-3 px-6 py-4 border-t bg-white flex-shrink-0">
        <button
          class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
          @click="emit('close')"
        >
          取消
        </button>
        <button
          class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          :disabled="selectedStreetNames.size === 0"
          @mousedown="isStreetDropdownOpen = false"
          @click="handleConfirm"
        >
          确认
        </button>
      </div>
    </div>
  </div>
</template>
