import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

type HdrRequest = {
	id: number;
	path: string;
};

type HdrResponse =
	| {
			id: number;
			width: number;
			height: number;
			data: ArrayBuffer;
	  }
	| {
			id: number;
			error: string;
	  };

const loader = new HDRLoader();

self.addEventListener('message', async (event: MessageEvent<HdrRequest>) => {
	const { id, path } = event.data;

	try {
		const response = await fetch(path);
		if (!response.ok) throw new Error(`HDR request failed with ${response.status}`);

		const parsed = loader.parse(await response.arrayBuffer());
		if (parsed.width === undefined || parsed.height === undefined) {
			throw new Error('HDR dimensions are missing');
		}
		const pixels = parsed.data as Uint16Array;
		const data = pixels.buffer as ArrayBuffer;
		const message: HdrResponse = {
			id,
			width: parsed.width,
			height: parsed.height,
			data
		};
		self.postMessage(message, { transfer: [data] });
	} catch (error) {
		const message: HdrResponse = {
			id,
			error: error instanceof Error ? error.message : 'HDR decoding failed'
		};
		self.postMessage(message);
	}
});
