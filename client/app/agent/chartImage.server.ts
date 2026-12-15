import fs from "node:fs/promises";
import { Resvg } from "@resvg/resvg-js";
import type { Candle } from "@brain-lock/kiwoom";
import { sma } from "./indicators";

export type ChartImageOptions = {
  title: string;
  maPeriods: readonly number[];
  bars: number;
  outPath: string;
};

const WIDTH = 1400;
const HEIGHT = 800;
const LEFT = 10;
const RIGHT = 90;
const PRICE_TOP = 56;
const PRICE_BOTTOM = 560;
const VOLUME_TOP = 584;
const VOLUME_BOTTOM = 770;
const UP = "#e03131"; // 양봉
const DOWN = "#1c5fd4"; // 음봉
const MA_COLORS = ["#f08c00", "#2f9e44", "#9c36b5", "#0c8599", "#495057", "#d6336c", "#5f3dc4", "#862e9c", "#000000"];
const FONT = "Malgun Gothic, sans-serif";

const escapeXml = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// "YYYYMMDD" → "MM/DD", "YYYYMMDDHHmmss" → "MM/DD HH:mm"
function timeLabel(time: string): string {
  const date = `${time.slice(4, 6)}/${time.slice(6, 8)}`;
  return time.length > 8 ? `${date} ${time.slice(8, 10)}:${time.slice(10, 12)}` : date;
}

export function buildChartSvg(
  candles: Candle[],
  opts: Omit<ChartImageOptions, "outPath">
): string {
  if (candles.length === 0) throw new Error("봉 데이터가 없습니다");

  const visible = candles.slice(-opts.bars);
  const offset = candles.length - visible.length;
  const closes = candles.map((c) => c.close);
  // 화면 밖 앞쪽 봉까지 써서 계산한 뒤 보이는 구간만 남긴다
  const maLines = opts.maPeriods.map((period, i) => ({
    period,
    color: MA_COLORS[i % MA_COLORS.length],
    values: sma(closes, period).slice(offset),
  }));

  const maValues = maLines.flatMap((l) => l.values).filter((v): v is number => v !== null);
  const priceMax = Math.max(...visible.map((c) => c.high), ...maValues);
  const priceMin = Math.min(...visible.map((c) => c.low), ...maValues);
  const priceSpan = priceMax - priceMin || 1;
  const volumeMax = Math.max(...visible.map((c) => c.volume)) || 1;

  const slot = (WIDTH - LEFT - RIGHT) / visible.length;
  const cx = (i: number) => LEFT + slot * (i + 0.5);
  const py = (p: number) => PRICE_BOTTOM - ((p - priceMin) / priceSpan) * (PRICE_BOTTOM - PRICE_TOP);
  const vy = (v: number) => VOLUME_BOTTOM - (v / volumeMax) * (VOLUME_BOTTOM - VOLUME_TOP);
  const bodyWidth = Math.max(slot * 0.7, 1);
  const n = (v: number) => v.toFixed(1);

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" font-family="${FONT}">`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>`,
    `<text x="${LEFT + 4}" y="24" font-size="20" font-weight="bold">${escapeXml(opts.title)}</text>`,
  ];

  // 이평선 범례
  maLines.forEach((line, i) => {
    parts.push(
      `<text x="${LEFT + 4 + i * 90}" y="46" font-size="14" fill="${line.color}">MA <tspan font-weight="bold">${line.period}</tspan></text>`
    );
  });

  // 가격 눈금
  for (let i = 0; i <= 5; i++) {
    const p = priceMin + (priceSpan * i) / 5;
    const y = py(p);
    parts.push(
      `<line x1="${LEFT}" x2="${WIDTH - RIGHT}" y1="${n(y)}" y2="${n(y)}" stroke="#e9ecef"/>`,
      `<text x="${WIDTH - RIGHT + 6}" y="${n(y + 5)}" font-size="13" fill="#495057">${Math.round(p).toLocaleString("en-US")}</text>`
    );
  }

  // 시간 눈금
  const tickCount = Math.min(6, visible.length);
  for (let t = 0; t < tickCount; t++) {
    const i = Math.round(((visible.length - 1) * t) / Math.max(tickCount - 1, 1));
    const anchor = t === 0 ? "start" : t === tickCount - 1 ? "end" : "middle";
    parts.push(
      `<text x="${n(cx(i))}" y="${HEIGHT - 8}" font-size="13" fill="#495057" text-anchor="${anchor}">${timeLabel(visible[i].time)}</text>`
    );
  }

  // 캔들과 거래량
  visible.forEach((c, i) => {
    const color = c.close >= c.open ? UP : DOWN;
    const top = py(Math.max(c.open, c.close));
    const height = Math.max(py(Math.min(c.open, c.close)) - top, 1);
    const x = cx(i);
    parts.push(
      `<line x1="${n(x)}" x2="${n(x)}" y1="${n(py(c.high))}" y2="${n(py(c.low))}" stroke="${color}"/>`,
      `<rect class="candle" x="${n(x - bodyWidth / 2)}" y="${n(top)}" width="${n(bodyWidth)}" height="${n(height)}" fill="${color}"/>`,
      `<rect x="${n(x - bodyWidth / 2)}" y="${n(vy(c.volume))}" width="${n(bodyWidth)}" height="${n(VOLUME_BOTTOM - vy(c.volume))}" fill="${color}"/>`
    );
  });

  // 이평선
  for (const line of maLines) {
    const points = line.values
      .map((v, i) => (v === null ? null : `${n(cx(i))},${n(py(v))}`))
      .filter((p): p is string => p !== null);
    if (points.length > 1) {
      parts.push(
        `<polyline class="ma" points="${points.join(" ")}" fill="none" stroke="${line.color}" stroke-width="1.5"/>`
      );
    }
  }

  parts.push(
    `<text x="${WIDTH - RIGHT + 6}" y="${VOLUME_TOP + 12}" font-size="13" fill="#495057">거래량</text>`,
    `</svg>`
  );
  return parts.join("");
}

export async function renderChartPng(
  candles: Candle[],
  opts: ChartImageOptions
): Promise<void> {
  const svg = buildChartSvg(candles, opts);
  const png = new Resvg(svg, {
    font: { loadSystemFonts: true, defaultFontFamily: "Malgun Gothic" },
  })
    .render()
    .asPng();
  await fs.writeFile(opts.outPath, png);
}
