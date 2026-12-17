import { Line } from 'react-chartjs-2';
import 'chart.js/auto';

/** series: [{ label, data: [{x: iso, y: number}], color, axis: 'y' | 'y1' }] */
export default function LineChart({ series, height = 260 }) {
  const dual = series.some((s) => s.axis === 'y1');
  const data = {
    datasets: series.map((s) => ({
      label: s.label, data: s.data, borderColor: s.color, backgroundColor: s.color, yAxisID: s.axis ?? 'y',
      pointRadius: 0, borderWidth: 1.6, tension: 0.25,
    })),
  };
  const options = {
    responsive: true, maintainAspectRatio: false, parsing: { xAxisKey: 'x', yAxisKey: 'y' }, animation: false,
    interaction: { mode: 'index', intersect: false },
    scales: {
      x: { type: 'category', ticks: { maxTicksLimit: 8, callback(v) { const l = this.getLabelForValue(v); return new Date(l).toLocaleTimeString('en-KE', { timeZone: 'Africa/Nairobi', hour: '2-digit', minute: '2-digit' }); } } },
      y: { position: 'left' },
      ...(dual ? { y1: { position: 'right', grid: { drawOnChartArea: false } } } : {}),
    },
  };
  return <div style={{ height }}><Line data={data} options={options} /></div>;
}
