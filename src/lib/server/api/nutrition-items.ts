import { foodItemSchema, nutritionBatchSchema, type FoodItem } from '../../nutrition';
import { applyNutritionChanges, setWidgetValue } from '../../widget-data';
import { dayItemRoutes } from './day-items';
import { dayKey, fail, parseBody, reply, resourceId, type ApiContext } from './shared';

function patchItems({ store, params, body }: ApiContext) {
	const day = dayKey(params.date);
	const { changes } = parseBody(nutritionBatchSchema, body);
	const saved = store.updateDay(day, (data) => {
		const next = applyNutritionChanges(data, day, changes);
		if (!next) fail(404, 'food_item_not_found', 'Unknown food item.', 'id');
		return next;
	});
	return reply({ items: saved.nutrition[day] ?? [] });
}

export const nutritionItemRoutes = dayItemRoutes<FoodItem>({
	collectionPath: /^days\/(?<date>[^/]+)\/widgets\/nutrition\/items$/,
	collectionMethods: { PATCH: patchItems },
	itemPath: /^days\/(?<date>[^/]+)\/widgets\/nutrition\/items\/(?<id>[^/]+)$/,
	idField: 'id',
	parseId: resourceId,
	schema: foodItemSchema,
	label: 'food item',
	notFoundCode: 'food_item_not_found',
	read: (data, date) => data.nutrition[date],
	write: (data, date, items) => setWidgetValue(data, date, 'nutrition', items)
});
