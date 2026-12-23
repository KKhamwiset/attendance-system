<script lang="ts">
	// Landing: "how do I start?" for each kind of user, as numbered steps that link straight to the page each step happens on.
	// Opens on the signed-in user's own role; visitors start on the teacher steps (the most common first visit).
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { DEPARTMENT_ACCESS, DEPARTMENT_LABELS, DEPARTMENTS } from '#lib/utils/departments.js';
	import type { Department } from '#lib/types.js';
	import { ArrowRight, ClipboardCheck, GraduationCap, ScanFace, ShieldCheck, Users } from '@lucide/svelte';
	import type { Component } from 'svelte';

	type GuideId = 'teacher' | 'gate' | 'admin' | 'student' | 'family';
	type Step = { title: string; text: string; href?: string; action?: string };
	type Guide = { id: GuideId; tab: string; icon: Component<any>; intro: string; needs: string[]; steps: Step[] };

	/** What each ฝ่าย adds on top of the everyday teacher work, read from the same rules that shape the menu. */
	const FEATURE_NAMES: Record<keyof typeof DEPARTMENT_ACCESS, string> = {
		atRiskSchoolWide: 'นักเรียนเสี่ยง มส. ทั้งโรงเรียน',
		gateScan: 'สแกนหน้าเข้าโรงเรียน (เครื่องที่ประตู)'
	};
	const departmentRows = DEPARTMENTS.map((department: Department) => {
		const features = (Object.keys(DEPARTMENT_ACCESS) as (keyof typeof DEPARTMENT_ACCESS)[])
			.filter((feature) => (DEPARTMENT_ACCESS[feature] as readonly Department[]).includes(department))
			.map((feature) => FEATURE_NAMES[feature]);
		return { department, label: DEPARTMENT_LABELS[department], features };
	});

	const guides: Guide[] = [
		{
			id: 'teacher',
			tab: 'ครู',
			icon: GraduationCap,
			intro: 'เช็คชื่อได้ทุกห้อง ทุกคาบ ครูที่ปรึกษาดูแลห้องของตัวเองได้ และเห็นเมนูเพิ่มตามฝ่ายที่สังกัด',
			needs: ['ชื่อของคุณในระบบ (ผู้ดูแลระบบเพิ่มให้)', 'PIN 4 หลักที่ผู้ดูแลระบบตั้งให้', 'มือถือ แท็บเล็ต หรือคอมพิวเตอร์ เครื่องไหนก็ได้'],
			steps: [
				{
					title: 'เข้าสู่ระบบด้วยชื่อ + PIN',
					text: 'กดเลือกชื่อตัวเอง ใส่ PIN 4 หลัก เครื่องนี้จะจำไว้ 180 วัน · ใส่ผิด 5 ครั้งจะล็อก 15 นาที ให้ผู้ดูแลระบบรีเซ็ต PIN ได้ทันที',
					href: '/login',
					action: 'เข้าสู่ระบบครู'
				},
				{
					title: 'เช็คชื่อคาบแรก',
					text: 'เมนู "เช็คชื่อ" → เลือกห้อง (คาบปัจจุบันเลือกไว้ให้แล้ว) → แตะรหัสวิชา → ทุกคนเริ่มเป็น "มา" แตะเปลี่ยนเฉพาะคนที่สาย / ขาด / ลา → บันทึก · ลืมเช็ค ย้อนหลังได้ 14 วัน',
					href: '/teacher',
					action: 'ไปหน้าเช็คชื่อ'
				},
				{
					title: 'ถ้าเป็นครูที่ปรึกษา: ดูแลห้องของตัวเอง',
					text: 'เมนู "ห้องที่รับผิดชอบ" แก้รายชื่อนักเรียนและผูกกลุ่ม LINE ผู้ปกครอง · "ใบลาออนไลน์" อนุมัติใบลา · "ลงทะเบียนใบหน้า" ถ่ายหน้านักเรียนสำหรับเครื่องสแกนที่ประตู',
					href: '/teacher/classes',
					action: 'ห้องที่รับผิดชอบ'
				},
				{
					title: 'เมนูเพิ่มตามฝ่ายของคุณ',
					text: 'ผู้ดูแลระบบเป็นคนระบุฝ่ายให้ (อยู่ได้หลายฝ่าย) ถ้าเมนูไม่ตรงกับงานที่ทำ แจ้งผู้ดูแลระบบให้แก้ฝ่าย แล้วรีเฟรชหน้า'
				}
			]
		},
		{
			id: 'gate',
			tab: 'สแกนหน้าที่ประตู',
			icon: ScanFace,
			intro: 'นักเรียนและครูมองกล้องตอนเดินเข้าโรงเรียน ระบบบันทึกเวลามาถึงให้เอง ใช้เป็นข้อมูลประกอบคู่กับการเช็คชื่อในห้อง',
			needs: [
				'บัญชีครูฝ่ายบริหารทั่วไป หรือบัญชีผู้ดูแลระบบ',
				'แท็บเล็ตหรือโน้ตบุ๊กที่มีกล้อง เปิดเว็บผ่าน https://',
				'Wi-Fi ตอนเปิดครั้งแรก (โหลดระบบจดจำใบหน้าประมาณ 50 MB)'
			],
			steps: [
				{
					title: 'ลงทะเบียนใบหน้าก่อน',
					text: 'ครูที่ปรึกษาเปิด "ลงทะเบียนใบหน้า" → เลือกห้อง → ถ่ายนักเรียนคนละ 3 รูป → ติ๊กว่าได้รับความยินยอมแล้ว → บันทึก · ครูลงทะเบียนหน้าตัวเองได้ในแท็บ "ใบหน้าของฉัน"',
					href: '/face/enroll',
					action: 'ลงทะเบียนใบหน้า'
				},
				{
					title: 'ตั้งเครื่องไว้ที่ประตู',
					text: 'เข้าสู่ระบบด้วยบัญชีครูฝ่ายบริหารทั่วไป (หรือผู้ดูแลระบบ) แล้วเปิด "สแกนหน้าเข้าโรงเรียน" กดอนุญาตให้ใช้กล้อง',
					href: '/face/scan',
					action: 'เปิดหน้าสแกน'
				},
				{
					title: 'ให้มองกล้องทีละคน',
					text: 'ขึ้นชื่อแล้วเดินผ่านได้เลย บันทึกวันละครั้งต่อคน มาหลังเวลาเริ่มคาบโฮมรูม = สาย · รายชื่อ "มาถึงวันนี้" อยู่ข้างจอ'
				},
				{
					title: 'มีครูยืนดูที่จุดสแกนเสมอ',
					text: 'ระบบยังแยกหน้าคนจริงกับรูปถ่ายในมือถือไม่ได้ · ขึ้น "ไม่รู้จักใบหน้านี้" ให้ถอดแมส/แว่นแล้วลองใหม่ หรือเช็คชื่อตามปกติในห้อง'
				}
			]
		},
		{
			id: 'admin',
			tab: 'ผู้ดูแลระบบ',
			icon: ShieldCheck,
			intro: 'ตั้งค่าครั้งแรกตามลำดับนี้ครั้งเดียว แล้วครูกับนักเรียนก็เริ่มใช้งานได้ทั้งโรงเรียน',
			needs: ['อีเมลและรหัสผ่านผู้ดูแลระบบ (ตั้งไว้ตอนติดตั้งระบบ)', 'ไฟล์ Excel (.xlsx) ของคาบเรียน รายวิชา ครู และห้อง/นักเรียน — ดาวน์โหลดแบบฟอร์มได้ในหน้านำเข้า'],
			steps: [
				{
					title: 'เข้าสู่ระบบและเปลี่ยนรหัสผ่าน',
					text: 'เข้าด้วยอีเมล + รหัสผ่าน แล้วกดชื่อมุมซ้ายล่าง → เปลี่ยนรหัสผ่าน (อย่างน้อย 8 ตัวอักษร)',
					href: '/admin',
					action: 'เข้าสู่ระบบผู้ดูแล'
				},
				{
					title: 'ใส่ชื่อ ตรา และภาพโรงเรียน',
					text: 'ชื่อโรงเรียนและตราจะขึ้นบนรายงาน PDF ทุกฉบับ ภาพพื้นหลังใช้เป็นหน้าแรกนี้',
					href: '/admin/school',
					action: 'ข้อมูลโรงเรียน'
				},
				{
					title: 'นำเข้าข้อมูลจาก Excel ตามลำดับ',
					text: 'คาบเรียน (รวมคาบ 0 = โฮมรูม) → รายวิชา → ครู → ห้องเรียนและนักเรียน · ตรวจตัวอย่างก่อนกดยืนยัน ไม่มีการลบข้อมูลเดิม',
					href: '/admin/import',
					action: 'นำเข้าจาก Excel'
				},
				{
					title: 'ตั้ง PIN และระบุฝ่ายให้ครูทุกคน',
					text: 'หน้า "ครู" กด "ตั้ง PIN" แล้ว "แก้ไข" เพื่อเลือกฝ่าย · ฝ่ายกำหนดเมนูที่ครูเห็น ครูเวรประตูต้องอยู่ฝ่ายบริหารทั่วไป',
					href: '/admin/teachers',
					action: 'จัดการครู'
				},
				{
					title: 'ตั้งภาคเรียนและวันหยุด',
					text: 'ภาคเรียนปัจจุบันใช้คำนวณนักเรียนเสี่ยง มส. · วันหยุดจะไม่ขึ้นค้างเช็คและเช็คชื่อไม่ได้',
					href: '/admin/calendar',
					action: 'ภาคเรียนและวันหยุด'
				},
				{
					title: 'แจก PIN ให้ครู แล้วบอกนักเรียนและผู้ปกครอง',
					text: 'ครูเข้าด้วยชื่อ + PIN · นักเรียนใช้รหัสนักเรียน + เลขที่ · ผู้ปกครองเปิดหน้า "ค้นหาและรายงาน" ได้เลย ไม่ต้องมีบัญชี'
				}
			]
		},
		{
			id: 'student',
			tab: 'นักเรียน',
			icon: ClipboardCheck,
			intro: 'ดูการมาเรียนของตัวเอง ยื่นใบลาออนไลน์ และดูคะแนนความประพฤติ',
			needs: ['รหัสนักเรียน', 'เลขที่ในห้อง (ใช้ต่อท้ายเป็นรหัสผ่านเริ่มต้น)'],
			steps: [
				{
					title: 'เข้าสู่ระบบนักเรียน',
					text: 'ใส่รหัสนักเรียน รหัสผ่านเริ่มต้น = รหัสนักเรียนต่อด้วยเลขที่ เช่น รหัส 64001 เลขที่ 5 → 640015',
					href: '/login?as=student',
					action: 'นักเรียนเข้าสู่ระบบ'
				},
				{
					title: 'ตั้งรหัสผ่านของตัวเอง',
					text: 'กดชื่อมุมซ้ายล่าง → ตั้งรหัสผ่านส่วนตัว (อย่างน้อย 6 ตัว) จะได้ไม่มีใครเข้าแทน · ตั้งชื่อเล่นและรูปโปรไฟล์ได้ที่เดียวกัน',
					href: '/profile',
					action: 'โปรไฟล์ของฉัน'
				},
				{
					title: 'ลาป่วย ลากิจ ยื่นออนไลน์',
					text: 'เมนู "ใบลาออนไลน์" เลือกประเภทและวันที่ แนบรูปใบรับรองแพทย์ได้ ครูที่ปรึกษาอนุมัติแล้วจะขึ้นเป็น "ลา" ในทุกคาบให้เอง',
					href: '/leaves',
					action: 'ใบลาออนไลน์'
				},
				{
					title: 'ดูการมาเรียนและคะแนนความประพฤติ',
					text: 'หน้าแรกหลังเข้าสู่ระบบคือการมาเรียนของฉัน · คะแนนความประพฤติเริ่มที่ 100 ต่อภาคเรียน',
					href: '/behavior',
					action: 'คะแนนความประพฤติ'
				}
			]
		},
		{
			id: 'family',
			tab: 'ผู้ปกครอง',
			icon: Users,
			intro: 'ดูการมาเรียนของลูกได้ทุกเมื่อ ไม่ต้องสมัครหรือเข้าสู่ระบบ',
			needs: ['ชื่อ รหัสนักเรียน หรือห้องของลูก (เช่น ม.4/1)'],
			steps: [
				{
					title: 'ค้นหาชื่อลูก',
					text: 'พิมพ์ชื่อ นามสกุล รหัสนักเรียน หรือชื่อห้อง แล้วกดชื่อที่ขึ้นมา',
					href: '/search',
					action: 'ค้นหาและดูรายงาน'
				},
				{
					title: 'ดูรายงานและดาวน์โหลด PDF',
					text: 'เห็นการมาเรียนรายคาบ เลือกช่วงวันที่ได้ และพิมพ์เป็นหนังสือแจ้งผู้ปกครอง (PDF) ได้จากหน้ารายงาน'
				},
				{
					title: 'ในกลุ่ม LINE ห้องเรียน พิมพ์ "สรุป"',
					text: 'ถ้าครูที่ปรึกษาผูกกลุ่ม LINE ไว้ บอทจะตอบจำนวนมา / สาย / ขาด / ลาของวันนี้พร้อมรายงานทั้งห้อง · พิมพ์ "วิธีใช้" เพื่อดูคำสั่งทั้งหมด'
				}
			]
		}
	];

	const guideByRole = { teacher: 'teacher', admin: 'admin', student: 'student', guest: 'teacher' } as const;
	let picked = $state<GuideId | null>(null);
	const activeId = $derived<GuideId>(picked ?? guideByRole[authStore.role]);
	const active = $derived(guides.find((guide) => guide.id === activeId)!);

	let tabButtons: HTMLButtonElement[] = [];
	function onTabKey(event: KeyboardEvent, index: number) {
		const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: guides.length - 1 - index };
		const move = moves[event.key];
		if (move === undefined) {
			return;
		}
		event.preventDefault();
		const next = (index + move + guides.length) % guides.length;
		picked = guides[next]!.id;
		tabButtons[next]?.focus();
	}
</script>

<section id="start" class="scroll-mt-4 border-t border-ink bg-white" aria-labelledby="start-title">
	<div class="mx-auto w-full max-w-[1100px] px-5 py-12 sm:px-8 sm:py-16">
		<div class="max-w-[640px]">
			<h2 id="start-title" class="text-[30px] leading-tight font-semibold sm:text-[36px]">เริ่มต้นใช้งาน</h2>
			<p class="mt-2 text-lead text-ink-soft">เลือกว่าคุณเป็นใคร แล้วทำตามทีละขั้น — แต่ละขั้นมีปุ่มพาไปหน้าที่ต้องใช้</p>
		</div>

		<div class="mt-7">
			<div role="tablist" aria-label="เลือกบทบาท" class="flex flex-wrap gap-2">
				{#each guides as guide, index (guide.id)}
					{@const Icon = guide.icon}
					<button
						bind:this={tabButtons[index]}
						type="button"
						role="tab"
						id="guide-tab-{guide.id}"
						aria-selected={guide.id === activeId}
						aria-controls="guide-panel"
						tabindex={guide.id === activeId ? 0 : -1}
						onclick={() => (picked = guide.id)}
						onkeydown={(event) => onTabKey(event, index)}
						class="flex h-11 items-center gap-2 rounded-full border px-4 text-body font-medium whitespace-nowrap transition-colors {guide.id === activeId
							? 'border-ink bg-mark-300 text-ink'
							: 'border-line-strong bg-white text-ink-soft hover:border-ink hover:text-ink'}"
					>
						<Icon size={17} />{guide.tab}
					</button>
				{/each}
			</div>
		</div>

		<div id="guide-panel" role="tabpanel" aria-labelledby="guide-tab-{active.id}" class="mt-6">
			<p class="max-w-[62ch] text-lead text-ink">{active.intro}</p>
			<div class="mt-6 grid gap-8 md:grid-cols-[minmax(0,1fr)_300px] md:gap-12">
			<div>
				<ol class="space-y-6">
					{#each active.steps as step, index (step.title)}
						<li class="grid grid-cols-[36px_minmax(0,1fr)] gap-4">
							<span class="flex size-9 items-center justify-center rounded-full bg-mark-300 font-mono text-body font-semibold text-ink ring-1 ring-ink" aria-hidden="true">{index + 1}</span>
							<div class="pt-1">
								<h3 class="text-lead leading-snug font-semibold text-ink"><span class="sr-only">ขั้นที่ {index + 1}: </span>{step.title}</h3>
								<p class="mt-1 max-w-[62ch] text-body leading-relaxed text-ink-soft">{step.text}</p>
								{#if active.id === 'teacher' && index === active.steps.length - 1}
									<dl class="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-ink text-body">
										{#each departmentRows as row (row.department)}
											<div class="grid gap-1 px-4 py-2.5 sm:grid-cols-[240px_minmax(0,1fr)] sm:gap-4">
												<dt class="font-medium text-ink">ฝ่าย{row.label}</dt>
												<dd class="text-ink-soft">{row.features.length > 0 ? row.features.join(' · ') : 'ยังไม่มีเมนูเฉพาะ ใช้งานแบบครูทั่วไป'}</dd>
											</div>
										{/each}
									</dl>
								{/if}
								{#if step.href}
									<a href={step.href} class="mt-2 inline-flex items-center gap-1.5 text-body font-medium text-ink underline decoration-mark-400 decoration-2 underline-offset-4 hover:decoration-ink">
										{step.action}<ArrowRight size={15} />
									</a>
								{/if}
							</div>
						</li>
					{/each}
				</ol>
			</div>

			<aside class="h-fit rounded-2xl max-md:order-first border border-ink bg-mark-50 p-5" aria-labelledby="needs-title">
				<h3 id="needs-title" class="text-lead font-semibold text-ink">ต้องมีอะไรบ้าง</h3>
				<ul class="mt-3 space-y-2 text-body text-ink-soft">
					{#each active.needs as need (need)}
						<li class="flex gap-2"><span class="mt-2 size-1.5 shrink-0 rounded-full bg-ink"></span>{need}</li>
					{/each}
				</ul>
				<p class="mt-4 border-t border-line-strong pt-3 text-small text-ink-soft">
					ติดขัดตรงไหน ถามผู้ดูแลระบบของโรงเรียน หรือดูคู่มือฉบับเต็ม
					<a href="https://github.com/KKhamwiset/attendance-system/blob/main/docs/user-manual.md" class="font-medium text-ink underline underline-offset-4" target="_blank" rel="noopener">คู่มือการใช้งาน</a>
				</p>
			</aside>
			</div>
		</div>
	</div>
</section>
