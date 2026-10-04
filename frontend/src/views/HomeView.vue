<script setup>
import { ref, onMounted } from "vue";
import codingImg from "@/assets/images/coding.jpg";
import dsaImg from "@/assets/images/dsa.jpg";
import examImg from "@/assets/images/exam.jpg";
import CourseCard from "@/components/CourseCard.vue";
import ErrorAlert from "@/components/ErrorAlert.vue";

const courses = ref([]);
const isLoading = ref(true);
const errorMessage = ref(null);

const loadCourseData = async () => {
  try {
    const response = await fetch("http://127.0.0.1:8000/api/v1/courses/?limit=5");
    if (!response.ok) {
      throw new Error("Failed to fetch data");
    }
    courses.value = await response.json();
  } catch (error) {
    errorMessage.value = error.message;
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  loadCourseData();
});
</script>

<template>
  <div class="max-inline-5xl mx-auto">
    <main class="m-3">
      <div class="text-center mbe-20 mbs-10">
        <h1 class="font-serif text-6xl text-green-800">
          <strong>Learn, upskill, and conquer your exams.</strong>
        </h1>
        <p class="font-sans text-xl my-2">
          <strong>Free and Premium</strong> study materials created by expert teachers to help you
          <em class="underline">ace</em> your classes
        </p>
      </div>
      <div class="my-15 sm:grid grid-cols-2 gap-2">
        <div class="place-self-center">
          <h2 class="font-serif text-4xl text-green-600"><strong>Coding</strong></h2>
          <p class="font-sans text-lg sm:text-xl my-2">
            Syntax basics to advanced automation, data science, and AI.
          </p>
        </div>
        <img
          :src="codingImg"
          alt="Code displayed on a computer screen"
          class="shadow-sm block-24 inline-full object-cover"
        />
      </div>
      <div class="my-15 sm:grid grid-cols-2 gap-2">
        <div class="place-self-center text-end sm:order-2">
          <h2 class="font-serif text-4xl text-green-600"><strong>DSA</strong></h2>
          <p class="font-sans text-lg sm:text-xl my-2">
            Master coding interviews, optimize your logic, and build a rock-solid foundation.
          </p>
        </div>
        <img
          :src="dsaImg"
          alt="A book with images of DSA"
          class="shadow-sm block-24 inline-full object-cover"
        />
      </div>
      <div class="my-15 sm:grid grid-cols-2 gap-2">
        <div class="place-self-center">
          <h2 class="font-serif text-4xl text-green-600"><strong>Exam Suggestions</strong></h2>
          <p class="font-sans text-lg sm:text-xl my-2">
            Stop guessing what's on the test. Get curated topics that actually matter.
          </p>
        </div>
        <img
          :src="examImg"
          alt="Pictures of calculator, notebook and pencil"
          class="shadow-sm block-24 inline-full object-cover"
        />
      </div>
      <div class="my-15">
        <h2 class="font-serif text-4xl text-green-600"><strong>Trending</strong></h2>
        <div class="mbs-4">
          <div v-if="isLoading">Loading courses...</div>
          <ErrorAlert v-else-if="errorMessage">
            {{ errorMessage }}
          </ErrorAlert>
          <div v-else class="grid sm:grid-cols-4 grid-cols-1 gap-2">
            <CourseCard v-for="course in courses" :key="course.id" :course="course" />
          </div>
        </div>
      </div>
    </main>
  </div>
</template>
