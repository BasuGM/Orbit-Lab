import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const OUT_DIR = path.resolve('out')
const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '')
const PORT = Number(process.env.ORBITLAB_PORT || 8080)
const HOST = process.env.ORBITLAB_HOST || '127.0.0.1'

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

if (!fs.existsSync(OUT_DIR)) {
  console.error('Error: out/ directory not found. Run `npm run build` first.')
  process.exit(1)
}

const server = http.createServer((req, res) => {
  const rawPath = decodeURIComponent((req.url || '/').split('?')[0])

  if (BASE_PATH && (rawPath === '/' || rawPath === BASE_PATH)) {
    res.writeHead(302, { Location: `${BASE_PATH}/` })
    res.end()
    return
  }

  let relPath = rawPath
  if (BASE_PATH) {
    if (!rawPath.startsWith(`${BASE_PATH}/`)) {
      res.writeHead(404)
      res.end('Not found')
      return
    }
    relPath = rawPath.slice(BASE_PATH.length)
  }

  const safeRel = path.posix.normalize(relPath).replace(/^(\.\.[/\\])+/, '')
  let filePath = path.join(OUT_DIR, safeRel)

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html')
  } else if (!fs.existsSync(filePath) && fs.existsSync(`${filePath}/index.html`)) {
    filePath = `${filePath}/index.html`
  }

  if (!filePath.startsWith(OUT_DIR) || !fs.existsSync(filePath)) {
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

server.listen(PORT, HOST, () => {
  const previewUrl = `http://${HOST}:${PORT}${BASE_PATH}/`
  console.log(`Serving OrbitLab static export from out/ at ${previewUrl}`)
})
