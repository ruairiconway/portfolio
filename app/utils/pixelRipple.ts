/**
 * WebGL renderer for the pixel background (<PixelRipple>). The canvas is a
 * grid of squares, all transparent until the pointer moves: each movement
 * spreads out from the pointer, lighting squares as it reaches them in the
 * canvas's CSS `color`, each filled with a dot pattern like the shade
 * characters ░ ▒ ▓ █ (a quarter, half, three quarters or all of its dots). The
 * faster the pointer, the further it spreads; nearer where it started, the
 * more squares light and the denser they are. Squares switch on and off
 * instantly (no fading), each staying lit for its own random time after the
 * spread reaches it, so a lit patch breaks up from the middle out.
 *
 * Plain WebGL 1, no library. Kept cheap:
 * - One canvas pixel per dot (LOOK.dot CSS px), scaled up by CSS with
 *   `image-rendering: pixelated`, so the shader runs a fraction as often as at
 *   screen resolution (4x fewer than at 1x, 16x fewer than on a 2x screen).
 * - Only lightings still on are sent to the shader, and it stops looking once
 *   a square is solid.
 * - It only draws while a square is lit, at most LOOK.fps times a second, and
 *   stops (with the canvas cleared) once the last one is off.
 */
// CSS colour -> [r, g, b] from 0 to 1, for the squares' colour.
// rgb()/rgba(), which getComputedStyle gives for most colours, is read straight
// from the text; anything else (e.g. oklch()) via a 1x1 canvas, which handles
// any CSS colour but costs ~50ms to set up.
const RGB = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i
function toRGB(color: string): [number, number, number] {
   const match = RGB.exec(color.trim())
   if (match) return [+match[1]! / 255, +match[2]! / 255, +match[3]! / 255]
   const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', {
      willReadFrequently: true,
   })
   if (!context) return [1, 1, 1]
   context.fillStyle = color
   context.fillRect(0, 0, 1, 1)
   const [r = 255, g = 255, b = 255] = context.getImageData(0, 0, 1, 1).data
   return [r / 255, g / 255, b / 255]
}

export interface PixelRippleRenderer {
   /**
    * Light the squares around x, y: CSS pixels from the canvas's top-left
    * corner. `speed` from 0 (slow) to 1 (fast, LOOK.fastSpeed or more).
    */
   light: (x: number, y: number, speed: number) => void
   /** Take the canvas's CSS colour again, e.g. each frame while it changes. */
   readColor: () => void
   destroy: () => void
}

// Tuning. Edit these to change the look.
export const LOOK = {
   cell: 16, // px, the grid's spacing (a multiple of 2 * dot)
   mobileCell: 16, // px, the same below mobileWidth
   mobileWidth: 768, // px: narrower than this, the mobile sizes (the tablet breakpoint)
   gap: 0, // px between squares (a multiple of dot)
   spread: 300, // px per second the squares spread out from the pointer
   reach: 120, // px, the furthest a fast pointer's squares spread
   mobileReach: 80, // px, the same below mobileWidth
   slow: 0.3, // how far and strong a slow pointer is, next to a fast one (1)
   fastSpeed: 2, // px per ms: as fast as it gets (used by <PixelRipple>)
   dot: 2, // px, the size of the dots in a square's pattern, and of a canvas pixel
   minLife: 0.25, // seconds a lit square stays on (once reached), at least...
   life: 0.8, // ...and at most (each square picks at random in between)
   spacing: 8, // px the pointer moves between each lighting
   fps: 60, // the most frames a second it draws (squares only switch on and off)
}

// Lightings on at once, oldest dropped first. At `spacing` px apart and up to
// `life` seconds each (plus the time to spread), a fast swipe needs a fair few.
const MAX_TOUCHES = 48

const VERTEX = /* glsl */ `
attribute vec2 aPos;
void main() {
   gl_Position = vec4(aPos, 0.0, 1.0);
}`

const FRAGMENT = /* glsl */ `
precision highp float;

uniform float uTime; // seconds
uniform vec3 uColor;
uniform float uCell;
uniform float uGap;
uniform float uSpread;
uniform float uReach;
uniform float uSlow;
uniform float uDot;
uniform float uMinLife;
uniform float uLife;

// The lightings still on, the first uCount of them. Each: xy = the pointer
// (CSS px, bottom-left origin), z = when (seconds), w = the pointer's speed
// (0 to 1) * 1000, rounded, plus a random seed (0 to 1) for which squares light.
#define MAX_TOUCHES ${MAX_TOUCHES}
uniform vec4 uTouches[MAX_TOUCHES];
uniform int uCount;

float hash(vec2 p) {
   return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
   // One fragment per dot: its centre, in CSS px.
   vec2 p = (floor(gl_FragCoord.xy) + 0.5) * uDot;
   vec2 cell = floor(p / uCell);
   vec2 centre = (cell + 0.5) * uCell;

   // Outside the square (in the gap): nothing.
   float inner = 0.5 * (uCell - uGap);
   vec2 edge = abs(p - centre);
   if (max(edge.x, edge.y) > inner) discard;

   // On or off, no fading. Each lighting spreads out from the pointer: a
   // square lights when the spread reaches it, and stays on for its own random
   // time. Its strength there is how near the pointer it is (against how far
   // this lighting can reach) times how fast the pointer moved: it decides
   // both whether the square lights (more often when stronger) and how dense
   // its pattern is. The densest lighting still on wins. Cheapest test first:
   // most lightings are too far away.
   float shade = 0.0;
   for (int i = 0; i < MAX_TOUCHES; i++) {
      if (i >= uCount) break;
      vec4 t = uTouches[i];
      float fast = mix(uSlow, 1.0, floor(t.w) / 1000.0);
      float dist = length(centre - t.xy);
      float near = 1.0 - dist / (uReach * fast);
      if (near <= 0.0) continue;
      float sinceReached = uTime - t.z - dist / uSpread;
      if (sinceReached < 0.0) continue; // the spread isn't here yet
      float seed = fract(t.w);
      if (sinceReached > mix(uMinLife, uLife, hash(cell + seed * 57.3))) continue;
      float strength = near * fast;
      if (hash(cell + seed * 91.7) > strength) continue;
      // A little variety between neighbours, then stepped.
      float s = strength * mix(0.6, 1.0, hash(cell * 1.37 + seed * 13.1));
      shade = max(shade, ceil(s * 4.0)); // 1 to 4: ░ ▒ ▓ █
      if (shade >= 4.0) break; // solid: nothing can add to it
   }
   if (shade == 0.0) discard;

   // The pattern: a 2 x 2 ordered dither, counted in dots from the square's
   // corner. Each dot of the 2 x 2 turns on at its own shade, so shade 1 lights
   // one dot in four (░), 2 a checkerboard (▒), 3 three in four (▓), 4 all (█).
   vec2 m = mod(floor((p - centre + inner) / uDot), 2.0);
   float order = m.x == m.y ? (m.x == 0.0 ? 1.0 : 2.0) : (m.y == 0.0 ? 3.0 : 4.0);
   if (order > shade) discard;
   gl_FragColor = vec4(uColor, 1.0);
}`

function compile(gl: WebGLRenderingContext, type: number, source: string) {
   const shader = gl.createShader(type)!
   gl.shaderSource(shader, source)
   gl.compileShader(shader)
   if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader failed to compile')
   }
   return shader
}

/**
 * Null without WebGL, or if the shader doesn't compile. The canvas sizes
 * itself to its parent (which should hide overflow: it can be up to one dot
 * bigger, to keep whole dots).
 */
export function createPixelRipple(canvas: HTMLCanvasElement): PixelRippleRenderer | null {
   const area = canvas.parentElement
   const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
   })
   if (!gl || !area) return null

   let program: WebGLProgram
   try {
      program = gl.createProgram()!
      gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX))
      gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT))
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? '')
   } catch (error) {
      console.warn('[pixelRipple]', error)
      return null
   }
   gl.useProgram(program)
   gl.clearColor(0, 0, 0, 0)

   // One triangle that covers the canvas.
   gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
   gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
   const aPos = gl.getAttribLocation(program, 'aPos')
   gl.enableVertexAttribArray(aPos)
   gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

   const uniform = (name: string) => gl.getUniformLocation(program, name)
   const uTime = uniform('uTime')
   const uTouches = uniform('uTouches')
   const uCount = uniform('uCount')
   const uCell = uniform('uCell') // set by resize: smaller when narrow
   gl.uniform1f(uniform('uGap'), LOOK.gap)
   gl.uniform1f(uniform('uSpread'), LOOK.spread)
   const uReach = uniform('uReach') // set by resize: smaller when narrow
   gl.uniform1f(uniform('uSlow'), LOOK.slow)
   gl.uniform1f(uniform('uDot'), LOOK.dot)
   gl.uniform1f(uniform('uMinLife'), LOOK.minLife)
   gl.uniform1f(uniform('uLife'), LOOK.life)

   // The squares take the canvas's CSS colour, read once: nothing is drawn
   // whenever it could differ (a showcase project's colours cover it; the
   // pointer trail stops over the showcase, and the touch lines pause; see
   // PixelRipple.vue). Except over the loading screen, where it's inverted
   // and then fades back: read again then (readColor).
   const uColor = uniform('uColor')
   let color = ''
   const readColor = () => {
      const next = getComputedStyle(canvas).color
      if (next === color) return
      color = next
      gl.uniform3fv(uColor, toRGB(next))
   }
   readColor()

   // The lightings still on, oldest first (so expired ones are at the front).
   const touches: [number, number, number, number][] = []
   const packed = new Float32Array(MAX_TOUCHES * 4)

   const start = performance.now()
   const now = () => (performance.now() - start) / 1000

   // How long a lighting lasts: the spread to its furthest square, then that
   // square's time on. (With the larger reach, so it's long enough for both.)
   const touchLife = LOOK.reach / LOOK.spread + LOOK.life

   // Draws, and says whether anything is still on.
   const draw = (time: number) => {
      while (touches.length && time - touches[0]![2] > touchLife) touches.shift()
      touches.forEach((touch, i) => packed.set(touch, i * 4))
      gl.uniform1f(uTime, time)
      gl.uniform1i(uCount, touches.length)
      gl.uniform4fv(uTouches, packed)
      gl.clear(gl.COLOR_BUFFER_BIT)
      const on = touches.length > 0
      if (on) gl.drawArrays(gl.TRIANGLES, 0, 3)
      return on
   }

   const startDrawing = () => {
      if (frame) return
      frame = requestAnimationFrame(loop)
   }

   let frame = 0
   let lastDraw = 0
   const loop = (timestamp: number) => {
      if (timestamp - lastDraw < 1000 / LOOK.fps - 1) {
         frame = requestAnimationFrame(loop)
         return
      }
      lastDraw = timestamp
      frame = draw(now()) ? requestAnimationFrame(loop) : 0
   }

   // One canvas pixel per dot, in whole dots: the canvas's CSS size is rounded
   // up to them, so every dot is exactly LOOK.dot px.
   let height = 0 // CSS px
   const resize = () => {
      const columns = Math.ceil(area.clientWidth / LOOK.dot)
      const rows = Math.ceil(area.clientHeight / LOOK.dot)
      canvas.width = columns
      canvas.height = rows
      canvas.style.width = `${columns * LOOK.dot}px`
      canvas.style.height = `${rows * LOOK.dot}px`
      height = rows * LOOK.dot
      const mobile = area.clientWidth < LOOK.mobileWidth
      gl.uniform1f(uCell, mobile ? LOOK.mobileCell : LOOK.cell)
      gl.uniform1f(uReach, mobile ? LOOK.mobileReach : LOOK.reach)
      gl.viewport(0, 0, columns, rows)
      draw(now())
   }
   const resizeObserver = new ResizeObserver(resize)
   resizeObserver.observe(area)

   return {
      light(x, y, speed) {
         startDrawing()
         if (touches.length === MAX_TOUCHES) touches.shift()
         const seed = Math.random() * 0.999
         touches.push([x, height - y, now(), Math.round(Math.min(Math.max(speed, 0), 1) * 1000) + seed])
      },
      readColor,
      destroy() {
         cancelAnimationFrame(frame)
         resizeObserver.disconnect()
         gl.getExtension('WEBGL_lose_context')?.loseContext()
      },
   }
}
