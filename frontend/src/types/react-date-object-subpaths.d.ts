// react-date-object ships a top-level index.d.ts (see node_modules/react-date-object)
// but no per-subpath declaration files for its calendars/locales plugin objects --
// this project imports those exact subpaths directly per RESEARCH.md Pitfall C
// (the calendar/locale objects are NOT bundled by the top-level export). Without
// these ambient declarations, `tsc --noEmit` fails with TS7016 (implicit `any`)
// on every subpath import in frontend/src/lib/date/dateAdapter.ts.
declare module "react-date-object/calendars/persian";
declare module "react-date-object/calendars/gregorian";
declare module "react-date-object/locales/persian_fa";
declare module "react-date-object/locales/gregorian_en";
