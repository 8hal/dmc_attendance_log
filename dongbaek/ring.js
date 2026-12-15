// 동백 공용 — 작은 동심 2겹 주차 링(팀 탭·주차 링 화면). <script src="ring.js">로 부른다.
// 기하·두께·색은 전부 theme.css의 --ring-* / --stage-* 토큰에서 읽는다 — 화면마다 하드코딩하지 않는다.
// (예전엔 팀 탭과 주차 링이 각자 반지름·두께·호 구조를 따로 그려 서로 달랐다.)
// 구조는 홈 히어로(app.js buildRing)와 동일: 바깥 = 이번 주 마일리지 한 바퀴, 안 = 출석 3호(114° x 3).
(function () {
  const NS = "http://www.w3.org/2000/svg";

  function num(name, fallback) {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  }
  function tokens() {
    return {
      vb: num("--ring-vb", 48),
      rIn: num("--ring-in-r", 12.3),
      rOut: num("--ring-out-r", 16.5),
      w: num("--ring-w", 3.6),
      span: num("--ring-arc-span", 114),
      gap: num("--ring-arc-gap", 3),
      fCy: num("--ring-flower-cy", 19.4),
      fRx: num("--ring-flower-rx", 2.3),
      fRy: num("--ring-flower-ry", 4.0),
      fCore: num("--ring-flower-core", 1.7),
    };
  }
  const T = tokens();

  function el(tag, geom) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(geom || {})) n.setAttribute(k, v);
    return n;
  }
  // 색·두께는 inline style(=CSS 문맥)로 준다 — presentation attribute의 var()는 풀리지 않을 수 있다.
  function styled(n, { stroke, width, dash, offset }) {
    n.style.fill = "none";
    if (stroke) n.style.stroke = stroke;
    if (width != null) n.style.strokeWidth = String(width);
    n.style.strokeLinecap = "round";
    if (dash) n.style.strokeDasharray = dash;
    if (offset != null) n.style.strokeDashoffset = String(offset);
    return n;
  }
  function pt(deg, r, cx, cy) {
    const a = ((deg - 90) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }
  function arcPath(a0, a1, r, cx, cy) {
    const [x0, y0] = pt(a0, r, cx, cy);
    const [x1, y1] = pt(a1, r, cx, cy);
    return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }

  // svg 요소에 동심 2겹 링을 그린다. score=이번 주 점수, km/goalKm=이번 주 거리·목표.
  function render(svg, { score = 0, km = 0, goalKm = 0, size, cls, days = 7 } = {}) {
    const t = T;
    const cx = t.vb / 2, cy = t.vb / 2;
    svg.setAttribute("viewBox", `0 0 ${t.vb} ${t.vb}`);
    svg.setAttribute("aria-hidden", "true");
    if (cls) svg.setAttribute("class", cls);
    if (size) { svg.style.width = size + "px"; svg.style.height = size + "px"; }
    svg.textContent = "";

    // 7/7(풀출석)이면 안쪽 호가 금색으로 만개한다 — 홈 히어로(.bloom.full)와 같은 색 규칙.
    const full = score >= days;
    const goalColor = full ? "var(--stage-full)" : "var(--stage-goal)";
    const overColor = full ? "var(--stage-full)" : "var(--stage-over)";

    // 바깥 = 마일리지. 트랙(한 바퀴) + 채움(한 바퀴, 12시부터).
    const C_OUT = 2 * Math.PI * t.rOut;
    svg.append(styled(el("circle", { cx, cy, r: t.rOut }), { stroke: "var(--stage-base)", width: t.w }));
    if (goalKm > 0) {
      const p = Math.min(km / goalKm, 1);
      if (p > 0.001) {
        const c = el("circle", { cx, cy, r: t.rOut, transform: `rotate(-90 ${cx} ${cy})` });
        svg.append(styled(c, { stroke: "var(--stage-mile)", width: t.w, dash: `${(C_OUT * p).toFixed(2)} ${C_OUT.toFixed(2)}` }));
      }
      if (km > goalKm) {
        const ov = Math.min((km - goalKm) / goalKm, 1);
        const c = el("circle", { cx, cy, r: t.rOut, transform: `rotate(-90 ${cx} ${cy})` });
        svg.append(styled(c, { stroke: "var(--stage-over)", width: t.w, dash: `${(C_OUT * ov).toFixed(2)} ${C_OUT.toFixed(2)}`, offset: -C_OUT * p }));
      }
    }

    // 안 = 출석 3호. 트랙(한 바퀴, 이음새 없게) + 호 3개.
    svg.append(styled(el("circle", { cx, cy, r: t.rIn }), { stroke: "var(--stage-base)", width: t.w }));
    const LEN = 2 * Math.PI * t.rIn * (t.span / 360);
    const step = 360 / 3;
    for (let i = 0; i < 3; i += 1) {
      const d = arcPath(i * step + t.gap, i * step + t.gap + t.span, t.rIn, cx, cy);
      const f = Math.max(0, Math.min(1, score - i));
      if (f > 0.001) {
        svg.append(styled(el("path", { d }), { stroke: goalColor, width: t.w, dash: `${(LEN * f).toFixed(2)} ${(LEN + 4).toFixed(2)}` }));
      }
      const fo = Math.max(0, Math.min(1, score - 3 - i));
      if (fo > 0.001) {
        svg.append(styled(el("path", { d }), { stroke: overColor, width: t.w, dash: `${(LEN * fo).toFixed(2)} ${(LEN + 4).toFixed(2)}` }));
      }
    }

    // 7/7(풀출석)이면 가운데에 동백꽃이 피어난다 — 홈 히어로(.sprout)와 같은 꽃잎 5장·금색.
    if (full) {
      const g = el("g", {});
      for (let i = 0; i < 5; i += 1) {
        const petal = el("ellipse", { cx, cy: t.fCy, rx: t.fRx, ry: t.fRy, transform: `rotate(${(i * 72).toFixed(1)} ${cx} ${cy})` });
        petal.style.fill = "var(--stage-full)";
        g.append(petal);
      }
      const core = el("circle", { cx, cy, r: t.fCore });
      core.style.fill = "var(--stage-base)";
      g.append(core);
      svg.append(g);
    }
    return svg;
  }

  window.DBRing = { render, html, tokens: () => T };

  // 같은 링을 SVG 문자열로 돌려준다 — innerHTML로 행을 만드는 화면(주차 링)용.
  function html(state) {
    const svg = document.createElementNS(NS, "svg");
    render(svg, state);
    return svg.outerHTML;
  }
})();
