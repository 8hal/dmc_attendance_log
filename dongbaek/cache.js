// 동백 공용 — 읽기(GET) 응답을 localStorage에 잠깐 캐시한다.
// 탭을 오갈 때마다 매번 네트워크(가민 조회 포함)를 기다려 화면이 멈춘 것처럼 보이던 문제를 줄인다.
//   DBCache.json(url)  : 캐시가 신선하면 그대로 쓰고, 아니면 받아서 캐시. 실패하면 캐시로 폴백.
//   DBCache.fresh(url) : 캐시를 무시하고 항상 새로 받아 캐시를 갱신한다.
//   DBCache.clear()    : 쓰기(POST: 출석·거리·목표 등) 뒤 무효화한다.
// 응답을 기다리는 동안 화면 맨 위에 얇은 로딩 바를 띄운다(캐시 히트면 깜빡이지 않게 살짝 미룬 뒤 표시).
(function () {
  const NS = "dongbaek-cache:";
  const TTL = 120 * 1000; // 2분 — 이 안에서는 다시 받지 않는다
  let inflight = 0;
  let bar = null;
  let showTimer = null;

  function barEl() {
    if (bar && bar.isConnected) return bar;
    bar = document.createElement("div");
    bar.className = "db-loadbar";
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", "불러오는 중");
    bar.innerHTML = "<span></span>";
    document.body.appendChild(bar);
    return bar;
  }
  function begin() {
    inflight += 1;
    if (inflight === 1) showTimer = setTimeout(() => barEl().classList.add("on"), 200);
  }
  function end() {
    inflight = Math.max(0, inflight - 1);
    if (inflight === 0) {
      clearTimeout(showTimer);
      showTimer = null;
      if (bar) bar.classList.remove("on");
    }
  }

  function readRaw(url) {
    try {
      const raw = localStorage.getItem(NS + url);
      if (!raw) return null;
      const o = JSON.parse(raw);
      return o && typeof o.t === "number" ? o : null;
    } catch (_) {
      return null;
    }
  }
  function writeRaw(url, v) {
    try {
      localStorage.setItem(NS + url, JSON.stringify({ t: Date.now(), v }));
      prune();
    } catch (_) {
      // 저장 공간이 꽉 찼으면 조용히 포기한다(캐시는 없어도 동작에 지장 없음).
    }
  }

  // 하루 넘은 항목은 버린다 — 날짜가 들어간 URL(summary&date=…)이 쌓여 저장 공간을 먹지 않도록.
  function prune() {
    try {
      const now = Date.now();
      for (const k of Object.keys(localStorage)) {
        if (k.indexOf(NS) !== 0) continue;
        try {
          const o = JSON.parse(localStorage.getItem(k));
          if (!o || now - o.t > 24 * 3600 * 1000) localStorage.removeItem(k);
        } catch (_) {
          localStorage.removeItem(k);
        }
      }
    } catch (_) {}
  }

  async function fetchJson(url) {
    begin();
    try {
      const res = await fetch(url);
      const data = await res.json();
      writeRaw(url, data);
      return data;
    } finally {
      end();
    }
  }

  async function json(url, opts) {
    const ttl = (opts && opts.ttl) || TTL;
    const hit = readRaw(url);
    if (hit && Date.now() - hit.t < ttl) return hit.v; // 신선 — 네트워크 생략
    try {
      return await fetchJson(url);
    } catch (err) {
      if (hit) return hit.v; // 실패해도 캐시라도 보여준다
      throw err;
    }
  }

  function clear() {
    try {
      for (const k of Object.keys(localStorage)) if (k.indexOf(NS) === 0) localStorage.removeItem(k);
    } catch (_) {}
  }

  window.DBCache = { json, fresh: fetchJson, clear, readRaw, writeRaw, NS, TTL };
})();
