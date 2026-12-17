import { useEffect, useMemo, useState } from 'react';
import type { Container, MoveOptions } from '@yardline/shared';
import { api } from '../../lib/api';
import { t } from '../../lib/i18n';
import { toast } from '../../store/toast';
import { useUi } from '../../store/ui';
import { useWorld } from '../../store/world';
import { Section } from '../detail/parts';

/** Operator actions for one container: release a customs hold, move it, book it for pickup. */
export function ContainerActions({ c, booked }: { c: Container; booked: boolean }) {
  const replay = useWorld((s) => s.mode === 'replay');
  const openBooking = useUi((s) => s.openBooking);
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState(false);

  const held = c.customs === 'HELD' || c.customs === 'INSPECTION';
  const stored = c.status === 'STORED' && !!c.slotId;
  const canBook = stored && !booked && (c.departmentId !== 'bonded' || c.customs === 'CLEARED');
  if (replay || (!held && !stored)) return null;

  const release = async () => {
    setBusy(true);
    const res = await api.releaseHold(c.id);
    setBusy(false);
    toast(res.ok, res.ok ? res.message : res.error);
  };

  return (
    <Section title={t('Actions')}>
      <div className="flex flex-wrap gap-2">
        {held && (
          <button className="btn btn-primary" disabled={busy} onClick={release}>
            {t('Release hold')}
          </button>
        )}
        {stored && (
          <button className={`btn ${moving ? 'btn-dark' : 'btn-ghost'}`} onClick={() => setMoving((m) => !m)} aria-expanded={moving}>
            {t('Move')}
          </button>
        )}
        {canBook && (
          <button className="btn btn-ghost" onClick={() => openBooking({ departmentId: c.departmentId, pickups: [c.id] })}>
            {t('Book pickup')}
          </button>
        )}
      </div>
      {moving && <MovePicker id={c.id} onDone={() => setMoving(false)} />}
    </Section>
  );
}

function MovePicker({ id, onDone }: { id: string; onDone: () => void }) {
  const [opts, setOpts] = useState<MoveOptions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .moveOptions(id)
      .then((o) => alive && (setOpts(o), setTo(o.targets[0]?.slotId ?? '')))
      .catch(() => alive && setError(t('Could not load free slots')));
    return () => {
      alive = false;
    };
  }, [id]);

  // group targets by bay so a long list of pallet spaces stays readable
  const groups = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const x of opts?.targets ?? []) {
      const bay = x.slotId.split('-').slice(0, 2).join('-');
      m.set(bay, [...(m.get(bay) ?? []), x.slotId]);
    }
    return [...m.entries()];
  }, [opts]);

  const submit = async () => {
    setBusy(true);
    const res = await api.moveContainer(id, to);
    setBusy(false);
    toast(res.ok, res.ok ? res.message : res.error);
    if (res.ok) onDone();
  };

  if (error) return <p className="mt-3 text-[12px] text-brand-deep">{error}</p>;
  if (!opts) return <p className="mt-3 text-[12px] text-neutral-400">{t('Finding free slots…')}</p>;
  if (opts.blocked && !opts.targets.length) return <p className="mt-3 rounded-xl bg-neutral-50 px-3 py-2.5 text-[12px] text-neutral-600">{opts.blocked}</p>;
  return (
    <div className="mt-3 flex items-end gap-2">
      <label className="field flex-1">
        {t('Move to')} · {opts.targets[0]?.zoneName}
        <select className="input font-mono" value={to} onChange={(e) => setTo(e.target.value)}>
          {groups.map(([bay, slots]) => (
            <optgroup key={bay} label={`${t('Bay')} ${bay}`}>
              {slots.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <button className="btn btn-primary" disabled={!to || busy} onClick={submit}>
        {t('Send forklift')}
      </button>
    </div>
  );
}
