<!--
	Landing background: a school morning drawn in the app's line style (black ink, pink and white fills).
	Sky, sun, drifting clouds and birds, a waving pennant, the school building on a hill. Decorative only.
-->
<svg class="pointer-events-none absolute inset-0 h-full w-full max-md:top-auto max-md:h-auto" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
	<!-- sky -->
	<rect width="1440" height="900" class="sky" />
	<circle cx="1190" cy="170" r="74" class="sun" />
	<g class="rays">
		{#each Array.from({ length: 12 }, (_, index) => index * 30) as angle}
			<path d="M1190 72v-26" transform="rotate({angle} 1190 170)" class="ink" />
		{/each}
	</g>

	<!-- clouds drift slowly across -->
	<g class="cloud" style="--duration:70s;--delay:-10s">
		<path d="M160 190c0-24 22-40 46-34 8-22 40-30 58-12 22-6 44 10 44 32 18 2 30 14 30 28H130c0-8 12-14 30-14z" class="paper" />
	</g>
	<g class="cloud" style="--duration:95s;--delay:-50s">
		<path d="M760 120c0-20 18-32 38-28 7-18 34-25 48-10 18-5 36 8 36 26 15 2 25 12 25 23H735c0-7 10-11 25-11z" class="paper" />
	</g>
	<g class="cloud" style="--duration:80s;--delay:-30s">
		<path d="M470 290c0-16 15-26 31-23 6-15 28-20 40-8 15-4 30 7 30 21 12 2 20 10 20 19H450c0-5 8-9 20-9z" class="paper" />
	</g>

	<!-- birds -->
	<g class="birds">
		<path d="M300 110q10-10 20 0q10-10 20 0M360 140q8-8 16 0q8-8 16 0M330 160q7-7 14 0q7-7 14 0" class="ink" />
	</g>

	<!-- far hill and ground -->
	<path d="M0 700C220 640 420 660 620 690S1060 640 1440 670V900H0z" class="hill-far" />
	<path d="M0 760C260 720 520 740 760 760S1200 730 1440 750V900H0z" class="hill" />

	<!-- trees -->
	{#each [{ x: 150, y: 690, r: 54 }, { x: 250, y: 712, r: 40 }, { x: 1260, y: 690, r: 56 }, { x: 1350, y: 716, r: 38 }] as tree}
		<path d="M{tree.x} {tree.y + tree.r - 6}v{tree.r + 34}" class="ink thick" />
		<circle cx={tree.x} cy={tree.y} r={tree.r} class="leaf" />
		<path d="M{tree.x - tree.r * 0.4} {tree.y + 4}q{tree.r * 0.3} -{tree.r * 0.3} {tree.r * 0.6} 0" class="ink" />
	{/each}

	<!-- flagpole with a waving pennant -->
	<path d="M330 760V470" class="ink thick" />
	<circle cx="330" cy="464" r="7" class="solid" />
	<g class="pennant">
		<path d="M332 478c30-8 56 6 86-2v52c-30 8-56-6-86 2z" class="flag" />
	</g>

	<!-- the school -->
	<g>
		<!-- main block -->
		<rect x="520" y="560" width="400" height="210" class="paper" />
		<path d="M500 562L720 450 940 562z" class="roof" />
		<circle cx="720" cy="520" r="26" class="paper" />
		<path d="M720 504v16l11 7" class="ink clock-hand" />
		<!-- wings -->
		<rect x="380" y="610" width="140" height="160" class="paper" />
		<rect x="920" y="610" width="140" height="160" class="paper" />
		<path d="M370 612h160M910 612h160" class="ink thick" />
		<!-- windows -->
		{#each [0, 1, 2, 3, 4] as column}
			{#each [0, 1] as row}
				<rect x={548 + column * 76} y={590 + row * 66} width="40" height="40" rx="3" class="window" />
				<path d="M{568 + column * 76} {590 + row * 66}v40" class="ink" />
			{/each}
		{/each}
		{#each [400, 450, 940, 990] as left}
			<rect x={left + 10} y="640" width="40" height="40" rx="3" class="window" />
			<rect x={left + 10} y="700" width="40" height="40" rx="3" class="window" />
		{/each}
		<!-- door and steps -->
		<path d="M690 770v-64a30 30 0 0 1 60 0v64" class="door" />
		<path d="M720 706v64" class="ink" />
		<path d="M670 770h100v10H670zM660 780h120v10H660z" class="paper" />
	</g>

	<!-- path to the door -->
	<path d="M700 790C690 830 640 860 600 900M740 790C750 830 820 860 860 900" class="ink" />

	<!-- paper plane looping over the hill -->
	<path class="trail" d="M-40 420C200 340 340 520 560 400S960 260 1180 360 1500 420 1560 380" />
</svg>

<style>
	.sky {
		fill: var(--color-brand-100);
	}
	.sun {
		fill: var(--color-mark-300);
		stroke: var(--color-ink);
		stroke-width: 2;
	}
	.paper {
		fill: white;
		stroke: var(--color-ink);
		stroke-width: 2;
		stroke-linejoin: round;
	}
	.roof,
	.flag {
		fill: var(--color-mark-400);
		stroke: var(--color-ink);
		stroke-width: 2;
		stroke-linejoin: round;
	}
	.window {
		fill: var(--color-mark-300);
		stroke: var(--color-ink);
		stroke-width: 2;
	}
	.door {
		fill: var(--color-mark-400);
		stroke: var(--color-ink);
		stroke-width: 2;
	}
	.leaf {
		fill: var(--color-mark-300);
		stroke: var(--color-ink);
		stroke-width: 2;
	}
	.hill-far {
		fill: var(--color-mark-100);
		stroke: var(--color-ink);
		stroke-width: 2;
	}
	.hill {
		fill: var(--color-rail-hover);
		stroke: var(--color-ink);
		stroke-width: 2;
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
		stroke-width: 4;
	}
	.trail {
		fill: none;
		stroke: var(--color-mark-400);
		stroke-width: 2.5;
		stroke-dasharray: 2 14;
		stroke-linecap: round;
		animation: trail 50s linear infinite;
	}

	.cloud {
		animation: cloud var(--duration) linear var(--delay) infinite;
	}
	.birds {
		animation: birds 30s ease-in-out infinite alternate;
	}
	.pennant {
		transform-box: fill-box;
		transform-origin: left center;
		animation: wave 2.4s ease-in-out infinite alternate;
	}
	.rays {
		transform-origin: 1190px 170px;
		animation: spin 60s linear infinite;
	}
	.clock-hand {
		transform-origin: 720px 520px;
		animation: spin 20s steps(12) infinite;
	}
	@keyframes cloud {
		from {
			transform: translateX(-420px);
		}
		to {
			transform: translateX(1500px);
		}
	}
	@keyframes birds {
		from {
			transform: translate(0, 0);
		}
		to {
			transform: translate(220px, -30px);
		}
	}
	@keyframes wave {
		from {
			transform: skewY(-4deg) scaleX(0.94);
		}
		to {
			transform: skewY(4deg) scaleX(1);
		}
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes trail {
		to {
			stroke-dashoffset: -640;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.cloud,
		.birds,
		.pennant,
		.rays,
		.clock-hand,
		.trail {
			animation: none;
		}
	}
</style>
