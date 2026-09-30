<script lang="ts">
	import '@fontsource/geist/latin-400.css';
	import { onMount } from 'svelte';
	import { calendarMonths, clockTime, parseClockPreview, startMinuteClock } from '$lib/clock';

	let now = $state<Date | null>(null);
	const months = $derived(now ? calendarMonths(now) : []);
	const time = $derived(now ? clockTime(now) : '');
	const year = $derived(now?.getFullYear());
	const dateDescription = $derived(
		now ? new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(now) : ''
	);

	onMount(() => {
		const preview = parseClockPreview(new URLSearchParams(window.location.search).get('preview'));
		if (preview) {
			now = preview;
			return;
		}

		const clock = startMinuteClock((date) => {
			now = date;
		});
		const resume = () => {
			if (document.visibilityState === 'visible') clock.refresh();
		};

		document.addEventListener('visibilitychange', resume);
		window.addEventListener('pageshow', resume);
		window.addEventListener('focus', resume);

		return () => {
			clock.stop();
			document.removeEventListener('visibilitychange', resume);
			window.removeEventListener('pageshow', resume);
			window.removeEventListener('focus', resume);
		};
	});
</script>

<svelte:head>
	<title>Clock</title>
	<meta
		name="description"
		content="A live digital clock and annual day calendar for the Pictureframe display."
	/>
	<meta name="theme-color" content="#000000" />
</svelte:head>

<main class="clock" aria-label="Annual calendar clock">
	{#if now}
		<p class="sr-only">
			{time} on {dateDescription}. Each column represents a month, with one dot per day. Past days
			are ivory, today is orange, and future days are graphite. Saturdays and Sundays use a slightly
			dimmer shade.
		</p>
		<div class="calendar" aria-hidden="true">
			{#each months as month}
				<div class="month">
					<div class="days">
						{#each month.days as day}
							<span class="day" data-state={day.state} data-weekend={day.weekend ? '' : undefined}
							></span>
						{/each}
					</div>
					<span class="month-label" class:future={month.index > now.getMonth()}>
						{month.initial}
					</span>
				</div>
			{/each}
		</div>
		<div class="readout" aria-hidden="true">
			<time class="time" datetime={time}>{time}</time>
			<span class="year">{year}</span>
		</div>
	{/if}
</main>

<style>
	.clock {
		--ivory: #f4f1e8;
		--graphite: #454748;
		--orange: #b85f35;
		--day-size: min(1.56vw, 1.04dvh);
		position: fixed;
		inset: 0;
		overflow: hidden;
		background: #000;
		color: var(--ivory);
		font-family: 'Geist', sans-serif;
		font-weight: 400;
	}

	.calendar {
		position: absolute;
		top: 9.1vmin;
		right: 9.1vmin;
		left: 9.1vmin;
		display: grid;
		grid-template-columns: repeat(12, 2.5vw);
		justify-content: space-between;
	}

	.month {
		min-width: 0;
		text-align: center;
	}

	.days {
		display: grid;
		height: 48dvh;
		grid-template-rows: repeat(31, minmax(0, 1fr));
	}

	.day {
		width: var(--day-size);
		height: var(--day-size);
		place-self: center;
		border-radius: 50%;
		background: var(--graphite);
	}

	.day[data-state='past'] {
		background: var(--ivory);
	}

	.day[data-state='past'][data-weekend] {
		background: #c9c6be;
	}

	.day[data-state='future'][data-weekend] {
		background: #353738;
	}

	.day[data-state='today'] {
		background: var(--orange);
	}

	.month-label {
		display: block;
		margin-top: 1.6dvh;
		font-size: 2.35vmin;
		line-height: 1.2;
	}

	.month-label.future {
		color: #737575;
	}

	.readout {
		position: absolute;
		bottom: 8%;
		left: 9.4%;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 1.3dvh;
	}

	.time {
		font-size: min(10.1vw, 7dvh);
		line-height: 1;
		letter-spacing: -0.055em;
		font-variant-numeric: tabular-nums;
	}

	.year {
		color: #b2b2af;
		font-size: min(3.15vw, 2.1dvh);
		line-height: 1.2;
		letter-spacing: -0.025em;
	}

	@media (min-aspect-ratio: 1/1) {
		.days {
			height: 53dvh;
		}

		.month-label {
			font-size: 2.2vmin;
		}
	}
</style>
