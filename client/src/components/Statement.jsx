import { day, inr } from '../lib/format';
import { Empty } from './ui';

const STATES = { counting: 'Still counting', ready: 'Ready to settle', settled: 'Settled' };

/** Someone's last weeks. Below zero is what they owe the town. */
export default function Statement({ weeks }) {
  if (!weeks.length) return <Empty title="No weeks to show yet">Each week appears here once something is delivered or finished in it.</Empty>;
  return (
    <ul className="block-card divide-y">
      {weeks.map((row) => (
        <li key={row.week} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 p-4">
          <span><strong>Week of {day(`${row.week}T12:00:00+05:30`)}</strong><span className="block text-soft">{STATES[row.state]}</span></span>
          <span className="text-right"><span className="block text-xl font-semibold tabular-nums">{inr(Math.abs(row.amount))}</span><span className="text-soft">{row.amount < 0 ? 'you hand over' : 'you receive'}</span></span>
        </li>
      ))}
    </ul>
  );
}
