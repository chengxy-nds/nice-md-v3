<script setup>
import { useId } from 'vue';

defineProps({
  size: {
    type: [Number, String],
    default: 32
  }
});

const uid = useId();
const bgGradId = `easymd-bg-${uid}`;
const shadowId = `easymd-paper-${uid}`;
</script>

<template>
  <span
    class="easymd-brand-logo-container"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
  >
    <svg
      class="logo-svg"
      viewBox="0 0 64 64"
      width="100%"
      height="100%"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient :id="bgGradId" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#27272A" />
          <stop offset="100%" stop-color="#111113" />
        </linearGradient>
        <filter :id="shadowId" x="11" y="8" width="43" height="54" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" flood-color="#09090B" flood-opacity="0.30" />
        </filter>
      </defs>

      <!-- Editorial Ink Squircle -->
      <rect width="64" height="64" rx="16" :fill="`url(#${bgGradId})`" />
      <rect
        x="0.75"
        y="0.75"
        width="62.5"
        height="62.5"
        rx="15.25"
        stroke="rgba(255, 255, 255, 0.16)"
        stroke-width="1.5"
      />

      <!-- Crisp Warm-Paper Sheet -->
      <g :filter="`url(#${shadowId})`">
        <path
          d="M20 10.5H37.5L49.5 22.5V50.5C49.5 53.2614 47.2614 55.5 44.5 55.5H20C17.2386 55.5 15 53.2614 15 50.5V15.5C15 12.7386 17.2386 10.5 20 10.5Z"
          fill="#FAF9F6"
        />
      </g>

      <!-- Folded Corner -->
      <path d="M37.5 10.5V19.5C37.5 21.1569 38.8431 22.5 40.5 22.5H49.5L37.5 10.5Z" fill="#DDD9D0" />

      <!-- Crisp Markdown 'M' -->
      <path
        d="M21 40.5V27.5L32 36.5L43 27.5V40.5"
        stroke="#18181B"
        stroke-width="4.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />

      <!-- Rule + Subtle Amber Cursor -->
      <path d="M22.5 47H33.5" stroke="#D4D0C7" stroke-width="2.6" stroke-linecap="round" />
      <rect x="36.5" y="43.5" width="3.2" height="7" rx="1.6" fill="#B45309" />
    </svg>
  </span>
</template>

<style scoped>
.easymd-brand-logo-container {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  user-select: none;
  vertical-align: middle;
}

.logo-svg {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 25%;
  box-shadow:
    0 2px 8px rgba(24, 24, 27, 0.22),
    0 1px 2px rgba(24, 24, 27, 0.14);
  transition: transform 0.18s ease, box-shadow 0.22s ease;
}

.easymd-brand-logo-container:hover .logo-svg {
  transform: scale(1.04);
  box-shadow:
    0 4px 12px rgba(24, 24, 27, 0.28),
    0 2px 4px rgba(24, 24, 27, 0.18);
}

html.dark .logo-svg {
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.16),
    0 3px 10px rgba(0, 0, 0, 0.50);
}

html.dark .easymd-brand-logo-container:hover .logo-svg {
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.26),
    0 5px 14px rgba(0, 0, 0, 0.60);
}

@media (prefers-reduced-motion: reduce) {
  .logo-svg {
    transition: none;
  }
}
</style>
