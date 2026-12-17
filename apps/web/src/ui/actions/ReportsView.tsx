import { useState } from 'react';
import { reportUrls } from '../../lib/api';
import { t } from '../../lib/i18n';
import { DownloadIcon } from '../Icons';

function ReportCard({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-2xl border border-black/10 p-4">
      <h4 className="text-[14px] font-semibold text-ink">{title}</h4>
      <p className="mt-1 mb-4 flex-1 text-[12.5px] leading-snug text-neutral-600">{body}</p>
      <div className="flex flex-wrap items-end gap-2">{children}</div>
    </div>
  );
}

/** Exports: spreadsheets of stock and movements, and a printable shift report. */
export function ReportsView() {
  const [hours, setHours] = useState(24);
  const [shiftHours, setShiftHours] = useState(12);
  return (
    <div className="grid gap-4 p-5 md:grid-cols-3">
      <ReportCard title={t('Shift report')} body={t('One page for the shift handover: trucks, units in and out, dock use, stock per department and open alerts. Print it or save it as PDF.')}>
        <label className="field">
          {t('Covering')}
          <select className="input" value={shiftHours} onChange={(e) => setShiftHours(Number(e.target.value))}>
            {[4, 8, 12].map((h) => (
              <option key={h} value={h}>
                {t('Last {n} hours', { n: h })}
              </option>
            ))}
          </select>
        </label>
        <a className="btn btn-primary" href={`?report=shift&hours=${shiftHours}`} target="_blank" rel="noreferrer">
          {t('Open report')}
        </a>
      </ReportCard>
      <ReportCard title={t('Stock list')} body={t('Every unit in the yard or on its way: slot, department, contents, customer, route, status and customs state.')}>
        <a className="btn btn-dark" href={reportUrls.stock} download>
          <DownloadIcon />
          {t('Download CSV')}
        </a>
      </ReportCard>
      <ReportCard title={t('Movement log')} body={t('Every recorded event with its time, from and to: gate, docks, forklifts and customs.')}>
        <label className="field">
          {t('Covering')}
          <select className="input" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            {[1, 6, 12, 24, 48].map((h) => (
              <option key={h} value={h}>
                {t('Last {n} hours', { n: h })}
              </option>
            ))}
          </select>
        </label>
        <a className="btn btn-dark" href={reportUrls.movements(hours)} download>
          <DownloadIcon />
          {t('Download CSV')}
        </a>
      </ReportCard>
    </div>
  );
}
