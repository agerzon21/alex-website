import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { prerender } from './prerender'

/** Runs the same API as production, inside the dev server. */
const api = (): Plugin => ({
  name: 'api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const url = req.url ?? '/'
      if (url === '/admin') { req.url = '/admin/index.html'; return next() }
      if (/^\/build\/?($|\?)/.test(url)) { req.url = '/pages/build.html'; return next() }
      if (/^\/(login|portal)\/?($|\?)/.test(url)) { req.url = '/pages/portal.html'; return next() }
      if (/^\/examples\/salon\/?($|\?)/.test(url)) { req.url = '/pages/salon.html'; return next() }
      if (['/privacy', '/support', '/terms'].includes(url)) { req.url = `${url}/index.html`; return next() }
      if (!url.startsWith('/api/')) return next()
      try {
        const chunks: Buffer[] = []
        for await (const c of req) chunks.push(c as Buffer)
        const { handle } = await server.ssrLoadModule('/server/app.ts')
        const headers = new Headers(Object.entries(req.headers).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)] as [string, string]])))
        const r: Response = await handle(new Request(`http://${req.headers.host}${url}`, { method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks) }))
        res.statusCode = r.status
        r.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(Buffer.from(await r.arrayBuffer()))
      } catch (e) { next(e) }
    })
  },
})

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), ''))) process.env[k] ??= v
  return {
    plugins: [react(), api(), prerender()],
    resolve: { alias: { '@': path.resolve(__dirname, './src') } },
    server: { port: 3000, watch: { ignored: ['**/.data/**', '**/docs/**'] } },
    build: {
      outDir: 'dist',
      sourcemap: false,
      minify: 'terser',
      rollupOptions: {
        input: { main: path.resolve(__dirname, 'index.html'), admin: path.resolve(__dirname, 'admin/index.html'), build: path.resolve(__dirname, 'pages/build.html'), portal: path.resolve(__dirname, 'pages/portal.html'), page: path.resolve(__dirname, 'pages/page.html'), salon: path.resolve(__dirname, 'pages/salon.html') },
        output: { manualChunks: { 'react-vendor': ['react', 'react-dom'] } },
      },
    },
  }
})
