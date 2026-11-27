<script lang="ts">
	import { eraPalette, type Era } from '../eras';
	import VisibilityDropdown from './VisibilityDropdown.svelte';

	let {
		eras,
		visibleIds,
		onreset,
		ontoggle,
		onisolate
	}: {
		eras: Era[];
		visibleIds: ReadonlySet<string>;
		onreset: () => void;
		ontoggle: (id: string) => void;
		onisolate: (id: string) => void;
	} = $props();

	const selectedEra = $derived(
		visibleIds.size === 1 ? eras.find(({ id }) => visibleIds.has(id)) : undefined
	);
	const label = $derived(visibleIds.size === eras.length ? 'All' : (selectedEra?.name ?? 'Custom'));
	const option = (era: Era) => ({ id: era.id, name: era.name, color: eraPalette(era).bright });
	const current = $derived(
		eras
			.filter(({ archived }) => !archived)
			.sort((a, b) => Number(Boolean(b.autoMarkedThrough)) - Number(Boolean(a.autoMarkedThrough)))
			.map(option)
	);
	const archived = $derived(eras.filter(({ archived }) => archived).map(option));
	const groups = $derived([
		{ options: current },
		...(archived.length ? [{ label: 'Archived', options: archived }] : [])
	]);
</script>

<VisibilityDropdown
	{label}
	accessibleLabel="Eras"
	panelLabel="Visible eras"
	{groups}
	{visibleIds}
	{onreset}
	{ontoggle}
	{onisolate}
/>
