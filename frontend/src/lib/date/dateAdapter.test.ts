import { describe, expect, it } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { useCalendarConfig } from "./dateAdapter";
import persian from "react-date-object/calendars/persian";
import gregorian from "react-date-object/calendars/gregorian";

// Plain .ts (not .tsx) file per plan's frontmatter -- esbuild's default "ts" loader
// (not "tsx") rejects inline JSX syntax in a .ts-extensioned file, so this wrapper
// uses React.createElement rather than a JSX expression (Rule 1/3 fix: the plan's
// original JSX-in-.ts wrapper failed to even parse, not a "module missing" RED).
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(I18nextProvider, { i18n }, children);

describe("useCalendarConfig", () => {
  it("returns the persian calendar for calendarPref='jalali'", () => {
    const { result } = renderHook(() => useCalendarConfig("jalali"), { wrapper });
    expect(result.current.calendar).toBe(persian);
  });

  it("returns the gregorian calendar for calendarPref='gregorian'", () => {
    const { result } = renderHook(() => useCalendarConfig("gregorian"), { wrapper });
    expect(result.current.calendar).toBe(gregorian);
  });
});
