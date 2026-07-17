<template>
  <div class="panel w-44">
    <h3 class="font-semibold text-slate-700 mb-3 text-sm">地图图层</h3>
    <div class="flex flex-col gap-2">
      <label
        v-for="layer in layerList"
        :key="layer.id"
        class="flex items-center gap-2 text-sm text-slate-600 cursor-pointer hover:text-slate-800"
      >
        <input
          type="checkbox"
          class="w-4 h-4 accent-[#1677ff]"
          :checked="layer.visible"
          @change="toggleLayer(layer.id)"
        />
        <span class="flex-1">{{ layer.label }}</span>
        <span v-if="layer.count" class="text-xs text-slate-400">{{ layer.count }}</span>
      </label>
    </div>
    <div v-if="loadingCount > 0" class="mt-2 text-xs text-slate-400">加载中...</div>
    <div v-if="errorMessages.length" class="mt-2 text-xs text-red-500">
      {{ errorMessages.join('；') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useMapLayers } from '@/composables/useMapLayers'

const props = defineProps<{
  map: AMap.Map
  AMapLib: any
}>()

const { layerList, toggleLayer } = useMapLayers(props.map, props.AMapLib)

onMounted(() => {
  console.log('MapLayers onMounted')
})

const loadingCount = computed(() => layerList.value.filter((l) => l.loading).length)
const errorMessages = computed(() => layerList.value.filter((l) => l.error).map((l) => `${l.label}: ${l.error}`))
</script>
