import { env } from '$env/dynamic/private';
import type { SpotifySnapshot, SpotifyTrack } from '$lib/spotify';

type SpotifyTokenResponse = {
	access_token: string;
	expires_in: number;
	refresh_token?: string;
};

type SpotifyImage = {
	url: string;
	width: number | null;
	height: number | null;
};

type SpotifyCurrentlyPlayingResponse = {
	is_playing: boolean;
	progress_ms: number | null;
	currently_playing_type: string;
	item: {
		id: string;
		name: string;
		type: string;
		duration_ms: number;
		artists: Array<{ name: string }>;
		album: {
			name: string;
			images: SpotifyImage[];
		};
	} | null;
};

export class SpotifyServiceError extends Error {
	constructor(
		public code:
			'not_configured' | 'authorization_expired' | 'rate_limited' | 'spotify_unavailable',
		public status: number,
		message: string,
		public retryAfter?: number
	) {
		super(message);
	}
}

let cachedAccessToken = '';
let accessTokenExpiresAt = 0;
let activeRefreshToken = '';
let tokenRequest: Promise<string> | null = null;

function credentials() {
	const clientId = env.SPOTIFY_CLIENT_ID?.trim();
	const clientSecret = env.SPOTIFY_CLIENT_SECRET?.trim();
	const refreshToken = activeRefreshToken || env.SPOTIFY_REFRESH_TOKEN?.trim();

	if (!clientId || !clientSecret || !refreshToken) {
		throw new SpotifyServiceError('not_configured', 503, 'Spotify credentials are not configured');
	}

	return { clientId, clientSecret, refreshToken };
}

async function requestAccessToken() {
	const { clientId, clientSecret, refreshToken } = credentials();
	const response = await fetch('https://accounts.spotify.com/api/token', {
		method: 'POST',
		headers: {
			Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
			'Content-Type': 'application/x-www-form-urlencoded'
		},
		body: new URLSearchParams({
			grant_type: 'refresh_token',
			refresh_token: refreshToken
		})
	});

	if (!response.ok) {
		const body = (await response.json().catch(() => null)) as { error?: string } | null;
		if (body?.error === 'invalid_grant') {
			throw new SpotifyServiceError(
				'authorization_expired',
				401,
				'Spotify authorization must be renewed'
			);
		}
		throw new SpotifyServiceError('spotify_unavailable', 502, 'Spotify token request failed');
	}

	const token = (await response.json()) as SpotifyTokenResponse;
	if (!token.access_token || !Number.isFinite(token.expires_in)) {
		throw new SpotifyServiceError('spotify_unavailable', 502, 'Spotify returned an invalid token');
	}

	cachedAccessToken = token.access_token;
	accessTokenExpiresAt = Date.now() + token.expires_in * 1000;
	if (token.refresh_token) activeRefreshToken = token.refresh_token;
	return cachedAccessToken;
}

async function accessToken(forceRefresh = false) {
	if (!forceRefresh && cachedAccessToken && Date.now() < accessTokenExpiresAt - 60_000) {
		return cachedAccessToken;
	}

	if (!tokenRequest) {
		tokenRequest = requestAccessToken().finally(() => {
			tokenRequest = null;
		});
	}

	return tokenRequest;
}

function mapTrack(response: SpotifyCurrentlyPlayingResponse): SpotifyTrack | null {
	if (response.currently_playing_type !== 'track' || response.item?.type !== 'track') return null;

	const image = [...response.item.album.images].sort(
		(left, right) => (right.width ?? 0) - (left.width ?? 0)
	)[0];

	return {
		id: response.item.id,
		title: response.item.name,
		artists: response.item.artists.map((artist) => artist.name),
		album: response.item.album.name,
		albumArt: image
			? { url: image.url, width: image.width ?? null, height: image.height ?? null }
			: null,
		durationMs: response.item.duration_ms,
		progressMs: response.progress_ms,
		isPlaying: response.is_playing
	};
}

async function requestCurrentlyPlaying(token: string, retry = true): Promise<SpotifySnapshot> {
	const url = new URL('https://api.spotify.com/v1/me/player/currently-playing');
	url.searchParams.set('additional_types', 'track');
	if (env.SPOTIFY_MARKET?.trim()) url.searchParams.set('market', env.SPOTIFY_MARKET.trim());

	const response = await fetch(url, {
		headers: {
			Authorization: `Bearer ${token}`,
			Accept: 'application/json'
		}
	});

	if (response.status === 204) {
		return { status: 'idle', track: null, observedAt: new Date().toISOString() };
	}

	if (response.status === 401 && retry) {
		cachedAccessToken = '';
		accessTokenExpiresAt = 0;
		return requestCurrentlyPlaying(await accessToken(true), false);
	}

	if (response.status === 429) {
		const retryAfter = Math.max(1, Number(response.headers.get('retry-after')) || 30);
		throw new SpotifyServiceError('rate_limited', 429, 'Spotify rate limit reached', retryAfter);
	}

	if (!response.ok) {
		throw new SpotifyServiceError(
			'spotify_unavailable',
			response.status === 403 ? 403 : 502,
			'Spotify playback request failed'
		);
	}

	const playback = (await response.json()) as SpotifyCurrentlyPlayingResponse;
	const track = mapTrack(playback);

	return {
		status: track ? (track.isPlaying ? 'playing' : 'paused') : 'idle',
		track,
		observedAt: new Date().toISOString()
	};
}

export async function getCurrentlyPlaying() {
	return requestCurrentlyPlaying(await accessToken());
}
