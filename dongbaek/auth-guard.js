// 동백 로그인 가드 — 기기 토큰이 없으면 로그인/가입 화면(join.html)으로 보낸다.
// 회원 화면(my·team·calendar·exception·garmin·more)이 <head>에서 동기로 불러 쓴다.
// index(로그인 카드)·join(로그인/가입)·admin(별도 인증)·privacy는 부르지 않는다.
// 원래 있던 화면은 ?next= 로 넘겨 로그인 뒤 되돌아온다(같은 폴더의 .html만 허용).
(function () {
  function device() {
    try {
      var dev = JSON.parse(localStorage.getItem("dongbaek-device") || "null");
      return dev && dev.nickname && dev.token ? dev : null;
    } catch (_) {
      return null;
    }
  }
  if (device()) return;
  if (/\/join\.html$/.test(location.pathname)) return; // 방어: 무한 리다이렉트 방지
  var here = (location.pathname.split("/").pop() || "index.html").replace(/[^a-z0-9._-]/gi, "");
  if (!/\.html$/.test(here) || here === "join.html") here = "index.html";
  location.replace("join.html?next=" + encodeURIComponent(here));
})();
