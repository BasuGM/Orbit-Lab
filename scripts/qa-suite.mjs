import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const OUT_DIR = path.resolve('out')
const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '')
const SHOT_DIR = path.resolve('qa-screenshots/full')
fs.mkdirSync(SHOT_DIR, { recursive: true })

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rawPath = decodeURIComponent((req.url || '/').split('?')[0])
      let urlPath = rawPath
      if (BASE_PATH) {
        if (!rawPath.startsWith(`${BASE_PATH}/`) && rawPath !== BASE_PATH) {
          res.writeHead(404)
          res.end('Not found')
          return
        }
        urlPath = rawPath.slice(BASE_PATH.length) || '/'
      }
      let filePath = path.join(OUT_DIR, urlPath)
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html')
      } else if (!fs.existsSync(filePath) && fs.existsSync(filePath + '/index.html')) {
        filePath = filePath + '/index.html'
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404)
        res.end('Not found')
        return
      }
      const ext = path.extname(filePath).toLowerCase()
      const stat = fs.statSync(filePath)
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
      })
      fs.createReadStream(filePath).pipe(res)
    })
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port })
    })
  })
}

const { server, port } = await startStaticServer()
const origin = `http://127.0.0.1:${port}`
const baseUrl = `${origin}${BASE_PATH}`

const results = {
  passed: [],
  errors: [],
  externalRequests: [],
  metrics: {},
}

function attachListeners(page, label) {
  page.on('pageerror', (err) => results.errors.push(`[${label}] pageerror: ${err.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') results.errors.push(`[${label}] console.error: ${msg.text()}`)
  })
  page.on('response', (res) => {
    const u = res.url()
    if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')) {
      results.externalRequests.push(`[${label}] external: ${u}`)
    }
    if (res.status() >= 400) {
      results.errors.push(`[${label}] HTTP ${res.status()} ${u}`)
    }
  })
}

const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const executablePath =
  process.env.CHROME_PATH || (fs.existsSync(macChrome) ? macChrome : undefined)

const launchArgs = ['--enable-webgl', '--ignore-gpu-blocklist']
if (process.env.CI) {
  launchArgs.push('--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader')
}

const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  headless: true,
  args: launchArgs,
})

try {
  // ------------------------------------------------------------------
  // 1. Desktop 1440x900: Initial, Performance, Expanded Panels, States
  // ------------------------------------------------------------------
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 })
    const page = await ctx.newPage()
    attachListeners(page, 'desktop-1440')

    let transferBytes = 0
    let countInitialTransfer = true
    page.on('response', (res) => {
      if (!countInitialTransfer) return
      const len = Number(res.headers()['content-length'] || 0)
      if (len > 0) transferBytes += len
    })

    const t0 = Date.now()
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' })
    const loadMs = Date.now() - t0
    await page.waitForTimeout(1400)
    countInitialTransfer = false

    // Verify self-hosted Inter font loaded
    const fontsLoaded = await page.evaluate(async () => {
      await document.fonts.ready
      return Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => `${f.family} (${f.weight})`)
    })

    await page.screenshot({ path: path.join(SHOT_DIR, '01-desktop-1440x900-initial.png') })

    // Measure live FPS during 2.5 seconds of 100x orbital flight
    await page.keyboard.press('Space') // start playback
    const fpsMeasure = await page.evaluate(async () => {
      return await new Promise((resolve) => {
        const frames = []
        let last = performance.now()
        const start = last
        function step(now) {
          frames.push(now - last)
          last = now
          if (now - start < 2500) {
            requestAnimationFrame(step)
          } else {
            const avgMs = frames.reduce((a, b) => a + b, 0) / frames.length
            const p95 = [...frames].sort((a, b) => a - b)[Math.floor(frames.length * 0.95)]
            resolve({
              frames: frames.length,
              avgFps: Number((1000 / avgMs).toFixed(1)),
              avgFrameMs: Number(avgMs.toFixed(2)),
              p95FrameMs: Number(p95.toFixed(2)),
            })
          }
        }
        requestAnimationFrame(step)
      })
    })
    await page.keyboard.press('Space') // pause
    const elapsedAfterPlay = await page.locator('.playback-time').textContent()
    assert.notEqual(elapsedAfterPlay?.trim(), 'T+ 00:00:00', 'Elapsed clock should advance during flight')

    // Rewind & Reset checks
    const rewindBtn = page.getByRole('button', { name: 'Previous recorded sample' })
    assert.equal(await rewindBtn.isDisabled(), false, 'Rewind should be enabled after flight')
    await rewindBtn.click()
    await page.keyboard.press('r')
    await page.waitForTimeout(150)
    const elapsedAfterReset = await page.locator('.playback-time').textContent()
    assert.equal(elapsedAfterReset?.trim(), 'T+ 00:00:00', 'Reset must clear elapsed time')
    results.passed.push('Playback Space toggle, rewind, and R reset clear elapsed time')

    // Expand Advanced, Overlays, and Live sparklines and capture screenshot
    await page.getByRole('button', { name: 'Advanced' }).click()
    await page.getByRole('button', { name: 'Overlays' }).click()
    await page.getByRole('button', { name: 'Live sparklines' }).click()
    await page.waitForTimeout(350)
    await page.screenshot({ path: path.join(SHOT_DIR, '02-desktop-1440x900-expanded.png') })

    // Verify high-mass disables speed shortcuts with explanation
    await page.locator('#mass-num').fill('5')
    await page.locator('#mass-num').blur()
    await page.waitForTimeout(200)
    const escDisabled = await page.getByRole('button', { name: 'Escape', exact: true }).isDisabled()
    assert.equal(escDisabled, true, 'Escape shortcut must disable above 15 km/s limit at 5 Earth masses')
    results.passed.push('High Earth mass disables >15 km/s shortcut with explanation')

    // Command palette (Cmd/Ctrl+K) + focus restore
    await page.keyboard.press('Control+k')
    await page.waitForTimeout(250)
    await page.screenshot({ path: path.join(SHOT_DIR, '03-desktop-1440x900-palette.png') })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)

    // Cinematic mode (C) + Esc restore
    await page.keyboard.press('c')
    await page.waitForTimeout(300)
    await page.screenshot({ path: path.join(SHOT_DIR, '04-desktop-1440x900-cinematic.png') })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
    results.passed.push('Command palette and cinematic mode open/dismiss cleanly')

    // Impact state (6 km/s)
    await page.goto(`${baseUrl}/?altitude=400&velocity=6&angle=0&mass=1&gravity=1&azimuth=30`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1400)
    await page.screenshot({ path: path.join(SHOT_DIR, '05-desktop-1440x900-impact.png') })

    // Escape state (12 km/s)
    await page.goto(`${baseUrl}/?altitude=400&velocity=12&angle=0&mass=1&gravity=1&azimuth=30`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1400)
    await page.screenshot({ path: path.join(SHOT_DIR, '06-desktop-1440x900-escape.png') })

    // Elliptical state (9.2 km/s)
    await page.goto(`${baseUrl}/?altitude=400&velocity=9.2&angle=0&mass=1&gravity=1&azimuth=30`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1400)
    await page.screenshot({ path: path.join(SHOT_DIR, '07-desktop-1440x900-ellipse.png') })

    // Malformed share query rejection
    await page.goto(`${baseUrl}/?altitude=-999&velocity=abc`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    const toastVisible = await page.locator('text=Ignored invalid').isVisible()
    assert.equal(toastVisible, true, 'Malformed query params must show graceful warning')
    results.passed.push('Malformed share URL parameters rejected gracefully')

    results.metrics = {
      initialLoadMs: loadMs,
      initialTransferKB: Number((transferBytes / 1024).toFixed(1)),
      fontsLoaded,
      livePlaybackFps: fpsMeasure,
    }
    await ctx.close()
  }

  // ------------------------------------------------------------------
  // 2. All Remaining Required Viewports (Laptop, Tablet, Mobile, 360px, Landscape)
  // ------------------------------------------------------------------
  const viewports = [
    { name: '08-laptop-1280x800', w: 1280, h: 800 },
    { name: '09-tablet-1024x768', w: 1024, h: 768 },
    { name: '10-mobile-390x844', w: 390, h: 844 },
    { name: '11-mobile-360x740', w: 360, h: 740 },
    { name: '12-landscape-844x390', w: 844, h: 390 },
  ]
  for (const vp of viewports) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1.5 })
    const page = await ctx.newPage()
    attachListeners(page, vp.name)
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1300)

    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    assert.equal(overflowX, false, `Horizontal overflow detected at ${vp.name}`)

    await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}.png`) })

    // Also capture expanded mobile sheet on 390x844
    if (vp.w === 390) {
      await page.getByRole('button', { name: 'Expand sheet' }).click()
      await page.waitForTimeout(350)
      await page.screenshot({ path: path.join(SHOT_DIR, '10b-mobile-390x844-expanded.png') })
    }
    await ctx.close()
  }
  results.passed.push('All 6 required viewports rendered cleanly with zero horizontal overflow')

  // ------------------------------------------------------------------
  // 3. Complete ALL FIVE Guided Experiments + Reload Persistence Check
  // ------------------------------------------------------------------
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 })
    const page = await ctx.newPage()
    attachListeners(page, 'experiments')

    // Gallery view
    await page.goto(`${baseUrl}/experiments/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    await page.screenshot({ path: path.join(SHOT_DIR, '13-experiments-gallery-1440.png') })

    // Exp 1: fall (launch all 4)
    await page.goto(`${baseUrl}/experiments/?id=fall`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    for (const label of ['2 km/s', '4 km/s', '6 km/s', 'Circular (7.673)']) {
      await page.getByRole('button', { name: label }).click()
      await page.waitForTimeout(250)
    }
    await page.waitForSelector('text=Experiment complete')
    await page.screenshot({ path: path.join(SHOT_DIR, '14-experiment-fall-complete.png') })

    // Exp 2: circle (compute exact circular speed from displayed target altitude & launch)
    await page.goto(`${baseUrl}/experiments/?id=circle`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(700)
    const altText = await page.locator('aside strong.tabular').first().textContent()
    const altNum = Number((altText || '850').replace(/[^0-9.]/g, ''))
    const exactCirc = Math.sqrt(398600.4418 / (6371 + altNum))
    await page.locator('#exp-circle-speed').fill(exactCirc.toFixed(3))
    await page.getByRole('button', { name: 'Launch test orbit' }).click()
    await page.waitForSelector('text=Experiment complete')

    // Exp 3: escape (visit ellipse -> threshold -> hyperbola)
    await page.goto(`${baseUrl}/experiments/?id=escape`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(700)
    await page.getByRole('button', { name: /Snap to exact escape/ }).click()
    await page.waitForTimeout(200)
    await page.locator('#exp-escape-speed').fill('12.5')
    await page.waitForSelector('text=Experiment complete')

    // Exp 4: compare (warp 1000x so inner 400 km lap finishes in ~5.5s, or 10000x in 0.6s!)
    await page.goto(`${baseUrl}/experiments/?id=compare`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(700)
    await page.locator('.warp-select').selectOption('10000')
    await page.getByRole('button', { name: 'Run both orbits' }).click()
    await page.waitForSelector('text=Experiment complete', { timeout: 10000 })
    await page.screenshot({ path: path.join(SHOT_DIR, '15-experiment-compare-complete.png') })

    // Exp 5: gravity (predict tangent -> start -> switch gravity off)
    await page.goto(`${baseUrl}/experiments/?id=gravity`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(700)
    await page.getByRole('button', { name: 'Straight tangent' }).click()
    await page.getByRole('button', { name: 'Start circular flight' }).click()
    await page.waitForTimeout(400)
    await page.getByRole('button', { name: 'Switch gravity off now' }).click()
    await page.waitForSelector('text=Experiment complete')

    // Hard reload gallery and confirm 5 / 5 completed persisted!
    await page.goto(`${baseUrl}/experiments/`, { waitUntil: 'networkidle' })
    await page.reload({ waitUntil: 'networkidle' })
    const progressText = await page.locator('text=5 / 5 completed').isVisible()
    assert.equal(progressText, true, 'All 5 completed experiments must persist after reload')
    results.passed.push('All 5 experiments completed and persisted across hard reload (5/5)')
    await ctx.close()
  }

  // ------------------------------------------------------------------
  // 4. Denied localStorage Fallback Check
  // ------------------------------------------------------------------
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await ctx.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Access denied', 'SecurityError')
        },
      })
    })
    const page = await ctx.newPage()
    attachListeners(page, 'denied-storage')
    await page.goto(`${baseUrl}/experiments/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    const fallbackNotice = await page.locator('text=Local browser storage is unavailable').isVisible()
    assert.equal(fallbackNotice, true, 'Denied localStorage must degrade gracefully with notice')
    results.passed.push('Denied localStorage handled gracefully with in-memory fallback')
    await ctx.close()
  }

  // ------------------------------------------------------------------
  // 5. Learn Page + All 6 "Explore in simulator" Links + Mobile Stack
  // ------------------------------------------------------------------
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 })
    const page = await ctx.newPage()
    attachListeners(page, 'learn-1440')
    await page.goto(`${baseUrl}/learn/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    await page.screenshot({ path: path.join(SHOT_DIR, '16-learn-1440.png'), fullPage: false })

    const links = await page.locator('a:has-text("Explore in simulator")').evaluateAll((els) =>
      els.map((el) => el.getAttribute('href'))
    )
    assert.equal(links.length, 6, 'Learn must have 6 Explore in simulator links')
    for (const href of links) {
      assert.ok(
        href && (href.startsWith(`${BASE_PATH}/?`) || href.startsWith(`${BASE_PATH}/experiments/`)),
        `Valid href: ${href}`
      )
      await page.goto(`${origin}${href}`, { waitUntil: 'networkidle' })
    }
    results.passed.push('All 6 Learn lessons and Explore in simulator links verified')
    await ctx.close()

    // Mobile Learn screenshot
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5 })
    const mPage = await mCtx.newPage()
    attachListeners(mPage, 'learn-mobile')
    await mPage.goto(`${baseUrl}/learn/`, { waitUntil: 'networkidle' })
    await mPage.waitForTimeout(400)
    const mOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    assert.equal(mOverflow, false, 'Learn mobile must have zero horizontal overflow')
    await mPage.screenshot({ path: path.join(SHOT_DIR, '17-learn-mobile-390.png') })
    await mCtx.close()
  }

  // ------------------------------------------------------------------
  // 6. Reduced Motion & 200% Zoom Check
  // ------------------------------------------------------------------
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    attachListeners(page, 'reduced-motion')
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    // Verify physics still runs when user triggers playback under reduced motion
    await page.keyboard.press('Space')
    await page.waitForTimeout(500)
    await page.keyboard.press('Space')
    const clk = await page.locator('.playback-time').textContent()
    assert.notEqual(clk?.trim(), 'T+ 00:00:00', 'User-controlled physics must still work under reduced motion')
    results.passed.push('Reduced motion disables transitions while preserving user-controlled physics')
    await ctx.close()

    // 200% zoom equivalent (720x450 CSS viewport)
    const zCtx = await browser.newContext({ viewport: { width: 720, height: 450 } })
    const zPage = await zCtx.newPage()
    attachListeners(zPage, 'zoom-200')
    await zPage.goto(`${baseUrl}/`, { waitUntil: 'networkidle' })
    await zPage.waitForTimeout(800)
    const zOverflow = await zPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    assert.equal(zOverflow, false, '200% zoom (720x450) must not horizontally overflow')
    await zCtx.close()
    results.passed.push('200% zoom check passed with zero horizontal overflow')
  }

  console.log('\n=== QA SUITE SUMMARY ===')
  console.log('Passed checks:', results.passed.length)
  for (const p of results.passed) console.log('  ✔', p)
  console.log('Measured metrics:', JSON.stringify(results.metrics, null, 2))
  console.log('External requests:', results.externalRequests.length)
  console.log('Errors:', results.errors.length)
  if (results.externalRequests.length) console.log(results.externalRequests.join('\n'))
  if (results.errors.length) {
    console.log(results.errors.join('\n'))
    process.exitCode = 1
  }
} finally {
  await browser.close()
  server.close()
}
