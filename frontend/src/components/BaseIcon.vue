<script setup>
import { iconPaths } from "@/utils/svgicons";

defineProps({
  name: {
    type: String,
    required: true,
  },
});
</script>
<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="1.5"
    stroke="currentColor"
    class="size-5"
  >
    <path stroke-linecap="round" stroke-linejoin="round" :d="iconPaths[name]" />
  </svg>
</template>
