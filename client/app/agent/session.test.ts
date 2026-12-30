import assert from "node:assert/strict";
import { test } from "node:test";
import { getSessionZone } from "./session";

// KST 시각을 Date로 만든다
const kst = (iso: string) => new Date(`${iso}+09:00`);

test("평일 07:59 장전", () => assert.equal(getSessionZone(kst("2026-12-14T07:59:00")), "장전"));
test("평일 08:00 프리", () => assert.equal(getSessionZone(kst("2026-12-14T08:00:00")), "프리"));
test("평일 09:00 1구간", () => assert.equal(getSessionZone(kst("2026-12-14T09:00:00")), "1구간"));
test("평일 09:59 1구간", () => assert.equal(getSessionZone(kst("2026-12-14T09:59:00")), "1구간"));
test("평일 10:00 2구간", () => assert.equal(getSessionZone(kst("2026-12-14T10:00:00")), "2구간"));
test("평일 13:59 2구간", () => assert.equal(getSessionZone(kst("2026-12-14T13:59:00")), "2구간"));
test("평일 14:00 3구간", () => assert.equal(getSessionZone(kst("2026-12-14T14:00:00")), "3구간"));
test("평일 15:30 애프터", () => assert.equal(getSessionZone(kst("2026-12-14T15:30:00")), "애프터"));
test("평일 20:00 마감", () => assert.equal(getSessionZone(kst("2026-12-14T20:00:00")), "마감"));
test("토요일 10:00 마감", () => assert.equal(getSessionZone(kst("2026-12-12T10:00:00")), "마감"));
test("일요일 23:30 UTC는 KST 월요일 08:30이라 프리", () =>
  assert.equal(getSessionZone(new Date("2026-12-13T23:30:00Z")), "프리"));
