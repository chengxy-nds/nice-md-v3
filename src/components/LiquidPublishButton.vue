<template>
  <button
    ref="btnRef"
    type="button"
    class="pipe-water-btn"
    :class="{
      'has-water': hasWater,
      'is-publishing': status === 'publishing',
      'is-done': status === 'done',
      'is-disabled': disabled && status === 'idle'
    }"
    :style="{
      height,
      borderRadius
    }"
    :disabled="disabled || status === 'publishing'"
    :aria-busy="status === 'publishing' ? 'true' : undefined"
    @click="handleClick"
  >
    <!-- WebGL 翡翠海蓝水管水流层 -->
    <canvas ref="canvasRef" class="pipe-canvas" aria-hidden="true"></canvas>

    <!-- 满管完成瞬间向右扫过的清亮高光 -->
    <div class="finish-sweep" aria-hidden="true"></div>

    <!-- 按钮文案与状态图标层 -->
    <span class="btn-content">
      <!-- 发布中旋转图标 -->
      <span v-if="status === 'publishing'" class="icon-spinner" aria-hidden="true"></span>

      <!-- 完成态一笔勾勒对勾 -->
      <svg
        v-else-if="status === 'done'"
        class="icon-check"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M4.2 10.4L8.1 14.3L15.8 6.2"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>

      <!-- 主文案（支持直接传 label 或用默认插槽自定义） -->
      <span class="btn-label">
        <slot>{{ label }}</slot>
      </span>

      <!-- 发布中丝滑同步的等宽百分比胶囊 -->
      <span v-if="status === 'publishing' && showPercent" class="btn-percent">
        {{ displayPercent }}%
      </span>

      <!-- 空闲态右侧箭头 -->
      <svg
        v-if="status === 'idle'"
        class="icon-arrow"
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3.33 8H12.67M12.67 8L8.67 4M12.67 8L8.67 12"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </span>

    <!-- 外层玻璃圆管反光罩 -->
    <div class="pipe-glass-shell" aria-hidden="true"></div>
  </button>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
  /** 当前进度 0 ~ 100 */
  progress: {
    type: Number,
    default: 0
  },
  /** 按钮状态：'idle' | 'publishing' | 'done' */
  status: {
    type: String,
    default: 'idle',
    validator: (v) => ['idle', 'publishing', 'done'].includes(v)
  },
  /** 按钮显示文案 */
  label: {
    type: String,
    default: '一键发布'
  },
  /** 空闲态是否禁用（例如未选择渠道时） */
  disabled: {
    type: Boolean,
    default: false
  },
  /** 发布中是否显示百分比胶囊 */
  showPercent: {
    type: Boolean,
    default: true
  },
  /** 按钮高度 */
  height: {
    type: String,
    default: '50px'
  },
  /** 按钮圆角 */
  borderRadius: {
    type: String,
    default: '12px'
  }
})

const emit = defineEmits(['click', 'reach-full'])

const btnRef = ref(null)
const canvasRef = ref(null)
const hasWater = ref(false)
const displayPercent = ref(0)

// ================= WebGL 着色器（翡翠海蓝配色） =================
const VERT_SRC = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`

const FRAG_SRC = `
  precision highp float;

  varying vec2 vUv;

  uniform vec2  uRes;
  uniform float uTime;
  uniform float uFlowX;
  uniform float uBaseX;
  uniform float uEdgeFactor;
  uniform float uSurge;

  // 翡翠海蓝五层水体色彩
  const vec3 COL_SHADOW    = vec3(0.025, 0.135, 0.285); // 深宝石海蓝
  const vec3 COL_BASE      = vec3(0.035, 0.410, 0.475); // 浓郁海青
  const vec3 COL_STREAM_A  = vec3(0.055, 0.735, 0.605); // 清透翡翠绿
  const vec3 COL_STREAM_B  = vec3(0.090, 0.765, 0.925); // 明亮天水蓝
  const vec3 COL_HIGHLIGHT = vec3(0.520, 0.965, 0.920); // 冰薄荷高光

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float pipeFrontX(float y) {
    float ny = y / uRes.y;
    float gravityLead = (0.45 - ny) * (11.0 + uSurge * 8.0);
    float distCore = (ny - 0.42) * 2.0;
    float pressureNose = (1.0 - clamp(distCore * distCore, 0.0, 1.0)) * (8.5 + uSurge * 7.0);
    float rollWave =
      sin(ny * 5.8 - uFlowX * 0.048) * (2.6 + uSurge * 2.2) +
      cos(ny * 9.5 + uFlowX * 0.032) * (1.2 + uSurge * 1.1);
    return uBaseX + (gravityLead + pressureNose + rollWave) * uEdgeFactor;
  }

  vec3 pipeFlowLayers(vec2 p) {
    float ny = p.y / uRes.y;
    float wallLag = pow(abs(ny - 0.5) * 2.0, 2.0) * 28.0;

    float qx1 = p.x - uFlowX + wallLag;
    float bend1 = sin(qx1 * 0.020) * 3.2 + cos(qx1 * 0.036 - uTime * 1.4) * 1.4;
    float mainStream = vnoise(vec2(qx1 * 0.011, (p.y + bend1) * 0.088));

    float qx2 = p.x - uFlowX * 1.48 + wallLag * 1.35;
    float bend2 = sin(qx2 * 0.026 + 1.5) * 2.4;
    float fastStream = vnoise(vec2(qx2 * 0.018, (p.y - bend2) * 0.145) + vec2(4.7, 1.9));

    float qx3 = p.x - uFlowX * 1.95 + wallLag * 1.55;
    float fineStream = vnoise(vec2(qx3 * 0.028, (p.y + bend2 * 0.5) * 0.23) + vec2(9.2, 5.4));

    return vec3(mainStream, fastStream, fineStream);
  }

  float waterSurfaceHeight(vec2 p, vec3 streams) {
    float sdf = p.x - pipeFrontX(p.y);
    float inside = max(-sdf, 0.0);
    float noseDome = pow(clamp(1.0 - exp(-inside * 0.20), 0.0, 1.0) + 0.0001, 0.56);
    float flowRipple = (streams.x * 0.5 + streams.y * 0.35 + streams.z * 0.15 - 0.5) * 0.42;
    return noseDome * 1.35 + noseDome * flowRipple;
  }

  vec2 glidingBubbles(vec2 p, vec2 cell, float speedMul, float density, float maxR) {
    float ny = p.y / uRes.y;
    float wallLag = pow(abs(ny - 0.5) * 2.0, 2.0) * 18.0;
    vec2 pos = vec2(p.x - uFlowX * speedMul + wallLag, p.y - uTime * 4.5);
    vec2 uv = pos / cell;
    vec2 id = floor(uv);
    vec2 gv = fract(uv) - 0.5;

    float rnd = hash21(id);
    if (rnd > density) return vec2(0.0);

    vec2 ctr = vec2(
      (hash21(id + 13.7) - 0.5) * 0.56,
      (hash21(id + 29.3) - 0.5) * 0.50 + sin(uTime * 3.5 + rnd * 18.0) * 0.05
    );
    vec2 d = (gv - ctr) * cell;
    d.x *= 0.80;

    float r = mix(0.85, maxR, hash21(id + 7.1));
    float dist = length(d);
    if (dist > r) return vec2(0.0);

    float rim  = smoothstep(r * 0.32, r * 0.96, dist) * smoothstep(r, r * 0.76, dist);
    float spec = smoothstep(r * 0.46, 0.0, length(d - vec2(-r * 0.30, r * 0.32)));
    return vec2(rim * 0.78, spec * 1.2);
  }

  void main() {
    vec2 p = vUv * uRes;
    float ny = vUv.y;

    float frontX = pipeFrontX(p.y);
    float sdf = p.x - frontX;

    if (sdf > 12.0) {
      gl_FragColor = vec4(0.0);
      return;
    }

    float contactShadow = exp(-max(sdf, 0.0) * 0.45) * 0.48 * uEdgeFactor;
    float frontLeak     = exp(-max(sdf, 0.0) * 0.50) * 0.18 * uEdgeFactor;
    float mask = smoothstep(0.9, -0.9, sdf);

    vec3 waterCol = vec3(0.0);
    if (mask > 0.001) {
      vec3 streams = pipeFlowLayers(p);

      float e = 1.3;
      vec3 sL = pipeFlowLayers(p - vec2(e, 0.0));
      vec3 sR = pipeFlowLayers(p + vec2(e, 0.0));
      vec3 sD = pipeFlowLayers(p - vec2(0.0, e));
      vec3 sU = pipeFlowLayers(p + vec2(0.0, e));
      float hL = waterSurfaceHeight(p - vec2(e, 0.0), sL);
      float hR = waterSurfaceHeight(p + vec2(e, 0.0), sR);
      float hD = waterSurfaceHeight(p - vec2(0.0, e), sD);
      float hU = waterSurfaceHeight(p + vec2(0.0, e), sU);
      vec3 N = normalize(vec3((hL - hR) * 1.9, (hD - hU) * 1.9, 1.0));
      vec3 V = vec3(0.0, 0.0, 1.0);

      float cylCenter = 1.0 - pow(abs(ny - 0.5) * 2.0, 2.2);
      float xProg = clamp(p.x / max(uRes.x, 1.0), 0.0, 1.0);

      vec3 baseHorizontal = mix(COL_SHADOW * 1.15, COL_BASE, 0.35 + 0.65 * xProg);
      vec3 col = mix(COL_SHADOW, baseHorizontal, 0.28 + 0.72 * cylCenter);

      float ribbonA = smoothstep(0.30, 0.76, streams.x) * (0.48 + 0.52 * cylCenter);
      float coreBand = exp(-pow((ny - 0.48) * 2.35, 2.0));
      float ribbonB = smoothstep(0.38, 0.82, streams.y) * (0.35 + 0.65 * coreBand);
      float ribbonFine = smoothstep(0.54, 0.88, streams.z) * (0.35 + 0.65 * coreBand);

      float weightA = ribbonA * mix(0.62, 0.44, xProg);
      float weightB = ribbonB * mix(0.38, 0.74, xProg);

      col = mix(col, COL_STREAM_A, weightA);
      col = mix(col, COL_STREAM_B, weightB);

      float trough = smoothstep(0.42, 0.14, streams.x * 0.65 + streams.y * 0.35);
      col = mix(col, COL_SHADOW, trough * 0.48);

      col += COL_HIGHLIGHT * (ribbonB * 0.13 + ribbonFine * 0.17);

      // 透明圆管底部透镜聚焦亮带 + 顶部清透窄反光
      float bottomLens = smoothstep(0.02, 0.16, ny) * smoothstep(0.36, 0.15, ny);
      float bottomFlow = 0.55 + 0.45 * smoothstep(0.26, 0.78, streams.y * 0.6 + streams.z * 0.4);
      col += mix(COL_STREAM_B, COL_HIGHLIGHT, 0.58) * bottomLens * bottomFlow * 0.46;

      float topReflection = smoothstep(0.81, 0.89, ny) * smoothstep(0.96, 0.89, ny);
      float topShimmer = 0.62 + 0.38 * smoothstep(0.35, 0.78, streams.x);
      col += mix(COL_HIGHLIGHT, vec3(1.0), 0.55) * topReflection * topShimmer * 0.36;

      // 顺流滑行气泡 + 水头后方充气微泡
      vec2 bFast = glidingBubbles(p, vec2(44.0, 20.0), 1.65, 0.24, 2.3);
      vec2 bTiny = glidingBubbles(p + vec2(17.0, 9.0), vec2(26.0, 14.0), 1.25, 0.18, 1.4);
      float noseZone = exp(-max(-sdf, 0.0) * 0.065) * uEdgeFactor;
      vec2 bNose = glidingBubbles(p + vec2(5.0, 3.0), vec2(14.0, 10.0), 0.72, 0.48 * noseZone, 1.65);

      float insideFade = clamp(-sdf / 6.0, 0.0, 1.0);
      col += COL_HIGHLIGHT * (bFast.x * 0.55 + bTiny.x * 0.4 + bNose.x * 0.85) * insideFade * 0.42;
      col += vec3(1.0) * (bFast.y * 0.65 + bTiny.y * 0.45 + bNose.y * 0.95) * insideFade * 0.54;

      // 水头透明弯月面 + 湿润折光高光
      float edgeClear = 1.0 - exp(-max(-sdf, 0.0) * 0.16);
      vec3 emptyPipeBg = mix(vec3(0.055, 0.082, 0.125), vec3(0.095, 0.135, 0.195), ny);
      col = mix(emptyPipeBg, col, clamp(edgeClear * 0.88 + 0.12, 0.0, 1.0));

      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
      vec3 L1 = normalize(vec3(-0.25, 0.72, 0.65));
      vec3 H1 = normalize(L1 + V);
      float spec1 = pow(max(dot(N, H1), 0.0), 95.0) * 0.95;

      vec3 L2 = normalize(vec3(0.62, 0.45, 0.64));
      vec3 H2 = normalize(L2 + V);
      float spec2 = pow(max(dot(N, H2), 0.0), 125.0) * 1.15;

      float noseRim  = exp(-max(-sdf, 0.0) * 0.36) * 0.44 * uEdgeFactor;
      float noseFoam = exp(-max(-sdf, 0.0) * 0.11) * (0.14 + 0.16 * streams.z) * uEdgeFactor;

      col += COL_HIGHLIGHT * (noseRim + noseFoam + fresnel * 0.36);
      col += vec3(1.0) * (spec1 + spec2);

      waterCol = col / (vec3(1.0) + col * 0.12);
    }

    float outAlpha = clamp(mask + contactShadow + frontLeak, 0.0, 1.0);
    vec3 outerTint = mix(
      vec3(0.01, 0.03, 0.06),
      COL_HIGHLIGHT,
      frontLeak / max(contactShadow + frontLeak, 0.001)
    );
    vec3 finalRgb = mix(outerTint, waterCol, mask);

    gl_FragColor = vec4(finalRgb * outAlpha, outAlpha);
  }
`

// ================= 运行时状态与 WebGL 实例 =================
let gl = null
let program = null
let quadBuffer = null
let uniforms = null
let ro = null
let rafId = null
let resetTimer = null

let btnWidth = 0
let btnHeight = 0
let target = 0
let current = 0
let flowX = 0
let flowSpeed = 75
let surge = 0
let time = 0
let lastTs = 0
let fullNotified = false

function initGL() {
  const canvas = canvasRef.value
  if (!canvas) return

  gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    powerPreference: 'high-performance'
  })
  if (!gl) return

  const compile = (type, src) => {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, src)
    gl.compileShader(shader)
    return shader
  }

  const vs = compile(gl.VERTEX_SHADER, VERT_SRC)
  const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC)

  program = gl.createProgram()
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)

  gl.deleteShader(vs)
  gl.deleteShader(fs)

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    program = null
    gl = null
    return
  }

  gl.useProgram(program)

  quadBuffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

  const aPos = gl.getAttribLocation(program, 'aPos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

  uniforms = {
    res:        gl.getUniformLocation(program, 'uRes'),
    time:       gl.getUniformLocation(program, 'uTime'),
    flowX:      gl.getUniformLocation(program, 'uFlowX'),
    baseX:      gl.getUniformLocation(program, 'uBaseX'),
    edgeFactor: gl.getUniformLocation(program, 'uEdgeFactor'),
    surge:      gl.getUniformLocation(program, 'uSurge')
  }

  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
}

function resize() {
  const btn = btnRef.value
  const canvas = canvasRef.value
  if (!btn || !canvas) return

  const rect = btn.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  btnWidth = rect.width
  btnHeight = rect.height
  canvas.width = Math.round(rect.width * dpr)
  canvas.height = Math.round(rect.height * dpr)

  if (gl) {
    gl.viewport(0, 0, canvas.width, canvas.height)
    if (current > 0) render()
  }
}

function render() {
  if (!gl || !uniforms || btnWidth <= 0 || btnHeight <= 0) return

  const edgeFactor = Math.min(1, current * 9.0) * Math.min(1, (1 - current) * 9.0)
  const baseX = current * (btnWidth + 24) - 12

  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)

  gl.uniform2f(uniforms.res, btnWidth, btnHeight)
  gl.uniform1f(uniforms.time, time)
  gl.uniform1f(uniforms.flowX, flowX)
  gl.uniform1f(uniforms.baseX, baseX)
  gl.uniform1f(uniforms.edgeFactor, edgeFactor)
  gl.uniform1f(uniforms.surge, surge)

  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
}

function update(dt) {
  time += dt

  const prev = current
  const diff = target - current
  current += diff * (1 - Math.exp(-4.8 * dt))
  if (Math.abs(target - current) < 0.0004) current = target

  const instVel = Math.max(0, (current - prev) / Math.max(dt, 0.001))
  const isDone = target === 1 && current >= 0.994

  // 推进时加速涌流，等待接口时自然匀速流动，满管后转为轻柔缓流
  const desiredSpeed = isDone ? 58.0 : (108.0 + Math.min(instVel * 320.0, 180.0))
  flowSpeed += (desiredSpeed - flowSpeed) * (1 - Math.exp(-4.5 * dt))
  flowX += flowSpeed * dt

  const desiredSurge = Math.min(1.0, instVel * 2.2)
  surge += (desiredSurge - surge) * (1 - Math.exp(-6.0 * dt))

  displayPercent.value = Math.round(current * 100)

  if (isDone && !fullNotified) {
    fullNotified = true
    emit('reach-full')
  }
}

function startLoop() {
  if (rafId || !gl) return
  lastTs = performance.now()

  const tick = (now) => {
    const dt = Math.min((now - lastTs) / 1000, 0.05)
    lastTs = now
    update(dt)
    render()

    if (target === 0 && current < 0.001) {
      current = 0
      displayPercent.value = 0
      hasWater.value = false
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      stopLoop()
      return
    }
    rafId = requestAnimationFrame(tick)
  }

  rafId = requestAnimationFrame(tick)
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
}

function syncFromProps(instant = false) {
  clearTimeout(resetTimer)

  if (props.status === 'idle' && props.progress <= 0) {
    // 空闲复位：柔和淡出后再清空画布，避免水流倒退
    hasWater.value = false
    resetTimer = setTimeout(() => {
      target = 0
      current = 0
      surge = 0
      displayPercent.value = 0
      fullNotified = false
      stopLoop()
      if (gl) {
        gl.clearColor(0, 0, 0, 0)
        gl.clear(gl.COLOR_BUFFER_BIT)
      }
    }, 320)
    return
  }

  const nextPercent = props.status === 'done' ? 100 : props.progress
  const next = Math.max(0, Math.min(1, nextPercent / 100))
  if (next < 1) fullNotified = false

  target = next
  if (instant || !gl) {
    current = next
    displayPercent.value = Math.round(next * 100)
    if (!gl && next >= 1 && !fullNotified) {
      fullNotified = true
      emit('reach-full')
    }
  }

  if (next > 0 || props.status !== 'idle') {
    hasWater.value = true
    startLoop()
  }
}

function handleClick(e) {
  if (props.disabled || props.status === 'publishing') return
  emit('click', e)
}

watch(
  () => [props.progress, props.status],
  () => syncFromProps(false)
)

onMounted(() => {
  initGL()
  resize()

  if (btnRef.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => resize())
    ro.observe(btnRef.value)
  }

  syncFromProps(true)
})

onBeforeUnmount(() => {
  clearTimeout(resetTimer)
  stopLoop()
  ro?.disconnect()

  if (gl) {
    if (quadBuffer) gl.deleteBuffer(quadBuffer)
    if (program) gl.deleteProgram(program)
    // 防止弹窗反复打开关闭导致 Chrome WebGL 上下文数量超限
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    gl = null
  }
})
</script>

<style scoped>
.pipe-water-btn {
  --glow-color: rgba(16, 185, 168, 0.44);
  position: relative;
  width: 100%;
  border: none;
  background: linear-gradient(180deg, #1a2333 0%, #111826 54%, #0c121d 100%);
  color: #ffffff;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.3px;
  cursor: pointer;
  overflow: hidden;
  isolation: isolate;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    inset 0 -2px 4px rgba(0, 0, 0, 0.38),
    0 6px 18px rgba(14, 21, 32, 0.22);
  transition:
    transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 0.45s ease,
    opacity 0.2s ease;
  -webkit-tap-highlight-color: transparent;
}

.pipe-water-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    inset 0 -2px 4px rgba(0, 0, 0, 0.38),
    0 10px 24px rgba(14, 21, 32, 0.28);
}

.pipe-water-btn:active:not(:disabled) {
  transform: scale(0.988);
}

.pipe-water-btn:disabled {
  cursor: default;
}

.pipe-water-btn.is-disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.pipe-water-btn.is-publishing,
.pipe-water-btn.is-done {
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.28),
    inset 0 -1.5px 3px rgba(0, 8, 18, 0.42),
    0 9px 26px -3px var(--glow-color);
}

.pipe-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 1;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.3s ease;
}

.pipe-water-btn.has-water .pipe-canvas {
  opacity: 1;
}

.pipe-glass-shell {
  position: absolute;
  inset: 0;
  z-index: 4;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.2) 0%,
    rgba(255, 255, 255, 0.04) 6%,
    rgba(255, 255, 255, 0) 16%,
    rgba(255, 255, 255, 0) 82%,
    rgba(0, 8, 18, 0.24) 100%
  );
  box-shadow:
    inset 0 1px 0.5px rgba(255, 255, 255, 0.32),
    inset 0 -1px 2px rgba(0, 8, 18, 0.4);
}

.finish-sweep {
  position: absolute;
  inset: 0;
  z-index: 3;
  pointer-events: none;
  background: linear-gradient(
    100deg,
    transparent 20%,
    rgba(240, 252, 255, 0.42) 50%,
    transparent 80%
  );
  transform: translateX(-130%);
}

.pipe-water-btn.is-done .finish-sweep {
  animation: sweepRight 0.8s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

@keyframes sweepRight {
  0% { transform: translateX(-130%); }
  100% { transform: translateX(130%); }
}

.btn-content {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  height: 100%;
  padding: 0 16px;
  text-shadow:
    0 1px 4px rgba(4, 14, 28, 0.68),
    0 0 12px rgba(4, 14, 28, 0.36);
}

.btn-percent {
  font-size: 12.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  min-width: 3.5ch;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(6, 18, 34, 0.34);
  border: 1px solid rgba(255, 255, 255, 0.26);
  backdrop-filter: blur(4px);
  text-align: center;
}

.icon-arrow {
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.pipe-water-btn:hover:not(:disabled) .icon-arrow {
  transform: translateX(3px);
}

.icon-spinner {
  width: 15px;
  height: 15px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: #ffffff;
  animation: spin 0.7s linear infinite;
}

.icon-check {
  width: 18px;
  height: 18px;
}

.icon-check path {
  stroke-dasharray: 24;
  stroke-dashoffset: 24;
  animation: drawCheck 0.42s cubic-bezier(0.22, 1, 0.36, 1) 0.05s forwards;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@keyframes drawCheck {
  to { stroke-dashoffset: 0; }
}

</style>

<style>
/* Dark mode (Warm Graphite): high-contrast warm alabaster CTA matching EasyMD primary buttons */
html.dark .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled),
html[data-color-mode="dark"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled) {
  background: linear-gradient(180deg, #F4F2EC 0%, #E5E2DA 100%);
  color: #161614;
  border: 1px solid rgba(255, 255, 255, 0.42);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.88),
    0 6px 18px rgba(0, 0, 0, 0.32);
}

html.dark .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled):hover:not(:disabled),
html[data-color-mode="dark"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled):hover:not(:disabled) {
  background: linear-gradient(180deg, #FAF9F5 0%, #ECEAE2 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.96),
    0 10px 24px rgba(0, 0, 0, 0.40);
}

html.dark .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled) .btn-content,
html[data-color-mode="dark"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled) .btn-content {
  text-shadow: none;
}

html.dark .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled) .pipe-glass-shell,
html[data-color-mode="dark"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled) .pipe-glass-shell {
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.36) 0%,
    rgba(255, 255, 255, 0) 24%,
    rgba(0, 0, 0, 0.04) 100%
  );
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65);
}

html.dark .pipe-water-btn.is-disabled,
html[data-color-mode="dark"] .pipe-water-btn.is-disabled {
  background: linear-gradient(180deg, #3A3A36 0%, #32322F 100%);
  color: #A6A39B;
  border: 1px solid rgba(255, 255, 255, 0.11);
  box-shadow: none;
  opacity: 0.88;
}

html.dark .pipe-water-btn.is-disabled .btn-content,
html[data-color-mode="dark"] .pipe-water-btn.is-disabled .btn-content {
  text-shadow: none;
}

html.dark .pipe-water-btn.is-disabled .pipe-glass-shell,
html[data-color-mode="dark"] .pipe-water-btn.is-disabled .pipe-glass-shell {
  background: none;
  box-shadow: none;
}

/* IDEA Dark mode: JetBrains New UI crisp blue CTA */
html.dark[data-dark-style="idea"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled),
html[data-color-mode="dark"][data-dark-style="idea"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled) {
  background: linear-gradient(180deg, #4382F6 0%, #3574F0 100%);
  color: #FFFFFF;
  border: 1px solid rgba(114, 166, 255, 0.48);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.24),
    0 6px 18px rgba(20, 42, 92, 0.44);
}

html.dark[data-dark-style="idea"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled):hover:not(:disabled),
html[data-color-mode="dark"][data-dark-style="idea"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled):hover:not(:disabled) {
  background: linear-gradient(180deg, #548AF7 0%, #3D7BF2 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.32),
    0 10px 24px rgba(24, 52, 114, 0.52);
}

html.dark[data-dark-style="idea"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled) .btn-content,
html[data-color-mode="dark"][data-dark-style="idea"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled) .btn-content {
  text-shadow: 0 1px 2px rgba(10, 24, 58, 0.28);
}

html.dark[data-dark-style="idea"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled) .pipe-glass-shell,
html[data-color-mode="dark"][data-dark-style="idea"] .pipe-water-btn:not(.has-water):not(.is-publishing):not(.is-done):not(.is-disabled) .pipe-glass-shell {
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.18) 0%,
    rgba(255, 255, 255, 0) 20%,
    rgba(0, 10, 34, 0.10) 100%
  );
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
}

html.dark[data-dark-style="idea"] .pipe-water-btn.is-disabled,
html[data-color-mode="dark"][data-dark-style="idea"] .pipe-water-btn.is-disabled {
  background: linear-gradient(180deg, #393B41 0%, #323439 100%);
  color: #8E939E;
  border: 1px solid rgba(255, 255, 255, 0.10);
  box-shadow: none;
  opacity: 0.88;
}
</style>
