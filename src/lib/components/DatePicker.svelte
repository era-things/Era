<script lang="ts">
	import { Calendar, Popover } from 'bits-ui';
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { CalendarDate, parseDate, type DateValue } from '@internationalized/date';
	import { formatDate, isDateKey, relativeDay, type DateKey } from '../calendar';

	let {
		value = $bindable(),
		today,
		label
	}: { value: string; today: DateKey; label: string } = $props();

	const id = $props.id();
	const minDate = new CalendarDate(1, 1, 1);
	const maxDate = new CalendarDate(9999, 12, 31);
	let open = $state(false);
	let placeholder = $state<DateValue>(parseDate('2026-01-01'));
	let input = $state<HTMLInputElement>();
	let popup = $state<HTMLDivElement | null>(null);

	function toDateValue(key: string): DateValue | undefined {
		if (!isDateKey(key)) return undefined;
		try {
			return parseDate(key);
		} catch {
			return undefined;
		}
	}

	const selectedDate = $derived(toDateValue(value));

	$effect(() => {
		input?.setCustomValidity(!value || isDateKey(value) ? '' : 'Enter a valid date (YYYY-MM-DD).');
	});
</script>

<div class="era-form-label">
	<label for={id + '-input'}>{label}</label>
	<div class="relative">
		<input
			bind:this={input}
			class="era-field pr-[30px] invalid:not-placeholder-shown:border-[var(--danger)]"
			id={id + '-input'}
			type="text"
			bind:value
			placeholder="YYYY-MM-DD"
			maxlength="10"
			required
		/>
		<Popover.Root
			bind:open
			onOpenChange={(next) => {
				if (next) placeholder = toDateValue(value) ?? toDateValue(today)!;
			}}
		>
			<Popover.Trigger
				class="calendar-button absolute inset-y-[1px] right-[1px] grid w-[26px] place-items-center rounded-[2px] border-0 bg-transparent p-0 text-[var(--muted)]"
				aria-label={'Choose ' + label.toLowerCase()}
			>
				<CalendarIcon size={14} strokeWidth={1.5} aria-hidden="true" />
			</Popover.Trigger>
			<Popover.Content
				bind:ref={popup}
				class="date-popup z-30 w-[min(280px,calc(100vw-16px))] rounded-[5px] border border-[var(--line)] bg-[var(--paper)] p-3 text-[var(--ink)] shadow-[0_6px_20px_rgb(0_0_0/12%)]"
				aria-label={'Choose ' + label.toLowerCase()}
				side="bottom"
				sideOffset={6}
				align="end"
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					requestAnimationFrame(() => {
						if (open)
							popup
								?.querySelector<HTMLButtonElement>('.dates button[tabindex="0"]')
								?.focus({ preventScroll: true });
					});
				}}
			>
				<Calendar.Root
					type="single"
					weekStartsOn={1}
					locale="en-US"
					disableDaysOutsideMonth={false}
					minValue={minDate}
					maxValue={maxDate}
					calendarLabel={label}
					bind:placeholder
					value={selectedDate}
					onValueChange={(next) => {
						if (!next) return;
						value = next.toString();
						open = false;
					}}
				>
					{#snippet children({ months, weekdays })}
						<Calendar.Header class="mb-2.5 flex items-center justify-between gap-2">
							<Calendar.PrevButton>
								{#snippet child({ props })}
									<button
										{...props}
										aria-label="Previous month"
										class="grid h-7 w-7 place-items-center rounded-[3px] border-0 bg-[var(--surface-subtle)] text-inherit"
									>
										<ChevronLeft size={16} aria-hidden="true" />
									</button>
								{/snippet}
							</Calendar.PrevButton>
							<Calendar.Heading class="text-[13px] font-semibold" />
							<Calendar.NextButton>
								{#snippet child({ props })}
									<button
										{...props}
										aria-label="Next month"
										class="grid h-7 w-7 place-items-center rounded-[3px] border-0 bg-[var(--surface-subtle)] text-inherit"
									>
										<ChevronRight size={16} aria-hidden="true" />
									</button>
								{/snippet}
							</Calendar.NextButton>
						</Calendar.Header>
						{#each months as month (month.value.toString())}
							<Calendar.Grid class="w-full border-collapse">
								<Calendar.GridHead>
									<Calendar.GridRow
										class="mb-[5px] grid grid-cols-7 gap-[3px] text-center text-[10px] text-[var(--muted)]"
									>
										{#each weekdays as weekday}
											<Calendar.HeadCell class="font-normal">{weekday}</Calendar.HeadCell>
										{/each}
									</Calendar.GridRow>
								</Calendar.GridHead>
								<Calendar.GridBody class="grid gap-[3px]">
									{#each month.weeks as weekDates}
										<Calendar.GridRow
											class="dates grid grid-cols-7 gap-[3px] text-center"
										>
											{#each weekDates as date (date.toString())}
												{@const key = date.toString()}
												{@const outside =
													date.month !== month.value.month || date.year !== month.value.year}
												<Calendar.Cell {date} month={month.value}>
													<Calendar.Day>
														{#snippet child({ props, day })}
															<button
																{...props}
																type="button"
																class:past={key < today}
																class:outside-month={outside}
																class:future={key > today}
																class:today={key === today}
																class:selected={key === value}
																aria-label={formatDate(key) + ' · ' + relativeDay(key, today)}
																aria-current={key === today ? 'date' : undefined}
																aria-pressed={key === value}>{day}</button
															>
														{/snippet}
													</Calendar.Day>
												</Calendar.Cell>
											{/each}
										</Calendar.GridRow>
									{/each}
								</Calendar.GridBody>
							</Calendar.Grid>
						{/each}
					{/snippet}
				</Calendar.Root>
				<footer
					class="mt-2.5 flex items-center gap-3 border-t border-[var(--line)] pt-2 text-[11px]"
				>
					<span class="text-[#8a938c]">Past</span>
					<span class="text-[var(--accent)]">Future</span>
					<button
						type="button"
						class="ml-auto rounded-[3px] border-0 bg-transparent px-2 py-[5px] text-[var(--accent)] hover:bg-[var(--hover-soft)] hover:text-[var(--ink)]"
						onclick={() => {
							value = today;
							open = false;
						}}>Today</button
					>
				</footer>
			</Popover.Content>
		</Popover.Root>
	</div>
</div>

<style>
	:global(.date-popup) :global(.dates button) {
		width: 100%;
		height: 30px;
		padding: 0;
		border: 0;
		border-radius: 3px;
		background: transparent;
		color: inherit;
		font: inherit;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	:global(.date-popup) :global(.dates .past) {
		color: #8a938c;
	}
	:global(.date-popup) :global(.dates .outside-month) {
		opacity: 0.6;
	}
	:global(.date-popup) :global(.dates .future) {
		color: var(--accent);
		background: #e9efe7;
	}
	:global(.date-popup) :global(.dates .today) {
		outline: 1px solid var(--accent);
		outline-offset: -1px;
		font-weight: 750;
		color: var(--accent);
	}
	:global(.date-popup) :global(.dates .selected) {
		background: var(--accent);
		color: white;
	}
	:global(.date-popup) :global(button:hover:not(:disabled)) {
		background: var(--hover-soft);
		color: var(--ink);
	}
</style>
