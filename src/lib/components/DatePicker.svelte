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
	let fieldWrap = $state<HTMLDivElement>();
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
	<div class="field-wrap" bind:this={fieldWrap}>
		<input
			bind:this={input}
			class="era-field date-input"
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
				class="era-icon-btn calendar-button"
				aria-label={'Choose ' + label.toLowerCase()}
			>
				<CalendarIcon size={14} strokeWidth={1.5} aria-hidden="true" />
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Content
					bind:ref={popup}
					class="era-popover date-popup"
					aria-label={'Choose ' + label.toLowerCase()}
					side="bottom"
					sideOffset={6}
					align="start"
					customAnchor={fieldWrap}
					collisionPadding={8}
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
						<Calendar.Header class="cal-header">
							<Calendar.PrevButton>
								{#snippet child({ props })}
									<button {...props} aria-label="Previous month" class="era-icon-btn cal-nav">
										<ChevronLeft size={16} aria-hidden="true" />
									</button>
								{/snippet}
							</Calendar.PrevButton>
							<Calendar.Heading class="cal-heading" />
							<Calendar.NextButton>
								{#snippet child({ props })}
									<button {...props} aria-label="Next month" class="era-icon-btn cal-nav">
										<ChevronRight size={16} aria-hidden="true" />
									</button>
								{/snippet}
							</Calendar.NextButton>
						</Calendar.Header>
						{#each months as month (month.value.toString())}
							<Calendar.Grid class="cal-grid">
								<Calendar.GridHead>
									<Calendar.GridRow class="cal-weekdays">
										{#each weekdays as weekday}
											<Calendar.HeadCell class="cal-weekday">{weekday}</Calendar.HeadCell>
										{/each}
									</Calendar.GridRow>
								</Calendar.GridHead>
								<Calendar.GridBody class="cal-body">
									{#each month.weeks as weekDates}
										<Calendar.GridRow class="dates">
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
				<footer>
					<span class="past-legend">Past</span>
					<span class="future-legend">Future</span>
					<button
						type="button"
						class="today-jump"
						onclick={() => {
							value = today;
							open = false;
						}}>Today</button
					>
				</footer>
				</Popover.Content>
			</Popover.Portal>
		</Popover.Root>
	</div>
</div>

<style>
	.field-wrap {
		position: relative;
	}
	.date-input {
		padding-right: 30px;
	}
	.date-input:invalid:not(:placeholder-shown) {
		border-color: var(--danger);
	}
	.field-wrap :global(.calendar-button) {
		position: absolute;
		inset-block: 1px;
		right: 1px;
		height: auto;
	}
	:global(.date-popup) {
		z-index: 30;
		width: min(280px, calc(100vw - 16px));
		padding: 12px;
	}
	:global(.date-popup .cal-header) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 10px;
	}
	:global(.date-popup .cal-nav) {
		background: var(--surface-subtle);
		color: inherit;
	}
	:global(.date-popup .cal-heading) {
		font-size: 13px;
		font-weight: 600;
	}
	:global(.date-popup .cal-grid) {
		width: 100%;
	}
	:global(.date-popup .cal-weekdays),
	:global(.date-popup .dates) {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 3px;
		text-align: center;
	}
	:global(.date-popup .cal-weekdays) {
		margin-bottom: 5px;
		font-size: 10px;
		color: var(--muted);
	}
	:global(.date-popup .cal-weekday) {
		font-weight: 400;
	}
	:global(.date-popup .cal-body) {
		display: grid;
		gap: 3px;
	}
	:global(.date-popup .dates button) {
		width: 100%;
		height: 28px;
		border-radius: 3px;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	:global(.date-popup .dates .past),
	.past-legend {
		color: #8a938c;
	}
	:global(.date-popup .dates .outside-month) {
		opacity: 0.6;
	}
	:global(.date-popup .dates .future) {
		color: var(--accent);
		background: #e9efe7;
	}
	.future-legend {
		color: var(--accent);
	}
	:global(.date-popup .dates .today) {
		outline: 1px solid var(--accent);
		outline-offset: -1px;
		font-weight: 750;
		color: var(--accent);
	}
	:global(.date-popup .dates .selected) {
		background: var(--accent);
		color: white;
	}
	:global(.date-popup button:hover:not(:disabled)) {
		background: var(--hover-soft);
		color: var(--ink);
	}
	footer {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-top: 10px;
		border-top: 1px solid var(--line);
		padding-top: 8px;
		font-size: 11px;
	}
	.today-jump {
		margin-left: auto;
		border-radius: 3px;
		padding: 5px 8px;
		color: var(--accent);
	}
</style>
