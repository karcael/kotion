// Takes a screenshot of the local dev server at a given viewport size, signed
// in as a test account. Used to check phone and dark layouts without resizing
// a real browser window.
//
//   node scripts/e2e/shot.cjs <path> <width> <height> <out.png> [options]
//     --account <name>   key in .accounts.json (default: owner)
//     --dark | --light   emulate a dark or a light system theme
//     --text <label>     click the button or link with exactly this text (repeatable)
//     --click <selector> click an element after load (repeatable, in order)
//     --eval <js>        print the value of an expression after the clicks
//     --type <text>      type text at the focused element (end of the editor if none)
//     --hover <selector> move the mouse over an element
//
// Needs Google Chrome and Node 22 or newer (built-in WebSocket).
const fs = require("fs")
const os = require("os")
const path = require("path")
const { spawn } = require("child_process")

const B = process.env.BASE_URL || "http://localhost:3000"
const CHROME =
  process.env.CHROME_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
const PORT = 9333

const [pagePath, width, height, out, ...rest] = process.argv.slice(2)
if (!pagePath || !width || !height || !out) {
  console.error("usage: shot.cjs <path> <width> <height> <out.png> [options]")
  process.exit(1)
}
const steps = []
let account = "owner"
let scheme = null
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === "--account") account = rest[++i]
  else if (rest[i] === "--dark") scheme = "dark"
  else if (rest[i] === "--light") scheme = "light"
  else if (rest[i] === "--text") steps.push({ text: rest[++i] })
  else if (rest[i] === "--click") steps.push({ click: rest[++i] })
  else if (rest[i] === "--eval") steps.push({ eval: rest[++i] })
  else if (rest[i] === "--type") steps.push({ type: rest[++i] })
  else if (rest[i] === "--hover") steps.push({ hover: rest[++i] })
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function sessionCookie() {
  const creds = require("./.accounts.json")[account]
  if (!creds) throw new Error(`no account "${account}" in .accounts.json`)
  const res = await fetch(B + "/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: creds.email, password: creds.password }),
  })
  const set = res.headers.getSetCookie().find((c) => c.startsWith("kotion-token="))
  if (!res.ok || !set) throw new Error(`sign-in failed with status ${res.status}`)
  return set.split(";")[0].slice("kotion-token=".length)
}

;(async () => {
  const token = await sessionCookie()
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "kotion-shot-"))
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--hide-scrollbars",
      "about:blank",
    ],
    { stdio: "ignore" }
  )
  try {
    let target
    for (let i = 0; i < 50 && !target; i++) {
      await sleep(200)
      try {
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
        target = list.find((t) => t.type === "page")
      } catch {}
    }
    if (!target) throw new Error("Chrome did not start")

    const ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.onopen = resolve
      ws.onerror = reject
    })
    let id = 0
    const pending = new Map()
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.id && pending.has(message.id)) {
        pending.get(message.id)(message)
        pending.delete(message.id)
      }
    }
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const call = ++id
        pending.set(call, (message) =>
          message.error ? reject(new Error(message.error.message)) : resolve(message.result)
        )
        ws.send(JSON.stringify({ id: call, method, params }))
      })

    const w = Number(width)
    const h = Number(height)
    const mobile = w < 768
    await send("Network.enable")
    await send("Network.setCookie", { name: "kotion-token", value: token, url: B, httpOnly: true })
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile })
    if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true })
    if (scheme) {
      await send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-color-scheme", value: scheme }],
      })
    }
    await send("Page.enable")
    await send("Page.navigate", { url: B + pagePath })
    await sleep(3500)

    for (const step of steps) {
      if (step.type !== undefined) {
        await send("Runtime.evaluate", {
          expression: `(() => { if (document.activeElement && document.activeElement !== document.body) return; const pm = document.querySelector(".ProseMirror"); if (!pm) return; pm.focus(); const s = getSelection(); s.selectAllChildren(pm); s.collapseToEnd() })()`,
        })
        await send("Input.insertText", { text: step.type })
        console.log(`typed ${JSON.stringify(step.type)}`)
        await sleep(900)
      } else if (step.hover) {
        const box = await send("Runtime.evaluate", {
          expression: `(() => { const el = document.querySelector(${JSON.stringify(step.hover)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`,
          returnByValue: true,
        })
        if (box.result.value) {
          await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...box.result.value })
        }
        console.log(`hover ${step.hover}: ${box.result.value ? "ok" : "missing"}`)
        await sleep(900)
      } else if (step.text) {
        const result = await send("Runtime.evaluate", {
          expression: `(() => { const el = [...document.querySelectorAll("button, a, [role=menuitem]")].find((e) => e.textContent.trim() === ${JSON.stringify(step.text)} || e.getAttribute("aria-label") === ${JSON.stringify(step.text)}); if (!el) return "missing"; el.click(); return "clicked" })()`,
          returnByValue: true,
        })
        console.log(`text ${step.text}: ${result.result.value}`)
        await sleep(900)
      } else if (step.click) {
        const result = await send("Runtime.evaluate", {
          expression: `(() => { const el = document.querySelector(${JSON.stringify(step.click)}); if (!el) return "missing"; el.click(); return "clicked" })()`,
          returnByValue: true,
        })
        console.log(`click ${step.click}: ${result.result.value}`)
        await sleep(900)
      } else {
        const result = await send("Runtime.evaluate", {
          expression: step.eval,
          returnByValue: true,
          awaitPromise: true,
        })
        console.log(`eval: ${JSON.stringify(result.result.value)}`)
      }
    }

    const shot = await send("Page.captureScreenshot", { format: "png" })
    fs.writeFileSync(out, Buffer.from(shot.data, "base64"))
    console.log(`saved ${out}`)
    ws.close()
  } finally {
    // Chrome keeps writing to its profile until it has exited.
    const exited = new Promise((resolve) => chrome.once("exit", resolve))
    chrome.kill()
    await Promise.race([exited, sleep(3000)])
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    } catch (error) {
      console.error(`could not remove ${profile}: ${error.message}`)
    }
  }
})().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
