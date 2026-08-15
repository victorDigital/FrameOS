<script lang="ts">
	import { onMount } from 'svelte';
	import * as THREE from 'three';
	import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
	import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
	import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
	import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
	import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
	import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
	import HdrWorker from './hdr-worker?worker';

	let {
		artworkUrl = null,
		playing = false,
		trackId = null
	}: {
		artworkUrl?: string | null;
		playing?: boolean;
		trackId?: string | null;
	} = $props();

	let host: HTMLDivElement;
	let setArtwork = $state<((url: string | null) => void) | undefined>();
	let setPlaying = $state<((value: boolean) => void) | undefined>();
	let setTrackId = $state<((value: string | null) => void) | undefined>();
	let setEnvironment = $state<((id: string) => void) | undefined>();
	let setEnvironmentAzimuth = $state<((degrees: number) => void) | undefined>();
	let setEnvironmentElevation = $state<((degrees: number) => void) | undefined>();
	let lightingControls = $state(false);
	let visualReady = $state(false);
	let activeEnvironmentId = $state('');
	let environmentAzimuthDegrees = $state(0);
	let environmentElevationDegrees = $state(90);

	$effect(() => {
		setArtwork?.(artworkUrl);
	});

	$effect(() => {
		setPlaying?.(playing);
	});

	$effect(() => {
		setTrackId?.(trackId);
	});

	function environmentLabel(id: string) {
		return id
			.split('-')
			.map((part) => (part.match(/^\d+$/) ? part : part[0].toUpperCase() + part.slice(1)))
			.join(' ');
	}

	function selectLightingEnvironment(event: Event) {
		const id = (event.currentTarget as HTMLSelectElement).value;
		activeEnvironmentId = id;
		setEnvironment?.(id);
	}

	function rotateLightingEnvironmentAzimuth(event: Event) {
		const degrees = Number((event.currentTarget as HTMLInputElement).value);
		environmentAzimuthDegrees = degrees;
		setEnvironmentAzimuth?.(degrees);
	}

	function rotateLightingEnvironmentElevation(event: Event) {
		const degrees = Number((event.currentTarget as HTMLInputElement).value);
		environmentElevationDegrees = degrees;
		setEnvironmentElevation?.(degrees);
	}

	type LightingEnvironment = {
		id: string;
		path: string;
		rotation: number;
		elevation: number;
		intensity: number;
		enabled: boolean;
	};

	type PreparedEnvironment = {
		environment: LightingEnvironment;
		target: THREE.WebGLRenderTarget;
	};

	type HdrWorkerResponse =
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

	const environments: LightingEnvironment[] = [
		{
			id: 'moon-lab',
			path: '/environments/moon-lab-2k.hdr',
			rotation: 4.102,
			elevation: -2.81,
			intensity: 1,
			enabled: true
		},
		{
			id: 'glasshouse-interior',
			path: '/environments/glasshouse-interior-2k.hdr',
			rotation: 0,
			elevation: -2.845,
			intensity: 1,
			enabled: true
		},
		{
			id: 'university-workshop',
			path: '/environments/university-workshop-2k.hdr',
			rotation: 1.082,
			elevation: 1.623,
			intensity: 1,
			enabled: true
		},
		{
			id: 'modern-bathroom',
			path: '/environments/modern-bathroom-2k.hdr',
			rotation: 1.588,
			elevation: 0.349,
			intensity: 1,
			enabled: true
		}
	];

	onMount(() => {
		const viewParameters = new URLSearchParams(window.location.search);
		lightingControls = viewParameters.has('lighting');
		const renderer = new THREE.WebGLRenderer({
			alpha: true,
			antialias: true,
			powerPreference: 'high-performance'
		});
		renderer.setClearColor(0x000000, 0);
		renderer.setPixelRatio(Math.min(window.devicePixelRatio * 1.25, 2.5));
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = 0.74;
		host.append(renderer.domElement);

		const scene = new THREE.Scene();
		const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 10);
		camera.position.set(0.04, 0.035, 4.25);
		camera.lookAt(0, 0, 0);
		const composerTarget = new THREE.WebGLRenderTarget(1, 1, {
			samples: Math.min(4, renderer.capabilities.maxSamples)
		});
		const composer = new EffectComposer(renderer, composerTarget);
		const renderPass = new RenderPass(scene, camera);
		const fxaaPass = new ShaderPass(FXAAShader);
		const smaaPass = new SMAAPass();
		composer.addPass(renderPass);
		composer.addPass(fxaaPass);
		composer.addPass(smaaPass);

		const recordMount = new THREE.Group();
		recordMount.rotation.set(
			Number(viewParameters.get('tiltX') ?? -0.08),
			Number(viewParameters.get('tiltY') ?? 0.055),
			0
		);
		scene.add(recordMount);
		const record = new THREE.Group();
		recordMount.add(record);

		const labelGeometry = new THREE.CircleGeometry(0.415, 160);
		const labelMaterials = [
			new THREE.MeshBasicMaterial({
				color: 0x090a0c,
				transparent: true,
				opacity: 1,
				depthWrite: false
			}),
			new THREE.MeshBasicMaterial({
				color: 0x090a0c,
				transparent: true,
				opacity: 0,
				depthWrite: false
			})
		];
		labelMaterials.forEach((material, index) => {
			const label = new THREE.Mesh(labelGeometry, material);
			label.position.z = 0.015 + index * 0.001;
			label.renderOrder = 2 + index;
			record.add(label);
		});

		const labelEdgeMaterial = new THREE.MeshPhysicalMaterial({
			color: 0x030405,
			roughness: 0.22,
			clearcoat: 0.8,
			clearcoatRoughness: 0.16,
			envMapIntensity: 0.65
		});
		const labelEdge = new THREE.Mesh(new THREE.RingGeometry(0.414, 0.43, 160), labelEdgeMaterial);
		labelEdge.position.z = 0.017;
		record.add(labelEdge);

		const spindleMaterial = new THREE.MeshPhysicalMaterial({
			color: 0xc4c7c5,
			metalness: 0.86,
			roughness: 0.2,
			envMapIntensity: 1.5
		});
		const spindle = new THREE.Mesh(
			new THREE.CylinderGeometry(0.012, 0.012, 0.024, 40),
			spindleMaterial
		);
		spindle.rotation.x = Math.PI / 2;
		spindle.position.z = 0.029;
		record.add(spindle);

		const maxAnisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
		const modelTextures = new Set<THREE.Texture>();
		let modelGeometry: THREE.BufferGeometry | null = null;
		let modelMaterial: THREE.MeshStandardMaterial | null = null;
		let environmentTarget: THREE.WebGLRenderTarget | null = null;
		let preparedEnvironment: PreparedEnvironment | null = null;
		let environmentRequest = 0;
		let hdrRequest = 0;
		let activeEnvironmentRotation = 0;
		let activeEnvironmentElevation = Math.PI / 2;
		let environmentReady = false;
		let environmentDue = false;
		let switchWhenPrepared = false;
		let environmentPreloadTimer: number | undefined;
		let environmentDueTimer: number | undefined;
		let environmentFallbackTimer: number | undefined;
		let environmentTransition: {
			next: PreparedEnvironment;
			previous: THREE.WebGLRenderTarget;
			startedAt: number;
			switched: boolean;
		} | null = null;
		let modelReady = false;
		let artworkReady = !artworkUrl;
		let disposed = false;
		let requestRender = () => {};
		const environmentInterval = 15 * 60 * 1000;
		const environmentPreloadLead = 3 * 60 * 1000;
		const environmentFallbackGrace = 2 * 60 * 1000;
		const hdrWorker = new HdrWorker();
		const pmremGenerator = new THREE.PMREMGenerator(renderer);
		const pendingHdrRequests = new Map<
			number,
			{
				resolve: (texture: THREE.DataTexture) => void;
				reject: (error: Error) => void;
			}
		>();
		const idleCallbacks = new Set<number>();
		const idleTextures = new Set<THREE.DataTexture>();
		const updateVisualReady = () => {
			visualReady = environmentReady && modelReady && artworkReady;
		};
		const requestedEnvironment = viewParameters.get('environment');
		const enabledEnvironments = environments.filter(({ enabled }) => enabled);
		const selectedEnvironment =
			environments.find(({ id }) => id === requestedEnvironment) ??
			(enabledEnvironments.length > 0
				? enabledEnvironments[Math.floor(Math.random() * enabledEnvironments.length)]
				: lightingControls
					? environments[0]
					: null);
		const requestedRotation = Number(viewParameters.get('rotation'));
		const requestedElevation = Number(viewParameters.get('elevation'));
		const applyEnvironmentRotation = () => {
			scene.environmentRotation.set(
				activeEnvironmentElevation,
				activeEnvironmentRotation,
				0,
				'YXZ'
			);
		};

		const syncLightingUrl = () => {
			if (!lightingControls) return;
			const url = new URL(window.location.href);
			url.searchParams.set('lighting', '1');
			url.searchParams.set('environment', activeEnvironmentId);
			url.searchParams.set('rotation', activeEnvironmentRotation.toFixed(3));
			url.searchParams.set('elevation', activeEnvironmentElevation.toFixed(3));
			window.history.replaceState(null, '', url);
		};

		const clearEnvironmentSchedule = () => {
			if (environmentPreloadTimer !== undefined) window.clearTimeout(environmentPreloadTimer);
			if (environmentDueTimer !== undefined) window.clearTimeout(environmentDueTimer);
			if (environmentFallbackTimer !== undefined) window.clearTimeout(environmentFallbackTimer);
			environmentPreloadTimer = undefined;
			environmentDueTimer = undefined;
			environmentFallbackTimer = undefined;
		};

		const decodeEnvironment = (environment: LightingEnvironment) =>
			new Promise<THREE.DataTexture>((resolve, reject) => {
				const id = ++hdrRequest;
				pendingHdrRequests.set(id, { resolve, reject });
				hdrWorker.postMessage({ id, path: environment.path });
			});

		hdrWorker.addEventListener('message', (event: MessageEvent<HdrWorkerResponse>) => {
			const request = pendingHdrRequests.get(event.data.id);
			if (!request) return;
			pendingHdrRequests.delete(event.data.id);

			if ('error' in event.data) {
				request.reject(new Error(event.data.error));
				return;
			}

			const texture = new THREE.DataTexture(
				new Uint16Array(event.data.data),
				event.data.width,
				event.data.height,
				THREE.RGBAFormat,
				THREE.HalfFloatType
			);
			texture.colorSpace = THREE.LinearSRGBColorSpace;
			texture.mapping = THREE.EquirectangularReflectionMapping;
			texture.minFilter = THREE.LinearFilter;
			texture.magFilter = THREE.LinearFilter;
			texture.generateMipmaps = false;
			texture.flipY = true;
			texture.needsUpdate = true;
			request.resolve(texture);
		});

		hdrWorker.addEventListener('error', () => {
			for (const { reject } of pendingHdrRequests.values()) {
				reject(new Error('HDR worker failed'));
			}
			pendingHdrRequests.clear();
		});

		const prewarmEnvironment = async (
			environment: LightingEnvironment,
			rotation = environment.rotation,
			elevation = environment.elevation
		) => {
			const texture = await decodeEnvironment(environment);
			if (disposed) {
				texture.dispose();
				throw new Error('Vinyl renderer disposed');
			}

			return new Promise<PreparedEnvironment>((resolve) => {
				idleTextures.add(texture);
				const idleId = window.requestIdleCallback(
					() => {
						idleCallbacks.delete(idleId);
						idleTextures.delete(texture);
						if (disposed) {
							texture.dispose();
							return;
						}
						const target = pmremGenerator.fromEquirectangular(texture);
						texture.dispose();
						resolve({
							environment: { ...environment, rotation, elevation },
							target
						});
					},
					{ timeout: 4000 }
				);
				idleCallbacks.add(idleId);
			});
		};

		const commitEnvironment = (prepared: PreparedEnvironment) => {
			const { environment, target } = prepared;
			environmentTarget = target;
			scene.environment = target.texture;
			scene.environmentIntensity = environment.intensity;
			activeEnvironmentId = environment.id;
			activeEnvironmentRotation = environment.rotation;
			activeEnvironmentElevation = environment.elevation;
			environmentAzimuthDegrees = THREE.MathUtils.radToDeg(environment.rotation);
			environmentElevationDegrees = THREE.MathUtils.radToDeg(environment.elevation);
			host.dataset.environment = environment.id;
			applyEnvironmentRotation();
			syncLightingUrl();
			environmentReady = true;
			updateVisualReady();
		};

		let scheduleEnvironmentRotation = () => {};
		const beginEnvironmentTransition = (next: PreparedEnvironment) => {
			if (!environmentTarget) {
				commitEnvironment(next);
				scheduleEnvironmentRotation();
				requestRender();
				return;
			}

			environmentTransition = {
				next,
				previous: environmentTarget,
				startedAt: performance.now(),
				switched: false
			};
			requestRender();
		};

		const prepareNextEnvironment = async () => {
			if (disposed || preparedEnvironment || enabledEnvironments.length < 2) return;
			const choices = enabledEnvironments.filter(({ id }) => id !== activeEnvironmentId);
			const environment = choices[Math.floor(Math.random() * choices.length)];
			if (!environment) return;

			try {
				const prepared = await prewarmEnvironment(environment);
				if (disposed) {
					prepared.target.dispose();
					return;
				}
				preparedEnvironment = prepared;
				if (environmentDue && switchWhenPrepared) {
					preparedEnvironment = null;
					beginEnvironmentTransition(prepared);
				}
			} catch (error) {
				if (!disposed) console.error(error);
			}
		};

		const usePreparedEnvironment = () => {
			if (!preparedEnvironment || environmentTransition) return false;
			const prepared = preparedEnvironment;
			preparedEnvironment = null;
			beginEnvironmentTransition(prepared);
			return true;
		};

		scheduleEnvironmentRotation = () => {
			clearEnvironmentSchedule();
			environmentDue = false;
			switchWhenPrepared = false;
			if (lightingControls || enabledEnvironments.length < 2) return;

			environmentPreloadTimer = window.setTimeout(
				() => void prepareNextEnvironment(),
				environmentInterval - environmentPreloadLead
			);
			environmentDueTimer = window.setTimeout(() => {
				environmentDue = true;
				environmentFallbackTimer = window.setTimeout(() => {
					if (!usePreparedEnvironment()) switchWhenPrepared = true;
				}, environmentFallbackGrace);
			}, environmentInterval);
		};

		const loadEnvironment = (
			environment: LightingEnvironment,
			rotation = environment.rotation,
			elevation = environment.elevation
		) => {
			const request = ++environmentRequest;
			if (!environmentReady) visualReady = false;

			void prewarmEnvironment(environment, rotation, elevation)
				.then((prepared) => {
					if (disposed || request !== environmentRequest) {
						prepared.target.dispose();
						return;
					}
					beginEnvironmentTransition(prepared);
				})
				.catch((error) => {
					if (!disposed && request === environmentRequest) console.error(error);
				});
		};

		setEnvironment = (id) => {
			const environment = environments.find((candidate) => candidate.id === id);
			if (environment) loadEnvironment(environment);
		};

		setEnvironmentAzimuth = (degrees) => {
			activeEnvironmentRotation = THREE.MathUtils.degToRad(degrees);
			applyEnvironmentRotation();
			syncLightingUrl();
			requestRender();
		};

		setEnvironmentElevation = (degrees) => {
			activeEnvironmentElevation = THREE.MathUtils.degToRad(degrees);
			applyEnvironmentRotation();
			syncLightingUrl();
			requestRender();
		};

		let currentTrackId = trackId;
		setTrackId = (value) => {
			if (value === currentTrackId) return;
			currentTrackId = value;
			if (!environmentDue) return;
			if (!usePreparedEnvironment()) switchWhenPrepared = true;
		};

		if (selectedEnvironment) {
			loadEnvironment(
				selectedEnvironment,
				Number.isFinite(requestedRotation) && viewParameters.has('rotation')
					? requestedRotation
					: selectedEnvironment.rotation,
				Number.isFinite(requestedElevation) && viewParameters.has('elevation')
					? requestedElevation
					: selectedEnvironment.elevation
			);
		}

		const gltfLoader = new GLTFLoader();
		gltfLoader.load('/models/12-vinyl-record.glb', (gltf) => {
			const source = gltf.scene.getObjectByProperty('type', 'Mesh') as THREE.Mesh | undefined;
			const sourceMaterial = Array.isArray(source?.material)
				? source.material[0]
				: source?.material;
			if (!source || !(sourceMaterial instanceof THREE.MeshStandardMaterial)) return;

			if (disposed) {
				source.geometry.dispose();
				sourceMaterial.dispose();
				return;
			}

			for (const texture of [
				sourceMaterial.map,
				sourceMaterial.normalMap,
				sourceMaterial.roughnessMap,
				sourceMaterial.metalnessMap,
				sourceMaterial.aoMap
			]) {
				if (!texture) continue;
				texture.anisotropy = maxAnisotropy;
				texture.needsUpdate = true;
				modelTextures.add(texture);
			}

			modelGeometry = source.geometry.clone();
			modelGeometry.center();
			modelGeometry.computeBoundingBox();
			const bounds = modelGeometry.boundingBox;
			if (!bounds) return;
			const dimensions = new THREE.Vector3();
			bounds.getSize(dimensions);
			const modelScale = 1.98 / Math.max(dimensions.x, dimensions.y);

			modelMaterial = sourceMaterial.clone();
			modelMaterial.side = THREE.DoubleSide;

			const vinyl = new THREE.Mesh(modelGeometry, modelMaterial);
			vinyl.scale.setScalar(modelScale);
			vinyl.position.z = -0.001;
			record.add(vinyl);
			record.children.unshift(record.children.pop() as THREE.Object3D);
			sourceMaterial.dispose();
			modelReady = true;
			updateVisualReady();
			requestRender();
		});

		const textureLoader = new THREE.TextureLoader();
		textureLoader.setCrossOrigin('anonymous');
		const labelTextures: [THREE.Texture | null, THREE.Texture | null] = [null, null];
		let activeLabelIndex = 0;
		let currentArtworkUrl: string | null = null;
		let artworkTransition: {
			from: number;
			to: number;
			startedAt: number;
			duration: number;
		} | null = null;
		let artworkRequest = 0;
		let rotating = playing;
		const spinRate = -(Math.PI * 2) / 12;
		let spinVelocity = playing ? spinRate : 0;
		let settleStartedAt = 0;
		let frame = 0;
		let lastFrame = performance.now();
		const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

		const applyLabelTexture = (index: number, texture: THREE.Texture | null) => {
			const material = labelMaterials[index];
			material.map = texture;
			material.color.set(texture ? 0xffffff : 0x090a0c);
			material.needsUpdate = true;
		};

		const finishArtworkTransition = () => {
			if (!artworkTransition) return;
			const { from, to } = artworkTransition;
			labelMaterials[from].opacity = 0;
			labelMaterials[to].opacity = 1;
			labelTextures[from]?.dispose();
			labelTextures[from] = null;
			applyLabelTexture(from, null);
			activeLabelIndex = to;
			artworkTransition = null;
		};

		const transitionArtwork = (texture: THREE.Texture | null) => {
			finishArtworkTransition();
			const from = activeLabelIndex;
			const to = 1 - from;
			labelTextures[to]?.dispose();
			labelTextures[to] = texture;
			applyLabelTexture(to, texture);

			if (reducedMotion.matches || !visualReady) {
				labelMaterials[from].opacity = 0;
				labelMaterials[to].opacity = 1;
				labelTextures[from]?.dispose();
				labelTextures[from] = null;
				applyLabelTexture(from, null);
				activeLabelIndex = to;
			} else {
				labelMaterials[from].opacity = 1;
				labelMaterials[to].opacity = 0;
				artworkTransition = { from, to, startedAt: performance.now(), duration: 1100 };
			}

			artworkReady = true;
			updateVisualReady();
		};

		const draw = (time: number) => {
			const delta = Math.min((time - lastFrame) / 1000, 0.1);
			lastFrame = time;

			let environmentAnimating = false;
			if (environmentTransition) {
				const transition = environmentTransition;
				const duration = reducedMotion.matches ? 1 : 1200;
				const progress = Math.min(1, (time - transition.startedAt) / duration);
				if (progress < 0.5) {
					const phase = progress * 2;
					const eased = phase * phase * (3 - 2 * phase);
					scene.environmentIntensity = THREE.MathUtils.lerp(
						transition.next.environment.intensity,
						transition.next.environment.intensity * 0.68,
						eased
					);
				} else {
					if (!transition.switched) {
						commitEnvironment(transition.next);
						transition.switched = true;
					}
					const phase = (progress - 0.5) * 2;
					const eased = phase * phase * (3 - 2 * phase);
					scene.environmentIntensity = THREE.MathUtils.lerp(
						transition.next.environment.intensity * 0.68,
						transition.next.environment.intensity,
						eased
					);
				}

				if (progress === 1) {
					transition.previous.dispose();
					environmentTransition = null;
					scheduleEnvironmentRotation();
				} else {
					environmentAnimating = true;
				}
			}

			let labelAnimating = false;
			if (artworkTransition) {
				const progress = Math.min(
					1,
					(time - artworkTransition.startedAt) / artworkTransition.duration
				);
				const eased = progress * progress * (3 - 2 * progress);
				labelMaterials[artworkTransition.from].opacity = 1 - eased;
				labelMaterials[artworkTransition.to].opacity = eased;
				if (progress === 1) finishArtworkTransition();
				else labelAnimating = true;
			}

			const targetVelocity = rotating && !reducedMotion.matches ? spinRate : 0;
			spinVelocity = THREE.MathUtils.damp(
				spinVelocity,
				targetVelocity,
				rotating ? 2.6 : 2.2,
				delta
			);
			if (Math.abs(spinVelocity) > 0.0001) record.rotation.z += spinVelocity * delta;

			let settling = false;
			if (settleStartedAt && !reducedMotion.matches) {
				const elapsed = (time - settleStartedAt) / 1000;
				if (elapsed < 1.8) {
					recordMount.rotation.z = Math.sin(elapsed * 10) * 0.007 * Math.exp(-2.5 * elapsed);
					settling = true;
				} else {
					recordMount.rotation.z = 0;
					settleStartedAt = 0;
				}
			}

			composer.render(delta);
			const spinAnimating =
				!reducedMotion.matches && (rotating || Math.abs(spinVelocity) > 0.0005 || settling);
			frame =
				spinAnimating || labelAnimating || environmentAnimating ? requestAnimationFrame(draw) : 0;
		};

		const requestFrame = () => {
			if (frame) return;
			lastFrame = performance.now();
			frame = requestAnimationFrame(draw);
		};
		requestRender = requestFrame;

		setPlaying = (value) => {
			if (rotating === value) return;
			if (rotating && !value && !reducedMotion.matches) settleStartedAt = performance.now();
			if (value) settleStartedAt = 0;
			rotating = value;
			requestFrame();
		};

		setArtwork = (url) => {
			if (url === currentArtworkUrl && !artworkTransition) return;
			const request = ++artworkRequest;
			if (!url) {
				currentArtworkUrl = null;
				transitionArtwork(null);
				requestFrame();
				return;
			}
			if (!visualReady && !labelTextures[activeLabelIndex]) artworkReady = false;

			textureLoader.load(
				url,
				(texture) => {
					if (request !== artworkRequest) {
						texture.dispose();
						return;
					}
					texture.colorSpace = THREE.SRGBColorSpace;
					texture.anisotropy = maxAnisotropy;
					currentArtworkUrl = url;
					transitionArtwork(texture);
					requestFrame();
				},
				undefined,
				() => {
					if (request !== artworkRequest) return;
					artworkReady = true;
					updateVisualReady();
					requestFrame();
				}
			);
		};

		const resize = () => {
			const width = Math.max(1, host.clientWidth);
			const height = Math.max(1, host.clientHeight);
			renderer.setSize(width, height, false);
			composer.setSize(width, height);
			const pixelRatio = renderer.getPixelRatio();
			fxaaPass.uniforms.resolution.value.set(1 / (width * pixelRatio), 1 / (height * pixelRatio));
			camera.aspect = width / height;
			camera.updateProjectionMatrix();
			requestFrame();
		};

		const resizeObserver = new ResizeObserver(resize);
		resizeObserver.observe(host);
		const handleMotionPreference = () => {
			if (reducedMotion.matches) {
				spinVelocity = 0;
				settleStartedAt = 0;
				recordMount.rotation.z = 0;
				finishArtworkTransition();
			}
			requestFrame();
		};
		reducedMotion.addEventListener('change', handleMotionPreference);
		setArtwork(artworkUrl);
		requestFrame();

		return () => {
			disposed = true;
			setArtwork = undefined;
			setPlaying = undefined;
			setTrackId = undefined;
			setEnvironment = undefined;
			setEnvironmentAzimuth = undefined;
			setEnvironmentElevation = undefined;
			environmentRequest += 1;
			artworkRequest += 1;
			clearEnvironmentSchedule();
			for (const idleId of idleCallbacks) window.cancelIdleCallback(idleId);
			for (const texture of idleTextures) texture.dispose();
			idleCallbacks.clear();
			idleTextures.clear();
			for (const { reject } of pendingHdrRequests.values()) {
				reject(new Error('Vinyl renderer disposed'));
			}
			pendingHdrRequests.clear();
			hdrWorker.terminate();
			if (frame) cancelAnimationFrame(frame);
			resizeObserver.disconnect();
			reducedMotion.removeEventListener('change', handleMotionPreference);
			for (const texture of labelTextures) texture?.dispose();
			for (const texture of modelTextures) texture.dispose();
			modelGeometry?.dispose();
			modelMaterial?.dispose();
			const environmentTargets = new Set<THREE.WebGLRenderTarget>();
			if (environmentTarget) environmentTargets.add(environmentTarget);
			if (preparedEnvironment) environmentTargets.add(preparedEnvironment.target);
			if (environmentTransition) {
				environmentTargets.add(environmentTransition.previous);
				environmentTargets.add(environmentTransition.next.target);
			}
			for (const target of environmentTargets) target.dispose();
			pmremGenerator.dispose();
			labelGeometry.dispose();
			labelEdge.geometry.dispose();
			spindle.geometry.dispose();
			for (const material of labelMaterials) material.dispose();
			labelEdgeMaterial.dispose();
			spindleMaterial.dispose();
			fxaaPass.dispose();
			smaaPass.dispose();
			renderPass.dispose();
			composer.dispose();
			renderer.dispose();
			renderer.domElement.remove();
		};
	});
</script>

<div class="vinyl-root" class:ready={visualReady}>
	<div class="vinyl-canvas" bind:this={host}></div>

	{#if lightingControls}
		<aside class="lighting-controls" aria-label="Vinyl lighting controls">
			<label>
				<span>Environment</span>
				<select
					value={activeEnvironmentId}
					disabled={environments.length === 0}
					onchange={selectLightingEnvironment}
				>
					{#if environments.length === 0}
						<option>No HDRIs installed</option>
					{:else}
						{#each environments as environment}
							<option value={environment.id}>
								{environmentLabel(environment.id)}{environment.enabled ? ' · Random' : ''}
							</option>
						{/each}
					{/if}
				</select>
			</label>

			<label>
				<span>Azimuth {Math.round(environmentAzimuthDegrees)}°</span>
				<input
					type="range"
					min="0"
					max="360"
					step="1"
					value={environmentAzimuthDegrees}
					oninput={rotateLightingEnvironmentAzimuth}
				/>
			</label>

			<label>
				<span>Elevation {Math.round(environmentElevationDegrees)}°</span>
				<input
					type="range"
					min="-180"
					max="180"
					step="1"
					value={environmentElevationDegrees}
					oninput={rotateLightingEnvironmentElevation}
				/>
			</label>
		</aside>
	{/if}
</div>

<style>
	.vinyl-root,
	.vinyl-canvas {
		width: 100%;
		height: 100%;
	}

	.vinyl-root {
		position: relative;
	}

	.vinyl-canvas {
		opacity: 0;
		filter: blur(0.45rem);
		transform: scale(0.985);
		transition:
			opacity 320ms ease,
			filter 420ms ease,
			transform 420ms ease;
		will-change: opacity, filter, transform;
	}

	.vinyl-root.ready .vinyl-canvas {
		opacity: 1;
		filter: blur(0);
		transform: scale(1);
		transition-duration: 1400ms, 1700ms, 1700ms;
		transition-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
	}

	.vinyl-canvas :global(canvas) {
		display: block;
		width: 100%;
		height: 100%;
	}

	.lighting-controls {
		position: fixed;
		top: 1rem;
		left: 1rem;
		z-index: 20;
		display: grid;
		gap: 0.9rem;
		width: min(19rem, calc(100vw - 2rem));
		padding: 1rem;
		border: 1px solid rgba(255, 255, 255, 0.16);
		border-radius: 0.9rem;
		font-family: ui-sans-serif, system-ui, sans-serif;
		font-size: 0.76rem;
		letter-spacing: 0.08em;
		color: rgba(255, 255, 255, 0.82);
		background: rgba(9, 10, 12, 0.86);
		box-shadow: 0 1rem 3rem rgba(0, 0, 0, 0.45);
		backdrop-filter: blur(1.2rem);
		cursor: auto;
	}

	.lighting-controls label {
		display: grid;
		gap: 0.5rem;
	}

	.lighting-controls span {
		text-transform: uppercase;
		opacity: 0.7;
	}

	.lighting-controls select {
		width: 100%;
		padding: 0.6rem 0.7rem;
		border: 1px solid rgba(255, 255, 255, 0.14);
		border-radius: 0.55rem;
		font: inherit;
		letter-spacing: 0.02em;
		color: #f5f2eb;
		background: #15171b;
	}

	.lighting-controls input {
		width: 100%;
		accent-color: #f5f2eb;
	}

	@media (prefers-reduced-motion: reduce) {
		.vinyl-canvas,
		.vinyl-root.ready .vinyl-canvas {
			filter: none;
			transform: none;
			transition-duration: 0ms;
		}
	}
</style>
