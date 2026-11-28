import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { init, use } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';

use([BarChart, GridComponent, TooltipComponent, SVGRenderer]);

export function createWeeklyHoursChart(plot: HTMLElement) {
	return init(plot, undefined, { renderer: 'svg' });
}
