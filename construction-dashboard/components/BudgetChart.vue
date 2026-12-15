<script setup lang="ts">
import {
  Chart as ChartJS,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar } from 'vue-chartjs';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend);

const props = defineProps<{
  lines: { category: string; plannedAmount: string; spentAmount: string }[];
}>();

const chartData = computed(() => ({
  labels: props.lines.map((l) => l.category),
  datasets: [
    {
      label: 'Planned',
      data: props.lines.map((l) => Number(l.plannedAmount)),
      backgroundColor: '#2B2B2B',
      borderRadius: 4,
    },
    {
      label: 'Spent',
      data: props.lines.map((l) => Number(l.spentAmount)),
      backgroundColor: props.lines.map((l) =>
        Number(l.spentAmount) > Number(l.plannedAmount) ? '#D32F2F' : '#FFB400'
      ),
      borderRadius: 4,
    },
  ],
}));

const options = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { position: 'bottom' as const },
    tooltip: {
      callbacks: {
        label: (ctx: any) =>
          `${ctx.dataset.label}: TZS ${Number(ctx.parsed.y).toLocaleString('en-US')}`,
      },
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      ticks: {
        callback: (v: any) => {
          const n = Number(v);
          if (n >= 1_000_000) return `${n / 1_000_000}M`;
          if (n >= 1_000) return `${n / 1_000}k`;
          return n;
        },
      },
    },
  },
};
</script>

<template>
  <div class="h-72">
    <Bar :data="chartData" :options="options" />
  </div>
</template>
