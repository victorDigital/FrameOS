<script lang="ts">
	import { onMount } from 'svelte';

	let canvas: HTMLCanvasElement;
	let accessibleTime = $state('');

	const tau = Math.PI * 2;
	const clamp = (value: number, minimum: number, maximum: number) =>
		Math.min(maximum, Math.max(minimum, value));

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
		let animationFrame = 0;
		let lastAnnouncedSecond = -1;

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

		const draw = () => {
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
			const edgeInset = clamp(shortestSide * 0.038, 12, 72);
			const halfWidth = width / 2 - edgeInset;
			const halfHeight = height / 2 - edgeInset;
			const cornerRadius = clamp(shortestSide * 0.055, 18, 84);
			const numeralSize = clamp(shortestSide * 0.09, 24, 124);
			const numeralInset = clamp(shortestSide * 0.09, numeralSize * 0.9, 136);
			const tickInset = clamp(shortestSide * 0.014, 5, 22);

			context.beginPath();
			context.roundRect(
				edgeInset,
				edgeInset,
				width - edgeInset * 2,
				height - edgeInset * 2,
				cornerRadius
			);
			context.lineWidth = clamp(shortestSide * 0.0014, 1, 2.5);
			context.strokeStyle = 'rgba(245, 241, 232, 0.08)';
			context.stroke();

			for (let minute = 0; minute < 60; minute += 1) {
				const angle = (minute / 60) * tau;
				const outerRadius = roundedRectRadius(angle, halfWidth, halfHeight, cornerRadius);
				const isHour = minute % 5 === 0;
				const tickLength = isHour
					? clamp(shortestSide * 0.032, 10, 44)
					: clamp(shortestSide * 0.016, 5, 23);
				const outer = pointAt(centerX, centerY, angle, outerRadius - tickInset);
				const inner = pointAt(centerX, centerY, angle, outerRadius - tickInset - tickLength);

				drawLine(
					inner.x,
					inner.y,
					outer.x,
					outer.y,
					isHour ? clamp(shortestSide * 0.0027, 1.5, 4) : clamp(shortestSide * 0.0012, 0.75, 2),
					isHour ? 'rgba(248, 244, 235, 0.92)' : 'rgba(248, 244, 235, 0.72)'
				);
			}

			context.fillStyle = 'rgba(246, 242, 233, 0.94)';
			context.font = `200 ${numeralSize}px "Helvetica Neue", "Avenir Next", "Segoe UI", sans-serif`;
			context.textAlign = 'center';
			context.textBaseline = 'middle';

			for (let hour = 1; hour <= 12; hour += 1) {
				const angle = (hour / 12) * tau;
				const radius = rectangularRadius(
					angle,
					Math.max(1, halfWidth - numeralInset),
					Math.max(1, halfHeight - numeralInset)
				);
				const position = pointAt(centerX, centerY, angle, radius);

				context.fillText(String(hour), position.x, position.y);
			}

			const now = new Date();
			const hours = previewTime?.hours ?? now.getHours();
			const minutes = previewTime?.minutes ?? now.getMinutes();
			const rawSeconds = previewTime?.seconds ?? now.getSeconds();
			const seconds =
				previewTime || reducedMotion.matches
					? rawSeconds
					: rawSeconds + now.getMilliseconds() / 1000;
			const secondAngle = (seconds / 60) * tau;
			const minuteAngle = ((minutes + seconds / 60) / 60) * tau;
			const hourAngle = (((hours % 12) + minutes / 60 + seconds / 3600) / 12) * tau;
			const handMargin = numeralInset * 1.5;
			const handHalfWidth = Math.max(shortestSide * 0.16, halfWidth - handMargin);
			const handHalfHeight = Math.max(shortestSide * 0.16, halfHeight - handMargin);
			const hourRadius = rectangularRadius(hourAngle, handHalfWidth, handHalfHeight) * 0.64;
			const minuteRadius = rectangularRadius(minuteAngle, handHalfWidth, handHalfHeight) * 0.94;
			const secondRadius = rectangularRadius(secondAngle, handHalfWidth, handHalfHeight) * 0.96;
			const hourEnd = pointAt(centerX, centerY, hourAngle, hourRadius);
			const minuteEnd = pointAt(centerX, centerY, minuteAngle, minuteRadius);
			const secondEnd = pointAt(centerX, centerY, secondAngle, secondRadius);
			const secondTail = pointAt(
				centerX,
				centerY,
				secondAngle + Math.PI,
				clamp(shortestSide * 0.055, 14, 72)
			);

			context.shadowColor = 'rgba(0, 0, 0, 0.72)';
			context.shadowBlur = clamp(shortestSide * 0.012, 4, 18);
			context.shadowOffsetY = clamp(shortestSide * 0.004, 1, 6);

			drawLine(
				centerX,
				centerY,
				hourEnd.x,
				hourEnd.y,
				clamp(shortestSide * 0.009, 4, 14),
				'rgba(235, 230, 219, 0.98)'
			);
			drawLine(
				centerX,
				centerY,
				minuteEnd.x,
				minuteEnd.y,
				clamp(shortestSide * 0.006, 3, 10),
				'rgba(245, 241, 232, 0.98)'
			);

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

			context.beginPath();
			context.arc(centerX, centerY, clamp(shortestSide * 0.009, 4, 13), 0, tau);
			context.fillStyle = 'rgba(224, 219, 209, 1)';
			context.fill();
			context.beginPath();
			context.arc(centerX, centerY, clamp(shortestSide * 0.0035, 1.5, 5), 0, tau);
			context.fillStyle = 'rgba(45, 44, 42, 1)';
			context.fill();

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
			}

			animationFrame = window.requestAnimationFrame(draw);
		};

		animationFrame = window.requestAnimationFrame(draw);

		return () => {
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

<main class="clock" aria-label={`Analog clock showing ${accessibleTime}`}>
	<canvas bind:this={canvas} aria-hidden="true"></canvas>
</main>

<style>
	.clock {
		position: fixed;
		inset: 0;
		overflow: hidden;
		background-color: #000;
		background-image: url('/clock-face-bg.png');
		background-position: center;
		background-size: cover;
		cursor: none;
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
