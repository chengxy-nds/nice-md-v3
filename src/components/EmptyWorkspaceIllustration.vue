<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { computePupilOffset } from '../utils/emptyIllustrationMath';

const sceneRef = ref(null);
const isHovered = ref(false);
const pupilOffset = ref({ x: 0, y: 0 });
const prefersReducedMotion = ref(false);

let mediaQuery = null;

const updateMotionPref = () => {
  prefersReducedMotion.value = Boolean(mediaQuery?.matches);
  if (prefersReducedMotion.value) {
    pupilOffset.value = { x: 0, y: 0 };
  }
};

const handleWindowPointerMove = (event) => {
  if (prefersReducedMotion.value || !sceneRef.value) return;
  const rect = sceneRef.value.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  // Cat eyes sit roughly at (206 / 320, 97 / 200) inside the SVG viewBox.
  const anchor = {
    x: rect.left + rect.width * (206 / 320),
    y: rect.top + rect.height * (97 / 200)
  };
  pupilOffset.value = computePupilOffset(
    { x: event.clientX, y: event.clientY },
    anchor,
    { maxX: 2.1, maxY: 1.4, distanceRadius: 220, reducedMotion: prefersReducedMotion.value }
  );
};

const handleWindowPointerLeave = () => {
  pupilOffset.value = { x: 0, y: 0 };
};

onMounted(() => {
  if (typeof window !== 'undefined' && window.matchMedia) {
    mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    updateMotionPref();
    mediaQuery.addEventListener?.('change', updateMotionPref);
  }
  window.addEventListener('pointermove', handleWindowPointerMove, { passive: true });
  document.addEventListener('pointerleave', handleWindowPointerLeave, { passive: true });
});

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener?.('change', updateMotionPref);
  window.removeEventListener('pointermove', handleWindowPointerMove);
  document.removeEventListener('pointerleave', handleWindowPointerLeave);
});
</script>

<template>
  <div
    ref="sceneRef"
    class="empty-illustration-stage"
    :class="{ 'is-hovered': isHovered }"
    aria-hidden="true"
    @mouseenter="isHovered = true"
    @mouseleave="isHovered = false"
  >
    <svg
      class="empty-illustration-svg"
      viewBox="0 0 320 200"
      width="272"
      height="170"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <radialGradient id="emptyDeskHalo" cx="50%" cy="56%" r="48%">
          <stop offset="0%" stop-color="var(--illu-halo-core)" />
          <stop offset="68%" stop-color="var(--illu-halo-mid)" />
          <stop offset="100%" stop-color="var(--illu-halo-edge)" />
        </radialGradient>
        <linearGradient id="emptyPaperGrad" x1="64" y1="80" x2="182" y2="166" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="var(--illu-paper-top)" />
          <stop offset="100%" stop-color="var(--illu-paper-bottom)" />
        </linearGradient>
        <linearGradient id="emptyCatGrad" x1="178" y1="72" x2="236" y2="165" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="var(--illu-cat-top)" />
          <stop offset="100%" stop-color="var(--illu-cat-bottom)" />
        </linearGradient>
      </defs>

      <!-- Subtle ambient backdrop halo -->
      <ellipse class="illu-halo" cx="164" cy="116" rx="126" ry="74" fill="url(#emptyDeskHalo)" />

      <!-- Desk shadow & minimalist horizon line -->
      <ellipse cx="158" cy="168.5" rx="108" ry="7.5" fill="var(--illu-ground-shadow)" />
      <line x1="34" y1="167.5" x2="286" y2="167.5" stroke="var(--illu-desk-line)" stroke-width="1.5" stroke-linecap="round" />
      <line x1="22" y1="167.5" x2="27" y2="167.5" stroke="var(--illu-desk-line)" stroke-width="1.5" stroke-linecap="round" />
      <line x1="293" y1="167.5" x2="298" y2="167.5" stroke="var(--illu-desk-line)" stroke-width="1.5" stroke-linecap="round" />

      <!-- Dashed flight trail from manuscript to origami paper plane -->
      <path
        class="illu-flight-trail"
        d="M 105 74 C 96 42, 130 24, 165 35"
        stroke="var(--illu-accent)"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-dasharray="4 5.5"
      />

      <!-- Floating origami paper plane (symbolizing multi-platform publishing) -->
      <g class="illu-plane-group">
        <g transform="translate(174, 38) rotate(-14)">
          <path
            d="M -16 3 L 16 -7 L -2 9 Z"
            fill="var(--illu-paper-top)"
            stroke="var(--illu-ink)"
            stroke-width="1.7"
            stroke-linejoin="round"
          />
          <path
            d="M -2 9 L 16 -7 L -5 13 L -6 6.5 Z"
            fill="var(--illu-accent-soft)"
            stroke="var(--illu-ink)"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
          <path
            d="M -16 3 L 16 -7 L -6 6.5 Z"
            fill="var(--illu-paper-top)"
            stroke="var(--illu-ink)"
            stroke-width="1.7"
            stroke-linejoin="round"
          />
          <path
            d="M -6 6.5 L 16 -7"
            stroke="var(--illu-accent)"
            stroke-width="1.3"
            stroke-linecap="round"
          />
        </g>
      </g>

      <!-- Manuscript stack on the left-center of the desk -->
      <g class="illu-paper-group" transform="translate(-5, 0)">
        <!-- Back sheet peeking softly -->
        <rect
          x="58"
          y="87"
          width="114"
          height="78"
          rx="8"
          transform="rotate(-4 115 126)"
          fill="var(--illu-paper-back)"
          stroke="var(--illu-ink-muted)"
          stroke-width="1.4"
        />

        <!-- Primary front manuscript sheet with folded top-right corner -->
        <path
          d="M 72 80 H 163 L 181 98 V 159 C 181 163.4 177.4 167 173 167 H 72 C 67.6 167 64 163.4 64 159 V 88 C 64 83.6 67.6 80 72 80 Z"
          fill="url(#emptyPaperGrad)"
          stroke="var(--illu-ink)"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
        <!-- Folded corner flap -->
        <path
          d="M 163 80 V 94 C 163 96.2 164.8 98 167 98 H 181 Z"
          fill="var(--illu-accent-soft)"
          stroke="var(--illu-ink)"
          stroke-width="1.6"
          stroke-linejoin="round"
        />

        <!-- Crisp Markdown '#' heading symbol -->
        <g stroke="var(--illu-accent)" stroke-width="1.7" stroke-linecap="round">
          <line x1="78.5" y1="95.5" x2="77" y2="105.5" />
          <line x1="84.5" y1="95.5" x2="83" y2="105.5" />
          <line x1="75" y1="98.5" x2="87" y2="98.5" />
          <line x1="74.2" y1="102.5" x2="86.2" y2="102.5" />
        </g>

        <!-- Self-writing Markdown lines -->
        <line
          class="illu-text-line line-1"
          x1="93"
          y1="100.5"
          x2="147"
          y2="100.5"
          stroke="var(--illu-ink)"
          stroke-width="3"
          stroke-linecap="round"
        />
        <line
          class="illu-text-line line-2"
          x1="76"
          y1="116"
          x2="161"
          y2="116"
          stroke="var(--illu-line-muted)"
          stroke-width="2.6"
          stroke-linecap="round"
        />
        <line
          class="illu-text-line line-3"
          x1="76"
          y1="128"
          x2="152"
          y2="128"
          stroke="var(--illu-accent-mid)"
          stroke-width="2.6"
          stroke-linecap="round"
        />
        <line
          class="illu-text-line line-4"
          x1="76"
          y1="140"
          x2="124"
          y2="140"
          stroke="var(--illu-line-muted)"
          stroke-width="2.6"
          stroke-linecap="round"
        />
        <!-- Blinking cyan writing cursor -->
        <rect
          class="illu-cursor"
          x="130"
          y="135.5"
          width="2.2"
          height="9.5"
          rx="1.1"
          fill="var(--illu-accent)"
        />
      </g>

      <!-- Minimalist fountain pen resting on the bottom-left desk edge -->
      <g class="illu-pen-group" transform="translate(56, 155) rotate(-18)">
        <path
          d="M -20 0 H 12 L 22 3.2 L 12 6.4 H -20 C -22 6.4 -23 5 -23 3.2 C -23 1.4 -22 0 -20 0 Z"
          fill="var(--illu-paper-top)"
          stroke="var(--illu-ink)"
          stroke-width="1.6"
          stroke-linejoin="round"
        />
        <rect x="-10" y="0.7" width="6.5" height="5" rx="0.8" fill="var(--illu-accent)" />
        <line x1="12" y1="0.4" x2="12" y2="6" stroke="var(--illu-ink)" stroke-width="1.3" />
        <line x1="15.5" y1="3.2" x2="21.5" y2="3.2" stroke="var(--illu-accent)" stroke-width="1.2" stroke-linecap="round" />
      </g>

      <!-- Studio Cat Mascot (seated beside the manuscript) -->
      <g class="illu-cat-root">
        <!-- Swaying tail behind the body -->
        <g class="illu-cat-tail">
          <path
            d="M 229 156 C 249 156, 264 143, 259 124 C 256 113, 261 106, 266 107 C 270 108, 271 113, 268 119 C 266 123, 269 133, 265 144 C 260 157, 246 165, 228 164 Z"
            fill="url(#emptyCatGrad)"
            stroke="var(--illu-ink)"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </g>

        <!-- Breathing seated torso -->
        <g class="illu-cat-body">
          <path
            d="M 181 166.5 C 176 144, 184 118, 207 117 C 231 116, 240 140, 236 166.5 Z"
            fill="url(#emptyCatGrad)"
            stroke="var(--illu-ink)"
            stroke-width="1.8"
            stroke-linejoin="round"
          />
          <!-- Soft side body shadow for volume -->
          <path
            d="M 223 123 C 232 132, 235 149, 233 165 H 222 C 225 150, 224 134, 223 123 Z"
            fill="var(--illu-cat-shade)"
          />
          <!-- Brand cyan collar + charm -->
          <path
            d="M 189 120 Q 207 127.5 225 120"
            stroke="var(--illu-accent)"
            stroke-width="3.6"
            stroke-linecap="round"
            fill="none"
          />
          <circle
            cx="207"
            cy="127"
            r="3.2"
            fill="var(--illu-paper-top)"
            stroke="var(--illu-accent)"
            stroke-width="1.6"
          />
        </g>

        <!-- Front paws (left paw gently resting on the edge of the sheet) -->
        <g class="illu-cat-paw-left">
          <path
            d="M 173 164.5 C 173 159.5 178 157.5 184 157.5 C 190 157.5 193 160 193 164.5 C 193 166.2 191.5 167 189.5 167 H 176.5 C 174.5 167 173 166.2 173 164.5 Z"
            fill="var(--illu-cat-top)"
            stroke="var(--illu-ink)"
            stroke-width="1.7"
            stroke-linejoin="round"
          />
          <line x1="179.5" y1="163" x2="179.5" y2="166.5" stroke="var(--illu-ink-muted)" stroke-width="1.2" stroke-linecap="round" />
          <line x1="184.5" y1="163" x2="184.5" y2="166.5" stroke="var(--illu-ink-muted)" stroke-width="1.2" stroke-linecap="round" />
        </g>
        <g class="illu-cat-paw-right">
          <path
            d="M 205 164.5 C 205 159.5 209 157.5 215 157.5 C 221 157.5 224 160 224 164.5 C 224 166.2 222.5 167 220.5 167 H 208.5 C 206.5 167 205 166.2 205 164.5 Z"
            fill="var(--illu-cat-top)"
            stroke="var(--illu-ink)"
            stroke-width="1.7"
            stroke-linejoin="round"
          />
          <line x1="211.5" y1="163" x2="211.5" y2="166.5" stroke="var(--illu-ink-muted)" stroke-width="1.2" stroke-linecap="round" />
          <line x1="216.5" y1="163" x2="216.5" y2="166.5" stroke="var(--illu-ink-muted)" stroke-width="1.2" stroke-linecap="round" />
        </g>

        <!-- Head group (subtle breathing tilt) -->
        <g class="illu-cat-head">
          <!-- Left ear -->
          <g class="illu-cat-ear-left">
            <path
              d="M 181 86 L 179 62.5 C 178.9 59.8 182.1 58.6 184 60.5 L 199 74.5 Z"
              fill="var(--illu-cat-top)"
              stroke="var(--illu-ink)"
              stroke-width="1.8"
              stroke-linejoin="round"
            />
            <path d="M 183.8 79.5 L 182.8 66.5 L 193 75.5 Z" fill="var(--illu-accent-soft)" />
          </g>

          <!-- Right ear (occasional curious flick) -->
          <g class="illu-cat-ear-right">
            <path
              d="M 215 74.5 L 230 60.5 C 231.9 58.6 235.1 59.8 235 62.5 L 233 86 Z"
              fill="var(--illu-cat-top)"
              stroke="var(--illu-ink)"
              stroke-width="1.8"
              stroke-linejoin="round"
            />
            <path d="M 221 75.5 L 231.2 66.5 L 230.2 79.5 Z" fill="var(--illu-accent-soft)" />
          </g>

          <!-- Head silhouette -->
          <path
            d="M 178.5 97.5 C 178.5 79.5 191.5 72.5 207 72.5 C 222.5 72.5 235.5 79.5 235.5 97.5 C 235.5 114.5 223 122 207 122 C 191 122 178.5 114.5 178.5 97.5 Z"
            fill="url(#emptyCatGrad)"
            stroke="var(--illu-ink)"
            stroke-width="1.8"
            stroke-linejoin="round"
          />

          <!-- Subtle forehead tabby ticks (minimal editorial detail) -->
          <path
            d="M 207 73.5 V 79 M 202 74.5 L 203.2 78.8 M 212 74.5 L 210.8 78.8"
            stroke="var(--illu-ink-muted)"
            stroke-width="1.4"
            stroke-linecap="round"
          />

          <!-- Soft cheek blush -->
          <ellipse cx="187.5" cy="104" rx="4" ry="2" fill="var(--illu-blush)" />
          <ellipse cx="226.5" cy="104" rx="4" ry="2" fill="var(--illu-blush)" />

          <!-- Normal blinking eyes with live cursor tracking -->
          <g class="illu-eyes-open">
            <g class="illu-eye-blink">
              <g :transform="`translate(${pupilOffset.x}, ${pupilOffset.y})`">
                <ellipse cx="195.5" cy="97.5" rx="3.1" ry="3.7" fill="var(--illu-ink)" />
                <circle cx="196.6" cy="96.1" r="1.1" fill="#FFFFFF" />
                <ellipse cx="218.5" cy="97.5" rx="3.1" ry="3.7" fill="var(--illu-ink)" />
                <circle cx="219.6" cy="96.1" r="1.1" fill="#FFFFFF" />
              </g>
            </g>
          </g>

          <!-- Happy crescent eyes shown on hover -->
          <g class="illu-eyes-happy" stroke="var(--illu-ink)" stroke-width="2" stroke-linecap="round" fill="none">
            <path d="M 191 98.5 Q 195.5 93 200 98.5" />
            <path d="M 214 98.5 Q 218.5 93 223 98.5" />
          </g>

          <!-- Nose & gentle smile -->
          <path d="M 204.8 102.2 Q 207 101.4 209.2 102.2 L 207 104.7 Z" fill="var(--illu-ink)" />
          <path
            d="M 202.2 106.4 Q 204.6 109.2 207 106.4 Q 209.4 109.2 211.8 106.4"
            stroke="var(--illu-ink)"
            stroke-width="1.5"
            stroke-linecap="round"
            fill="none"
          />

          <!-- Whiskers -->
          <g stroke="var(--illu-ink-muted)" stroke-width="1.2" stroke-linecap="round">
            <line x1="170.5" y1="97" x2="181.5" y2="99" />
            <line x1="169.5" y1="103.5" x2="181.5" y2="103.5" />
            <line x1="232.5" y1="99" x2="243.5" y2="97" />
            <line x1="232.5" y1="103.5" x2="244.5" y2="103.5" />
          </g>
        </g>

        <!-- Minimal hover delight bubble: seamless speech pill with Markdown M -->
        <g class="illu-hover-note">
          <path
            d="M 249 46 H 257 C 263.1 46 268 50.9 268 57 C 268 63.1 263.1 68 257 68 H 248.8 L 241.5 72 L 243.8 66.2 C 240.3 64.3 238 60.9 238 57 C 238 50.9 242.9 46 249 46 Z"
            fill="var(--illu-paper-top)"
            stroke="var(--illu-accent)"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
          <path
            d="M 248.2 60.6 V 53.4 L 253 57.9 L 257.8 53.4 V 60.6"
            stroke="var(--illu-accent)"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
            fill="none"
          />
        </g>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.empty-illustration-stage {
  --illu-ink: #1E293B;
  --illu-ink-muted: #94A3B8;
  --illu-accent: #00B8C9;
  --illu-accent-mid: #7EE2EC;
  --illu-accent-soft: #DCF7FA;
  --illu-paper-top: #FFFFFF;
  --illu-paper-bottom: #F8FAFC;
  --illu-paper-back: #F1F5F9;
  --illu-line-muted: #CBD5E1;
  --illu-cat-top: #FFFFFF;
  --illu-cat-bottom: #F4F7FA;
  --illu-cat-shade: rgba(148, 163, 184, 0.16);
  --illu-blush: rgba(0, 184, 201, 0.18);
  --illu-desk-line: #CBD5E1;
  --illu-ground-shadow: rgba(15, 23, 42, 0.055);
  --illu-halo-core: rgba(0, 184, 201, 0.11);
  --illu-halo-mid: rgba(0, 184, 201, 0.03);
  --illu-halo-edge: rgba(0, 184, 201, 0);

  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 272px;
  height: 170px;
  margin-bottom: 2px;
  cursor: pointer;
  user-select: none;
  animation: illu-stage-enter 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.empty-illustration-svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

/* Ambient halo breathing */
.illu-halo {
  transform-origin: 164px 116px;
  animation: illu-halo-breathe 5.2s ease-in-out infinite;
}

/* Flowing dashed flight arc */
.illu-flight-trail {
  animation: illu-trail-flow 2.8s linear infinite;
}

/* Paper plane gliding gently */
.illu-plane-group {
  transform-origin: 174px 38px;
  animation: illu-plane-glide 4.2s ease-in-out infinite;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.empty-illustration-stage.is-hovered .illu-plane-group {
  animation-duration: 2.4s;
}

/* Self-writing Markdown strokes */
.illu-text-line {
  stroke-dasharray: 96;
  stroke-dashoffset: 0;
}

.illu-text-line.line-1 {
  animation: illu-write-1 6.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

.illu-text-line.line-2 {
  animation: illu-write-2 6.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

.illu-text-line.line-3 {
  animation: illu-write-3 6.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

.illu-text-line.line-4 {
  animation: illu-write-4 6.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

/* Blinking caret */
.illu-cursor {
  animation: illu-caret-blink 1.15s steps(2, start) infinite;
}

/* Subtle pen tilt on hover */
.illu-pen-group {
  transform-box: fill-box;
  transform-origin: center;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.empty-illustration-stage.is-hovered .illu-pen-group {
  transform: translate(56px, 153px) rotate(-13deg);
}

/* Cat breathing, tail sway, ear flick, and eye blink */
.illu-cat-tail {
  transform-origin: 229px 158px;
  animation: illu-tail-sway 3.8s ease-in-out infinite;
}

.empty-illustration-stage.is-hovered .illu-cat-tail {
  animation-duration: 1.9s;
}

.illu-cat-body {
  transform-origin: 207px 166px;
  animation: illu-cat-breathe 4.4s ease-in-out infinite;
}

.illu-cat-head {
  transform-origin: 207px 120px;
  animation: illu-head-tilt 5.6s ease-in-out infinite;
}

.illu-cat-ear-right {
  transform-origin: 224px 80px;
  animation: illu-ear-flick 5.4s ease-in-out infinite;
}

.illu-eye-blink {
  transform-origin: 207px 97.5px;
  animation: illu-blink 4.8s ease-in-out infinite;
}

.illu-eyes-open {
  opacity: 1;
  transition: opacity 0.16s ease;
}

.illu-eyes-happy {
  opacity: 0;
  transition: opacity 0.16s ease;
}

.empty-illustration-stage.is-hovered .illu-eyes-open {
  opacity: 0;
}

.empty-illustration-stage.is-hovered .illu-eyes-happy {
  opacity: 1;
}

/* Hover Markdown thought bubble */
.illu-hover-note {
  transform-origin: 245px 68px;
  opacity: 0;
  transform: translateY(4px) scale(0.84);
  transition: opacity 0.22s ease, transform 0.28s cubic-bezier(0.22, 1.32, 0.36, 1);
}

.empty-illustration-stage.is-hovered .illu-hover-note {
  opacity: 1;
  transform: translateY(0) scale(1);
}

@keyframes illu-stage-enter {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes illu-halo-breathe {
  0%, 100% {
    transform: scale(1);
    opacity: 0.78;
  }
  50% {
    transform: scale(1.05);
    opacity: 1;
  }
}

@keyframes illu-trail-flow {
  from {
    stroke-dashoffset: 19;
  }
  to {
    stroke-dashoffset: 0;
  }
}

@keyframes illu-plane-glide {
  0%, 100% {
    transform: translate(0px, 0px) rotate(0deg);
  }
  50% {
    transform: translate(4px, -6px) rotate(3deg);
  }
}

@keyframes illu-tail-sway {
  0%, 100% {
    transform: rotate(-4deg);
  }
  50% {
    transform: rotate(7deg);
  }
}

@keyframes illu-cat-breathe {
  0%, 100% {
    transform: scaleY(1) scaleX(1);
  }
  50% {
    transform: scaleY(1.022) scaleX(0.992);
  }
}

@keyframes illu-head-tilt {
  0%, 100% {
    transform: translateY(0px) rotate(-1.5deg);
  }
  50% {
    transform: translateY(-1.4px) rotate(1.8deg);
  }
}

@keyframes illu-ear-flick {
  0%, 76%, 86%, 100% {
    transform: rotate(0deg);
  }
  80% {
    transform: rotate(9deg);
  }
  83% {
    transform: rotate(-2deg);
  }
}

@keyframes illu-blink {
  0%, 44%, 48%, 92%, 96%, 100% {
    transform: scaleY(1);
  }
  46%, 94% {
    transform: scaleY(0.08);
  }
}

@keyframes illu-caret-blink {
  0%, 49% {
    opacity: 1;
  }
  50%, 100% {
    opacity: 0;
  }
}

@keyframes illu-write-1 {
  0%, 4% { stroke-dashoffset: 96; }
  16%, 86% { stroke-dashoffset: 0; }
  96%, 100% { stroke-dashoffset: 96; }
}

@keyframes illu-write-2 {
  0%, 14% { stroke-dashoffset: 96; }
  28%, 86% { stroke-dashoffset: 0; }
  96%, 100% { stroke-dashoffset: 96; }
}

@keyframes illu-write-3 {
  0%, 26% { stroke-dashoffset: 96; }
  40%, 86% { stroke-dashoffset: 0; }
  96%, 100% { stroke-dashoffset: 96; }
}

@keyframes illu-write-4 {
  0%, 38% { stroke-dashoffset: 96; }
  50%, 86% { stroke-dashoffset: 0; }
  96%, 100% { stroke-dashoffset: 96; }
}

/* Native Dark Mode Palette */
html.dark .empty-illustration-stage,
html[data-color-mode="dark"] .empty-illustration-stage {
  --illu-ink: #CBD5E1;
  --illu-ink-muted: #64748B;
  --illu-accent: #1FD1E0;
  --illu-accent-mid: #164E63;
  --illu-accent-soft: #133B46;
  --illu-paper-top: #1E2433;
  --illu-paper-bottom: #181D29;
  --illu-paper-back: #141824;
  --illu-line-muted: #334155;
  --illu-cat-top: #232A3B;
  --illu-cat-bottom: #1B2130;
  --illu-cat-shade: rgba(10, 14, 24, 0.42);
  --illu-blush: rgba(31, 209, 224, 0.22);
  --illu-desk-line: rgba(148, 163, 184, 0.24);
  --illu-ground-shadow: rgba(0, 0, 0, 0.38);
  --illu-halo-core: rgba(31, 209, 224, 0.14);
  --illu-halo-mid: rgba(31, 209, 224, 0.04);
  --illu-halo-edge: rgba(31, 209, 224, 0);
}

@media (prefers-reduced-motion: reduce) {
  .empty-illustration-stage,
  .illu-halo,
  .illu-flight-trail,
  .illu-plane-group,
  .illu-text-line,
  .illu-cursor,
  .illu-cat-tail,
  .illu-cat-body,
  .illu-cat-head,
  .illu-cat-ear-right,
  .illu-eye-blink {
    animation: none !important;
  }

  .illu-text-line {
    stroke-dashoffset: 0 !important;
  }
}
</style>
