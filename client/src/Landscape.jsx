import React, { useEffect, useRef } from "react";
// Procedural screenprint. Mountains, watchtower and bird silhouettes are drawn at device resolution.
export default function Landscape() {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current.getContext("2d");
    let seed = 192;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const fill = (col, x, y, w, h) => {
      c.fillStyle = col;
      c.fillRect(x, y, w, h);
    };
    const shape = (pts, col) => {
      c.beginPath();
      pts.forEach(([x, y]) => c.lineTo(x, y));
      c.closePath();
      c.fillStyle = col;
      c.fill();
    };
    const line = (a, b, col, w = 1) => {
      c.beginPath();
      c.moveTo(...a);
      c.lineTo(...b);
      c.strokeStyle = col;
      c.lineWidth = w;
      c.stroke();
    };
    const grad = c.createLinearGradient(0, 0, 0, 235);
    grad.addColorStop(0, "#393685");
    grad.addColorStop(0.75, "#f58e98");
    grad.addColorStop(1, "#ffd485");
    fill(grad, 0, 0, 800, 300);
    c.fillStyle = "#fff1bb";
    c.beginPath();
    c.ellipse(
      560,
      108,
      (54 * 800 * c.canvas.clientHeight) / (300 * c.canvas.clientWidth),
      54,
      0,
      0,
      Math.PI * 2,
    );
    c.fill();
    for (let i = 0; i < 34; i++) {
      const x = r() * 800,
        y = 20 + r() * 119;
      fill("#ffd5c432", x, y, 25 + r() * 135, 1 + r() * 3);
    }
    for (let i = 0; i < 170; i++) {
      const x = r() * 790,
        y = r() * 110;
      fill("#ffffffa8", x, y, 1.6, 1.6);
    }
    for (let i = 0; i < 4; i++) {
      const x = 340 + i * 112,
        y = 16 + r() * 52;
      line([x, y], [x - 50, y + 24], "#ffffff88", 1.4);
    }
    function pine(x, y, h, color) {
      fill(color, x - h * 0.016, y - h, h * 0.032, h);
      for (let j = 0; j < 13; j++) {
        const d = (j + 1) / 15;
        for (let dir of [-1, 1]) {
          let a = x + h * dir * (0.04 + 0.15 * d) * (0.6 + 0.5 * r()),
            b = y - h + h * d;
          shape(
            [
              [x, b - h * 0.13],
              [a, b + h * 0.06],
              [x + (a - x) * 0.52, b + h * 0.035],
              [x, b + h * 0.12],
            ],
            color,
          );
        }
      }
    }
    const front = "#151838";
    for (const [k, col] of [
      "#e386a4",
      "#b1679d",
      "#744a97",
      "#4d3f87",
      "#302e68",
      front,
    ].entries()) {
      for (let x = 0; x < 800; x++) {
        const h =
          130 +
          k * 32 +
          Math.sin(x / 73 + k * 2) * 20 +
          Math.sin(x / 39 + k) * 8 +
          Math.cos(x / 15) * 4 +
          Math.sin(x / 8) * 2 +
          r() * 4 -
          Math.abs(400 - x) * 0.11;
        const y =
          k === 5
            ? 286 -
              87 * Math.exp(-Math.pow((x - 670) / 128, 2)) -
              Math.max(0, x - 620) * 0.35 +
              Math.cos(x / 26) * 4
            : h;
        fill(col, x, y, 1.3, 320);
        if (k >= 2 && r() < 0.43)
          pine(x, y + 4, r() * (2 + k * k * 0.78) + 3, col);
      }
    }
    for (let x of [
      0, 20, 46, 61, 103, 274, 300, 335, 642, 686, 713, 748, 766, 789,
    ])
      pine(x, x < 245 ? 240 : 295, 34 + r() * 100, front);
    c.save();
    c.translate(495, 0);
    for (let x of [147, 201])
      line([x, 121], [x + (x < 170 ? -14 : 14), 220], front, 6);
    for (let i = 0; i < 3; i++) {
      const l = 147 - i * 4,
        b = 123 + i * 29,
        w = 54 + i * 8;
      line([l, b], [l + w + 4, b + 29], front, 3);
      line([l + w, b], [l - 4, b + 29], front, 3);
      line([l, b], [l + w, b], front, 4);
    }
    fill(front, 126, 117, 96, 7);
    fill(front, 142, 86, 64, 31);
    for (let i = 0; i < 5; i++) fill("#ffd38b", 147 + 11 * i, 90, 8, 14);
    shape(
      [
        [132, 86],
        [174, 70],
        [217, 86],
      ],
      front,
    );
    line([190, 79], [190, 36], front, 2);
    line([130, 107], [218, 107], front, 2);
    for (let x = 130; x <= 218; x += 11) line([x, 107], [x, 117], front, 2);
    c.restore();
    for (let [x, y, w] of [
      [384, 69, 11],
      [433, 88, 7],
      [370, 100, 6],
      [406, 55, 5],
      [472, 66, 4],
    ]) {
      shape(
        [
          [x - w, y - 4],
          [x - 3, y - 3],
          [x, y],
          [x + 3, y - 4],
          [x + w, y - 6],
          [x, y + 3],
        ],
        front,
      );
    }
    const pixels = c.getImageData(0, 0, 800, 300);
    for (let i = 0; i < pixels.data.length; i += 4) {
      let v = (r() - 0.5) * 23;
      for (let j = 0; j < 3; j++) pixels.data[i + j] += v;
    }
    c.putImageData(pixels, 0, 0);
  }, []);
  return (
    <canvas
      ref={ref}
      width="800"
      height="300"
      aria-label="A lookout tower among pine trees at dusk"
    />
  );
}
