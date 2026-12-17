import { useMemo, useState } from 'react';
import type { TruckType } from '@yardline/shared';
import { api } from '../../lib/api';
import { t } from '../../lib/i18n';
import { toast } from '../../store/toast';
import { useSelection } from '../../store/selection';
import { useUi } from '../../store/ui';
import { useWorld } from '../../store/world';
import { humanize } from '../format';
import { truckTypeLabel } from './labels';

const COMPANIES = [
  'Northline Freight',
  'Harbor Express Logistics',
  'Atlas Haulage',
  'Meridian Cargo',
  'Polar Cold Chain',
  'Swift Crossdock Lines',
  'Karakoram Logistics',
  'SafeChem Transport',
  'MedLine Logistics',
  'CityDrop Couriers',
  'Punjab Grain Carriers',
];
const TYPES = Object.keys(truckTypeLabel) as TruckType[];

/** The fleet: every truck and driver, and a form to register a new one. */
export function FleetView() {
  const trucks = useWorld((s) => s.trucks);
  const drivers = useWorld((s) => s.drivers);
  const select = useSelection((s) => s.select);
  const setOps = useUi((s) => s.setOps);
  const openBooking = useUi((s) => s.openBooking);
  const replay = useWorld((s) => s.mode === 'replay');
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return Object.values(trucks)
      .map((x) => ({ ...x, driver: drivers[x.driverId]?.name ?? '' }))
      .filter((x) => !needle || `${x.plateNumber} ${x.company} ${x.driver} ${x.id}`.toLowerCase().includes(needle))
      .sort((a, b) => Number(a.status === 'GONE') - Number(b.status === 'GONE') || a.id.localeCompare(b.id, undefined, { numeric: true }));
  }, [trucks, drivers, q]);
  const onSite = rows.filter((x) => x.status !== 'GONE' && x.status !== 'EN_ROUTE').length;

  return (
    <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <div className="mb-3 flex items-center gap-3">
          <h4 className="text-[13px] font-semibold text-ink">{t('{n} trucks', { n: Object.keys(trucks).length })}</h4>
          <span className="text-[12px] text-neutral-500">{t('{n} on site', { n: onSite })}</span>
          <input className="input ml-auto w-[220px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Plate, company or driver')} />
        </div>
        <div className="overflow-hidden rounded-xl border border-black/10">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-neutral-50 text-[11px] font-semibold tracking-wide text-neutral-500 uppercase">
              <tr>
                <th className="px-3 py-2">{t('Plate')}</th>
                <th className="px-3 py-2">{t('Company')}</th>
                <th className="hidden px-3 py-2 md:table-cell">{t('Type')}</th>
                <th className="px-3 py-2">{t('Driver')}</th>
                <th className="px-3 py-2">{t('Status')}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {rows.map((x) => (
                <tr key={x.id} className="cursor-pointer hover:bg-brand-pale" onClick={() => (setOps(null), select({ kind: 'truck', id: x.id }))}>
                  <td className="px-3 py-2 font-mono text-[12px] font-semibold">{x.plateNumber}</td>
                  <td className="max-w-[180px] truncate px-3 py-2">{x.company}</td>
                  <td className="hidden px-3 py-2 text-neutral-600 md:table-cell">{t(truckTypeLabel[x.type])}</td>
                  <td className="max-w-[160px] truncate px-3 py-2">{x.driver}</td>
                  <td className="px-3 py-2">
                    <span className={`inline-flex items-center gap-1.5 ${x.status === 'GONE' ? 'text-neutral-400' : 'font-medium text-ink'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${x.status === 'GONE' ? 'bg-neutral-300' : x.status === 'EN_ROUTE' ? 'bg-neutral-500' : 'bg-brand'}`} />
                      {x.status === 'GONE' ? t('Off site') : t(humanize(x.status))}
                    </span>
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    {x.status === 'GONE' && !replay && (
                      <button
                        className="rounded-lg px-2 py-1 text-[12px] font-semibold text-brand-deep hover:bg-white"
                        onClick={(e) => {
                          e.stopPropagation();
                          openBooking({ truckId: x.id });
                        }}
                      >
                        {t('Book')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {!replay && <AddTruckForm />}
    </div>
  );
}

function AddTruckForm() {
  const select = useSelection((s) => s.select);
  const setOps = useUi((s) => s.setOps);
  const [company, setCompany] = useState('');
  const [type, setType] = useState<TruckType>('CONTAINER_CHASSIS');
  const [driverName, setDriverName] = useState('');
  const [phone, setPhone] = useState('');
  const [plate, setPlate] = useState('');
  const [license, setLicense] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = company.trim() && driverName.trim() && phone.trim();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await api.addTruck({ company: company.trim(), type, driverName: driverName.trim(), phone: phone.trim(), plateNumber: plate.trim() || undefined, licenseId: license.trim() || undefined });
    setBusy(false);
    toast(res.ok, res.ok ? res.message : res.error);
    if (res.ok && res.id) {
      setOps(null);
      select({ kind: 'truck', id: res.id });
    }
  };

  return (
    <form onSubmit={submit} className="h-fit space-y-3 rounded-2xl bg-neutral-50 p-4">
      <h4 className="text-[13px] font-semibold text-ink">{t('Add a truck')}</h4>
      <label className="field">
        {t('Company')}
        <input className="input" list="fleet-companies" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={60} required />
        <datalist id="fleet-companies">
          {COMPANIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
      <label className="field">
        {t('Type')}
        <select className="input" value={type} onChange={(e) => setType(e.target.value as TruckType)}>
          {TYPES.map((x) => (
            <option key={x} value={x}>
              {t(truckTypeLabel[x])}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="field">
          {t('Driver name')}
          <input className="input" value={driverName} onChange={(e) => setDriverName(e.target.value)} maxLength={60} required />
        </label>
        <label className="field">
          {t('Phone')}
          <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+92 300 1234567" required />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="field">
          {t('Plate (optional)')}
          <input className="input font-mono uppercase placeholder:font-sans placeholder:normal-case" value={plate} onChange={(e) => setPlate(e.target.value)} placeholder={t('Automatic')} maxLength={15} />
        </label>
        <label className="field">
          {t('License (optional)')}
          <input className="input font-mono uppercase placeholder:font-sans placeholder:normal-case" value={license} onChange={(e) => setLicense(e.target.value)} placeholder={t('Automatic')} maxLength={30} />
        </label>
      </div>
      <button type="submit" className="btn btn-dark w-full" disabled={!ready || busy}>
        {t('Add to fleet')}
      </button>
      <p className="text-[11px] leading-snug text-neutral-500">{t('New trucks start off site. The yard books them a trip on its own, or you can book one.')}</p>
    </form>
  );
}
