// 동백 공용 — 사진 업로드/보기 + 명단 렌더. 모든 회원 페이지가 <script src="photos.js">로 부른다.
// 업로드는 클라이언트에서 canvas로 축소(JPEG)한 뒤 /api/dongbaek?action=upload-photo 로 보낸다.
// 인증은 이 기기의 rememberToken(dongbaek-device)을 쓴다 — 없으면 PIN 출석을 먼저 하라고 안내한다.
(function () {
  const API = "/api/dongbaek";
  const DEVICE_KEY = "dongbaek-device";
  const MAX_PER_DATE = 5;

  function device() {
    try {
      const d = JSON.parse(localStorage.getItem(DEVICE_KEY) || "null");
      return d && d.nickname ? d : null;
    } catch (_) {
      return null;
    }
  }

  // 사진을 못 읽는 이유를 사용자 말로 알려 준다 — 예전엔 원인 없는 "업로드 실패"만 떠서
  // (HEIC·손상된 파일·동영상 등) 회원이 무엇을 해야 할지 알 수 없었다.
  function readErrorMessage(file) {
    const name = String((file && file.name) || "").toLowerCase();
    const type = String((file && file.type) || "").toLowerCase();
    if (type.includes("heic") || type.includes("heif") || /\.(heic|heif)$/.test(name)) {
      return "아이폰 HEIC 사진은 읽을 수 없어요. JPG로 바꿔 올려 주세요.";
    }
    if (type.startsWith("video/") || /\.(mp4|mov)$/.test(name)) {
      return "동영상은 올릴 수 없어요. 사진을 골라 주세요.";
    }
    return "사진을 읽지 못했어요. 다른 사진이나 JPG로 다시 시도해 주세요.";
  }

  async function compressImage(file, maxSide = 1280, quality = 0.82) {
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(new Error(readErrorMessage(file)));
      r.readAsDataURL(file);
    });
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error(readErrorMessage(file)));
      i.src = dataUrl;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(img, 0, 0, w, h);
    const out = c.toDataURL("image/jpeg", quality);
    // 캔버스가 너무 큰 이미지를 처리하지 못하면 빈 문자열/빈 데이터가 나온다.
    if (!out || out.length < 100) throw new Error("사진을 줄이지 못했어요. 다른 사진으로 다시 시도해 주세요.");
    return out;
  }

  async function listPhotos({ date = "", nickname = "" } = {}) {
    const q = new URLSearchParams({ action: "list-photos" });
    if (date) q.set("date", date);
    if (nickname) q.set("nickname", nickname);
    const res = await fetch(`${API}?${q}`);
    const data = await res.json().catch(() => ({}));
    return (data && data.ok && data.photos) || [];
  }

  // 기기 토큰이 서버와 안 맞으면(다른 기기·브라우저에서 다시 로그인해 토큰이 바뀐 경우) 사진 화면엔
  // PIN 입력칸이 없다 — 기기 기억을 지우고 로그인 화면으로 보낸다(출석 경로와 같은 처리).
  // 주의: 토큰을 지우지 않고 join.html로 보내면 join.html이 토큰을 보고 곧바로 되돌아와 막힌다.
  function sendToLogin() {
    try {
      localStorage.removeItem(DEVICE_KEY);
    } catch (_) {}
    const back = location.pathname + location.search;
    // stay=1 — 남아 있는 토큰 때문에 join.html이 곧바로 되돌아가지 않고 PIN 화면을 보여준다.
    location.replace(`join.html?next=${encodeURIComponent(back)}&stay=1`);
  }

  // 성공 알림 토스트 — 업로드가 끝났는데 화면에 아무 반응이 없으면 됐는지 알 수 없다.
  // 시트·스크림(z-index 50~51) 위에 떠야 하므로 z-index를 높게 잡는다(app.css .db-toast).
  function toast(msg) {
    if (window.DBToast) { window.DBToast(msg); return; }
    let el = document.querySelector(".db-toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "db-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 1800);
  }

  async function uploadPhoto({ file, nickname, date, caption = "", index = 0 }) {
    const imageBase64 = await compressImage(file);
    const body = { nickname, date, caption, index, imageBase64 };
    const d = device();
    if (d && d.token) body.rememberToken = d.token;
    // 같은 순번에 이미 사진이 있었는지(그 기록의 생성 시각)를 먼저 기록해 둔다 —
    // 실패 응답이 와도 서버에 실제로 저장됐는지 시각 비교로 가려내기 위해서다.
    const before = await listPhotos({ date, nickname }).catch(() => null);
    const prevAt = before ? ((before.find((p) => p.index === Number(index)) || {}).createdAt || "") : null;
    const res = await fetch(`${API}?action=upload-photo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({ ok: false, error: "네트워크 오류" }));
    if (res.status === 401) {
      sendToLogin();
      return { ok: false, relogin: true, error: "로그인이 풀렸어요. 다시 로그인해 주세요." };
    }
    // 실패로 왔어도 서버에는 저장됐을 수 있다(응답이 잘린 경우 등). "실패"만 띄우고
    // 나중에 보면 올라가 있는 상황을 막기 위해 실제 저장 여부를 확인한다.
    if (!data.ok) {
      const landed = await findSaved({ nickname, date, index, prevAt });
      if (landed) return { ok: true, photo: landed };
    }
    return data;
  }

  // 서버에 그 사진(날짜·순번)이 실제로 생겼는지 확인 — 새 기록이면 성공으로 본다.
  async function findSaved({ nickname, date, index, prevAt }) {
    try {
      const list = await listPhotos({ date, nickname });
      const hit = list.find((p) => p.index === Number(index));
      if (!hit || !hit.createdAt) return null;
      if (prevAt !== null && hit.createdAt === prevAt) return null; // 예전 사진 그대로 — 이번엔 저장 안 됨
      return hit;
    } catch (_) {
      return null;
    }
  }

  function lightbox() {
    let el = document.querySelector(".lightbox");
    if (!el) {
      el = document.createElement("div");
      el.className = "lightbox";
      el.innerHTML = '<button class="lb-close" aria-label="닫기">×</button><img alt="동백 출석 사진"><div class="lb-cap"></div>';
      el.addEventListener("click", (e) => {
        if (e.target === el || e.target.classList.contains("lb-close")) el.classList.remove("open");
      });
      document.body.appendChild(el);
    }
    return el;
  }

  function openLightbox(url, caption) {
    const el = lightbox();
    el.querySelector("img").src = url;
    el.querySelector(".lb-cap").textContent = caption || "";
    el.classList.add("open");
  }

  // 사진 그리기를 컨테이너에 렌더. canUpload면 맨 앞에 추가 버튼을 둔다.
  function renderGrid(container, photos, { canUpload = false, onAdd } = {}) {
    container.innerHTML = "";
    container.className = "photo-grid";
    if (canUpload) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "photo-add";
      btn.textContent = "+";
      btn.setAttribute("aria-label", "사진 추가");
      btn.addEventListener("click", () => onAdd && onAdd());
      container.appendChild(btn);
    }
    for (const p of photos) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "photo-cell";
      const img = document.createElement("img");
      img.src = p.url;
      img.alt = p.caption || `${p.nickname} 출석 사진`;
      img.loading = "lazy";
      cell.appendChild(img);
      if (p.caption) {
        const cap = document.createElement("span");
        cap.className = "cap";
        cap.textContent = p.caption;
        cell.appendChild(cap);
      }
      cell.addEventListener("click", () => openLightbox(p.url, [p.nickname, p.caption].filter(Boolean).join(" · ")));
      container.appendChild(cell);
    }
    if (!photos.length && !canUpload) {
      container.className = "";
      container.innerHTML = '<p class="photo-empty">아직 올라온 사진이 없습니다.</p>';
    }
  }

  // 파일 선택 → 업로드. 성공하면 업로드된 photo 객체를 돌려준다.
  function pickAndUpload({ nickname, date, caption = "", index = 0, input }) {
    return new Promise((resolve, reject) => {
      const el = input || document.createElement("input");
      if (!input) {
        el.type = "file";
        el.accept = "image/*";
        el.style.display = "none";
        document.body.appendChild(el);
      }
      el.onchange = async () => {
        const file = el.files && el.files[0];
        if (!file) return resolve(null);
        try {
          const data = await uploadPhoto({ file, nickname, date, caption, index });
          if (data.ok) { toast("사진을 올렸어요"); resolve(data.photo); }
          else if (data.relogin) resolve(null); // 이미 로그인 화면으로 이동 중 — 알림을 겹쳐 띄우지 않는다.
          else reject(new Error(data.error || "업로드 실패"));
        } catch (err) {
          reject(err);
        } finally {
          el.value = "";
        }
      };
      el.click();
    });
  }

  window.DBPhotos = {
    API, MAX_PER_DATE, device, compressImage, listPhotos, uploadPhoto,
    renderGrid, openLightbox, pickAndUpload, toast,
  };
})();
