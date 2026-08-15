<script lang="ts">
	import VinylRecord from '$lib/VinylRecord.svelte';
	import type { SpotifyErrorResponse, SpotifySnapshot, SpotifyTrack } from '$lib/spotify';
	import { onMount } from 'svelte';
	import { cubicOut, sineInOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';

	const previewTrack: SpotifyTrack = {
		id: 'preview-track',
		title: 'Midnight on the Øresund',
		artists: ['The Nocturne Assembly'],
		album: 'After Dark',
		albumArt: { url: '/spotify-preview.webp', width: 1000, height: 1000 },
		durationMs: 246000,
		progressMs: 74000,
		isPlaying: true
	};

	let snapshot = $state<SpotifySnapshot>({
		status: 'idle',
		track: null,
		observedAt: new Date().toISOString()
	});
	let ready = $state(false);
	let connectionProblem = $state<SpotifyErrorResponse['code'] | null>(null);
	let lightingMode = $state(false);

	function trackEnter(_node: Element) {
		return {
			delay: 180,
			duration: 1100,
			easing: cubicOut,
			css: (t: number) =>
				`opacity:${t};transform:translate3d(0, ${(1 - t) * 1.5}rem, 0) scale(${0.985 + t * 0.015});filter:blur(${(1 - t) * 0.5}rem)`
		};
	}

	function trackExit(_node: Element) {
		return {
			duration: 650,
			easing: sineInOut,
			css: (t: number) =>
				`opacity:${t};transform:translate3d(0, ${(1 - t) * -0.75}rem, 0) scale(${0.99 + t * 0.01});filter:blur(${(1 - t) * 0.35}rem)`
		};
	}

	function previewSnapshot(mode: string): SpotifySnapshot {
		if (mode === 'idle') {
			return { status: 'idle', track: null, observedAt: new Date().toISOString() };
		}

		const track = {
			...previewTrack,
			title: mode === 'long' ? 'Everything We Remember About the Night Sky' : previewTrack.title,
			isPlaying: mode !== 'paused'
		};

		return {
			status: track.isPlaying ? 'playing' : 'paused',
			track,
			observedAt: new Date().toISOString()
		};
	}

	function preloadCover(track: SpotifyTrack | null) {
		if (!track?.albumArt) return Promise.resolve();

		return new Promise<void>((resolve) => {
			const image = new Image();
			image.onload = () => resolve();
			image.onerror = () => resolve();
			image.src = track.albumArt?.url ?? '';
		});
	}

	onMount(() => {
		const parameters = new URLSearchParams(window.location.search);
		lightingMode = parameters.has('lighting');
		const previewMode = parameters.get('preview');
		if (previewMode !== null) {
			snapshot = previewSnapshot(previewMode);
			ready = true;
			return;
		}

		const controller = new AbortController();
		let nextPoll: number | undefined;

		const poll = async () => {
			let delay = 5000;

			try {
				const response = await fetch('/api/spotify/current', {
					signal: controller.signal,
					cache: 'no-store',
					headers: { Accept: 'application/json' }
				});

				if (!response.ok) {
					const problem = (await response.json()) as SpotifyErrorResponse;
					connectionProblem = problem.code;
					delay =
						problem.code === 'rate_limited'
							? Math.max(5000, Number(response.headers.get('retry-after')) * 1000 || 30000)
							: problem.code === 'not_configured' || problem.code === 'authorization_expired'
								? 60000
								: 15000;
					ready = true;
					return;
				}

				const nextSnapshot = (await response.json()) as SpotifySnapshot;
				if (nextSnapshot.track?.id !== snapshot.track?.id) {
					await preloadCover(nextSnapshot.track);
				}

				if (controller.signal.aborted) return;
				snapshot = nextSnapshot;
				connectionProblem = null;
				ready = true;
				delay = nextSnapshot.status === 'playing' ? 5000 : 10000;
			} catch (error) {
				if (controller.signal.aborted) return;
				console.error(error);
				connectionProblem = 'spotify_unavailable';
				ready = true;
				delay = 15000;
			} finally {
				if (!controller.signal.aborted) nextPoll = window.setTimeout(poll, delay);
			}
		};

		void poll();

		return () => {
			controller.abort();
			if (nextPoll !== undefined) window.clearTimeout(nextPoll);
		};
	});
</script>

<svelte:head>
	<title
		>{snapshot.track
			? `${snapshot.track.title} — ${snapshot.track.artists.join(', ')}`
			: 'Spotify'}</title
	>
	<meta
		name="description"
		content="A full-screen vinyl visualizer for the currently playing Spotify track."
	/>
	<meta name="theme-color" content="#000000" />
</svelte:head>

<main class="visualizer" aria-live="polite" aria-busy={!ready}>
	<section
		class="disc-stage"
		aria-hidden={!lightingMode}
		in:fade={{ duration: 1800, easing: sineInOut }}
	>
		<div class="vinyl-shell">
			<VinylRecord
				artworkUrl={snapshot.track?.albumArt?.url ?? null}
				playing={snapshot.status === 'playing'}
				trackId={snapshot.track?.id ?? null}
			/>
		</div>
	</section>

	<section class="track-area">
		{#if snapshot.track}
			{#key snapshot.track.id}
				<div class="track-copy" in:trackEnter out:trackExit>
					<h1>{snapshot.track.title}</h1>
					<p>{snapshot.track.artists.join(', ')}</p>
				</div>
			{/key}
		{:else if ready}
			<div class="track-copy resting" in:fade={{ duration: 1200 }}>
				<h1>{connectionProblem ? 'Waiting for Spotify' : 'Nothing playing'}</h1>
				<p>
					{connectionProblem
						? 'The visualizer will reconnect automatically'
						: 'Start a song to begin'}
				</p>
			</div>
		{:else}
			<div class="track-copy resting loading" in:fade={{ duration: 900 }}>
				<h1>Listening</h1>
			</div>
		{/if}
	</section>
</main>

<style>
	.visualizer {
		--edge: clamp(1.4rem, 4.6vmin, 4.8rem);
		position: fixed;
		inset: 0;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		overflow: hidden;
		color: #f5f2eb;
		background: #000;
		cursor: none;
		isolation: isolate;
	}

	.disc-stage {
		display: grid;
		min-height: 0;
		padding-top: var(--edge);
		place-items: start center;
	}

	.vinyl-shell {
		position: relative;
		width: min(calc(100vw - var(--edge) * 2), calc(100vh - 17rem));
		min-width: 0;
		max-width: 100%;
		aspect-ratio: 1;
		border-radius: 50%;
		filter: drop-shadow(0 2rem 4rem rgba(0, 0, 0, 0.72));
	}

	.track-area {
		position: relative;
		z-index: 2;
		display: grid;
		min-height: 0;
		padding: clamp(1.5rem, 3.5vh, 3.5rem) var(--edge) var(--edge);
		place-items: center;
		text-align: center;
	}

	.track-copy {
		grid-area: 1 / 1;
		display: grid;
		justify-items: center;
		gap: clamp(0.8rem, 1.8vmin, 1.5rem);
		width: min(100%, 66rem);
	}

	h1,
	p {
		margin: 0;
	}

	h1 {
		max-width: 16ch;
		font-size: clamp(2.8rem, 7.8vmin, 7.8rem);
		font-weight: 400;
		line-height: 0.9;
		letter-spacing: -0.035em;
		text-wrap: balance;
	}

	p {
		max-width: 34ch;
		font-family: ui-sans-serif, system-ui, sans-serif;
		font-size: clamp(0.82rem, 1.65vmin, 1.35rem);
		font-weight: 450;
		line-height: 1.25;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		text-wrap: balance;
		opacity: 0.66;
	}

	.resting {
		opacity: 0.46;
	}

	.resting h1 {
		font-size: clamp(2.2rem, 5.8vmin, 5.5rem);
	}

	.loading {
		animation: breathe 2400ms ease-in-out infinite;
	}

	@keyframes breathe {
		50% {
			opacity: 0.2;
		}
	}

	@media (max-aspect-ratio: 3 / 4) {
		.vinyl-shell {
			width: min(calc(100vw - var(--edge) * 1.15), calc(100vh - 16rem));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.loading {
			animation: none;
		}
	}
</style>
