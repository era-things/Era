import { foodItemSchema, nutritionBatchSchema, type FoodItem } from '../../nutrition';
import { applyNutritionChanges, setWidgetValue } from '../../widget-data';
import { dayItemRoutes } from './day-items';
import { dayKey, fail, parseBody, readJson, reply, resourceId } from './shared';

const collectionPath = '/days/:date/widgets/nutrition/items';

export const nutritionItemRoutes = dayItemRoutes<FoodItem>({
	collectionPath,
	itemPath: `${collectionPath}/:id`,
	idField: 'id',
	parseId: resourceId,
	schema: foodItemSchema,
	label: 'food item',
	notFoundCode: 'food_item_not_found',
	read: (data, date) => data.nutrition[date],
	write: (data, date, items) => setWidgetValue(data, date, 'nutrition', items)
}).patch(collectionPath, async (c) => {
	const { changes } = parseBody(nutritionBatchSchema, await readJson(c));
	const day = dayKey(c.req.param('date'));
	const saved = c.get('store').updateDay(day, (data) => {
		const next = applyNutritionChanges(data, day, changes);
		if (!next) fail(404, 'food_item_not_found', 'Unknown food item.', 'id');
		return next;
	});
	return reply(c, { items: saved.nutrition[day] ?? [] });
});
