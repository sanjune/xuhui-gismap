import { defineConfig, presetUno, presetIcons } from 'unocss'

export default defineConfig({
  presets: [presetUno(), presetIcons()],
  shortcuts: {
    'btn-primary': 'px-4 py-2 bg-[#1677ff] text-white rounded hover:bg-[#0958d9] transition-colors',
    'btn-tool': 'w-10 h-10 flex items-center justify-center rounded-lg bg-white shadow hover:bg-[#e6f4ff] transition-colors text-slate-600',
    'btn-tool-active': 'w-10 h-10 flex items-center justify-center rounded-lg bg-[#1677ff] text-white shadow transition-colors',
    'panel': 'bg-white/90 backdrop-blur rounded-lg shadow-lg p-4',
    'panel-selected': 'border-[#1677ff] bg-[#e6f4ff]',
    'road-hover': 'text-[#fa8c16]',
    'tooltip': 'absolute left-full top-1/2 -translate-y-1/2 ml-2 px-2 py-1 bg-slate-800 text-white text-xs rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50',
  },
})