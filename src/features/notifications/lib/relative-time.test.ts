import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  describeRelativeTime,
  nextRefreshDelay,
  parseNotificationDate,
} from "./relative-time.ts";

const NOW = Date.parse("2026-12-08T12:00:00.000Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe("describeRelativeTime", () => {
  it("treats the first seconds as 'now'", () => {
    assert.deepEqual(describeRelativeTime(ago(0), NOW), { kind: "now" });
    assert.deepEqual(describeRelativeTime(ago(44_000), NOW), { kind: "now" });
  });

  it("never shows 0 minutes", () => {
    assert.deepEqual(describeRelativeTime(ago(46_000), NOW), {
      kind: "ago",
      unit: "minute",
      value: 1,
    });
  });

  it("floors minutes, hours, days and weeks", () => {
    assert.deepEqual(describeRelativeTime(ago(2 * MIN + 59_000), NOW), {
      kind: "ago",
      unit: "minute",
      value: 2,
    });
    assert.deepEqual(describeRelativeTime(ago(59 * MIN), NOW), {
      kind: "ago",
      unit: "minute",
      value: 59,
    });
    assert.deepEqual(describeRelativeTime(ago(HOUR), NOW), {
      kind: "ago",
      unit: "hour",
      value: 1,
    });
    assert.deepEqual(describeRelativeTime(ago(23 * HOUR + 59 * MIN), NOW), {
      kind: "ago",
      unit: "hour",
      value: 23,
    });
    assert.deepEqual(describeRelativeTime(ago(DAY), NOW), {
      kind: "ago",
      unit: "day",
      value: 1,
    });
    assert.deepEqual(describeRelativeTime(ago(2 * DAY), NOW), {
      kind: "ago",
      unit: "day",
      value: 2,
    });
    assert.deepEqual(describeRelativeTime(ago(7 * DAY), NOW), {
      kind: "ago",
      unit: "week",
      value: 1,
    });
  });

  it("falls back to an absolute date after four weeks", () => {
    assert.deepEqual(describeRelativeTime(ago(28 * DAY), NOW), {
      kind: "ago",
      unit: "week",
      value: 4,
    });
    assert.deepEqual(describeRelativeTime(ago(34 * DAY), NOW), {
      kind: "ago",
      unit: "week",
      value: 4,
    });
    assert.deepEqual(describeRelativeTime(ago(35 * DAY), NOW), { kind: "date" });
  });

  it("reads a future timestamp (clock skew) as 'now'", () => {
    assert.deepEqual(describeRelativeTime(ago(-5 * MIN), NOW), { kind: "now" });
  });

  it("reports an unparsable value as invalid", () => {
    assert.deepEqual(describeRelativeTime("not a date", NOW), { kind: "invalid" });
  });
});

describe("parseNotificationDate", () => {
  it("reads a zone-less server timestamp as UTC", () => {
    assert.equal(
      parseNotificationDate("2026-12-08T10:00:00.000").toISOString(),
      "2026-12-08T10:00:00.000Z",
    );
    assert.equal(
      parseNotificationDate("2026-12-08 10:00:00").toISOString(),
      "2026-12-08T10:00:00.000Z",
    );
  });

  it("keeps an explicit offset untouched", () => {
    assert.equal(
      parseNotificationDate("2026-12-08T10:00:00+03:00").toISOString(),
      "2026-12-08T07:00:00.000Z",
    );
    assert.equal(
      parseNotificationDate("2026-12-08T10:00:00Z").toISOString(),
      "2026-12-08T10:00:00.000Z",
    );
  });
});

describe("nextRefreshDelay", () => {
  it("refreshes fresh items often and old ones rarely", () => {
    assert.equal(nextRefreshDelay(ago(MIN), NOW), 30_000);
    assert.equal(nextRefreshDelay(ago(3 * HOUR), NOW), 5 * MIN);
    assert.equal(nextRefreshDelay(ago(3 * DAY), NOW), HOUR);
  });
});
