// 동백 공용 피드백 — docs/dongbaek/12-design-principles.md 원칙 11.
//   결과 확인 → DBToast(자동 사라짐) · 되돌릴 수 없는 결정 → DBConfirm(앱 내 모달).
//   네이티브 alert/confirm/prompt 는 쓰지 않는다.
(function () {
  function ensureToast() {
    let el = document.querySelector(".db-toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "db-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    return el;
  }

  // 결과 확인용 토스트. type: "ok"(기본, 2.4s) | "error"(4.5s — 짧게 사라지지 않게).
  function toast(msg, type) {
    const el = ensureToast();
    el.textContent = msg;
    el.classList.toggle("err", type === "error");
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), type === "error" ? 4500 : 2400);
  }

  // 앱 내 확인 모달 — 네이티브 confirm 대체(Promise<boolean>). 되돌릴 수 없는 결정에만.
  function confirmModal(message, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const scrim = document.createElement("div");
      scrim.className = "db-modal-scrim";
      scrim.innerHTML =
        '<div class="db-modal" role="dialog" aria-modal="true">' +
        '<p class="db-modal-msg"></p>' +
        '<div class="db-modal-actions">' +
        '<button type="button" class="btn db-modal-cancel"></button>' +
        '<button type="button" class="btn btn-primary db-modal-ok"></button>' +
        "</div></div>";
      scrim.querySelector(".db-modal-msg").textContent = message;
      const okBtn = scrim.querySelector(".db-modal-ok");
      const cancelBtn = scrim.querySelector(".db-modal-cancel");
      okBtn.textContent = opts.okText || "확인";
      cancelBtn.textContent = opts.cancelText || "취소";
      const done = (val) => {
        document.removeEventListener("keydown", onKey);
        scrim.remove();
        resolve(val);
      };
      const onKey = (e) => { if (e.key === "Escape") done(false); };
      okBtn.addEventListener("click", () => done(true));
      cancelBtn.addEventListener("click", () => done(false));
      scrim.addEventListener("click", (e) => { if (e.target === scrim) done(false); });
      document.addEventListener("keydown", onKey);
      document.body.appendChild(scrim);
      okBtn.focus();
    });
  }

  window.DBToast = toast;
  window.DBConfirm = confirmModal;
})();
