<script setup>
defineProps({
  course: {
    type: Object,
    required: true,
  },
});
</script>

<template>
  <div class="border border-gray-200 rounded-sm p-3 bg-white max-inline-xs shadow-sm">
    <img
      :src="image"
      :alt="course.course_name"
      class="inline-full block-20 object-cover rounded-sm"
    />

    <div class="my-3">
      <h3 class="font-bold text-gray-900 text-base">{{ course.course_name }}</h3>
      <p class="text-sm text-gray-600">{{ course.teacher.first_name }}</p>
    </div>

    <ul class="flex items-center gap-3 text-xs text-gray-500 border-bs border-gray-300 pbs-2">
      <li>{{ rating }}</li>
      <li>{{ totalReviews }}</li>
      <li>{{ course.course_resource_type }}</li>
      <li class="font-bold text-gray-900 ms-auto">₹{{ course.course_price }}</li>
    </ul>
  </div>
</template>
