import { foodItemSchema, type FoodItem } from '../../nutrition';
import { setWidgetValue } from '../../widget-data';
import { dayItemRoutes } from './day-items';
import { resourceId } from './shared';

export const nutritionItemRoutes = dayItemRoutes<FoodItem>({
	collectionPath: /^days\/(?<date>[^/]+)\/widgets\/nutrition\/items$/,
	itemPath: /^days\/(?<date>[^/]+)\/widgets\/nutrition\/items\/(?<id>[^/]+)$/,
	idField: 'id',
	parseId: resourceId,
	schema: foodItemSchema,
	label: 'food item',
	notFoundCode: 'food_item_not_found',
	read: (data, date) => data.nutrition[date],
	write: (data, date, items) => setWidgetValue(data, date, 'nutrition', items)
});
