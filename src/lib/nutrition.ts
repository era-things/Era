import * as v from 'valibot';
import type { DateKey } from './calendar';
import { dayRecordSchema, nonNegNumSchema, resourceIdSchema } from './validation';

export const NUTRIENTS = [
	{ key: 'kcal', label: 'kcal', shortLabel: 'kcal', color: 'var(--ink)' },
	{ key: 'protein', label: 'Protein', shortLabel: 'P', color: '#286394' },
	{ key: 'fat', label: 'Fat', shortLabel: 'F', color: '#38713d' },
	{ key: 'carbs', label: 'Carbs', shortLabel: 'C', color: '#965015' }
] as const;

export const foodQuantitySchema = v.pipe(
	v.number('Invalid food quantity.'),
	v.finite('Invalid food quantity.'),
	v.minValue(0.01, 'Invalid food quantity.'),
	v.maxValue(Number.MAX_SAFE_INTEGER, 'Invalid food quantity.'),
	v.check((n) => n === Number(n.toFixed(2)), 'Invalid food quantity.')
);

const foodItemFields = {
	name: v.pipe(v.string(), v.maxLength(120)),
	quantity: foodQuantitySchema,
	kcal: nonNegNumSchema,
	protein: nonNegNumSchema,
	fat: nonNegNumSchema,
	carbs: nonNegNumSchema
};
export const foodItemSchema = v.strictObject({
	id: resourceIdSchema,
	...foodItemFields
});

const foodItemPatchSchema = v.partial(v.strictObject(foodItemFields));
const foodItemChangeSchema = v.variant('op', [
	v.strictObject({ op: v.literal('put'), item: foodItemSchema }),
	v.strictObject({ op: v.literal('patch'), id: resourceIdSchema, fields: foodItemPatchSchema }),
	v.strictObject({ op: v.literal('delete'), id: resourceIdSchema })
]);
export const nutritionBatchSchema = v.strictObject({
	changes: v.pipe(
		v.array(foodItemChangeSchema),
		v.minLength(1, 'Supply at least one food item change.'),
		v.check(
			(changes) =>
				new Set(changes.map((change) => (change.op === 'put' ? change.item.id : change.id)))
					.size === changes.length,
			'Each food item can appear only once in a batch.'
		)
	)
});

export const foodItemsSchema = v.pipe(
	v.array(foodItemSchema),
	v.check(
		(items) => new Set(items.map(({ id }) => id)).size === items.length,
		'Food item IDs must be unique.'
	)
);

export const nutritionDaysSchema = dayRecordSchema(foodItemsSchema);

export type Nutrients = { kcal: number; protein: number; fat: number; carbs: number };
export type FoodItem = v.InferOutput<typeof foodItemSchema>;
export type FoodItemPatch = v.InferOutput<typeof foodItemPatchSchema>;
export type FoodItemChange = v.InferOutput<typeof foodItemChangeSchema>;
export type NutritionDays = Record<DateKey, FoodItem[]>;

export const validFoodQuantity = (value: unknown): value is number => v.is(foodQuantitySchema, value);
export const validFoodItem = (value: unknown): value is FoodItem => v.is(foodItemSchema, value);

export function nutritionTotals(items: FoodItem[]): Nutrients {
	const totals: Nutrients = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
	for (const { key } of NUTRIENTS) {
		totals[key] = items.reduce((sum, item) => sum + item[key] * item.quantity, 0);
	}
	return totals;
}

export const ATWATER_KCAL_PER_GRAM = { protein: 4, fat: 9, carbs: 4 } as const;
export const MACRO_COVERAGE_THRESHOLD = 0.7;

export type NutritionCalorieBreakdown = {
	kcal: number;
	protein: number;
	fat: number;
	carbs: number;
	undefined: number;
};

export function foodItemCalorieBreakdown(item: FoodItem): NutritionCalorieBreakdown {
	const kcal = item.kcal * item.quantity;
	if (kcal <= 0) return { kcal: 0, protein: 0, fat: 0, carbs: 0, undefined: 0 };
	const protein = item.protein * item.quantity * ATWATER_KCAL_PER_GRAM.protein;
	const fat = item.fat * item.quantity * ATWATER_KCAL_PER_GRAM.fat;
	const carbs = item.carbs * item.quantity * ATWATER_KCAL_PER_GRAM.carbs;
	const macroKcal = protein + fat + carbs;
	if (macroKcal < kcal * MACRO_COVERAGE_THRESHOLD) {
		return { kcal, protein: 0, fat: 0, carbs: 0, undefined: kcal };
	}
	if (macroKcal > kcal) {
		const scale = kcal / macroKcal;
		return {
			kcal,
			protein: protein * scale,
			fat: fat * scale,
			carbs: carbs * scale,
			undefined: 0
		};
	}
	return { kcal, protein, fat, carbs, undefined: kcal - macroKcal };
}

export function nutritionCalorieBreakdown(items: readonly FoodItem[]): NutritionCalorieBreakdown {
	const totals: NutritionCalorieBreakdown = {
		kcal: 0,
		protein: 0,
		fat: 0,
		carbs: 0,
		undefined: 0
	};
	for (const item of items) {
		const part = foodItemCalorieBreakdown(item);
		totals.kcal += part.kcal;
		totals.protein += part.protein;
		totals.fat += part.fat;
		totals.carbs += part.carbs;
		totals.undefined += part.undefined;
	}
	return totals;
}

/** Most recent unique recipes before this day; quantity does not define a recipe. */
export function previousNutritionItems(days: NutritionDays, before: DateKey): FoodItem[] {
	const seen = new Set<string>();
	return Object.keys(days)
		.filter((day) => day < before)
		.sort()
		.reverse()
		.flatMap((day) =>
			days[day].filter((item) => {
				if (!item.name.trim()) return false;
				const key = JSON.stringify([item.name, ...NUTRIENTS.map(({ key }) => item[key])]);
				if (seen.has(key)) return false;
				seen.add(key);
				return true;
			})
		);
}
