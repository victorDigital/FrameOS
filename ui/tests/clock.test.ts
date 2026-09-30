import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calendarMonths, clockTime, parseClockPreview, startMinuteClock } from '../src/lib/clock';

test('real month lengths include Gregorian leap-year century rules', () => {
	for (const [year, februaryDays, total] of [
		[1900, 28, 365],
		[2000, 29, 366],
		[2026, 28, 365],
		[2028, 29, 366],
		[2100, 28, 365]
	]) {
		const months = calendarMonths(new Date(year, 0, 1));
		assert.deepEqual(
			months.map((month) => month.days.length),
			[31, februaryDays, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
		);
		assert.equal(months.flatMap((month) => month.days).length, total);
		assert.equal(months.map((month) => month.initial).join(' '), 'J F M A M J J A S O N D');
	}
});

test('every date in a leap year has exactly one today dot and the correct elapsed-day count', () => {
	for (let ordinal = 0; ordinal < 366; ordinal++) {
		const date = new Date(2028, 0, ordinal + 1, 12);
		const days = calendarMonths(date).flatMap((month) => month.days);
		assert.equal(days.filter((day) => day.state === 'past').length, ordinal);
		assert.equal(days.filter((day) => day.state === 'today').length, 1);
		assert.equal(days.filter((day) => day.state === 'future').length, 365 - ordinal);
		assert.equal(days[ordinal].state, 'today');
	}
});

test('local midnight and end-of-day use the same local calendar date', () => {
	const midnight = new Date(2026, 8, 30, 0, 0);
	const evening = new Date(2026, 8, 30, 23, 59);
	assert.deepEqual(calendarMonths(midnight), calendarMonths(evening));
	assert.equal(clockTime(midnight), '00:00');
	assert.equal(clockTime(evening), '23:59');
	assert.equal(clockTime(new Date(2026, 8, 30, 7, 4)), '07:04');
});

test('weekends follow actual weekdays, including leap days and different month starts', () => {
	const september = calendarMonths(new Date(2026, 8, 30))[8];
	assert.deepEqual(
		september.days.filter((day) => day.weekend).map((day) => day.day),
		[5, 6, 12, 13, 19, 20, 26, 27]
	);
	assert.equal(calendarMonths(new Date(2020, 1, 29))[1].days[28].weekend, true);
	assert.equal(calendarMonths(new Date(2028, 1, 29))[1].days[28].weekend, false);
	const sunday = calendarMonths(new Date(2023, 0, 1))[0].days[0];
	assert.equal(sunday.weekend, true);
	assert.equal(sunday.state, 'today');
	assert.equal(calendarMonths(new Date(2026, 0, 1))[0].days[0].weekend, false);
});

test('preview accepts local dates and rejects invalid calendar or time values', () => {
	const today = new Date(2026, 8, 30);
	assert.equal(parseClockPreview('17:20', today)?.getDate(), 30);
	assert.equal(parseClockPreview('2028-02-29T17:20')?.getDate(), 29);
	for (const value of [
		null,
		'',
		'2026-02-29T17:20',
		'2026-04-31T17:20',
		'2026-13-01T17:20',
		'24:00',
		'17:60',
		'17:20:30',
		'2026-09-30T17:20Z'
	]) {
		assert.equal(parseClockPreview(value), null);
	}
});

test('minute scheduling rolls into a new year and resynchronizes after a suspended browser', () => {
	let current = new Date(2027, 11, 31, 23, 59, 59, 750);
	let scheduled: (() => void) | undefined;
	let delay = 0;
	let timerId = 0;
	const cancelled: number[] = [];
	const snapshots: Date[] = [];
	const clock = startMinuteClock((date) => snapshots.push(date), {
		now: () => current,
		schedule(callback, milliseconds) {
			scheduled = callback;
			delay = milliseconds;
			return ++timerId;
		},
		cancel(timer) {
			cancelled.push(timer);
		}
	});

	assert.equal(delay, 250);
	assert.equal(
		calendarMonths(snapshots.at(-1)!)
			.flatMap((month) => month.days)
			.filter((day) => day.state === 'past').length,
		364
	);
	current = new Date(2028, 0, 1);
	scheduled!();
	assert.equal(clockTime(snapshots.at(-1)!), '00:00');
	assert.equal(snapshots.at(-1)!.getFullYear(), 2028);
	assert.equal(calendarMonths(snapshots.at(-1)!)[1].days.length, 29);
	assert.equal(
		calendarMonths(snapshots.at(-1)!)
			.flatMap((month) => month.days)
			.filter((day) => day.state === 'future').length,
		365
	);
	assert.equal(delay, 60_000);

	current = new Date(2028, 1, 29, 7, 4, 12, 123);
	clock.refresh();
	assert.equal(clockTime(snapshots.at(-1)!), '07:04');
	assert.equal(calendarMonths(snapshots.at(-1)!)[1].days[28].state, 'today');
	assert.equal(delay, 47_877);
	assert.deepEqual(cancelled, [1, 2]);

	const count = snapshots.length;
	clock.stop();
	scheduled!();
	clock.refresh();
	assert.equal(snapshots.length, count);
	assert.deepEqual(cancelled, [1, 2, 3]);
});
