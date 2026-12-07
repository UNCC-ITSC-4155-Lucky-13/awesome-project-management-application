import { faker } from "@faker-js/faker";
import { addDays, format, setHours, startOfDay } from "date-fns";
import { millisecondsInHour } from "date-fns/constants";

const DAY_START = 9;
const DAY_END = 17;

const dayKey = (date: Date) => format(date, "yyyy-MM-dd");
const nextMorning = (date: Date) =>
  setHours(addDays(startOfDay(date), 1), DAY_START);

/** The nth weekday (0 is Sunday) of a month. A negative n counts from the end. */
function nthWeekday(year: number, month: number, weekday: number, n: number) {
  if (n < 0) {
    const last = new Date(year, month + 1, 0);
    return new Date(year, month + 1, -((last.getDay() - weekday + 7) % 7));
  }
  const first = new Date(year, month, 1);
  const offset = (weekday - first.getDay() + 7) % 7;
  return new Date(year, month, 1 + offset + (n - 1) * 7);
}

/** US company holidays for one year. */
function companyHolidays(year: number) {
  const thanksgiving = nthWeekday(year, 10, 4, 4);
  return [
    new Date(year, 0, 1),
    nthWeekday(year, 4, 1, -1), // Memorial Day
    new Date(year, 6, 4),
    nthWeekday(year, 8, 1, 1), // Labor Day
    thanksgiving,
    addDays(thanksgiving, 1),
    new Date(year, 11, 24),
    new Date(year, 11, 25),
    new Date(year, 11, 31),
  ].map(dayKey);
}

/**
 * Working time for the seeded team: 9:00 to 17:00 on weekdays, except company
 * holidays and each person's time off.
 */
export class WorkCalendar {
  private readonly holidays = new Set<string>();

  constructor(from: Date, to: Date) {
    for (let year = from.getFullYear(); year <= to.getFullYear() + 1; year++)
      for (const day of companyHolidays(year)) this.holidays.add(day);
  }

  isWorkday(date: Date, timeOff?: ReadonlySet<string>) {
    const key = dayKey(date);
    return (
      date.getDay() !== 0 &&
      date.getDay() !== 6 &&
      !this.holidays.has(key) &&
      !timeOff?.has(key)
    );
  }

  /** The instant `workdays` of working time after `from`. */
  add(from: number, workdays: number, timeOff?: ReadonlySet<string>) {
    let date = new Date(from);
    let remaining = workdays * (DAY_END - DAY_START) * millisecondsInHour;
    for (;;) {
      const dayStart = setHours(startOfDay(date), DAY_START);
      const dayEnd = setHours(startOfDay(date), DAY_END);
      if (!this.isWorkday(date, timeOff) || date >= dayEnd) {
        date = nextMorning(date);
        continue;
      }
      if (date < dayStart) date = dayStart;
      const available = dayEnd.getTime() - date.getTime();
      if (remaining <= available) return date.getTime() + remaining;
      remaining -= available;
      date = nextMorning(date);
    }
  }

  /** Working days from the day of `from` up to the day before `to`. */
  workdays(from: Date, to: Date, timeOff?: ReadonlySet<string>) {
    let count = 0;
    for (let date = startOfDay(from); date < to; date = addDays(date, 1))
      if (this.isWorkday(date, timeOff)) count++;
    return count;
  }

  /** Random blocks of one to five working days off, about three weeks a year. */
  timeOff(from: Date, to: Date) {
    const days = new Set<string>();
    const years =
      (to.getTime() - from.getTime()) / (365 * 24 * millisecondsInHour);
    for (let block = Math.round(years * 5); block > 0; block--) {
      let date = startOfDay(faker.date.between({ from, to }));
      for (let left = faker.number.int({ min: 1, max: 5 }); left > 0;) {
        if (this.isWorkday(date)) {
          days.add(dayKey(date));
          left--;
        }
        date = addDays(date, 1);
      }
    }
    return days;
  }
}
