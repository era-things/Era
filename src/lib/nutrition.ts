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
export const FOOD_ITEM_FIELDS = Object.keys(foodItemFields) as (keyof typeof foodItemFields)[];

export const foodItemSchema = v.strictObject({
	id: resourceIdSchema,
	...foodItemFields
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
