import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const FUNCTIONS_DIR = resolve(import.meta.dirname, 'netlify/functions')

// Turns a Netlify `config.path` pattern (e.g. '/api/lists/:id') into a RegExp.
function pathPattern(path) {
  const source = path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/:(\w+)/g, '(?<$1>[^/]+)')
  return new RegExp('^' + source + '$')
}

/*
  Local stand-in for Netlify: serves every function that declares
  `config.path` from `npm run dev`, backed by a file store in .netlify-dev/
  instead of Netlify Blobs (see netlify/functions/_lib/store.mjs).
*/
function netlifyFunctionsDev() {
  return {
    name: 'lexigo-netlify-functions-dev',
    apply: 'serve',
    configureServer(server) {
      process.env.LEXIGO_DEV_STORE_DIR ||= resolve(import.meta.dirname, '.netlify-dev/blobs')
      process.env.LEXIGO_SESSION_SECRET ||= 'lexigo-local-development-secret-only'
      process.env.LEXIGO_TELEGRAM_ENCRYPTION_KEY ||= 'lexigo-local-development-telegram-key'

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.originalUrl || req.url, 'http://localhost')
        const legacyName = url.pathname.match(/^\/\.netlify\/functions\/([\w-]+)$/)?.[1]
        if (!url.pathname.startsWith('/api/') && !legacyName) return next()
        try {
          for (const file of readdirSync(FUNCTIONS_DIR).filter((f) => f.endsWith('.mjs'))) {
            const mod = await server.ssrLoadModule(resolve(FUNCTIONS_DIR, file))
            const paths = [mod.config?.path].flat().filter(Boolean)
            const match = legacyName === file.replace(/\.mjs$/, '')
              ? { groups: {} }
              : paths.map((p) => url.pathname.match(pathPattern(p))).find(Boolean)
            if (!match) continue

            const chunks = []
            for await (const chunk of req) chunks.push(chunk)
            const body = chunks.length ? Buffer.concat(chunks) : undefined
            const request = new Request(url, {
              method: req.method,
              headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'),
              body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
            })
            const response = await mod.default(request, { params: { ...match.groups } })
            res.statusCode = response.status
            response.headers.forEach((value, key) => {
              if (key !== 'set-cookie') res.setHeader(key, value)
            })
            const cookies = response.headers.getSetCookie?.() || []
            if (cookies.length) res.setHeader('set-cookie', cookies)
            res.end(Buffer.from(await response.arrayBuffer()))
            return
          }
          res.statusCode = 404
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: 'Not found' }))
        } catch (error) {
          server.config.logger.error(error.stack || String(error))
          res.statusCode = 500
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: 'Server error' }))
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), netlifyFunctionsDev()],
  test: { environment: 'node', include: ['src/**/*.test.js', 'netlify/**/*.test.mjs'] },
})
