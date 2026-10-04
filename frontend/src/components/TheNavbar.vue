<script setup>
import { RouterLink } from "vue-router";
import AppLogo from "./AppLogo.vue";
import BaseButton from "./BaseButton.vue";
</script>

<template>
  <div class="bg-green-100 shadow-sm">
    <!-- for fixing content widening on wide screens  -->
    <div class="max-inline-8xl mx-auto">
      <header class="flex justify-between py-5 mx-5">
        <RouterLink to="/" class="flex gap-1 items-center">
          <AppLogo />
          <div class="text-green-800 font-extrabold sm:text-3xl text-2xl">Shikkhaniketan</div>
        </RouterLink>
        <nav class="sm:flex gap-3 items-center hidden" aria-label="Primary navigation">
          <BaseButton variant="ghost">
            <RouterLink to="/explore">Explore</RouterLink>
          </BaseButton>
          <input type="search" class="ring-2 ring-green-800 rounded" />
          <ul class="flex gap-2.5 items-center text-sm">
            <li>
              <BaseButton variant="secondary">
                <RouterLink to="/login">Login</RouterLink>
              </BaseButton>
            </li>
            <li>
              <BaseButton variant="primary">
                <RouterLink to="/signup">Sign up</RouterLink>
              </BaseButton>
            </li>
          </ul>
        </nav>
      </header>
    </div>
  </div>
</template>
