import { getCurrentlyPlaying, SpotifyServiceError } from '$lib/server/spotify';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const responseHeaders = {
	'Cache-Control': 'no-store, max-age=0',
	Pragma: 'no-cache'
};

export const GET: RequestHandler = async () => {
	try {
		return json(await getCurrentlyPlaying(), { headers: responseHeaders });
	} catch (error) {
		if (error instanceof SpotifyServiceError) {
			return json(
				{ code: error.code, message: error.message },
				{
					status: error.status,
					headers: {
						...responseHeaders,
						...(error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : {})
					}
				}
			);
		}

		console.error(error);
		return json(
			{ code: 'spotify_unavailable', message: 'Spotify playback is unavailable' },
			{ status: 502, headers: responseHeaders }
		);
	}
};
