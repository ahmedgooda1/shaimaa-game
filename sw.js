/* شيماء — لعبة جري: service worker للأوفلاين */
const VERSION = "shaimaa-v1";
const CORE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png"
];
const MEDIA = [
  "./song_shaimaa.mp3",
  "./music.mp3",
  "./praise1.mp3",
  "./praise2.mp3",
  "./praise3.mp3",
  "./praise4.mp3",
  "./shahd_p1.mp3",
  "./shahd_p2.mp3",
  "./shahd_p3.mp3",
  "./shahd_p4.mp3",
  "./shahd_p5.mp3",
  "./shahd_start.mp3",
  "./shahd_again.mp3"
];
const ALL = CORE.concat(MEDIA);

let OFFLINE_TEST = false;

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    // كل ملف لوحده: لو واحد فشل مش بنكسر التثبيت كله
    await Promise.all(ALL.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", e => {
  const d = e.data || {};
  if (d.type === "net-off") OFFLINE_TEST = !!d.on;
});

// مفتاح اختبار: ?net=off على الصفحة يخلّي الـ worker يرفض أي شبكة ويجاوب من الكاش بس
function wantsOffline(url) {
  return /[?&]net=off(&|$)/.test(url);
}

async function isOffline(e) {
  if (OFFLINE_TEST) return true;
  if (wantsOffline(e.request.url)) return true;
  if (!e.clientId) return false;
  try {
    const c = await self.clients.get(e.clientId);
    return !!(c && wantsOffline(c.url));
  } catch (_) {
    return false;
  }
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;
  e.respondWith(handle(e, req));
});

async function handle(e, req) {
  const cache = await caches.open(VERSION);
  const offline = await isOffline(e);
  const isNav = req.mode === "navigate";

  if (offline) {
    // من غير شبكة خالص: الكاش بس، وأي حاجة ناقصة تطلع غلط واضح
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const shell = await cache.match("./index.html");
    if (isNav && shell) return shell;
    return new Response("offline: not cached", { status: 504, statusText: "offline" });
  }

  if (isNav) {
    // الصفحة: الشبكة الأول عشان التحديث يوصل، والكاش لو الشبكة وقعت
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        const copy = res.clone();
        cache.put("./index.html", copy).catch(() => {});
      }
      return res;
    } catch (_) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const shell = await cache.match("./index.html");
      if (shell) return shell;
      return new Response("offline", { status: 504 });
    }
  }

  // باقي الملفات: الكاش الأول
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res && res.ok && res.type === "basic") {
      cache.put(req, res.clone()).catch(() => {});
    }
    return res;
  } catch (_) {
    return new Response("offline: not cached", { status: 504 });
  }
}
