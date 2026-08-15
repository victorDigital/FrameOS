export type SpotifyTrack = {
	id: string;
	title: string;
	artists: string[];
	album: string;
	albumArt: {
		url: string;
		width: number | null;
		height: number | null;
	} | null;
	durationMs: number;
	progressMs: number | null;
	isPlaying: boolean;
};

export type SpotifySnapshot = {
	status: 'playing' | 'paused' | 'idle';
	track: SpotifyTrack | null;
	observedAt: string;
};

export type SpotifyErrorResponse = {
	code: 'not_configured' | 'authorization_expired' | 'rate_limited' | 'spotify_unavailable';
	message: string;
};
