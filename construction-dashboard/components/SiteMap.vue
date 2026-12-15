<script setup lang="ts">
import L from 'leaflet';

const props = defineProps<{
  lat: number | null;
  lng: number | null;
  radius?: number;
  editable?: boolean;
  points?: { lat: number; lng: number; label?: string; ok?: boolean }[];
}>();
const emit = defineEmits<{ (e: 'pick', v: { lat: number; lng: number }): void }>();

const el = ref<HTMLDivElement>();
let map: L.Map | undefined;
let marker: L.Marker | null = null;
let circle: L.Circle | null = null;
let pointLayer: L.LayerGroup | undefined;

// Default view: Dar es Salaam
const DEFAULT: [number, number] = [-6.8, 39.28];

const icon = L.divIcon({
  className: '',
  html: '<div style="width:18px;height:18px;border-radius:50%;background:#FFB400;border:3px solid #2B2B2B"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const draw = () => {
  if (!map) return;
  if (marker) {
    map.removeLayer(marker);
    marker = null;
  }
  if (circle) {
    map.removeLayer(circle);
    circle = null;
  }
  if (props.lat != null && props.lng != null) {
    marker = L.marker([props.lat, props.lng], { icon }).addTo(map);
    if (props.radius) {
      circle = L.circle([props.lat, props.lng], {
        radius: props.radius,
        color: '#FFB400',
        fillOpacity: 0.12,
      }).addTo(map);
    }
  }
  pointLayer?.clearLayers();
  for (const p of props.points ?? []) {
    L.circleMarker([p.lat, p.lng], {
      radius: 7,
      color: p.ok ? '#2E9E4F' : '#D32F2F',
      fillOpacity: 0.8,
    })
      .bindTooltip(p.label ?? '')
      .addTo(pointLayer!);
  }
};

onMounted(() => {
  const start: [number, number] =
    props.lat != null && props.lng != null ? [props.lat, props.lng] : DEFAULT;
  map = L.map(el.value!).setView(start, props.lat != null ? 17 : 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
  pointLayer = L.layerGroup().addTo(map);

  if (props.editable) {
    map.on('click', (e: L.LeafletMouseEvent) =>
      emit('pick', { lat: e.latlng.lat, lng: e.latlng.lng })
    );
  }
  draw();
});

watch(
  () => [props.lat, props.lng, props.radius, props.points],
  () => {
    if (!map) return;
    draw();
    if (props.lat != null && props.lng != null) {
      map.setView([props.lat, props.lng], Math.max(map.getZoom(), 16));
    }
  },
  { deep: true }
);

onBeforeUnmount(() => {
  map?.remove();
});
</script>

<template>
  <div ref="el" class="h-72 w-full rounded-lg border border-gray-300" />
</template>
