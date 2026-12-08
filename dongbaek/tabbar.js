// 동백 공용 하단 탭바. 각 페이지는 <body data-tab="home"> 처럼 현재 탭을 지정한다.
// 4탭 IA: 홈(오늘) · 주간(나) · 팀(우리) · 더보기. '주차 링'은 더보기에서 진입하는 하위 화면(탭 아님).
(function () {
  const TABS = [
    { id: "home", href: "index.html", label: "홈",
      icon: '<path d="M3 10.6 12 3l9 7.6"/><path d="M5.5 9.2V21h13V9.2"/>' },
    { id: "records", href: "my.html", label: "주간",
      icon: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12l4.4-4.4"/><circle cx="12" cy="12" r="1.5"/>' },
    { id: "team", href: "team.html", label: "팀",
      icon: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.2a3.2 3.2 0 0 1 0 6M21 20a6 6 0 0 0-3.6-5.5"/>' },
    { id: "more", href: "more.html", label: "더보기",
      icon: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>' },
  ];
  // 테마 미리보기: 주소에 ?theme=dark 를 붙이면 다크 모드 토큰이 적용된다(theme.css).
  const theme = new URLSearchParams(location.search).get("theme");
  if (theme === "dark" || theme === "light") document.documentElement.dataset.theme = theme;
  const cur = document.body.dataset.tab || "";
  const nav = document.createElement("nav");
  nav.className = "tabbar";
  nav.setAttribute("aria-label", "주요 화면");
  nav.innerHTML = TABS.map((t) => {
    const active = t.id === cur;
    return `<a href="${t.href}" class="${active ? "active" : ""}"${active ? ' aria-current="page"' : ""}>
      <svg viewBox="0 0 24 24" aria-hidden="true">${t.icon}</svg><span>${t.label}</span></a>`;
  }).join("");
  document.body.classList.add("has-tabbar");
  document.body.appendChild(nav);
})();
