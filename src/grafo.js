"use strict";
// Grafo de fuerzas en <canvas>, sin librerías. Lo usan el detector y el simulador.
//
// const g = crearGrafo(canvas, {
//   tip,                 // <div> para el tooltip
//   color(n),            // relleno del nodo
//   radius(n),           // radio en px
//   shape(n),            // "circle" | "square"
//   outline(n),          // color del borde o null
//   label(n),            // true → dibuja el login siempre
//   edgeStyle(e),        // { color, alpha, len, k }
//   tipContent(n),       // [nodos o textos] para el tooltip
//   onSelect(n), onOpen(n),
// });
// g.addNode(login, props) · g.addEdge(a, b, kind) · g.reset() · g.select(n) · g.nodes · g.edges
(function (root) {
  function crearGrafo(canvas, o = {}) {
    const ctx = canvas.getContext("2d");
    const opt = {
      color: () => "#6e7681",
      radius: n => n.isTarget ? 14 : 6,
      shape: () => "circle",
      outline: n => n.isTarget ? "#e6edf3" : null,
      label: n => n.isTarget,
      edgeStyle: () => ({ color: "#8b949e", alpha: 0.35, len: 120, k: 0.01 }),
      tipContent: n => [n.login],
      onSelect: () => {}, onOpen: () => {},
      ...o,
    };
    let W = 0, H = 0, DPR = 1;
    const view = { k: 1, tx: 0, ty: 0 };
    let nodes = [], edges = [], byLogin = new Map(), edgeSet = new Set(), alpha = 0;
    let hover = null, selected = null, drag = null, pan = null;
    let autoFit = true; // encuadra solo hasta que el usuario mueva o haga zoom

    function reset() {
      nodes = []; edges = []; byLogin = new Map(); edgeSet = new Set();
      hover = selected = null; view.k = 1; view.tx = 0; view.ty = 0; autoFit = true;
    }
    function addNode(login, props = {}) {
      if (byLogin.has(login)) return Object.assign(byLogin.get(login), props);
      if (!W) resize(); // el canvas puede no tener tamaño todavía
      const a = Math.random() * Math.PI * 2, r = props.isTarget ? 0 : 120 + Math.random() * 180;
      const n = { login, isTarget: false, x: W / 2 + Math.cos(a) * r, y: H / 2 + Math.sin(a) * r, vx: 0, vy: 0, deg: 0, ...props };
      nodes.push(n); byLogin.set(login, n); alpha = 1;
      return n;
    }
    function addEdge(a, b, kind) {
      const key = a + ">" + b;
      if (edgeSet.has(key) || !byLogin.has(a) || !byLogin.has(b)) return;
      edgeSet.add(key);
      const e = { a: byLogin.get(a), b: byLogin.get(b), kind };
      e.a.deg++; e.b.deg++;
      edges.push(e);
      alpha = Math.max(alpha, 0.6);
    }
    const hasEdge = (a, b) => edgeSet.has(a + ">" + b);

    /* --- física --- */
    function step() {
      if (alpha < 0.01) return;
      const cx = W / 2, cy = H / 2;
      for (let i = 0; i < nodes.length; i++) {
        const p = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const q = nodes[j];
          let dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
          if (d2 > 300000) continue;
          if (d2 < 1) { dx = Math.random() - .5; dy = Math.random() - .5; d2 = 1; }
          const d = Math.sqrt(d2), f = 2400 / d2 * alpha, fx = dx / d * f, fy = dy / d * f;
          p.vx -= fx; p.vy -= fy; q.vx += fx; q.vy += fy;
        }
      }
      for (const e of edges) {
        const st = opt.edgeStyle(e);
        const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        // como en d3: un nodo con muchas aristas reparte su resorte entre todas, si no la física oscila
        const k = st.k * 4 / Math.max(4, Math.min(e.a.deg, e.b.deg));
        const f = (d - st.len) * k * alpha, fx = dx / d * f, fy = dy / d * f;
        e.a.vx += fx; e.a.vy += fy; e.b.vx -= fx; e.b.vy -= fy;
      }
      for (const n of nodes) {
        if (n === drag?.node) continue;
        const g = n.isTarget ? 0.05 : 0.004;
        n.vx += (cx - n.x) * g * alpha; n.vy += (cy - n.y) * g * alpha;
        n.vx *= 0.8; n.vy *= 0.8;
        const v = Math.hypot(n.vx, n.vy);
        if (v > 25) { n.vx *= 25 / v; n.vy *= 25 / v; }
        n.x += n.vx; n.y += n.vy;
      }
      alpha *= 0.992;
    }

    /* --- dibujo --- */
    function draw() {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // rejilla de instrumento que se mueve con la vista
      const paso = 40 * view.k, ox = ((view.tx % paso) + paso) % paso, oy = ((view.ty % paso) + paso) % paso;
      ctx.strokeStyle = "rgba(217,220,214,0.05)"; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = ox; x < W; x += paso) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
      for (let y = oy; y < H; y += paso) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
      ctx.translate(view.tx, view.ty); ctx.scale(view.k, view.k);
      const focus = selected || hover, linked = new Set();
      if (focus) for (const e of edges) { if (e.a === focus) linked.add(e.b); if (e.b === focus) linked.add(e.a); }

      for (const e of edges) {
        const mutual = edgeSet.has(e.b.login + ">" + e.a.login);
        if (mutual && e.a.login > e.b.login) continue; // una sola línea por pareja mutua
        const st = opt.edgeStyle(e), dim = focus && e.a !== focus && e.b !== focus;
        ctx.globalAlpha = dim ? 0.06 : st.alpha;
        ctx.strokeStyle = st.color; ctx.fillStyle = st.color;
        ctx.lineWidth = (mutual ? 2.2 : 1) / Math.sqrt(view.k);
        ctx.beginPath(); ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(e.b.x, e.b.y); ctx.stroke();
        if (!mutual) { // flecha: a sigue a b
          const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, d = Math.hypot(dx, dy) || 1, r = opt.radius(e.b) + 2;
          const ux = dx / d, uy = dy / d, px = e.b.x - ux * r, py = e.b.y - uy * r;
          ctx.beginPath(); ctx.moveTo(px, py);
          ctx.lineTo(px - ux * 7 - uy * 3.5, py - uy * 7 + ux * 3.5);
          ctx.lineTo(px - ux * 7 + uy * 3.5, py - uy * 7 - ux * 3.5); ctx.fill();
        }
      }
      for (const n of nodes) {
        const dim = focus && n !== focus && !linked.has(n);
        ctx.globalAlpha = dim ? 0.25 : 1;
        const r = opt.radius(n);
        ctx.beginPath();
        if (opt.shape(n) === "square") ctx.rect(n.x - r, n.y - r, r * 2, r * 2);
        else ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = opt.color(n); ctx.fill();
        const out = n === selected ? "#ffffff" : opt.outline(n);
        if (out && n.isTarget) { ctx.lineWidth = 2.5 / view.k; ctx.strokeStyle = out; ctx.stroke(); }
        else if (out) { // retícula: cuatro esquinas alrededor del nodo
          const m = r + 4, l = Math.max(3, r * 0.6);
          ctx.lineWidth = 1.6 / Math.sqrt(view.k); ctx.strokeStyle = out; ctx.beginPath();
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            const cx = n.x + sx * m, cy = n.y + sy * m;
            ctx.moveTo(cx - sx * l, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy - sy * l);
          }
          ctx.stroke();
        }
        if (opt.label(n) || n === focus || view.k > 1.8) {
          ctx.fillStyle = "#d9dcd6"; ctx.font = `${(n.isTarget ? 12 : 10.5) / Math.sqrt(view.k)}px ui-monospace, Consolas, monospace`;
          ctx.textAlign = "center"; ctx.fillText(n.login, n.x, n.y - r - 4);
        }
      }
      ctx.globalAlpha = 1;
    }
    // Ajusta zoom y desplazamiento para que todo el grafo quepa, con suavidad.
    function fit() {
      if (!autoFit || !nodes.length || !W) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const n of nodes) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x); y1 = Math.max(y1, n.y); }
      const k = Math.min(1.3, (W - 60) / Math.max(1, x1 - x0), (H - 90) / Math.max(1, y1 - y0));
      const tx = W / 2 - k * (x0 + x1) / 2, ty = H / 2 - k * (y0 + y1) / 2 - 15;
      view.k += (k - view.k) * 0.15; view.tx += (tx - view.tx) * 0.15; view.ty += (ty - view.ty) * 0.15;
    }
    (function loop() { step(); fit(); draw(); requestAnimationFrame(loop); })();

    function resize() {
      const r = canvas.getBoundingClientRect();
      DPR = window.devicePixelRatio || 1; W = r.width; H = r.height;
      canvas.width = W * DPR; canvas.height = H * DPR;
    }
    new ResizeObserver(resize).observe(canvas);

    /* --- ratón --- */
    const toWorld = (sx, sy) => ({ x: (sx - view.tx) / view.k, y: (sy - view.ty) / view.k });
    function pick(sx, sy) {
      const p = toWorld(sx, sy);
      let best = null, bd = Infinity;
      for (const n of nodes) {
        const d = Math.hypot(n.x - p.x, n.y - p.y);
        if (d < opt.radius(n) + 4 / view.k && d < bd) { best = n; bd = d; }
      }
      return best;
    }
    const evPos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

    canvas.addEventListener("mousedown", e => {
      const [sx, sy] = evPos(e), n = pick(sx, sy);
      if (n) drag = { node: n, moved: false }; else { pan = { sx, sy, tx: view.tx, ty: view.ty, moved: false }; autoFit = false; }
      canvas.style.cursor = "grabbing";
    });
    window.addEventListener("mousemove", e => {
      const [sx, sy] = evPos(e);
      if (drag) {
        const p = toWorld(sx, sy); drag.node.x = p.x; drag.node.y = p.y; drag.node.vx = drag.node.vy = 0;
        drag.moved = true; alpha = Math.max(alpha, 0.3); return;
      }
      if (pan) { view.tx = pan.tx + sx - pan.sx; view.ty = pan.ty + sy - pan.sy; pan.moved = true; return; }
      if (e.target !== canvas) return;
      hover = pick(sx, sy);
      const tip = opt.tip;
      if (hover && tip) {
        tip.style.display = "block";
        tip.replaceChildren(...opt.tipContent(hover));
        tip.style.left = Math.min(sx + 14, W - 270) + "px"; tip.style.top = (sy + 14) + "px";
        canvas.style.cursor = "pointer";
      } else { if (tip) tip.style.display = "none"; canvas.style.cursor = "grab"; }
    });
    window.addEventListener("mouseup", () => {
      if (drag && !drag.moved) select(drag.node);
      if (pan && !pan.moved) select(null);
      drag = pan = null; canvas.style.cursor = "grab";
    });
    canvas.addEventListener("dblclick", e => { const n = pick(...evPos(e)); if (n) opt.onOpen(n); });
    canvas.addEventListener("wheel", e => {
      e.preventDefault(); autoFit = false;
      const [sx, sy] = evPos(e), k = Math.min(5, Math.max(0.2, view.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      view.tx = sx - (sx - view.tx) * (k / view.k); view.ty = sy - (sy - view.ty) * (k / view.k); view.k = k;
    }, { passive: false });
    canvas.addEventListener("mouseleave", () => { hover = null; if (opt.tip) opt.tip.style.display = "none"; });

    function select(n) { selected = n; opt.onSelect(n); }

    return {
      addNode, addEdge, hasEdge, reset, select,
      get nodes() { return nodes; }, get edges() { return edges; },
      get byLogin() { return byLogin; }, get selected() { return selected; }, get view() { return { ...view, W, H }; },
      heat(a = 1) { alpha = Math.max(alpha, a); },
    };
  }
  root.crearGrafo = crearGrafo;
})(window);
