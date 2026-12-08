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

  async function compressImage(file, maxSide = 1280, quality = 0.82) {
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = dataUrl;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/jpeg", quality);
  }

  async function listPhotos({ date = "", nickname = "" } = {}) {
    const q = new URLSearchParams({ action: "list-photos" });
    if (date) q.set("date", date);
    if (nickname) q.set("nickname", nickname);
    const res = await fetch(`${API}?${q}`);
    const data = await res.json().catch(() => ({}));
    return (data && data.ok && data.photos) || [];
  }

  async function uploadPhoto({ file, nickname, date, caption = "", index = 0 }) {
    const imageBase64 = await compressImage(file);
    const body = { nickname, date, caption, index, imageBase64 };
    const d = device();
    if (d && d.token) body.rememberToken = d.token;
    const res = await fetch(`${API}?action=upload-photo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return await res.json().catch(() => ({ ok: false, error: "네트워크 오류" }));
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
          if (data.ok) resolve(data.photo);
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
    renderGrid, openLightbox, pickAndUpload,
  };
})();
