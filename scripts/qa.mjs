import { chromium } from 'playwright-core'
import fs from 'node:fs'

const outDir = 'qa'
fs.mkdirSync(outDir, { recursive: true })
const base = process.env.QA_URL ?? 'http://127.0.0.1:5173/?debug=1&quality=BALANCED'

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
    '--autoplay-policy=no-user-gesture-required',
  ],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const logs = []
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack ?? ''}`))

const snap = async (name) => {
  await page.screenshot({ path: `${outDir}/${name}.png` })
}
const info = () =>
  page.evaluate(() =>
    JSON.stringify({
      state: window.__higher?.state(),
      alt: document.getElementById('hud-alt')?.textContent,
      best: document.getElementById('hud-best')?.textContent,
      toast: document.getElementById('toast-text')?.textContent,
      hud: document.getElementById('hud')?.className,
      pause: document.getElementById('pause-screen')?.className,
      summit: document.getElementById('summit-screen')?.className,
      fatal: document.getElementById('fatal-text')?.textContent,
    }),
  )

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  try {
    await page.waitForFunction(() => window.__higher && window.__higher.state() === 'title', undefined, { timeout: 180000 })
  } catch (e) {
    logs.push(`WAIT TITLE TIMEOUT: ${e.message}`)
  }

  await page.waitForTimeout(1500)
  await snap('00-title')
  logs.push(`title: ${await page.evaluate(() => JSON.stringify({ state: window.__higher?.state(), validation: window.__higher?.validation?.() }))}`)

  const names = ['01-courtyard', '02-scaffold', '03-cloudline']
  for (let i = 0; i < 3; i++) {
    await page.evaluate((idx) => window.__higher?.teleport(idx), i)
    await page.waitForTimeout(2400)
    logs.push(`${names[i]}: ${await info()}`)
    await snap(names[i])
  }

  await page.evaluate(() => window.__higher?.teleport(3))
  await page.waitForTimeout(1800)
  logs.push(`04-summit-approach: ${await info()}`)
  await snap('04-summit-approach')

  // Move the rider to the golden trash can to trigger the summit screen.
  await page.evaluate(() => {
    const d = window.__higherDebug
    const T = d.THREE
    const lvl = d.level
    const s = lvl.platforms[lvl.platforms.length - 1]
    const p = new T.Vector3(1.95, 0.05, 1.0).applyAxisAngle(new T.Vector3(0, 1, 0), s.yaw).add(s.topCenter)
    d.physics.teleportTo({ level: 3, position: p, yaw: s.yaw, name: 'QA summit' })
    d.cameraRig.snap(d.physics)
  })
  try {
    await page.waitForFunction(() => window.__higher?.state() === 'summit', undefined, { timeout: 30000 })
  } catch (e) {
    logs.push(`WAIT SUMMIT TIMEOUT: ${e.message}`)
  }
  await page.waitForTimeout(900)
  logs.push(`05-summit-screen: ${await info()}`)
  await snap('05-summit-screen')

  await page.click('#btn-summit-continue')
  await page.waitForTimeout(400)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  logs.push(`06-pause: ${await info()}`)
  await snap('06-pause')
} catch (e) {
  logs.push(`QA SCRIPT ERROR: ${e.message}`)
} finally {
  fs.writeFileSync(`${outDir}/logs.txt`, logs.join('\n'))
  console.log(logs.join('\n'))
  await browser.close()
}
