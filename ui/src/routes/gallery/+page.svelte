<script lang="ts">
	import { onMount } from 'svelte';
	import { cubicOut, sineInOut } from 'svelte/easing';
	import { fade, fly } from 'svelte/transition';

	type Artwork = {
		id: number;
		title: string;
		date_display: string | null;
		artist_display: string | null;
		artist_title: string | null;
		image_id: string;
		is_public_domain: boolean;
		thumbnail: {
			alt_text?: string | null;
		} | null;
	};

	type ArtworkSearchResponse = {
		data: Artwork[];
		config: {
			iiif_url: string;
		};
	};

	const searchEndpoint = 'https://api.artic.edu/api/v1/artworks/search';
	const rotationInterval = 30 * 60 * 1000;
	const retryInterval = 12 * 1000;
	const searchParameters = {
		query: {
			bool: {
				must: [
					{ term: { is_public_domain: true } },
					{ term: { 'classification_titles.keyword': 'modern and contemporary art' } },
					{ term: { 'classification_titles.keyword': 'painting' } },
					{ exists: { field: 'image_id' } }
				]
			}
		},
		fields: [
			'id',
			'title',
			'date_display',
			'artist_display',
			'artist_title',
			'image_id',
			'is_public_domain',
			'thumbnail'
		],
		limit: 100
	};

	const timeFormatter = new Intl.DateTimeFormat('da-DK', {
		hour: '2-digit',
		minute: '2-digit',
		hour12: false
	});
	const dateFormatter = new Intl.DateTimeFormat('da-DK', {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		year: 'numeric'
	});

	let artwork = $state<Artwork | null>(null);
	let imageUrl = $state('');
	let imageReady = $state(false);
	let loading = $state(true);
	let loadFailed = $state(false);
	let now = $state(new Date());

	const time = $derived(timeFormatter.format(now));
	const date = $derived(dateFormatter.format(now));

	function shuffle<T>(values: T[]) {
		const shuffled = [...values];

		for (let index = shuffled.length - 1; index > 0; index -= 1) {
			const destination = Math.floor(Math.random() * (index + 1));
			[shuffled[index], shuffled[destination]] = [shuffled[destination], shuffled[index]];
		}

		return shuffled;
	}

	function preloadImage(url: string) {
		return new Promise<void>((resolve, reject) => {
			const image = new Image();
			image.decoding = 'async';
			image.onload = () => resolve();
			image.onerror = () => reject(new Error('Artwork image failed to load'));
			image.src = url;
		});
	}

	function recentArtworkIds() {
		try {
			const saved = sessionStorage.getItem('pictureframe-gallery-recent');
			const parsed = saved ? JSON.parse(saved) : [];
			return Array.isArray(parsed)
				? parsed.filter((value): value is number => Number.isInteger(value))
				: [];
		} catch {
			return [];
		}
	}

	function rememberArtwork(id: number) {
		try {
			const recent = recentArtworkIds().filter((savedId) => savedId !== id);
			sessionStorage.setItem(
				'pictureframe-gallery-recent',
				JSON.stringify([id, ...recent].slice(0, 8))
			);
		} catch {
			return;
		}
	}

	async function loadRandomArtwork(signal: AbortSignal) {
		loading = true;
		loadFailed = false;
		if (!artwork) imageReady = false;

		const url = new URL(searchEndpoint);
		url.searchParams.set('params', JSON.stringify(searchParameters));

		try {
			const response = await fetch(url, {
				signal,
				headers: {
					Accept: 'application/json'
				}
			});

			if (!response.ok) {
				throw new Error(`Artwork request failed with ${response.status}`);
			}

			const result = (await response.json()) as ArtworkSearchResponse;
			const recent = new Set(recentArtworkIds());
			const available = result.data.filter(
				(candidate) => candidate.image_id && candidate.is_public_domain && !recent.has(candidate.id)
			);
			const candidates = shuffle(available.length > 0 ? available : result.data);

			for (const candidate of candidates) {
				const candidateUrl = `${result.config.iiif_url}/${candidate.image_id}/full/1686,/0/default.jpg`;

				try {
					await preloadImage(candidateUrl);

					if (signal.aborted) return;

					artwork = candidate;
					imageUrl = candidateUrl;
					imageReady = true;
					loading = false;
					rememberArtwork(candidate.id);
					return;
				} catch {
					continue;
				}
			}

			throw new Error('No artwork image could be loaded');
		} catch (error) {
			if (signal.aborted) return;

			console.error(error);
			loading = false;
			loadFailed = true;
		}
	}

	onMount(() => {
		const controller = new AbortController();
		const clock = window.setInterval(() => {
			now = new Date();
		}, 1000);
		let nextLoad: number | undefined;

		const load = async () => {
			await loadRandomArtwork(controller.signal);

			if (controller.signal.aborted) return;

			nextLoad = window.setTimeout(load, loadFailed ? retryInterval : rotationInterval);
		};

		void load();

		return () => {
			controller.abort();
			window.clearInterval(clock);
			if (nextLoad !== undefined) window.clearTimeout(nextLoad);
		};
	});
</script>

<svelte:head>
	<title>Gallery</title>
	<meta
		name="description"
		content="A full-screen rotating gallery of public-domain modern paintings."
	/>
	<meta name="theme-color" content="#000000" />
</svelte:head>

<main class="gallery" aria-busy={loading} aria-live="polite">
	<section
		class="chronology"
		aria-label={`The time is ${time}. The date is ${date}.`}
		in:fade={{ duration: 1400, easing: sineInOut }}
	>
		<time class="time">{time}</time>
		<time class="date" datetime={now.toISOString()}>{date}</time>
	</section>

	{#if artwork && imageReady}
		{#key artwork.id}
			<section
				class="art-stage"
				aria-label={`${artwork.title} by ${artwork.artist_title ?? 'Unknown artist'}`}
			>
				<img
					class="ambient"
					src={imageUrl}
					alt=""
					aria-hidden="true"
					in:fade={{ duration: 2200, easing: sineInOut }}
				/>
				<img
					class="artwork"
					src={imageUrl}
					alt={artwork.thumbnail?.alt_text ??
						`${artwork.title} by ${artwork.artist_title ?? 'Unknown artist'}`}
					in:fade={{ duration: 1800, easing: cubicOut }}
				/>
			</section>

			<div class="shade" aria-hidden="true" in:fade={{ duration: 1600 }}></div>

			<section class="painting-info">
				<div class="work" in:fly={{ y: 18, duration: 1400, easing: cubicOut }}>
					<h1>{artwork.title}</h1>
					{#if artwork.date_display}
						<p class="made">{artwork.date_display}</p>
					{/if}
				</div>

				<div class="artist" in:fly={{ y: 18, delay: 160, duration: 1400, easing: cubicOut }}>
					<p class="artist-name">
						{artwork.artist_title ?? artwork.artist_display ?? 'Unknown artist'}
					</p>
				</div>
			</section>
		{/key}
	{:else}
		<section class="status" aria-label={loadFailed ? 'Gallery unavailable' : 'Loading artwork'}>
			<div class="status-rule" aria-hidden="true"></div>
			<p>{loadFailed ? 'The gallery is resting' : 'Curating a work'}</p>
			{#if loadFailed}
				<span>Trying the collection again shortly</span>
			{/if}
		</section>
	{/if}
</main>

<style>
	.gallery {
		--edge: clamp(1.5rem, 4.6vmin, 4.5rem);
		position: fixed;
		inset: 0;
		overflow: hidden;
		color: rgba(250, 247, 239, 0.96);
		background: #000;
		cursor: none;
		isolation: isolate;
	}

	.art-stage,
	.ambient,
	.artwork,
	.shade {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	.art-stage {
		z-index: 0;
		background: #020202;
	}

	.ambient {
		object-fit: cover;
		filter: blur(clamp(1.8rem, 4vmin, 4.5rem)) brightness(0.42) saturate(0.78);
		opacity: 0.82;
		transform: scale(1.1);
	}

	.artwork {
		z-index: 1;
		object-fit: contain;
		filter: drop-shadow(0 2rem 5rem rgba(0, 0, 0, 0.48));
	}

	.shade {
		z-index: 1;
		pointer-events: none;
		background:
			linear-gradient(180deg, rgba(0, 0, 0, 0.62) 0%, transparent 24%),
			linear-gradient(0deg, rgba(0, 0, 0, 0.78) 0%, transparent 34%),
			linear-gradient(90deg, rgba(0, 0, 0, 0.22) 0%, transparent 36%, rgba(0, 0, 0, 0.16) 100%);
	}

	.chronology {
		position: absolute;
		z-index: 3;
		top: var(--edge);
		right: var(--edge);
		left: var(--edge);
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 2rem;
		pointer-events: none;
		text-shadow: 0 0.15rem 1.5rem rgba(0, 0, 0, 0.78);
	}

	.time {
		font-size: clamp(2.8rem, 8.4vmin, 7.5rem);
		line-height: 0.82;
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.045em;
	}

	.date {
		max-width: 44vw;
		font-size: clamp(1.05rem, 2.75vmin, 2.25rem);
		line-height: 1.05;
		text-align: right;
		text-transform: capitalize;
	}

	.painting-info {
		position: absolute;
		z-index: 3;
		right: var(--edge);
		bottom: var(--edge);
		left: var(--edge);
		display: grid;
		grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
		align-items: end;
		gap: clamp(2rem, 8vw, 10rem);
		pointer-events: none;
		text-shadow: 0 0.15rem 1.5rem rgba(0, 0, 0, 0.86);
	}

	.made,
	.status {
		margin: 0;
	}

	h1 {
		max-width: 14ch;
		margin: 0;
		overflow: hidden;
		font-size: clamp(2rem, 5.8vmin, 5.25rem);
		font-weight: 400;
		line-height: 0.92;
		text-wrap: balance;
	}

	.made {
		margin-top: 0.8rem;
		font-size: clamp(1rem, 2.3vmin, 1.8rem);
		line-height: 1;
		opacity: 0.78;
	}

	.artist {
		justify-self: end;
		max-width: 26rem;
		text-align: right;
	}

	.artist-name {
		margin: 0;
		font-size: clamp(1.5rem, 4vmin, 3.6rem);
		line-height: 0.96;
		text-wrap: balance;
	}

	.status {
		position: absolute;
		z-index: 4;
		top: 50%;
		left: 50%;
		display: grid;
		justify-items: center;
		gap: 1rem;
		width: min(70vw, 24rem);
		color: rgba(245, 241, 232, 0.76);
		text-align: center;
		transform: translate(-50%, -50%);
	}

	.status p {
		margin: 0;
		font-size: clamp(1.25rem, 3vmin, 2.4rem);
	}

	.status span {
		font-size: clamp(0.78rem, 1.6vmin, 1.05rem);
		opacity: 0.52;
	}

	.status-rule {
		position: relative;
		width: min(48vw, 12rem);
		height: 1px;
		overflow: hidden;
		background: rgba(245, 241, 232, 0.14);
	}

	.status-rule::after {
		position: absolute;
		inset: 0;
		content: '';
		background: rgba(245, 241, 232, 0.7);
		animation: curate 1800ms cubic-bezier(0.65, 0, 0.35, 1) infinite;
		transform: translateX(-100%);
	}

	@keyframes curate {
		50% {
			transform: translateX(100%);
		}

		100% {
			transform: translateX(100%);
		}
	}

	@media (max-aspect-ratio: 3 / 4) {
		.gallery {
			--edge: clamp(1.35rem, 5.5vw, 3rem);
		}

		.painting-info {
			grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
			gap: clamp(1.2rem, 5vw, 3rem);
		}

		h1 {
			max-width: 12ch;
			display: -webkit-box;
			-webkit-box-orient: vertical;
			line-clamp: 3;
			-webkit-line-clamp: 3;
		}

		.artist-name {
			display: -webkit-box;
			overflow: hidden;
			-webkit-box-orient: vertical;
			line-clamp: 3;
			-webkit-line-clamp: 3;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.status-rule::after {
			animation: none;
			transform: none;
		}
	}
</style>
