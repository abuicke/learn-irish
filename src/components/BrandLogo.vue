<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: 'sm' | 'md';
  }>(),
  {
    size: 'md',
  }
);
</script>

<template>
  <svg
    :class="size === 'sm' ? 'h-8 w-8' : 'h-10 w-10'"
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <defs>
      <linearGradient
        id="shamrock-tile-bg"
        x1="6"
        y1="4"
        x2="42"
        y2="44"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0%" stop-color="#059669" />
        <stop offset="100%" stop-color="#065f46" />
      </linearGradient>
      <linearGradient
        id="shamrock-leaf-fill"
        x1="24"
        y1="9"
        x2="24"
        y2="24"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0%" stop-color="#ffffff" />
        <stop offset="100%" stop-color="#d1fae5" />
      </linearGradient>
    </defs>

    <!-- Rounded emerald badge -->
    <rect x="2" y="2" width="44" height="44" rx="12" fill="url(#shamrock-tile-bg)" />
    <rect
      x="2.75"
      y="2.75"
      width="42.5"
      height="42.5"
      rx="11.25"
      stroke="#ffffff"
      stroke-opacity="0.16"
      stroke-width="1.5"
    />

    <!-- Curved stem -->
    <path
      d="M24 23.5C24 29.2 25.1 33.4 28.4 37.2"
      stroke="#d1fae5"
      stroke-width="2.8"
      stroke-linecap="round"
    />

    <!-- Three symmetrical heart-shaped shamrock leaflets -->
    <g>
      <!-- Top leaflet -->
      <path
        d="M24 23.5C20.4 21.5 16.6 18.2 16.9 13.9C17.1 10.5 21.2 9.1 24 12.2C26.8 9.1 30.9 10.5 31.1 13.9C31.4 18.2 27.6 21.5 24 23.5Z"
        fill="url(#shamrock-leaf-fill)"
      />
      <path
        d="M24 22.3V15.3"
        stroke="#065f46"
        stroke-opacity="0.28"
        stroke-width="1.25"
        stroke-linecap="round"
      />
    </g>

    <g transform="rotate(-114 24 23.5)">
      <!-- Left leaflet -->
      <path
        d="M24 23.5C20.4 21.5 16.6 18.2 16.9 13.9C17.1 10.5 21.2 9.1 24 12.2C26.8 9.1 30.9 10.5 31.1 13.9C31.4 18.2 27.6 21.5 24 23.5Z"
        fill="url(#shamrock-leaf-fill)"
      />
      <path
        d="M24 22.3V15.3"
        stroke="#065f46"
        stroke-opacity="0.28"
        stroke-width="1.25"
        stroke-linecap="round"
      />
    </g>

    <g transform="rotate(114 24 23.5)">
      <!-- Right leaflet -->
      <path
        d="M24 23.5C20.4 21.5 16.6 18.2 16.9 13.9C17.1 10.5 21.2 9.1 24 12.2C26.8 9.1 30.9 10.5 31.1 13.9C31.4 18.2 27.6 21.5 24 23.5Z"
        fill="url(#shamrock-leaf-fill)"
      />
      <path
        d="M24 22.3V15.3"
        stroke="#065f46"
        stroke-opacity="0.28"
        stroke-width="1.25"
        stroke-linecap="round"
      />
    </g>
  </svg>
</template>
