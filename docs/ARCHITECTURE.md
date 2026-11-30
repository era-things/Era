# Extension points

## Widgets

`src/lib/widgets.ts` is the widget registry. Each definition declares its kind,
placement, storage location, value schema, API fields, defaults, samples, and skins.
Counter behavior is shared; activity widgets use the `timeWidget` factory.
Activity IDs are derived from these definitions. Adding an activity requires its
definition and icon.

- A widget using an existing kind reuses generic storage and value validation.
- Placement (`main`, `time`, `footer`) determines its location in the day panel.
- Single-field widgets use their declared field and schema for API encoding and
  parsing. Sleep uses a dedicated codec and shares its time calculations with
  the editor.
- `BuiltInWidget.svelte` registers a typed renderer for each kind. Instances
  carry their kind, definition, and value.
- `WidgetIcon.svelte` renders icons declared by activities and counters.
- `duration.ts` shares duration validation, editing, and formatting.

## API

SvelteKit forwards `/api` requests to the Hono app in `src/lib/server/api.ts`,
which handles cross-site write checks and structured error responses. Resource
modules in `src/lib/server/api/` register their routes and parse JSON in handlers
that accept a body. `shared.ts` reads JSON and formats validation errors.
`day-items.ts` derives accepted fields from each item schema. `api-values.ts`
encodes widget values and `widget-values.ts` parses them on the server.

The public contract and examples are in [API.md](API.md).

## Browser synchronization

`calendar-sync.ts` owns optimistic calendar data, the ordered write queue,
retries, refresh ordering, export reads, and browser coordination. It publishes
state to the page and accepts an injected HTTP function for focused tests.
`connect()` listens for server-sent events and window focus and warns about
unsaved edits before unload. `calendar-mutations.ts` pairs optimistic updates
with resource requests. `app-state.svelte.ts` binds those changes to the sync
controller for Svelte components.

The browser keeps the timeline and globals in a reusable base. A new five-day
window loads its details independently while the base revision matches.
Timeline edits and changes to global definitions invalidate that base.
Consecutive unsent writes to the same note collapse to the latest text.

Nutrition rows emit typed item changes. The optimistic update and the nutrition
collection PATCH apply those changes with `applyNutritionChanges`. The server
applies the whole batch to the latest list inside `store.update`.

## View routes

`app-views.ts` defines tab URLs and calendar modes. `src/params.ts` restricts the
optional view parameter to those URLs. The shared page at
`src/routes/[[view=appView]]/` stays mounted across tab navigations, preserving
the synchronization controller and calendar state. The URL determines the active
tab; navigation snapshots store calendar positions rather than tab selection.

## Persistence

`calendar-records.ts` serializes and decodes each record family. API edits and
backup restoration use the validated `store.update` path in `database.ts`.
Restoration checks the preview and catches up active eras inside the same
transaction.

## Conditions

Registries describe extensible categories. Simple validation, editing state,
date arithmetic, and keyboard navigation conditions remain ordinary control flow
where that is clearer. Do not turn every boolean choice into a plugin system.
