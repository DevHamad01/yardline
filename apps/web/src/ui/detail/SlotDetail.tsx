import { useMemo } from 'react';
import { CARGO_TYPES, DEPARTMENT_BY_ID, SLOT_BY_ID, ZONE_BY_ID, slotId } from '@yardline/shared';
import { useWorld } from '../../store/world';
import { fmtKg, humanize } from '../format';
import { DetailHeader } from './DetailHeader';
import { Empty, EntityLink, Pill, Section, Stat, containerTone } from './parts';
import { t as tr } from '../../lib/i18n';

/** A storage bay (a stack of slots). `id` is any slot in the bay. */
export function SlotDetail({ id }: { id: string }) {
  const slot = SLOT_BY_ID.get(id);
  const zone = slot ? ZONE_BY_ID.get(slot.zoneId) : undefined;
  const containers = useWorld((s) => s.containers);
  const bySlot = useMemo(() => {
    const m = new Map<string, (typeof containers)[string]>();
    for (const c of Object.values(containers)) if (c.slotId) m.set(c.slotId, c);
    return m;
  }, [containers]);
  if (!slot || !zone) return <Empty>Unknown slot.</Empty>;

  const tiers = Array.from({ length: zone.tiers }, (_, i) => zone.tiers - i); // top first
  const used = tiers.filter((t) => bySlot.has(slotId(zone.id, slot.bay, t))).length;
  const bay = String(slot.bay).padStart(2, '0');
  const incoming = Object.values(containers).filter(
    (c) => c.departmentId === zone.departmentId && !c.slotId && ['EXPECTED', 'ARRIVED', 'UNLOADING'].includes(c.status) && CARGO_TYPES[c.type]?.zoneId === zone.id,
  );
  const nextTier = used < zone.tiers ? slotId(zone.id, slot.bay, used + 1) : null;

  return (
    <>
      <DetailHeader
        kind="slot"
        id={id}
        title={zone.size === 'bulk' ? `${tr('Silo')} ${slot.bay}` : `${zone.id}-${bay}`}
        subtitle={`${tr(zone.name)} · ${tr(DEPARTMENT_BY_ID.get(zone.departmentId)?.name ?? '')}`}
        pill={used === 0 ? <Pill tone="pending">Free</Pill> : used === zone.tiers ? <Pill tone="ok">Full</Pill> : <Pill tone="attention">{tr('{n}/{total} occupied', { n: used, total: zone.tiers })}</Pill>}
      />
      <Section title="Stack">
        <div className="space-y-1.5">
          {tiers.map((t) => {
            const sid = slotId(zone.id, slot.bay, t);
            const c = bySlot.get(sid);
            return c ? (
              <div key={sid} className="-mx-2.5">
                <EntityLink kind="container" id={c.id} title={c.id} subtitle={`${sid} · ${c.contents} · ${fmtKg(c.weightKg)}`} right={<Pill tone={containerTone[c.status]}>{humanize(c.status)}</Pill>} />
              </div>
            ) : (
              <div key={sid} className="flex items-center justify-between rounded-xl border border-dashed border-neutral-200 px-3 py-2.5 text-[12px] text-neutral-400">
                <span className="font-mono">{sid}</span>
                <span>{tr(sid === nextTier ? 'Next free tier' : 'Empty')}</span>
              </div>
            );
          })}
        </div>
      </Section>
      <Section title="Capacity">
        <div className="grid grid-cols-2 gap-2">
          <Stat label={zone.size === 'bulk' ? 'Levels filled' : 'Tiers used'} value={`${used} / ${zone.tiers}`} />
          <Stat label="Slot size" value={zone.size === 'pallet' ? tr('Pallet') : zone.size === 'bulk' ? tr('Bulk lot (~25 t)') : `${zone.size}${zone.reefer ? ` ${tr('reefer')}` : ''}`} />
        </div>
      </Section>
      <Section title="Incoming for this department">
        {incoming.length ? (
          <div className="-mx-2.5 space-y-0.5">
            {incoming.slice(0, 5).map((c) => (
              <EntityLink key={c.id} kind="container" id={c.id} title={c.id} subtitle={`${c.contents} · ${tr('from')} ${c.origin}`} right={<Pill tone={containerTone[c.status]}>{humanize(c.status)}</Pill>} />
            ))}
          </div>
        ) : (
          <Empty>No inbound cargo scheduled.</Empty>
        )}
      </Section>
    </>
  );
}
