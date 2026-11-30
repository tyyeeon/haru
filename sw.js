// 11/29 임시판이 폰에 남긴 서비스 워커를 지우는 파일. 예전 하루로 바꾸면서 임시판은 버렸다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
  })());
});
