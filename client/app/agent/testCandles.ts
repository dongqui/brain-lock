import type { Candle } from "@brain-lock/kiwoom";

// 테스트용 봉 생성 도우미
const candle = (i: number, price: number, volume = 100): Candle => ({
  time: String(20250101 + i),
  open: price,
  high: price,
  low: price,
  close: price,
  volume,
});

export const flat = (n: number, price: number): Candle[] =>
  Array.from({ length: n }, (_, i) => candle(i, price));

export const rising = (n: number): Candle[] =>
  Array.from({ length: n }, (_, i) => candle(i, 1000 + i * 10));

export const falling = (n: number): Candle[] =>
  Array.from({ length: n }, (_, i) => candle(i, 10000 - i * 10));

export const withLastVolume = (candles: Candle[], volume: number): Candle[] => [
  ...candles.slice(0, -1),
  { ...candles[candles.length - 1], volume },
];

// 저점 → 고점 → 현재가로 이어지는 3봉
export const swingCandles = (low: number, high: number, last: number): Candle[] => [
  candle(0, low),
  candle(1, high),
  candle(2, last),
];
