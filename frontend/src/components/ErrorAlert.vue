<script setup>
import BaseIcon from "@/components/BaseIcon.vue";
</script>

<template>
  <div class="flex gap-1.5 bg-red-100 border text-red-400 rounded-sm p-2 text-sm">
    <BaseIcon name="alert" />
    <slot></slot>
  </div>
</template>
