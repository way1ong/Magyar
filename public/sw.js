/* Offline service worker.
 * The static export (GitHub Pages) puts two globals at the top of this file
 * during `npm run build:static` (scripts/build-static.mjs):
 *   self.__BUILD__    — a hash of the build: every deploy is a new worker;
 *   self.__PRECACHE__ — every file of the app (pages, page data, Next chunks,
 *                       icons, manifest), as paths relative to the scope.
 * The worker downloads all of them when it installs, so after the first
 * launch with a network the whole app works offline, including pages that
 * were never opened. It takes over only once the download is (nearly)
 * complete, and only then deletes the previous version's cache. Without the
 * injection (the laptop server) it caches the main pages and then whatever
 * gets visited.
 * - Pages and Next's page data (index.txt?_rsc=…): network first, so an
 *   online launch is fresh; after TIMEOUT_MS or offline, the cached copy.
 *   The network request revalidates with the server instead of trusting the
 *   browser's HTTP cache (GitHub Pages: max-age=600). With the precache list
 *   those responses are not written to the cache: the offline copy is always
 *   one whole deploy, replaced only by the next complete download, so a page
 *   and its data never come from two different deploys.
 * - Hashed Next assets, icons and other files: cache first.
 * - A full page load at …/index.txt (Next's fallback when it can't use page
 *   data) or without the trailing slash goes to the page itself.
 * - The «Ще» page asks for a status message: build, files saved, missing ones
 *   downloaded again (src/lib/offline.ts).
 * Paths come from the worker's own scope: works at the site root and under /Magyar/.
 */
const BUILD = self.__BUILD__ || "v23";
const CACHE = "magyar-" + BUILD;
const SCOPE = new URL(self.registration.scope).pathname; // "/" or "/Magyar/"
const STATIC = SCOPE !== "/"; // the static export uses trailing slashes
const page = (p) => (p === "" ? SCOPE : SCOPE + p + (STATIC ? "/" : ""));
const MAIN_PAGES = ["", "review", "harmony", "builder", "conj", "sentences", "dialogues", "dictionary", "mistakes", "stats", "boss", "guide", "settings", "personal"];
// Without the precache list (the laptop server), visited pages are kept as they load.
const RUNTIME = !Array.isArray(self.__PRECACHE__);
const SHELL = !RUNTIME
  ? self.__PRECACHE__.map((p) => SCOPE + p)
  : [...MAIN_PAGES.map(page), SCOPE + "manifest.json", SCOPE + "icons/icon.svg"];
const TIMEOUT_MS = 4000;

const fresh = (u) => new Request(u, { cache: "reload" });
const revalidate = (req) => {
  try {
    return new Request(req, { cache: "no-cache" });
  } catch {
    return req;
  }
};
const MATCH = { ignoreSearch: true, ignoreVary: true };
/** This build's cache first, then any other. */
const fromCaches = (key) =>
  caches
    .open(CACHE)
    .then((c) => c.match(key, MATCH))
    .then((hit) => hit || caches.match(key, MATCH));

// A new version takes over only when (nearly) all of it has downloaded: on a weak network
// that loses files the previous version stays, still complete offline, and the update is
// tried again on the next start. A file or two may be missing; «Ще» downloads them later.
const MAX_MISSING = 2;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then(async (c) => {
        const failed = [];
        const get = (u) => c.add(fresh(u)).catch(() => c.add(fresh(u))); // one retry
        await Promise.all(SHELL.map((u) => get(u).catch(() => failed.push(u))));
        if (failed.includes(SCOPE) || failed.length > MAX_MISSING) throw new Error(`${failed.length} files did not download`);
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("magyar-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Network first with a timeout. Offline: the cached copy (under `key`, no query), then `fallback`. */
function networkFirst(req, key, fallback) {
  const fromCache = () => fromCaches(key).then((hit) => hit || (fallback ? fromCaches(fallback) : undefined));
  const net = fetch(revalidate(req)).then((res) => {
    if (RUNTIME && res.ok && res.type === "basic") {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(key, copy));
    }
    return res;
  });
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => {
      if (done || !r) return;
      done = true;
      resolve(r);
    };
    const timer = setTimeout(() => fromCache().then(finish), TIMEOUT_MS);
    net.then((res) => {
      clearTimeout(timer);
      finish(res);
    }).catch(() => {
      clearTimeout(timer);
      fromCache().then((hit) => finish(hit || Response.error()));
    });
  });
}

function cacheFirst(req) {
  return caches.match(req, { ignoreVary: true }).then(
    (hit) =>
      hit ||
      fetch(req).then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }),
  );
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  if (url.pathname === SCOPE + "sw.js") return;
  const key = url.origin + url.pathname;
  if (req.mode === "navigate") {
    const p = url.pathname;
    // Next reloads at …/index.txt when page data fails (e.g. it came from another deploy):
    // show the page, not its raw data. Without the slash the cached page isn't found.
    if (STATIC && p.endsWith("/index.txt")) return e.respondWith(Response.redirect(url.origin + p.slice(0, -"index.txt".length), 302));
    if (STATIC && !p.endsWith("/") && !/\.[^/]*$/.test(p)) return e.respondWith(Response.redirect(url.origin + p + "/" + url.search, 302));
    return e.respondWith(networkFirst(req, key, SCOPE));
  }
  if (url.pathname.endsWith(".txt")) return e.respondWith(networkFirst(req, key));
  e.respondWith(cacheFirst(req));
});

/** Status for «Ще»: how many of the app's files are saved. With `repair`, missing ones are downloaded again first. */
const savedPaths = (c) => c.keys().then((reqs) => new Set(reqs.map((r) => new URL(r.url).pathname)));
const missingIn = (have) => SHELL.filter((u) => !have.has(new URL(u, self.location.href).pathname));
/** Missing files may come only from this worker's own deploy; after a newer one, update instead. */
const sameDeploy = () =>
  fetch(SCOPE + "sw.js", { cache: "no-cache" })
    .then((r) => r.text())
    .then((t) => (t.match(/__BUILD__ = "([^"]+)"/) || [])[1] === BUILD)
    .catch(() => false);

self.addEventListener("message", (e) => {
  const port = e.ports && e.ports[0];
  if (!port || !e.data || e.data.type !== "status") return;
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      let missing = missingIn(await savedPaths(c));
      if (missing.length && e.data.repair && !RUNTIME) {
        if (await sameDeploy()) {
          await Promise.all(missing.map((u) => c.add(fresh(u)).catch(() => {})));
          missing = missingIn(await savedPaths(c));
        } else self.registration.update().catch(() => {});
      }
      port.postMessage({ build: BUILD, total: SHELL.length, missing: missing.length, full: !RUNTIME });
    }),
  );
});
