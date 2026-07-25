<script lang="ts">
	import { onMount } from 'svelte';
	import { cubicOut, linear, quintOut, sineInOut } from 'svelte/easing';
	import { Tween } from 'svelte/motion';
	import { fade } from 'svelte/transition';

	let canvas: HTMLCanvasElement;
	let accessibleTime = $state('');
	let accessibleDate = $state('');
	let sceneStarted = $state(false);
	let curtainVisible = $state(true);
	let reducedMotionEnabled = $state(false);

	const entrance = new Tween(0);

	const tau = Math.PI * 2;
	const clamp = (value: number, minimum: number, maximum: number) =>
		Math.min(maximum, Math.max(minimum, value));
	const stage = (progress: number, start: number, end: number, easing: (value: number) => number) =>
		easing(clamp((progress - start) / (end - start), 0, 1));

	function rectangularRadius(angle: number, halfWidth: number, halfHeight: number) {
		const x = Math.sin(angle);
		const y = -Math.cos(angle);

		return Math.min(
			halfWidth / Math.max(Math.abs(x), 0.000001),
			halfHeight / Math.max(Math.abs(y), 0.000001)
		);
	}

	function roundedRectRadius(
		angle: number,
		halfWidth: number,
		halfHeight: number,
		cornerRadius: number
	) {
		const xDirection = Math.sin(angle);
		const yDirection = -Math.cos(angle);
		const innerHalfWidth = halfWidth - cornerRadius;
		const innerHalfHeight = halfHeight - cornerRadius;
		let insideRadius = 0;
		let outsideRadius = rectangularRadius(angle, halfWidth, halfHeight);

		for (let step = 0; step < 20; step += 1) {
			const radius = (insideRadius + outsideRadius) / 2;
			const x = Math.abs(xDirection * radius);
			const y = Math.abs(yDirection * radius);
			const cornerX = Math.max(x - innerHalfWidth, 0);
			const cornerY = Math.max(y - innerHalfHeight, 0);

			if (cornerX * cornerX + cornerY * cornerY <= cornerRadius * cornerRadius) {
				insideRadius = radius;
			} else {
				outsideRadius = radius;
			}
		}

		return insideRadius;
	}

	function pointAt(centerX: number, centerY: number, angle: number, radius: number) {
		return {
			x: centerX + Math.sin(angle) * radius,
			y: centerY - Math.cos(angle) * radius
		};
	}

	function easeAngle(current: number, target: number, blend: number) {
		const distance = Math.atan2(Math.sin(target - current), Math.cos(target - current));
		const angle = current + distance * blend;

		return ((angle % tau) + tau) % tau;
	}

	function parsePreviewTime() {
		const value = new URLSearchParams(window.location.search).get('preview');
		const match = value?.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);

		if (!match) return null;

		const hours = Number(match[1]);
		const minutes = Number(match[2]);
		const seconds = Number(match[3] ?? 0);

		if (hours > 23 || minutes > 59 || seconds > 59) return null;

		return { hours, minutes, seconds };
	}

	onMount(() => {
		const context = canvas.getContext('2d');
		if (!context) return;

		const previewTime = parsePreviewTime();
		const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
		reducedMotionEnabled = reducedMotion.matches;
		sceneStarted = true;
		void entrance.set(1, {
			duration: reducedMotion.matches ? 0 : 4000,
			easing: linear
		});
		const curtainTimer = window.setTimeout(
			() => {
				curtainVisible = false;
			},
			reducedMotion.matches ? 0 : 280
		);
		const monthFormatter = new Intl.DateTimeFormat(undefined, { month: 'short' });
		const dateFormatter = new Intl.DateTimeFormat(undefined, {
			day: 'numeric',
			month: 'long'
		});
		let animationFrame = 0;
		let lastAnnouncedSecond = -1;
		let previousFrameTime: number | null = null;
		let displayedAngles: { hour: number; minute: number; second: number } | null = null;

		const drawLine = (
			fromX: number,
			fromY: number,
			toX: number,
			toY: number,
			width: number,
			color: string
		) => {
			context.beginPath();
			context.moveTo(fromX, fromY);
			context.lineTo(toX, toY);
			context.lineWidth = width;
			context.lineCap = 'round';
			context.strokeStyle = color;
			context.stroke();
		};

		const draw = (frameTime: number) => {
			const width = Math.max(1, canvas.clientWidth);
			const height = Math.max(1, canvas.clientHeight);
			const density = Math.min(window.devicePixelRatio || 1, 2);
			const pixelWidth = Math.round(width * density);
			const pixelHeight = Math.round(height * density);

			if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
				canvas.width = pixelWidth;
				canvas.height = pixelHeight;
			}

			context.setTransform(density, 0, 0, density, 0, 0);
			context.clearRect(0, 0, width, height);

			const shortestSide = Math.min(width, height);
			const centerX = width / 2;
			const centerY = height / 2;
			const edgeInset = clamp(shortestSide * 0.068, 22, 84);
			const halfWidth = width / 2 - edgeInset;
			const halfHeight = height / 2 - edgeInset;
			const cornerRadius = clamp(shortestSide * 0.105, 32, 118);
			const numeralSize = clamp(shortestSide * 0.084, 26, 112);
			const railWidth = clamp(shortestSide * 0.00265, 1.5, 3.5);
			const tickLength = clamp(shortestSide * 0.016, 5, 20);
			const tickWidth = clamp(shortestSide * 0.00235, 1.35, 3.1);
			const tickGap = clamp(shortestSide * 0.007, 3, 9);
			const railGapX = clamp(numeralSize * 0.16, 5, 16);
			const railGapY = clamp(numeralSize * 0.08, 3, 10);
			const now = new Date();
			const entranceProgress = reducedMotion.matches ? 1 : entrance.current;
			const railProgress = stage(entranceProgress, 0.06, 0.46, sineInOut);
			const tickProgress = stage(entranceProgress, 0.16, 0.56, cubicOut);
			const numeralProgress = stage(entranceProgress, 0.24, 0.66, quintOut);
			const handProgress = stage(entranceProgress, 0.38, 0.84, quintOut);
			const secondHandProgress = stage(entranceProgress, 0.52, 0.92, cubicOut);
			const calendarProgress = stage(entranceProgress, 0.74, 1, cubicOut);
			const pivotProgress = stage(entranceProgress, 0.44, 0.8, cubicOut);

			context.save();
			context.globalAlpha = railProgress;
			context.beginPath();
			context.roundRect(
				edgeInset,
				edgeInset,
				width - edgeInset * 2,
				height - edgeInset * 2,
				cornerRadius
			);
			context.lineWidth = railWidth * 3;
			context.strokeStyle = 'rgba(245, 241, 232, 0.035)';
			context.shadowColor = 'rgba(245, 241, 232, 0.15)';
			context.shadowBlur = clamp(shortestSide * 0.008, 3, 10);
			context.stroke();
			context.shadowBlur = 0;
			context.beginPath();
			context.roundRect(
				edgeInset,
				edgeInset,
				width - edgeInset * 2,
				height - edgeInset * 2,
				cornerRadius
			);
			context.lineWidth = railWidth;
			context.strokeStyle = 'rgba(245, 241, 232, 0.48)';
			context.stroke();
			context.restore();

			context.save();
			context.globalAlpha = tickProgress;
			for (let minute = 0; minute < 60; minute += 1) {
				if (minute % 5 === 0) continue;

				const angle = (minute / 60) * tau;
				const railRadius = roundedRectRadius(angle, halfWidth, halfHeight, cornerRadius);
				const tickStartRadius = railRadius - railWidth / 2 - tickGap - tickWidth / 2;
				const outer = pointAt(centerX, centerY, angle, tickStartRadius);
				const inner = pointAt(centerX, centerY, angle, tickStartRadius - tickLength);

				drawLine(inner.x, inner.y, outer.x, outer.y, tickWidth, 'rgba(248, 244, 235, 0.82)');
			}
			context.restore();

			context.font = `400 ${numeralSize}px "Instrument Serif", serif`;
			context.textAlign = 'center';
			context.textBaseline = 'alphabetic';

			const numerals = Array.from({ length: 12 }, (_, index) => {
				const hour = index + 1;
				const angle = (hour / 12) * tau;
				const radius = roundedRectRadius(angle, halfWidth, halfHeight, cornerRadius);
				const position = pointAt(centerX, centerY, angle, radius);
				const label = String(hour);
				const metrics = context.measureText(label);
				const ascent = metrics.actualBoundingBoxAscent;
				const descent = metrics.actualBoundingBoxDescent;

				return {
					label,
					angle,
					radius,
					x: position.x,
					y: position.y,
					baseline: position.y + (ascent - descent) / 2,
					baselineOffset: (ascent - descent) / 2,
					width: metrics.width,
					height: ascent + descent
				};
			});

			const calendarSize = clamp(numeralSize * 0.38, 12, 34);
			const calendarOffset = clamp(numeralSize * 1.08, 42, 122);
			const calendarY = centerY + halfHeight;
			const calendarGapX = clamp(calendarSize * 0.34, 5, 12);
			const calendarGapY = clamp(calendarSize * 0.18, 3, 7);
			const calendarLabels = [
				{
					label: monthFormatter.format(now).replaceAll('.', '').toLocaleUpperCase(),
					x: centerX - calendarOffset
				},
				{ label: String(now.getDate()), x: centerX + calendarOffset }
			].map(({ label, x }) => {
				context.font = `400 ${calendarSize}px "Instrument Serif", serif`;
				const metrics = context.measureText(label);
				const ascent = metrics.actualBoundingBoxAscent;
				const descent = metrics.actualBoundingBoxDescent;

				return {
					label,
					x,
					y: calendarY,
					baseline: calendarY + (ascent - descent) / 2,
					width: metrics.width,
					height: ascent + descent
				};
			});

			context.save();
			context.globalCompositeOperation = 'destination-out';
			context.fillStyle = '#000';
			context.globalAlpha = numeralProgress;
			for (const numeral of numerals) {
				const gapWidth = numeral.width + railGapX * 2;
				const gapHeight = numeral.height + railGapY * 2;

				context.beginPath();
				context.roundRect(
					numeral.x - gapWidth / 2,
					numeral.y - gapHeight / 2,
					gapWidth,
					gapHeight,
					clamp(numeralSize * 0.1, 3, 10)
				);
				context.fill();
			}
			context.globalAlpha = calendarProgress;
			for (const label of calendarLabels) {
				const gapWidth = label.width + calendarGapX * 2;
				const gapHeight = label.height + calendarGapY * 2;

				context.beginPath();
				context.roundRect(
					label.x - gapWidth / 2,
					label.y - gapHeight / 2,
					gapWidth,
					gapHeight,
					clamp(calendarSize * 0.12, 2, 6)
				);
				context.fill();
			}
			context.restore();

			context.font = `400 ${numeralSize}px "Instrument Serif", serif`;
			context.fillStyle = 'rgba(246, 242, 233, 0.96)';
			context.save();
			context.globalAlpha = numeralProgress;
			const numeralSettleDistance = (1 - numeralProgress) * clamp(numeralSize * 0.16, 4, 14);
			for (const numeral of numerals) {
				const position = pointAt(
					centerX,
					centerY,
					numeral.angle,
					numeral.radius - numeralSettleDistance
				);

				context.fillText(numeral.label, position.x, position.y + numeral.baselineOffset);
			}
			context.restore();
			context.font = `400 ${calendarSize}px "Instrument Serif", serif`;
			context.fillStyle = 'rgba(246, 242, 233, 0.7)';
			context.save();
			context.globalAlpha = calendarProgress;
			for (const label of calendarLabels) {
				context.fillText(label.label, label.x, label.baseline);
			}
			context.restore();

			const hours = previewTime?.hours ?? now.getHours();
			const minutes = previewTime?.minutes ?? now.getMinutes();
			const rawSeconds = previewTime?.seconds ?? now.getSeconds();
			const seconds =
				previewTime || reducedMotion.matches
					? rawSeconds
					: rawSeconds + now.getMilliseconds() / 1000;
			const targetSecondAngle = (seconds / 60) * tau;
			const targetMinuteAngle = ((minutes + seconds / 60) / 60) * tau;
			const targetHourAngle = (((hours % 12) + minutes / 60 + seconds / 3600) / 12) * tau;
			const elapsed = previousFrameTime === null ? 0 : frameTime - previousFrameTime;
			const shouldSnap =
				displayedAngles === null || elapsed > 250 || previewTime !== null || reducedMotion.matches;
			const currentAngles = displayedAngles;

			previousFrameTime = frameTime;

			if (shouldSnap || currentAngles === null) {
				displayedAngles = {
					hour: targetHourAngle,
					minute: targetMinuteAngle,
					second: targetSecondAngle
				};
			} else {
				displayedAngles = {
					hour: easeAngle(currentAngles.hour, targetHourAngle, 1 - Math.exp(-elapsed / 160)),
					minute: easeAngle(currentAngles.minute, targetMinuteAngle, 1 - Math.exp(-elapsed / 120)),
					second: easeAngle(currentAngles.second, targetSecondAngle, 1 - Math.exp(-elapsed / 85))
				};
			}

			const { hour: hourAngle, minute: minuteAngle, second: secondAngle } = displayedAngles;
			const handMargin = numeralSize * 0.92 + clamp(shortestSide * 0.018, 6, 22);
			const handHalfWidth = Math.max(shortestSide * 0.16, halfWidth - handMargin);
			const handHalfHeight = Math.max(shortestSide * 0.16, halfHeight - handMargin);
			const hourRadius = rectangularRadius(hourAngle, handHalfWidth, handHalfHeight) * 0.64;
			const minuteRadius = rectangularRadius(minuteAngle, handHalfWidth, handHalfHeight) * 0.94;
			const secondRadius = rectangularRadius(secondAngle, handHalfWidth, handHalfHeight) * 0.96;
			const handScale = 0.82 + handProgress * 0.18;
			const secondHandScale = 0.88 + secondHandProgress * 0.12;
			const hourEnd = pointAt(centerX, centerY, hourAngle, hourRadius * handScale);
			const minuteEnd = pointAt(centerX, centerY, minuteAngle, minuteRadius * handScale);
			const secondEnd = pointAt(centerX, centerY, secondAngle, secondRadius * secondHandScale);
			const hourTail = pointAt(
				centerX,
				centerY,
				hourAngle + Math.PI,
				clamp(shortestSide * 0.004, 2, 6)
			);
			const minuteTail = pointAt(
				centerX,
				centerY,
				minuteAngle + Math.PI,
				clamp(shortestSide * 0.003, 1.5, 5)
			);
			const secondTail = pointAt(
				centerX,
				centerY,
				secondAngle + Math.PI,
				clamp(shortestSide * 0.055, 14, 72)
			);

			context.save();
			context.globalAlpha = handProgress;
			context.shadowColor = 'rgba(0, 0, 0, 0.72)';
			context.shadowBlur = clamp(shortestSide * 0.012, 4, 18);
			context.shadowOffsetY = clamp(shortestSide * 0.004, 1, 6);

			drawLine(
				hourTail.x,
				hourTail.y,
				hourEnd.x,
				hourEnd.y,
				clamp(shortestSide * 0.009, 4, 14),
				'rgba(235, 230, 219, 0.98)'
			);
			drawLine(
				minuteTail.x,
				minuteTail.y,
				minuteEnd.x,
				minuteEnd.y,
				clamp(shortestSide * 0.006, 3, 10),
				'rgba(245, 241, 232, 0.98)'
			);
			context.restore();

			context.save();
			context.globalAlpha = secondHandProgress;
			context.shadowBlur = 0;
			context.shadowOffsetY = 0;
			drawLine(
				secondTail.x,
				secondTail.y,
				secondEnd.x,
				secondEnd.y,
				clamp(shortestSide * 0.0017, 1, 2.8),
				'rgba(181, 46, 39, 0.96)'
			);
			context.restore();

			context.save();
			context.globalAlpha = pivotProgress;
			context.beginPath();
			context.arc(centerX, centerY, clamp(shortestSide * 0.009, 4, 13), 0, tau);
			context.fillStyle = 'rgba(224, 219, 209, 1)';
			context.fill();
			context.beginPath();
			context.arc(centerX, centerY, clamp(shortestSide * 0.0035, 1.5, 5), 0, tau);
			context.fillStyle = 'rgba(45, 44, 42, 1)';
			context.fill();
			context.restore();

			const announcedSecond = Math.floor(rawSeconds);
			if (announcedSecond !== lastAnnouncedSecond) {
				lastAnnouncedSecond = announcedSecond;
				accessibleTime = new Intl.DateTimeFormat(undefined, {
					hour: 'numeric',
					minute: '2-digit',
					second: '2-digit'
				}).format(
					previewTime
						? new Date(2000, 0, 1, previewTime.hours, previewTime.minutes, previewTime.seconds)
						: now
				);
				accessibleDate = dateFormatter.format(now);
			}

			animationFrame = window.requestAnimationFrame(draw);
		};

		animationFrame = window.requestAnimationFrame(draw);

		return () => {
			window.clearTimeout(curtainTimer);
			window.cancelAnimationFrame(animationFrame);
		};
	});
</script>

<svelte:head>
	<title>Clock</title>
	<meta
		name="description"
		content="A full-screen responsive analog clock for the Pictureframe display."
	/>
	<meta name="theme-color" content="#000000" />
</svelte:head>

<main
	class="clock"
	class:reduced-motion={reducedMotionEnabled}
	aria-label={`Analog clock showing ${accessibleTime}${accessibleDate ? ` on ${accessibleDate}` : ''}`}
>
	{#if sceneStarted}
		<div
			class="atmosphere"
			aria-hidden="true"
			in:fade={{
				delay: reducedMotionEnabled ? 0 : 180,
				duration: reducedMotionEnabled ? 0 : 2000,
				easing: sineInOut
			}}
		></div>
	{/if}
	<canvas bind:this={canvas} aria-hidden="true"></canvas>
	{#if curtainVisible}
		<div
			class="entry-curtain"
			aria-hidden="true"
			out:fade={{
				duration: reducedMotionEnabled ? 0 : 1350,
				easing: sineInOut
			}}
		></div>
	{/if}
</main>

<style>
	.clock {
		position: fixed;
		inset: 0;
		overflow: hidden;
		background-color: #000;
		cursor: none;
	}

	.atmosphere,
	.entry-curtain {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.atmosphere {
		z-index: 0;
		background-image: url('/clock-face-bg.png');
		background-position: center;
		background-size: cover;
		animation: atmosphere-settle 4000ms cubic-bezier(0.22, 1, 0.36, 1) both;
		will-change: filter, transform;
	}

	.entry-curtain {
		z-index: 2;
		background: #000;
	}

	canvas {
		position: relative;
		z-index: 1;
		display: block;
		width: 100%;
		height: 100%;
	}

	.reduced-motion .atmosphere {
		animation: none;
	}

	@keyframes atmosphere-settle {
		0% {
			filter: brightness(0.35);
			transform: scale(1.018);
		}

		100% {
			filter: brightness(1);
			transform: scale(1);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.atmosphere {
			animation: none;
		}
	}
</style>
