<template>
  <span
    class="provider-brand-icon"
    :class="`is-${normalizedId}`"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
  >
    <!-- 阿里云 OSS：经典 [- ] 几何云标 -->
    <svg v-if="normalizedId === 'oss'" viewBox="0 0 24 24" fill="none">
      <path
        d="M7.5 6.5H5.2C3.7 6.5 2.5 7.7 2.5 9.2v5.6c0 1.5 1.2 2.7 2.7 2.7h2.3M16.5 6.5h2.3c1.5 0 2.7 1.2 2.7 2.7v5.6c0 1.5-1.2 2.7-2.7 2.7h-2.3M8.5 12h7"
        stroke="currentColor"
        stroke-width="2.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>

    <!-- 腾讯云 COS：双层几何云朵 -->
    <svg v-else-if="normalizedId === 'cos'" viewBox="0 0 24 24" fill="none">
      <path
        d="M6.8 18h10.8a3.9 3.9 0 0 0 .7-7.74A5.4 5.4 0 0 0 7.9 8.9 4.5 4.5 0 0 0 6.8 18Z"
        stroke="currentColor"
        stroke-width="1.9"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        d="M9.5 13.8h5.2"
        stroke="currentColor"
        stroke-width="1.9"
        stroke-linecap="round"
      />
    </svg>

    <!-- 七牛云 Kodo：七巧折弧云标 -->
    <svg v-else-if="normalizedId === 'qiniu'" viewBox="0 0 24 24" fill="none">
      <path
        d="M5 7.5h13.5l-6.2 9.8"
        stroke="currentColor"
        stroke-width="2.1"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        d="M7.2 12.6h8.8"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
      <circle cx="17.8" cy="16.4" r="1.8" fill="currentColor" />
    </svg>

    <!-- 又拍云 USS：双翼上扬云标 -->
    <svg v-else-if="normalizedId === 'upyun'" viewBox="0 0 24 24" fill="none">
      <path
        d="M4.5 15.8 12 7.2l7.5 8.6"
        stroke="currentColor"
        stroke-width="2.1"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        d="M8.4 17.2 12 13l3.6 4.2"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>

    <!-- 华为云 OBS：放射扇瓣标 -->
    <svg v-else-if="normalizedId === 'obs'" viewBox="0 0 24 24" fill="none">
      <path
        d="M12 17.5V6.5M12 17.5 7.2 8.8M12 17.5l4.8-8.7M12 17.5 4.2 13.4M12 17.5l7.8-4.1"
        stroke="currentColor"
        stroke-width="1.9"
        stroke-linecap="round"
      />
    </svg>

    <!-- GitHub：经典 Octocat 剪影 -->
    <svg v-else-if="normalizedId === 'github'" viewBox="0 0 24 24" fill="currentColor">
      <path
        fill-rule="evenodd"
        clip-rule="evenodd"
        d="M12 2.5C6.75 2.5 2.5 6.75 2.5 12c0 4.2 2.72 7.76 6.5 9.02.48.09.65-.21.65-.46 0-.23-.01-.83-.01-1.63-2.64.57-3.2-1.27-3.2-1.27-.43-1.1-1.06-1.39-1.06-1.39-.86-.59.07-.58.07-.58.95.07 1.46.98 1.46.98.85 1.45 2.22 1.03 2.77.79.09-.62.33-1.03.6-1.27-2.11-.24-4.33-1.05-4.33-4.69 0-1.04.37-1.88.98-2.55-.1-.24-.42-1.21.09-2.51 0 0 .8-.26 2.61.97a9.1 9.1 0 0 1 4.76 0c1.81-1.23 2.61-.97 2.61-.97.51 1.3.19 2.27.09 2.51.61.67.98 1.51.98 2.55 0 3.65-2.22 4.45-4.34 4.68.34.29.64.87.64 1.76 0 1.27-.01 2.29-.01 2.6 0 .25.17.55.66.46A9.5 9.5 0 0 0 21.5 12c0-5.25-4.25-9.5-9.5-9.5Z"
      />
    </svg>

    <!-- 兼容 S3：对象存储桶立方标 -->
    <svg v-else-if="normalizedId === 's3'" viewBox="0 0 24 24" fill="none">
      <path
        d="M5.5 7.5c0-1.66 2.91-3 6.5-3s6.5 1.34 6.5 3-2.91 3-6.5 3-6.5-1.34-6.5-3Z"
        stroke="currentColor"
        stroke-width="1.9"
      />
      <path
        d="M5.5 7.5 7 17.2c.2 1.28 2.36 2.3 5 2.3s4.8-1.02 5-2.3l1.5-9.7"
        stroke="currentColor"
        stroke-width="1.9"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        d="M6.4 12.6c1.2.92 3.25 1.4 5.6 1.4s4.4-.48 5.6-1.4"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
      />
    </svg>

    <!-- TiDB Cloud：六边形 T 标 -->
    <svg v-else-if="normalizedId === 'tidb'" viewBox="0 0 24 24" fill="none">
      <path
        d="M12 3.2 19.6 7.6v8.8L12 20.8l-7.6-4.4V7.6L12 3.2Z"
        stroke="currentColor"
        stroke-width="1.9"
        stroke-linejoin="round"
      />
      <path
        d="M8.3 9.4h7.4M12 9.4v7"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>

    <!-- Neon：折角 N 节点标 -->
    <svg v-else-if="normalizedId === 'neon'" viewBox="0 0 24 24" fill="none">
      <rect
        x="4"
        y="4"
        width="16"
        height="16"
        rx="4"
        stroke="currentColor"
        stroke-width="1.9"
      />
      <path
        d="M8.5 15.5v-7l7 7v-7"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>

    <!-- 默认云存储标 -->
    <svg v-else viewBox="0 0 24 24" fill="none">
      <path
        d="M6.5 18h11a3.5 3.5 0 0 0 .5-6.96A5.5 5.5 0 0 0 7.4 9.5 4.25 4.25 0 0 0 6.5 18Z"
        stroke="currentColor"
        stroke-width="1.9"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </span>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  provider: {
    type: String,
    required: true,
  },
  size: {
    type: Number,
    default: 16,
  },
});

const ALIAS_MAP = {
  'aliyun-oss': 'oss',
  oss: 'oss',
  'tencent-cos': 'cos',
  cos: 'cos',
  'qiniu-kodo': 'qiniu',
  qiniu: 'qiniu',
  'upyun-uss': 'upyun',
  upyun: 'upyun',
  'huawei-obs': 'obs',
  obs: 'obs',
  github: 'github',
  'custom-s3': 's3',
  s3: 's3',
  tidb: 'tidb',
  neon: 'neon',
};

const normalizedId = computed(() => ALIAS_MAP[props.provider] || props.provider);
</script>

<style scoped>
.provider-brand-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  line-height: 1;
}

.provider-brand-icon svg {
  width: 100%;
  height: 100%;
  display: block;
}

.provider-brand-icon.is-oss {
  color: #ff6a00;
}

.provider-brand-icon.is-cos {
  color: #0052d9;
}

.provider-brand-icon.is-qiniu {
  color: #00aae7;
}

.provider-brand-icon.is-upyun {
  color: #1698f6;
}

.provider-brand-icon.is-obs {
  color: #cf0a2c;
}

.provider-brand-icon.is-github {
  color: #24292f;
}

.provider-brand-icon.is-s3 {
  color: #e25a1c;
}

.provider-brand-icon.is-tidb {
  color: #e30c34;
}

.provider-brand-icon.is-neon {
  color: #059669;
}

:global(html.dark) .provider-brand-icon.is-github {
  color: #e2e8f0;
}

:global(html.dark) .provider-brand-icon.is-cos {
  color: #4d90fe;
}

:global(html.dark) .provider-brand-icon.is-obs {
  color: #f87171;
}

:global(html.dark) .provider-brand-icon.is-tidb {
  color: #fb7185;
}

:global(html.dark) .provider-brand-icon.is-neon {
  color: #34d399;
}
</style>
