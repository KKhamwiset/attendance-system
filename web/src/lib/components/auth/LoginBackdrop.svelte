<script lang="ts">
	// Sign-in backdrop: school things drawn in the reference's line style (black ink, pink fill), drifting slowly
	// around the edges so the form in the middle stays clear. Purely decorative; motion stops for reduced motion.
	type Placement = { left: string; top: string; size: number; delay: number; duration: number; turn: number };
	const at = (left: string, top: string, size: number, delay: number, duration: number, turn: number): Placement => ({
		left,
		top,
		size,
		delay,
		duration,
		turn
	});
</script>

{#snippet book(place: Placement)}
	<g class="drift" style="--delay:{place.delay}s;--duration:{place.duration}s;--turn:{place.turn}deg">
		<svg x={place.left} y={place.top} width={place.size} height={place.size} viewBox="0 0 64 64" overflow="visible">
			<path d="M32 16c-7-5-16-6-24-4v38c8-2 17-1 24 4z" class="fill" />
			<path d="M32 16c7-5 16-6 24-4v38c-8-2-17-1-24 4z" class="paper" />
			<path d="M32 16v38M14 22c5-1 9 0 13 2M14 30c5-1 9 0 13 2M37 24c4-2 8-3 13-2M37 32c4-2 8-3 13-2" class="ink" />
		</svg>
	</g>
{/snippet}

{#snippet pencil(place: Placement)}
	<g class="drift" style="--delay:{place.delay}s;--duration:{place.duration}s;--turn:{place.turn}deg">
		<svg x={place.left} y={place.top} width={place.size} height={place.size} viewBox="0 0 64 64" overflow="visible">
			<g transform="rotate(-40 32 32)">
				<rect x="10" y="26" width="34" height="12" rx="1" class="fill" />
				<rect x="4" y="26" width="7" height="12" rx="2" class="paper" />
				<path d="M44 26l14 6-14 6z" class="paper" />
				<path d="M53 30l5 2-5 2z" class="solid" />
				<path d="M11 32h33" class="ink" />
			</g>
		</svg>
	</g>
{/snippet}

{#snippet bell(place: Placement)}
	<g class="drift swing" style="--delay:{place.delay}s;--duration:{place.duration}s;--turn:{place.turn}deg">
		<svg x={place.left} y={place.top} width={place.size} height={place.size} viewBox="0 0 64 64" overflow="visible">
			<path d="M32 10v5" class="ink" />
			<path d="M18 44c2-3 3-8 3-15 0-7 5-13 11-13s11 6 11 13c0 7 1 12 3 15z" class="fill" />
			<path d="M14 44h36" class="ink" />
			<circle cx="32" cy="50" r="4" class="solid" />
			<path d="M50 18c3 3 4 7 4 11M14 18c-3 3-4 7-4 11" class="ink" />
		</svg>
	</g>
{/snippet}

{#snippet check(place: Placement)}
	<g class="drift" style="--delay:{place.delay}s;--duration:{place.duration}s;--turn:{place.turn}deg">
		<svg x={place.left} y={place.top} width={place.size} height={place.size} viewBox="0 0 64 64" overflow="visible">
			<circle cx="32" cy="32" r="20" class="fill" />
			<path d="M22 33l7 7 14-15" class="ink thick" />
		</svg>
	</g>
{/snippet}

{#snippet sparkle(place: Placement)}
	<g class="drift twinkle" style="--delay:{place.delay}s;--duration:{place.duration}s;--turn:{place.turn}deg">
		<svg x={place.left} y={place.top} width={place.size} height={place.size} viewBox="0 0 64 64" overflow="visible">
			<path d="M32 8c2 14 10 22 24 24-14 2-22 10-24 24-2-14-10-22-24-24 14-2 22-10 24-24z" class="paper" />
		</svg>
	</g>
{/snippet}

{#snippet clock(place: Placement)}
	<g class="drift" style="--delay:{place.delay}s;--duration:{place.duration}s;--turn:{place.turn}deg">
		<svg x={place.left} y={place.top} width={place.size} height={place.size} viewBox="0 0 64 64" overflow="visible">
			<circle cx="32" cy="34" r="20" class="paper" />
			<path d="M16 16l-4-4M48 16l4-4" class="ink" />
			<path d="M32 22v12l8 5" class="ink thick hand" />
		</svg>
	</g>
{/snippet}

{#snippet ruler(place: Placement)}
	<g class="drift" style="--delay:{place.delay}s;--duration:{place.duration}s;--turn:{place.turn}deg">
		<svg x={place.left} y={place.top} width={place.size} height={place.size} viewBox="0 0 64 64" overflow="visible">
			<g transform="rotate(25 32 32)">
				<rect x="6" y="24" width="52" height="16" rx="2" class="fill" />
				<path d="M14 24v6M22 24v9M30 24v6M38 24v9M46 24v6M54 24v6" class="ink" />
			</g>
		</svg>
	</g>
{/snippet}

{#snippet plane(place: Placement)}
	<g class="drift" style="--delay:{place.delay}s;--duration:{place.duration}s;--turn:{place.turn}deg">
		<svg x={place.left} y={place.top} width={place.size} height={place.size} viewBox="0 0 64 64" overflow="visible">
			<path d="M6 30l52-18-16 42-10-16z" class="paper" />
			<path d="M32 38l26-26M32 38l-4 14 4-14z" class="ink" />
		</svg>
	</g>
{/snippet}

<svg class="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
	<!-- a looping dashed flight path that slowly travels -->
	<path class="trail" d="M-40 140 C 180 40, 320 260, 520 150 S 860 40, 1040 180 S 1400 300, 1600 120" />
	<path class="trail slow" d="M-60 720 C 200 620, 360 840, 600 740 S 980 600, 1200 760 S 1500 860, 1700 700" />

	{@render book(at('6%', '12%', 92, 0, 7, -6))}
	{@render pencil(at('20%', '70%', 84, 1.2, 8, 5))}
	{@render bell(at('83%', '14%', 88, 0.6, 6, 7))}
	{@render check(at('88%', '62%', 76, 2, 7.5, -5))}
	{@render clock(at('6%', '52%', 72, 1.6, 9, 4))}
	{@render ruler(at('74%', '80%', 96, 0.3, 8.5, -4))}
	{@render plane(at('66%', '6%', 70, 2.4, 7, 6))}
	{@render sparkle(at('30%', '10%', 34, 0.8, 4.5, 12))}
	{@render sparkle(at('92%', '40%', 28, 2.2, 5, -12))}
	{@render sparkle(at('14%', '86%', 30, 1.4, 4, 10))}
	{@render sparkle(at('58%', '90%', 24, 3, 5.5, -10))}
</svg>

<style>
	.fill {
		fill: var(--color-mark-300);
		stroke: var(--color-ink);
		stroke-width: 2;
		stroke-linejoin: round;
	}
	.paper {
		fill: white;
		stroke: var(--color-ink);
		stroke-width: 2;
		stroke-linejoin: round;
	}
	.solid {
		fill: var(--color-ink);
	}
	.ink {
		fill: none;
		stroke: var(--color-ink);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.thick {
		stroke-width: 3;
	}
	.trail {
		fill: none;
		stroke: var(--color-mark-400);
		stroke-width: 2;
		stroke-dasharray: 2 12;
		stroke-linecap: round;
		opacity: 0.7;
		animation: trail 40s linear infinite;
	}
	.trail.slow {
		animation-duration: 60s;
		animation-direction: reverse;
	}
	.drift {
		transform-box: fill-box;
		transform-origin: center;
		animation: drift var(--duration) ease-in-out var(--delay) infinite alternate both;
	}
	.swing {
		transform-origin: 50% 10%;
		animation-name: swing;
	}
	.twinkle {
		animation-name: twinkle;
	}
	.hand {
		transform-box: view-box;
		transform-origin: 32px 34px;
		animation: tick 12s steps(12) infinite;
	}
	@keyframes drift {
		from {
			transform: translateY(0) rotate(0deg);
		}
		to {
			transform: translateY(-14px) rotate(var(--turn));
		}
	}
	@keyframes swing {
		from {
			transform: rotate(calc(var(--turn) * -1));
		}
		to {
			transform: rotate(var(--turn));
		}
	}
	@keyframes twinkle {
		from {
			transform: scale(0.8) rotate(0deg);
			opacity: 0.6;
		}
		to {
			transform: scale(1.1) rotate(var(--turn));
			opacity: 1;
		}
	}
	@keyframes tick {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes trail {
		to {
			stroke-dashoffset: -560;
		}
	}
	/* phones: the form fills the screen, so only the dotted flight paths stay */
	@media (max-width: 767px) {
		.drift {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.drift,
		.trail,
		.hand {
			animation: none;
		}
	}
</style>
