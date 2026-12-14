// 二次打开秒开：GitHub Pages 只给 10 分钟缓存，国内每个请求往返 1~5 秒。
// 页面和带哈希的静态资源存本地；HTML 先用缓存、后台更新，发现新部署就通知页面刷新一次。
// 视频不拦截，交给浏览器自己分段加载。要停用：把本文件换成只调 self.registration.unregister() 的版本再部署。
const CACHE = 'asset-library-v1'
const SCOPE = new URL('./', self.location).href
const PAGES = [SCOPE, SCOPE + 'index.html']

self.addEventListener('install', event => {
  self.skipWaiting()
  event.waitUntil(precache().catch(() => {}))
})

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', event => {
  const { request } = event
  const url = request.url.split(/[?#]/)[0]
  if (request.method !== 'GET' || !url.startsWith(SCOPE)) return
  if (request.mode === 'navigate' && PAGES.includes(url)) return event.respondWith(page(event))
  if (/\/(assets|terms)\/[^?]+\.(js|css|woff2|webp|png)$/.test(url)) event.respondWith(cacheFirst(request))
})

// 首次访问就把当前版本的页面和资源存好（刚下载过，走浏览器 HTTP 缓存，不额外耗流量）
async function precache() {
  const cache = await caches.open(CACHE)
  const res = await fetch(SCOPE)
  if (!res.ok) return
  const html = await res.clone().text()
  await cache.put(SCOPE, res)
  const assets = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map(m => SCOPE + m[1])
  await cache.addAll(assets)
}

// 文件名带哈希，内容不会变，命中就直接用
async function cacheFirst(request) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(request, { ignoreSearch: true })
  if (hit) return hit
  const res = await fetch(request)
  if (res.ok) await cache.put(request, res.clone())
  return res
}

async function page(event) {
  const cache = await caches.open(CACHE)
  const cached = await cache.match(SCOPE)
  // 先拷一份留作比对：cached 交给页面后正文就被读走，不能再 clone
  const old = cached?.clone().text()
  const update = fetch(SCOPE, { cache: 'no-cache' }).then(async res => {
    if (!res.ok) return res
    const changed = old && (await res.clone().text()) !== (await old)
    await cache.put(SCOPE, res.clone())
    if (changed) notify(event.resultingClientId)
    return res
  })
  if (!cached) return update
  event.waitUntil(update.catch(() => {}))
  return cached
}

async function notify(id) {
  const client = id && (await self.clients.get(id))
  if (client) client.postMessage('updated')
}
