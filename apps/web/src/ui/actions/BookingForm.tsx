import { useEffect, useMemo, useState } from 'react';
import { DEPARTMENTS, DEPARTMENT_BY_ID, type BookingOptions, type ContainerType } from '@yardline/shared';
import { api } from '../../lib/api';
import { t } from '../../lib/i18n';
import { toast } from '../../store/toast';
import { useSelection } from '../../store/selection';
import { useUi } from '../../store/ui';
import { MinusIcon, PlusIcon } from '../Icons';
import { truckTypeLabel } from './labels';

const ETAS = [1, 2, 5, 10, 15, 30];

/** Book a shipment: a truck that is off site comes in to deliver cargo, collect cargo, or both. */
export function BookingForm() {
  const draft = useUi((s) => s.bookingDraft);
  const setOps = useUi((s) => s.setOps);
  const select = useSelection((s) => s.select);
  const [opts, setOpts] = useState<BookingOptions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dept, setDept] = useState(draft?.departmentId ?? 'dry');
  const [truckId, setTruckId] = useState(draft?.truckId ?? '');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [eta, setEta] = useState(2);
  const [inbound, setInbound] = useState<Partial<Record<ContainerType, number>>>({});
  const [pickups, setPickups] = useState<string[]>(draft?.pickups ?? []);
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () =>
    api
      .bookingOptions()
      .then(setOpts)
      .catch(() => setError(t('Could not load booking options')));
  useEffect(() => {
    void load();
  }, []);

  // a prefill from a detail panel (new nonce) resets the form to it
  useEffect(() => {
    if (!draft) return;
    setDept(draft.departmentId ?? 'dry');
    setTruckId(draft.truckId ?? '');
    setPickups(draft.pickups ?? []);
    setInbound({});
  }, [draft?.nonce]);

  // a chosen truck decides which departments it can serve
  useEffect(() => {
    if (!opts || !truckId) return;
    const truck = opts.departments.flatMap((d) => d.trucks).find((x) => x.id === truckId);
    const cur = opts.departments.find((d) => d.departmentId === dept);
    if (truck && cur && cur.truckType !== truck.type) {
      const fit = opts.departments.find((d) => d.truckType === truck.type);
      if (fit) setDept(fit.departmentId);
    }
  }, [opts, truckId]);

  const d = opts?.departments.find((x) => x.departmentId === dept);
  const inCount = Object.values(inbound).reduce((s, n) => s + (n ?? 0), 0);
  const tipper = d?.truckType === 'TIPPER';
  const pickupRows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (d?.pickups ?? []).filter((p) => !q || `${p.id} ${p.contents} ${p.slotId} ${p.destination}`.toLowerCase().includes(q));
  }, [d, filter]);
  const bayOf = (slotId: string) => slotId.split('-').slice(0, 2).join('-');
  const chosenBays = new Set(pickups.map((id) => d?.pickups.find((p) => p.id === id)).filter(Boolean).map((p) => bayOf(p!.slotId)));

  const changeDept = (id: string) => {
    setDept(id);
    setInbound({});
    setPickups([]);
    const next = opts?.departments.find((x) => x.departmentId === id);
    if (next && !next.trucks.some((x) => x.id === truckId)) setTruckId('');
  };

  const bump = (type: ContainerType, by: number) => {
    if (!d) return;
    const cur = inbound[type] ?? 0;
    if (by > 0 && inCount >= d.maxUnits) return;
    setInbound({ ...inbound, [type]: Math.max(0, cur + by) });
    if (by > 0 && tipper) setPickups([]);
  };

  const togglePickup = (id: string) => {
    if (!d) return;
    if (pickups.includes(id)) return setPickups(pickups.filter((x) => x !== id));
    if (pickups.length >= d.maxUnits) return;
    setPickups([...pickups, id]);
    if (tipper) setInbound({});
  };

  const submit = async () => {
    if (!d) return;
    setBusy(true);
    const res = await api.book({
      departmentId: d.departmentId,
      truckId: truckId || undefined,
      origin: origin.trim(),
      destination: destination.trim() || undefined,
      inbound: Object.entries(inbound).flatMap(([type, n]) => Array.from({ length: n ?? 0 }, () => type as ContainerType)),
      pickups,
      etaMin: eta,
    });
    setBusy(false);
    toast(res.ok, res.ok ? res.message : res.error);
    if (res.ok) {
      setOps(null);
      if (res.id) select({ kind: 'truck', id: res.id });
    } else void load();
  };

  if (error) return <p className="p-6 text-[13px] text-brand-deep">{error}</p>;
  if (!opts || !d) return <p className="p-6 text-[13px] text-neutral-400">{t('Loading…')}</p>;
  const ready = !!origin.trim() && (inCount > 0 || pickups.length > 0) && (truckId || d.trucks.length > 0);

  return (
    <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <div className="space-y-3">
        <label className="field">
          {t('Department')}
          <select className="input" value={dept} onChange={(e) => changeDept(e.target.value)}>
            {DEPARTMENTS.map((x) => (
              <option key={x.id} value={x.id}>
                {t(x.name)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('Truck')} · {t(truckTypeLabel[d.truckType])}
          <select className="input" value={truckId} onChange={(e) => setTruckId(e.target.value)}>
            <option value="">{d.trucks.length ? t('Any free truck ({n} off site)', { n: d.trucks.length }) : t('No free truck: add one in Fleet')}</option>
            {d.trucks.map((x) => (
              <option key={x.id} value={x.id}>
                {x.plateNumber} · {x.company} · {x.driver}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('Coming from')}
          <input className="input" list="booking-origins" value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder={t('City, e.g. Karachi, PK')} maxLength={60} />
          <datalist id="booking-origins">
            {opts.origins.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </label>
        <label className="field">
          {t('Going to (after collecting)')}
          <input
            className="input"
            list="booking-destinations"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder={pickups.length ? t("The cargo's own destination") : 'Yardline Hub'}
            maxLength={60}
          />
          <datalist id="booking-destinations">
            {opts.destinations.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </label>
        <label className="field">
          {t('At the gate in')}
          <select className="input" value={eta} onChange={(e) => setEta(Number(e.target.value))}>
            {ETAS.map((m) => (
              <option key={m} value={m}>
                {t('{n} min', { n: m })}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="min-w-0 space-y-4">
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <h4 className="text-[13px] font-semibold text-ink">{t('Deliver')}</h4>
            <span className="text-[12px] text-neutral-500">{t('{n} of {max} per vehicle', { n: inCount, max: d.maxUnits })}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {d.inboundTypes.map((type) => (
              <div key={type} className="flex items-center gap-2 rounded-xl border border-black/10 py-1 pr-1 pl-3">
                <span className="text-[13px] text-ink">{type}</span>
                <button className="grid h-7 w-7 place-items-center rounded-lg bg-neutral-100 hover:bg-neutral-200 disabled:opacity-40" disabled={!inbound[type]} onClick={() => bump(type, -1)} aria-label={`${t('Fewer')} ${type}`}>
                  <MinusIcon />
                </button>
                <span className="w-4 text-center text-[13px] font-semibold tabular-nums">{inbound[type] ?? 0}</span>
                <button className="grid h-7 w-7 place-items-center rounded-lg bg-neutral-100 hover:bg-neutral-200 disabled:opacity-40" disabled={inCount >= d.maxUnits} onClick={() => bump(type, 1)} aria-label={`${t('More')} ${type}`}>
                  <PlusIcon />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h4 className="text-[13px] font-semibold text-ink">{t('Collect')}</h4>
            <span className="text-[12px] text-neutral-500">{t('{n} of {max} chosen · top of a stack only', { n: pickups.length, max: d.maxUnits })}</span>
          </div>
          {tipper && <p className="mb-2 text-[12px] text-neutral-500">{t('A tipper either delivers grain or collects it, not both on one trip.')}</p>}
          {d.pickups.length > 8 && <input className="input mb-2 w-full" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t('Filter by ID, contents, slot or city')} />}
          {d.pickups.length ? (
            <ul className="max-h-[260px] divide-y divide-neutral-100 overflow-y-auto rounded-xl border border-black/10">
              {pickupRows.map((p) => {
                const on = pickups.includes(p.id);
                const clash = !on && chosenBays.has(bayOf(p.slotId));
                return (
                  <li key={p.id}>
                    <label className={`flex items-center gap-3 px-3 py-2 text-[13px] ${clash ? 'opacity-40' : 'cursor-pointer hover:bg-brand-pale'}`}>
                      <input type="checkbox" className="h-4 w-4 accent-[#ff6a00]" checked={on} disabled={clash || (!on && pickups.length >= d.maxUnits)} onChange={() => togglePickup(p.id)} />
                      <span className="w-[120px] shrink-0 font-mono text-[12px] font-semibold">{p.id}</span>
                      <span className="min-w-0 flex-1 truncate text-neutral-600">{p.contents}</span>
                      <span className="hidden shrink-0 text-neutral-500 sm:inline">→ {p.destination}</span>
                      <span className="w-[64px] shrink-0 text-right font-mono text-[12px] text-neutral-500">{p.slotId}</span>
                    </label>
                  </li>
                );
              })}
              {!pickupRows.length && <li className="px-3 py-3 text-[12px] text-neutral-500">{t('Nothing matches.')}</li>}
            </ul>
          ) : (
            <p className="rounded-xl bg-neutral-50 px-3 py-2.5 text-[12px] text-neutral-500">{t('Nothing in {dept} can be collected right now.', { dept: t(DEPARTMENT_BY_ID.get(dept)?.name ?? '') })}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-neutral-100 pt-4">
          {!origin.trim() && <span className="text-[12px] text-neutral-500">{t('Say where the truck is coming from.')}</span>}
          <button className="btn btn-primary" disabled={!ready || busy} onClick={submit}>
            {t('Book shipment')}
          </button>
        </div>
      </div>
    </div>
  );
}
