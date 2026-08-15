import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';

const clientId = process.env.SPOTIFY_CLIENT_ID?.trim();
const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim();
const redirectUri = process.env.SPOTIFY_REDIRECT_URI?.trim() ?? 'http://127.0.0.1:5174/callback';

if (!clientId || !clientSecret) {
	throw new Error('Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET before authorizing');
}

const redirect = new URL(redirectUri);
if (redirect.protocol !== 'http:' || redirect.hostname !== '127.0.0.1') {
	throw new Error('SPOTIFY_REDIRECT_URI must use an explicit 127.0.0.1 loopback address');
}

const state = randomBytes(24).toString('base64url');
const authorizeUrl = new URL('https://accounts.spotify.com/authorize');
authorizeUrl.search = new URLSearchParams({
	client_id: clientId,
	response_type: 'code',
	redirect_uri: redirectUri,
	scope: 'user-read-currently-playing',
	state,
	show_dialog: 'true'
}).toString();

const server = createServer(async (request, response) => {
	const requestUrl = new URL(request.url ?? '/', redirect.origin);
	if (requestUrl.pathname !== redirect.pathname) {
		response.writeHead(404).end('Not found');
		return;
	}

	if (requestUrl.searchParams.get('state') !== state) {
		response.writeHead(400).end('Spotify authorization state did not match');
		server.close();
		return;
	}

	const code = requestUrl.searchParams.get('code');
	if (!code) {
		response.writeHead(400).end('Spotify authorization was not completed');
		server.close();
		return;
	}

	try {
		const tokenResponse = await fetch('https://accounts.spotify.com/api/token', {
			method: 'POST',
			headers: {
				Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
				'Content-Type': 'application/x-www-form-urlencoded'
			},
			body: new URLSearchParams({
				grant_type: 'authorization_code',
				code,
				redirect_uri: redirectUri
			})
		});
		const token = (await tokenResponse.json()) as {
			refresh_token?: string;
			error_description?: string;
		};

		if (!tokenResponse.ok || !token.refresh_token) {
			throw new Error(token.error_description ?? 'Spotify did not return a refresh token');
		}

		response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
		response.end(
			'<body style="background:#000;color:#f7f3eb;font:24px system-ui;display:grid;place-items:center;height:100vh;margin:0">Spotify authorization complete. You can close this window.</body>'
		);
		process.stdout.write(`\nSPOTIFY_REFRESH_TOKEN=${token.refresh_token}\n\n`);
	} catch (error) {
		response
			.writeHead(500)
			.end(error instanceof Error ? error.message : 'Spotify authorization failed');
	} finally {
		server.close();
	}
});

server.listen(Number(redirect.port || 80), redirect.hostname, () => {
	process.stdout.write(`Add ${redirectUri} to your Spotify app's redirect URIs.\n`);
	process.stdout.write(`Opening Spotify authorization:\n${authorizeUrl}\n`);
	if (process.platform === 'darwin') execFile('open', [authorizeUrl.toString()]);
});
