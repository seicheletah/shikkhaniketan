<script setup>
defineProps({
  variant: {
    type: String,
    required: true,
  },
});

const variantClasses = {
  primary: "bg-green-800 hover:bg-green-700 text-white inline-16 block-8",
  secondary: "text-green-800 hover:bg-green-50 border border-green-800 inline-16 block-8",
  ghost: "text-green-800 hover:bg-green-50 border border-transparent hover:border-green-800 p-1",
};
</script>

<template>
  <div
    :class="['flex items-center justify-center rounded cursor-pointer', variantClasses[variant]]"
  >
    <slot></slot>
  </div>
</template>
