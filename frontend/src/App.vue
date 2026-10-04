<script setup>
import { RouterView } from "vue-router";
import Navbar from "./components/TheNavbar.vue";
import Footer from "./components/TheFooter.vue";
</script>

<template>
  <Navbar />
  <RouterView />
  <Footer />
</template>
