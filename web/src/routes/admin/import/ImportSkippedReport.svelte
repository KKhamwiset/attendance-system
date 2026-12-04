<script lang="ts">
	import * as Table from '#lib/components/ui/table/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { CircleAlert, Download, History } from '@lucide/svelte';
	import { downloadSkippedReport, type SkippedImportItem } from './import-shared.js';

	let {
		items,
		sourceFileName = ''
	}: {
		items: SkippedImportItem[];
		sourceFileName?: string;
	} = $props();
</script>

<div class="space-y-4 p-5">
	<div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-absent-200 bg-absent-50/70 px-4 py-3">
		<div class="flex items-start gap-2.5 text-absent-ink">
			<CircleAlert size={18} class="mt-0.5 shrink-0" />
			<div>
				<p class="text-body font-semibold">มี {items.length} รายการที่ยังไม่ได้นำเข้าระบบ</p>
				<p class="text-small text-absent-ink/90">
					บันทึกเก็บไว้ใน <a href="/admin/logs" class="underline hover:text-absent-ink">ประวัติการแก้ไข</a> แล้ว — ดาวน์โหลดเป็นไฟล์ Excel เพื่อส่งแก้ไขต่อได้
				</p>
			</div>
		</div>
		<div class="flex flex-wrap gap-2">
			<Button variant="outline" href="/admin/logs" class="text-small">
				<History size={15} />ดูในประวัติการแก้ไข
			</Button>
			<Button class="text-small" onclick={() => downloadSkippedReport(items, sourceFileName)}>
				<Download size={15} />ดาวน์โหลดรายการที่ข้าม (.xlsx)
			</Button>
		</div>
	</div>

	<div class="max-h-[420px] overflow-auto rounded-xl border border-line">
		<Table.Root class="w-full">
			<Table.Header class="sticky top-0 bg-white">
				<Table.Row>
					<Table.Head class="whitespace-nowrap">ห้อง / กลุ่ม</Table.Head>
					<Table.Head class="w-16">แถว</Table.Head>
					<Table.Head class="whitespace-nowrap">รหัส</Table.Head>
					<Table.Head>ชื่อ - สกุล / รายการ</Table.Head>
					<Table.Head>สาเหตุที่ยังไม่ได้นำเข้า</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body class="divide-y divide-line">
				{#each items as item, index (`${item.group}-${item.line}-${index}`)}
					<Table.Row class="bg-absent-50/30">
						<Table.Cell class="whitespace-nowrap font-medium text-ink">{item.group}</Table.Cell>
						<Table.Cell class="mono text-ink-faint">{item.line}</Table.Cell>
						<Table.Cell class="mono">{item.code}</Table.Cell>
						<Table.Cell>{item.label}</Table.Cell>
						<Table.Cell class="text-absent-ink">{item.reasons.join(' · ')}</Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</Table.Root>
	</div>
</div>
