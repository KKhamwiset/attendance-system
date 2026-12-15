<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import DatePicker from '#lib/components/ui/DatePicker.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import type { BudgetExpense, BudgetProject, BudgetSummary, Department, ReceiptReading } from '#lib/types.js';
	import { apiClient } from '#lib/stores/api.svelte.js';
	import { aiStore } from '#lib/stores/ai.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { TODAY_KEY, formatShortThaiDate } from '#lib/utils/date.js';
	import { LoaderCircle, Pencil, Plus, ReceiptText, RefreshCw, Sparkles, Trash2, Wallet } from '@lucide/svelte';
	import { onMount } from 'svelte';

	const DEPARTMENTS: Record<Department, string> = {
		ACADEMIC: 'ฝ่ายบริหารวิชาการ',
		PERSONNEL: 'ฝ่ายบริหารงานบุคคล',
		BUDGET: 'ฝ่ายบริหารงบประมาณและแผนงาน',
		GENERAL: 'ฝ่ายบริหารทั่วไป'
	};

	/** Thai fiscal year (พ.ศ.): October starts the next one. */
	function currentFiscalYear() {
		const now = new Date();
		return now.getFullYear() + 543 + (now.getMonth() >= 9 ? 1 : 0);
	}

	let fiscalYear = $state(currentFiscalYear());
	let summary = $state<BudgetSummary | null>(null);
	let isLoading = $state(false);
	let errorMessage = $state('');

	async function load() {
		isLoading = true;
		errorMessage = '';
		try {
			summary = await apiClient.request<BudgetSummary>(`/budget/projects?fiscalYear=${fiscalYear}`);
		} catch (error) {
			errorMessage = (error as Error).message;
		} finally {
			isLoading = false;
		}
	}

	const baht = (value: number) => value.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
	const percent = (part: number, whole: number) => (whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0);

	// Project form
	let isProjectOpen = $state(false);
	let projectForm = $state({ id: '', name: '', department: 'ACADEMIC' as Department, ownerName: '', budget: 0, progress: 0, note: '' });
	function openProject(project?: BudgetProject) {
		projectForm = project
			? { id: project.id, name: project.name, department: project.department, ownerName: project.ownerName ?? '', budget: project.budget, progress: project.progress, note: project.note ?? '' }
			: { id: '', name: '', department: 'ACADEMIC', ownerName: '', budget: 0, progress: 0, note: '' };
		isProjectOpen = true;
	}
	async function saveProject(event: SubmitEvent) {
		event.preventDefault();
		const body = {
			fiscalYear,
			name: projectForm.name.trim(),
			department: projectForm.department,
			ownerName: projectForm.ownerName.trim() || null,
			budget: Number(projectForm.budget) || 0,
			progress: Math.max(0, Math.min(100, Math.round(Number(projectForm.progress) || 0))),
			note: projectForm.note.trim() || null
		};
		const ok = await toastStore.runAction(
			() => apiClient.request(projectForm.id ? `/budget/projects/${projectForm.id}` : '/budget/projects', { method: projectForm.id ? 'PUT' : 'POST', body }),
			'บันทึกโครงการแล้ว'
		);
		if (ok) {
			isProjectOpen = false;
			await load();
		}
	}
	async function deleteProject() {
		const ok = await toastStore.runAction(() => apiClient.request(`/budget/projects/${projectForm.id}`, { method: 'DELETE' }), 'ลบโครงการแล้ว');
		if (ok) {
			isProjectOpen = false;
			await load();
		}
	}

	// Expenses of one project
	let isExpensesOpen = $state(false);
	let expenseProject = $state<BudgetProject | null>(null);
	let expenses = $state<BudgetExpense[]>([]);
	let expenseForm = $state({ date: TODAY_KEY, description: '', vendor: '', amount: 0 });
	async function openExpenses(project: BudgetProject) {
		expenseProject = project;
		expenses = [];
		expenseForm = { date: TODAY_KEY, description: '', vendor: '', amount: 0 };
		receipt = null;
		isExpensesOpen = true;
		try {
			expenses = await apiClient.request<BudgetExpense[]>(`/budget/projects/${project.id}/expenses`);
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		}
	}
	async function addExpense(event: SubmitEvent) {
		event.preventDefault();
		const project = expenseProject;
		if (!project) {
			return;
		}
		const body = { date: expenseForm.date, description: expenseForm.description.trim(), vendor: expenseForm.vendor.trim() || null, amount: Number(expenseForm.amount) };
		if (!body.description || !(body.amount > 0)) {
			toastStore.show('กรุณาใส่รายการและจำนวนเงินมากกว่า 0', 'error');
			return;
		}
		const ok = await toastStore.runAction(() => apiClient.request(`/budget/projects/${project.id}/expenses`, { method: 'POST', body }), 'บันทึกรายจ่ายแล้ว');
		if (ok) {
			expenseForm = { date: TODAY_KEY, description: '', vendor: '', amount: 0 };
			receipt = null;
			expenses = await apiClient.request<BudgetExpense[]>(`/budget/projects/${project.id}/expenses`);
			await load();
		}
	}
	async function deleteExpense(expense: BudgetExpense) {
		const project = expenseProject;
		if (project && (await toastStore.runAction(() => apiClient.request(`/budget/expenses/${expense.id}`, { method: 'DELETE' }), 'ลบรายจ่ายแล้ว'))) {
			expenses = expenses.filter((existing) => existing.id !== expense.id);
			await load();
		}
	}

	// AI receipt reading: fills the expense form; the admin checks it before saving.
	let receiptInput = $state<HTMLInputElement | null>(null);
	let isReadingReceipt = $state(false);
	let receipt = $state<ReceiptReading | null>(null);
	async function readReceipt(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (!file) {
			return;
		}
		isReadingReceipt = true;
		try {
			receipt = await apiClient.postImage<ReceiptReading>('/ai/read-receipt', file, 1600);
			expenseForm = {
				date: receipt.date ?? expenseForm.date,
				description: receipt.description ?? expenseForm.description,
				vendor: receipt.vendor ?? expenseForm.vendor,
				amount: receipt.total ?? expenseForm.amount
			};
			toastStore.show('อ่านใบเสร็จแล้ว ตรวจตัวเลขก่อนกดบันทึก');
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isReadingReceipt = false;
			if (receiptInput) {
				receiptInput.value = '';
			}
		}
	}
	const suggestedProject = $derived(receipt?.suggestedProjectId ? summary?.projects.find((project) => project.id === receipt?.suggestedProjectId) : undefined);

	onMount(() => {
		load();
		aiStore.load();
	});
</script>

<svelte:head><title>งบประมาณโครงการ · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

<PageHeader title="งบประมาณโครงการ" subtitle="ติดตามงบแต่ละโครงการเทียบกับความคืบหน้า ระบบเตือนเมื่อใช้เงินเกินงบหรือเร็วกว่างาน">
	{#snippet actions()}
		<select class="input w-auto" bind:value={fiscalYear} onchange={load} aria-label="ปีงบประมาณ">
			{#each [currentFiscalYear() + 1, currentFiscalYear(), currentFiscalYear() - 1, currentFiscalYear() - 2] as year (year)}
				<option value={year}>ปีงบ {year}</option>
			{/each}
		</select>
		<Button variant="outline" onclick={load} disabled={isLoading}><RefreshCw size={15} class={isLoading ? 'animate-spin' : ''} />รีเฟรช</Button>
		<Button onclick={() => openProject()}><Plus size={16} />เพิ่มโครงการ</Button>
	{/snippet}
</PageHeader>

{#if errorMessage}
	<Alert class="mb-6">{errorMessage}</Alert>
{/if}

{#if summary}
	<section class="mb-6 grid gap-3 sm:grid-cols-3">
		<div class="card p-4">
			<p class="text-small text-ink-faint">งบรวม</p>
			<p class="mt-1 text-display font-semibold">{baht(summary.totalBudget)}</p>
		</div>
		<div class="card p-4">
			<p class="text-small text-ink-faint">ใช้ไปแล้ว</p>
			<p class="mt-1 text-display font-semibold">{baht(summary.totalSpent)}</p>
			<p class="text-small text-ink-faint">{percent(summary.totalSpent, summary.totalBudget)}% ของงบรวม</p>
		</div>
		<div class="card p-4">
			<p class="text-small text-ink-faint">คงเหลือ</p>
			<p class="mt-1 text-display font-semibold {summary.totalRemaining < 0 ? 'text-absent-ink' : ''}">{baht(summary.totalRemaining)}</p>
		</div>
	</section>

	<section class="card p-5">
		{#if summary.projects.length}
			<ul class="divide-y divide-line">
				{#each summary.projects as project (project.id)}
					<li class="py-4">
						<div class="flex flex-wrap items-start justify-between gap-2">
							<div class="min-w-0">
								<p class="text-body font-medium">{project.name}</p>
								<p class="text-small text-ink-faint">
									{DEPARTMENTS[project.department]}{project.ownerName ? ` · ผู้รับผิดชอบ ${project.ownerName}` : ''}
								</p>
							</div>
							<div class="flex gap-2">
								<Button variant="row" onclick={() => openExpenses(project)}><Wallet size={13} />รายจ่าย ({project.expenseCount})</Button>
								<Button variant="row" onclick={() => openProject(project)}><Pencil size={13} />แก้ไข</Button>
							</div>
						</div>
						<div class="mt-3 grid gap-1 text-small">
							<div class="grid grid-cols-[6rem_1fr_3rem] items-center gap-2">
								<span class="text-ink-faint">ใช้เงิน</span>
								<div class="h-2.5 overflow-hidden rounded-full bg-page">
									<div class="h-full {project.alert ? 'bg-absent' : 'bg-leave'}" style="width:{percent(project.spent, project.budget)}%"></div>
								</div>
								<span class="text-right">{percent(project.spent, project.budget)}%</span>
							</div>
							<div class="grid grid-cols-[6rem_1fr_3rem] items-center gap-2">
								<span class="text-ink-faint">ความคืบหน้า</span>
								<div class="h-2.5 overflow-hidden rounded-full bg-page">
									<div class="h-full bg-present" style="width:{project.progress}%"></div>
								</div>
								<span class="text-right">{project.progress}%</span>
							</div>
						</div>
						<p class="mt-2 text-small text-ink-faint">
							ใช้ {baht(project.spent)} จาก {baht(project.budget)} บาท · เหลือ {baht(project.remaining)}
							{#if project.alert === 'over'}<span class="text-absent-ink"> · ใช้เกินงบแล้ว</span>{/if}
							{#if project.alert === 'ahead'}<span class="text-absent-ink"> · ใช้เงินเร็วกว่างานที่เสร็จ</span>{/if}
						</p>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-body text-ink-faint">ยังไม่มีโครงการในปีงบ {fiscalYear} กด "เพิ่มโครงการ" เพื่อเริ่ม</p>
		{/if}
	</section>
{:else if isLoading}
	<p class="flex items-center gap-2 text-body text-ink-faint"><LoaderCircle size={16} class="animate-spin" />กำลังโหลด...</p>
{/if}

<Modal bind:open={isProjectOpen} title={projectForm.id ? 'แก้ไขโครงการ' : `เพิ่มโครงการ ปีงบ ${fiscalYear}`}>
	<form id="project-form" class="space-y-4" onsubmit={saveProject}>
		<div>
			<Label for="project-name">ชื่อโครงการ</Label>
			<Input id="project-name" maxlength={200} required bind:value={projectForm.name} />
		</div>
		<div>
			<Label for="project-department">ฝ่าย</Label>
			<select id="project-department" class="input w-full" bind:value={projectForm.department}>
				{#each Object.entries(DEPARTMENTS) as [value, label] (value)}
					<option {value}>{label}</option>
				{/each}
			</select>
		</div>
		<div class="grid gap-4 sm:grid-cols-2">
			<div>
				<Label for="project-budget">งบประมาณ (บาท)</Label>
				<Input id="project-budget" type="number" min="0" step="0.01" bind:value={projectForm.budget} />
			</div>
			<div>
				<Label for="project-progress">ความคืบหน้า (%)</Label>
				<Input id="project-progress" type="number" min="0" max="100" bind:value={projectForm.progress} />
			</div>
		</div>
		<div>
			<Label for="project-owner">ผู้รับผิดชอบ</Label>
			<Input id="project-owner" maxlength={120} bind:value={projectForm.ownerName} />
		</div>
		<div>
			<Label for="project-note">หมายเหตุ</Label>
			<textarea id="project-note" rows="2" maxlength="1000" class="input w-full resize-y py-2" bind:value={projectForm.note}></textarea>
		</div>
	</form>
	{#snippet footer()}
		{#if projectForm.id}
			<Button variant="outline-destructive" onclick={deleteProject}><Trash2 size={15} />ลบโครงการ</Button>
		{/if}
		<Button variant="outline" onclick={() => (isProjectOpen = false)}>ยกเลิก</Button>
		<Button type="submit" form="project-form" disabled={!projectForm.name.trim()}>บันทึก</Button>
	{/snippet}
</Modal>

<Modal bind:open={isExpensesOpen} title={expenseProject ? `รายจ่าย: ${expenseProject.name}` : 'รายจ่าย'} size="lg">
	<form class="space-y-3 rounded-xl border border-line p-4" onsubmit={addExpense}>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<p class="text-body font-medium">บันทึกรายจ่ายใหม่</p>
			{#if aiStore.enabled}
				<input bind:this={receiptInput} type="file" accept="image/*" class="hidden" onchange={readReceipt} />
				<Button variant="outline" onclick={() => receiptInput?.click()} disabled={isReadingReceipt}>
					{#if isReadingReceipt}<LoaderCircle size={15} class="animate-spin" />{:else}<ReceiptText size={15} />{/if}ให้ AI อ่านใบเสร็จ
				</Button>
			{/if}
		</div>
		{#if receipt}
			<div class="rounded-lg bg-page px-3 py-2 text-small">
				<p class="flex items-center gap-1.5 font-medium"><Sparkles size={13} />AI อ่านได้ {receipt.items.length} รายการ รวม {receipt.total === null ? '–' : baht(receipt.total)} บาท</p>
				{#if suggestedProject && suggestedProject.id !== expenseProject?.id}
					<p class="mt-1 text-absent-ink">AI คิดว่าใบเสร็จนี้น่าจะเป็นของโครงการ "{suggestedProject.name}"{receipt.reason ? `: ${receipt.reason}` : ''}</p>
				{/if}
			</div>
		{/if}
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<Label>วันที่</Label>
				<DatePicker bind:value={expenseForm.date} min="2024-01-01" max="2035-12-31" label="วันที่จ่าย" align="left" class="w-full" />
			</div>
			<div>
				<Label for="expense-amount">จำนวนเงิน (บาท)</Label>
				<Input id="expense-amount" type="number" min="0" step="0.01" bind:value={expenseForm.amount} />
			</div>
			<div>
				<Label for="expense-description">รายการ</Label>
				<Input id="expense-description" maxlength={300} bind:value={expenseForm.description} />
			</div>
			<div>
				<Label for="expense-vendor">ร้านค้า / ผู้รับเงิน</Label>
				<Input id="expense-vendor" maxlength={200} bind:value={expenseForm.vendor} />
			</div>
		</div>
		<Button type="submit"><Plus size={15} />บันทึกรายจ่าย</Button>
	</form>

	{#if expenses.length}
		<ul class="mt-4 divide-y divide-line">
			{#each expenses as expense (expense.id)}
				<li class="flex items-center justify-between gap-2 py-2 text-body">
					<span class="min-w-0">
						{formatShortThaiDate(expense.date)} · {expense.description}
						<span class="text-small text-ink-faint">{expense.vendor ? `· ${expense.vendor} ` : ''}· บันทึกโดย {expense.recordedByName}</span>
					</span>
					<span class="flex shrink-0 items-center gap-2">
						{baht(expense.amount)}
						<Button variant="row-destructive" onclick={() => deleteExpense(expense)} aria-label="ลบรายจ่าย"><Trash2 size={13} /></Button>
					</span>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="mt-4 text-body text-ink-faint">ยังไม่มีรายจ่าย</p>
	{/if}
</Modal>
