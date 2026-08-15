<script lang="ts">
	import { onMount } from 'svelte';
	import * as THREE from 'three';
	import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
	import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
	import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
	import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
	import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
	import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

	let {
		artworkUrl = null,
		playing = false
	}: {
		artworkUrl?: string | null;
		playing?: boolean;
	} = $props();

	let host: HTMLDivElement;
	let setArtwork = $state<((url: string | null) => void) | undefined>();
	let setPlaying = $state<((value: boolean) => void) | undefined>();
	let setEnvironment = $state<((id: string) => void) | undefined>();
	let setEnvironmentAzimuth = $state<((degrees: number) => void) | undefined>();
	let setEnvironmentElevation = $state<((degrees: number) => void) | undefined>();
	let lightingControls = $state(false);
	let activeEnvironmentId = $state('');
	let environmentAzimuthDegrees = $state(0);
	let environmentElevationDegrees = $state(90);

	$effect(() => {
		setArtwork?.(artworkUrl);
	});

	$effect(() => {
		setPlaying?.(playing);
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
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = 0.74;
		host.append(renderer.domElement);

		const scene = new THREE.Scene();
		const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 10);
		camera.position.set(0.04, 0.035, 4.25);
		camera.lookAt(0, 0, 0);
		const composer = new EffectComposer(renderer);
		const renderPass = new RenderPass(scene, camera);
		const fxaaPass = new ShaderPass(FXAAShader);
		composer.addPass(renderPass);
		composer.addPass(fxaaPass);

		const recordMount = new THREE.Group();
		recordMount.rotation.set(
			Number(viewParameters.get('tiltX') ?? -0.08),
			Number(viewParameters.get('tiltY') ?? 0.055),
			0
		);
		scene.add(recordMount);
		const record = new THREE.Group();
		recordMount.add(record);

		const labelMaterial = new THREE.MeshBasicMaterial({ color: 0x090a0c });
		const label = new THREE.Mesh(new THREE.CircleGeometry(0.415, 160), labelMaterial);
		label.position.z = 0.016;
		record.add(label);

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
		let environmentTexture: THREE.DataTexture | null = null;
		let environmentRequest = 0;
		let activeEnvironmentRotation = 0;
		let activeEnvironmentElevation = Math.PI / 2;
		let disposed = false;
		let requestRender = () => {};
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
		const rgbeLoader = new RGBELoader();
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

		const loadEnvironment = (
			environment: LightingEnvironment,
			rotation = environment.rotation,
			elevation = environment.elevation
		) => {
			const request = ++environmentRequest;
			activeEnvironmentId = environment.id;
			activeEnvironmentRotation = rotation;
			activeEnvironmentElevation = elevation;
			environmentAzimuthDegrees = THREE.MathUtils.radToDeg(rotation);
			environmentElevationDegrees = THREE.MathUtils.radToDeg(elevation);
			host.dataset.environment = environment.id;
			syncLightingUrl();

			rgbeLoader.load(environment.path, (texture) => {
				if (disposed || request !== environmentRequest) {
					texture.dispose();
					return;
				}
				environmentTexture?.dispose();
				environmentTexture = texture;
				texture.mapping = THREE.EquirectangularReflectionMapping;
				scene.environment = texture;
				scene.environmentIntensity = environment.intensity;
				applyEnvironmentRotation();
				requestRender();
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
			requestRender();
		});

		const textureLoader = new THREE.TextureLoader();
		textureLoader.setCrossOrigin('anonymous');
		let artworkTexture: THREE.Texture | null = null;
		let artworkRequest = 0;
		let rotating = playing;
		let frame = 0;
		let lastFrame = performance.now();
		const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

		const draw = (time: number) => {
			const delta = Math.min((time - lastFrame) / 1000, 0.1);
			lastFrame = time;
			if (rotating && !reducedMotion.matches) record.rotation.z -= (Math.PI * 2 * delta) / 12;
			composer.render(delta);
			frame = rotating && !reducedMotion.matches ? requestAnimationFrame(draw) : 0;
		};

		const requestFrame = () => {
			if (frame) return;
			lastFrame = performance.now();
			frame = requestAnimationFrame(draw);
		};
		requestRender = requestFrame;

		setPlaying = (value) => {
			rotating = value;
			requestFrame();
		};

		setArtwork = (url) => {
			const request = ++artworkRequest;
			if (!url) {
				artworkTexture?.dispose();
				artworkTexture = null;
				labelMaterial.map = null;
				labelMaterial.color.set(0x090a0c);
				labelMaterial.needsUpdate = true;
				requestFrame();
				return;
			}

			textureLoader.load(
				url,
				(texture) => {
					if (request !== artworkRequest) {
						texture.dispose();
						return;
					}
					artworkTexture?.dispose();
					artworkTexture = texture;
					texture.colorSpace = THREE.SRGBColorSpace;
					texture.anisotropy = maxAnisotropy;
					labelMaterial.map = texture;
					labelMaterial.color.set(0xffffff);
					labelMaterial.needsUpdate = true;
					requestFrame();
				},
				undefined,
				() => {
					if (request === artworkRequest) requestFrame();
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
		const handleMotionPreference = () => requestFrame();
		reducedMotion.addEventListener('change', handleMotionPreference);
		setArtwork(artworkUrl);
		requestFrame();

		return () => {
			disposed = true;
			setArtwork = undefined;
			setPlaying = undefined;
			setEnvironment = undefined;
			setEnvironmentAzimuth = undefined;
			setEnvironmentElevation = undefined;
			environmentRequest += 1;
			artworkRequest += 1;
			if (frame) cancelAnimationFrame(frame);
			resizeObserver.disconnect();
			reducedMotion.removeEventListener('change', handleMotionPreference);
			artworkTexture?.dispose();
			for (const texture of modelTextures) texture.dispose();
			modelGeometry?.dispose();
			modelMaterial?.dispose();
			environmentTexture?.dispose();
			label.geometry.dispose();
			labelEdge.geometry.dispose();
			spindle.geometry.dispose();
			labelMaterial.dispose();
			labelEdgeMaterial.dispose();
			spindleMaterial.dispose();
			fxaaPass.dispose();
			renderPass.dispose();
			composer.dispose();
			renderer.dispose();
			renderer.domElement.remove();
		};
	});
</script>

<div class="vinyl-root">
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
</style>
