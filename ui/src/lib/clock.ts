export type DayState = 'past' | 'today' | 'future';

const monthInitials = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export function calendarMonths(now: Date) {
	const year = now.getFullYear();
	const currentMonth = now.getMonth();
	const currentDay = now.getDate();

	return monthInitials.map((initial, index) => ({
		initial,
		index,
		days: Array.from({ length: new Date(year, index + 1, 0).getDate() }, (_, dayIndex) => {
			const day = dayIndex + 1;
			const weekday = new Date(year, index, day).getDay();
			const state: DayState =
				index < currentMonth || (index === currentMonth && day < currentDay)
					? 'past'
					: index === currentMonth && day === currentDay
						? 'today'
						: 'future';

			return { day, state, weekend: weekday === 0 || weekday === 6 };
		})
	}));
}

export function clockTime(now: Date) {
	return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function parseClockPreview(value: string | null, today = new Date()) {
	const match = value?.match(/^(?:(\d{4})-(\d{2})-(\d{2})T)?(\d{2}):(\d{2})$/);
	if (!match) return null;

	const year = match[1] ? Number(match[1]) : today.getFullYear();
	const month = match[2] ? Number(match[2]) - 1 : today.getMonth();
	const day = match[3] ? Number(match[3]) : today.getDate();
	const hours = Number(match[4]);
	const minutes = Number(match[5]);
	const date = new Date(year, month, day, hours, minutes);

	return date.getFullYear() === year &&
		date.getMonth() === month &&
		date.getDate() === day &&
		date.getHours() === hours &&
		date.getMinutes() === minutes
		? date
		: null;
}

type ClockRuntime = {
	now: () => Date;
	schedule: (callback: () => void, delay: number) => number;
	cancel: (timer: number) => void;
};

export function startMinuteClock(
	update: (date: Date) => void,
	runtime: ClockRuntime = {
		now: () => new Date(),
		schedule: (callback, delay) => window.setTimeout(callback, delay),
		cancel: (timer) => window.clearTimeout(timer)
	}
) {
	let timer: number | undefined;
	let stopped = false;

	const refresh = () => {
		if (stopped) return;
		if (timer !== undefined) runtime.cancel(timer);
		const date = runtime.now();
		update(date);
		timer = runtime.schedule(refresh, 60_000 - date.getSeconds() * 1000 - date.getMilliseconds());
	};

	refresh();

	return {
		refresh,
		stop() {
			stopped = true;
			if (timer !== undefined) runtime.cancel(timer);
		}
	};
}
