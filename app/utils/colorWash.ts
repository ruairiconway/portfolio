/**
 * WebGL renderer for the watercolour background transition (<ColorWash>,
 * useColorWash). Draws one full-screen shader that spreads a new colour over
 * the current background from several random points at once: uneven,
 * noise-shaped washes that bloom at slightly different times, merge where they
 * meet, and have darker pigment pooling at their edges and a little paper grain.
 *
 * Plain WebGL 1, no library. It only draws while a wash is animating.
 *
 * Starting a wash while another is still spreading copies the current frame
 * into the "from" texture, so the new wash spreads over exactly what's on
 * screen, with no jump.
 */
import { animate, type JSAnimation } from 'animejs'

export interface ColorWashOptions {
   /**
    * Where the washes start, in viewport pixels (up to 8). The first starts
    * immediately, the rest follow in turn. Defaults to `blobs` random points,
    * spread out across the screen.
    */
   origins?: { x: number; y: number }[]
   /** In ms. */
   duration?: number
}

export interface ColorWashRenderer {
   /**
    * Spread `to` (any CSS colour) over the screen, starting from `from` (or from
    * whatever is on screen, if a wash is already spreading). Resolves true once
    * it covers the screen, or false if another wash interrupted it.
    */
   wash: (from: string, to: string, options?: ColorWashOptions) => Promise<boolean>
   /** Hide the canvas, once the page's own background matches it. */
   hide: () => void
   destroy: () => void
}

// Tuning. Edit these to change the look.
const LOOK = {
   duration: 2000, // ms, unless the caller passes one
   ease: 'out(3)',
   noise: 0.4, // how irregular the wash's shape is (0 is a circle)
   edgeSoftness: 0, // the base width of the wash's soft edge
   pigment: 0.2, // how much darker the colour gets where it pools at the edge (0 to turn off)
   pigmentWidth: 0.25, // how far in from the edge the pooling reaches
   grain: 0, // paper grain inside the pooled edge (0 to turn off)
   flow: 0, // how fast the wash's shape drifts as it spreads
   blobs: 1, // how many washes spread at once, from random points (1 to 8)
   stagger: 0.3, // how late the last wash starts, as a fraction of the duration
   sizeVariance: 0.3, // how much faster or slower each wash spreads than the first (0 for all the same)
   merge: 0.15, // how softly washes blend where they meet (0 for a hard crease)
   maxPixelRatio: 1, // the effect is soft, so full retina resolution isn't needed
}

const VERTEX = /* glsl */ `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
   vUv = aPos * 0.5 + 0.5;
   gl_Position = vec4(aPos, 0.0, 1.0);
}`

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform sampler2D uFrom; // what's on screen when the wash starts
uniform vec3 uTo;        // the new colour
uniform float uProgress; // 0 to 1
uniform float uReach;    // how far a wash spreads by the end (the first covers the whole screen)
uniform float uStart;    // how far behind its origin each wash's front starts, so nothing shows at 0
uniform float uAspect;   // width / height

// Each wash: xy = origin (x scaled by the aspect, bottom-left origin),
// z = when it starts (0 to 1 of the progress), w = how fast it spreads.
#define MAX_BLOBS 8
uniform vec4 uBlobs[MAX_BLOBS];
uniform int uBlobCount;
uniform float uMerge;
uniform float uTime;     // seconds since the wash started
uniform float uSeed;     // a new shape for every wash

uniform float uNoise;
uniform float uEdgeSoftness;
uniform float uPigment;
uniform float uPigmentWidth;
uniform float uGrain;
uniform float uFlow;

float hash(vec2 p) {
   p = fract(p * vec2(123.34, 456.21));
   p += dot(p, p + 45.32);
   return fract(p.x * p.y);
}

float noise(vec2 p) {
   vec2 i = floor(p);
   vec2 f = fract(p);
   vec2 u = f * f * (3.0 - 2.0 * f);
   return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
   );
}

// Layered noise: big soft shapes with finer detail on top.
float fbm(vec2 p) {
   float value = 0.0;
   float amplitude = 0.5;
   for (int i = 0; i < 5; i++) {
      value += amplitude * noise(p);
      p = p * 2.03 + 17.0;
      amplitude *= 0.5;
   }
   return value;
}

// A minimum that rounds off where two values meet, so washes merge smoothly
// instead of leaving a crease.
float smin(float a, float b, float k) {
   if (k <= 0.0) return min(a, b);
   float h = max(k - abs(a - b), 0.0) / k;
   return min(a, b) - h * h * k * 0.25;
}

void main() {
   // Screen position with square units.
   vec2 p = vec2(vUv.x * uAspect, vUv.y);

   // How far each point is outside the nearest wash's front (negative inside).
   float field = 1000.0;
   for (int i = 0; i < MAX_BLOBS; i++) {
      if (i >= uBlobCount) break;
      vec4 blob = uBlobs[i];
      float t = clamp((uProgress - blob.z) / (1.0 - blob.z), 0.0, 1.0);
      float front = t * uReach - uStart;
      field = smin(field, length(p - blob.xy) / blob.w - front, uMerge);
   }

   // Noise warped by more noise pushes the fronts in and out: soft, organic,
   // bleeding shapes.
   vec2 warp = vec2(fbm(p * 1.5 + uSeed), fbm(p * 1.5 + uSeed + 5.2));
   float shape = fbm(p * 2.0 + warp * 1.5 + uTime * uFlow);
   field += (shape - 0.5) * uNoise;

   // A ragged, slightly feathered edge.
   float soft = uEdgeSoftness * (0.5 + 1.5 * fbm(p * 8.0 + uSeed));
   float cover = 1.0 - smoothstep(-soft, 0.0, field);

   // Pigment pools at the wet edge, so a band just inside it is darker, with
   // grain from the paper. Where washes merge, their edges dissolve.
   float band = smoothstep(-uPigmentWidth, -soft * 0.5, field) * cover;
   float grain = mix(1.0, 0.5 + hash(gl_FragCoord.xy + uSeed), uGrain);
   vec3 to = uTo * (1.0 - uPigment * band * grain);

   vec3 from = texture2D(uFrom, vUv).rgb;
   gl_FragColor = vec4(mix(from, to, cover), 1.0);
}`

// CSS colour -> [r, g, b] from 0 to 1, via a 1x1 canvas (handles any CSS colour).
// Also used by pixelRipple.ts.
let colorContext: CanvasRenderingContext2D | null = null
export function toRGB(color: string): [number, number, number] {
   colorContext ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', {
      willReadFrequently: true,
   })
   if (!colorContext) return [1, 1, 1]
   colorContext.clearRect(0, 0, 1, 1)
   colorContext.fillStyle = color
   colorContext.fillRect(0, 0, 1, 1)
   const [r = 255, g = 255, b = 255] = colorContext.getImageData(0, 0, 1, 1).data
   return [r / 255, g / 255, b / 255]
}

// `count` random points (0-1, bottom-left origin) spread out across the screen:
// each is the best of several random candidates, the one furthest from the
// points already chosen, so they don't bunch up. Kept away from the very edges.
function spreadPoints(count: number, aspect: number) {
   const points: { x: number; y: number }[] = []
   const random = () => 0.1 + Math.random() * 0.8
   for (let i = 0; i < Math.max(1, Math.min(count, 8)); i++) {
      let best = { x: random(), y: random() }
      let bestDistance = -1
      for (let candidate = 0; candidate < (points.length ? 12 : 1); candidate++) {
         const point = { x: random(), y: random() }
         const distance = Math.min(...points.map((p) => Math.hypot((p.x - point.x) * aspect, p.y - point.y)), Infinity)
         if (distance > bestDistance) [best, bestDistance] = [point, distance]
      }
      points.push(best)
   }
   return points
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
   const shader = gl.createShader(type)!
   gl.shaderSource(shader, source)
   gl.compileShader(shader)
   if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`ColorWash shader: ${gl.getShaderInfoLog(shader)}`)
   }
   return shader
}

/** Returns null if WebGL isn't available, so the caller can fall back to a plain fade. */
export function createColorWash(canvas: HTMLCanvasElement): ColorWashRenderer | null {
   const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false })
   if (!gl) return null

   let program: WebGLProgram
   try {
      program = gl.createProgram()!
      gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX))
      gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT))
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? '')
   } catch (error) {
      console.warn('[ColorWash] Falling back to a plain fade:', error)
      return null
   }
   gl.useProgram(program)

   // One triangle that covers the screen.
   gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
   gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
   const aPos = gl.getAttribLocation(program, 'aPos')
   gl.enableVertexAttribArray(aPos)
   gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

   const uniform = (name: string) => gl.getUniformLocation(program, name)
   const u = {
      to: uniform('uTo'),
      progress: uniform('uProgress'),
      reach: uniform('uReach'),
      start: uniform('uStart'),
      blobs: uniform('uBlobs'),
      blobCount: uniform('uBlobCount'),
      aspect: uniform('uAspect'),
      time: uniform('uTime'),
      seed: uniform('uSeed'),
   }
   gl.uniform1i(uniform('uFrom'), 0)
   gl.uniform1f(uniform('uNoise'), LOOK.noise)
   gl.uniform1f(uniform('uEdgeSoftness'), LOOK.edgeSoftness)
   gl.uniform1f(uniform('uPigment'), LOOK.pigment)
   gl.uniform1f(uniform('uPigmentWidth'), LOOK.pigmentWidth)
   gl.uniform1f(uniform('uGrain'), LOOK.grain)
   gl.uniform1f(uniform('uFlow'), LOOK.flow)
   gl.uniform1f(uniform('uMerge'), LOOK.merge)

   // The "from" texture: a 1x1 flat colour, or a copy of the screen when a
   // wash interrupts another.
   const fromTexture = gl.createTexture()
   gl.activeTexture(gl.TEXTURE0)
   gl.bindTexture(gl.TEXTURE_2D, fromTexture)
   gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
   gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
   gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
   gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

   const resize = () => {
      if (!canvas.clientWidth || !canvas.clientHeight) return
      const ratio = Math.min(window.devicePixelRatio || 1, LOOK.maxPixelRatio)
      canvas.width = Math.round(canvas.clientWidth * ratio)
      canvas.height = Math.round(canvas.clientHeight * ratio)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform1f(u.aspect, canvas.width / canvas.height)
      if (animation) draw()
   }

   const state = { progress: 0 }
   let animation: JSAnimation | undefined
   let startedAt = 0
   let finish: ((completed: boolean) => void) | undefined

   const draw = () => {
      gl.uniform1f(u.progress, state.progress)
      gl.uniform1f(u.time, (performance.now() - startedAt) / 1000)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
   }

   const wash: ColorWashRenderer['wash'] = (from, to, { origins, duration = LOOK.duration } = {}) => {
      if (animation) {
         // Interrupting: draw the frame that's on screen and copy it in as the
         // starting point (in the same task, before the browser clears it).
         animation.pause()
         draw()
         gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, canvas.width, canvas.height, 0)
         finish?.(false)
      } else {
         const [r, g, b] = toRGB(from).map((channel) => Math.round(channel * 255))
         gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([r!, g!, b!]))
      }

      // Origins in 0-1 with a bottom-left origin, like the shader's coordinates.
      const aspect = canvas.width / canvas.height
      const points = (
         origins?.length
            ? origins.map(({ x, y }) => ({ x: x / window.innerWidth, y: 1 - y / window.innerHeight }))
            : spreadPoints(LOOK.blobs, aspect)
      ).slice(0, 8)
      const blobs = new Float32Array(8 * 4)
      points.forEach(({ x, y }, i) => {
         const later = points.length > 1 ? i / (points.length - 1) : 0
         blobs.set(
            [
               x * aspect,
               y,
               // The first starts at once and spreads at full speed, so it alone
               // is enough to cover the screen. The rest start later, at a random
               // speed.
               i === 0 ? 0 : later * LOOK.stagger * (0.6 + 0.4 * Math.random()),
               i === 0 ? 1 : 1 + (Math.random() * 2 - 1) * LOOK.sizeVariance,
            ],
            i * 4,
         )
      })
      gl.uniform4fv(u.blobs, blobs)
      gl.uniform1i(u.blobCount, points.length)

      // Each front starts far enough behind its origin that the noise can't show
      // any colour at progress 0, and the first travels far enough to cover the
      // furthest corner from it, plus the noise and the pooled edge.
      const start = LOOK.noise / 2 + LOOK.edgeSoftness * 2
      const [first] = points
      const corner = Math.hypot(Math.max(first!.x, 1 - first!.x) * aspect, Math.max(first!.y, 1 - first!.y))
      gl.uniform1f(u.start, start)
      gl.uniform1f(u.reach, corner + start + LOOK.noise / 2 + LOOK.pigmentWidth)
      gl.uniform3f(u.to, ...toRGB(to))
      gl.uniform1f(u.seed, Math.random() * 100)

      state.progress = 0
      startedAt = performance.now()
      draw()
      canvas.style.visibility = 'visible'

      return new Promise<boolean>((resolve) => {
         finish = resolve
         animation = animate(state, {
            progress: 1,
            duration,
            ease: LOOK.ease,
            onUpdate: draw,
            onComplete: () => {
               animation = undefined
               finish = undefined
               resolve(true)
            },
         })
      })
   }

   // Watch the canvas itself, not the window: it may mount before its styles
   // apply (at its default 300x150), and it should follow any layout change.
   const resizeObserver = new ResizeObserver(resize)
   resizeObserver.observe(canvas)
   resize()

   return {
      wash,
      hide: () => {
         if (!animation) canvas.style.visibility = 'hidden'
      },
      destroy: () => {
         resizeObserver.disconnect()
         animation?.pause()
         finish?.(false)
         gl.getExtension('WEBGL_lose_context')?.loseContext()
      },
   }
}
