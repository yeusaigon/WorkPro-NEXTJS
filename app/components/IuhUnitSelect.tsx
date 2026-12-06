'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_IUH_UNITS,
  IUH_UNIT_CATEGORY_LABELS,
  subscribeIuhUnitsDirectory,
  type IuhUnitCategory,
  type IuhUnitItem,
} from '@/lib/iuh-units-service';

const CATEGORY_ORDER: IuhUnitCategory[] = [
  'khoa_vien',
  'phong_ban',
  'trung_tam',
  'doan_hoi',
  'don_vi_khac',
];

const CUSTOM_SENTINEL = '__CUSTOM__';

interface IuhUnitSelectProps {
  value: string;
  onChangeUnit: (unitName: string, unitItem?: IuhUnitItem) => void;
  selectClassName?: string;
  inputClassName?: string;
  placeholder?: string;
  customPlaceholder?: string;
  allowCustom?: boolean;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
}

export default function IuhUnitSelect({
  value,
  onChangeUnit,
  selectClassName = 'ev-select',
  inputClassName = 'ev-input',
  placeholder = '-- Chọn Khoa / Viện / Trung tâm IUH --',
  customPlaceholder = 'Nhập tên đơn vị khác...',
  allowCustom = true,
  required = false,
  disabled = false,
  id,
  ariaLabel,
}: IuhUnitSelectProps) {
  const [units, setUnits] = useState<IuhUnitItem[]>(DEFAULT_IUH_UNITS);
  const [manualMode, setManualMode] = useState(false);

  useEffect(() => {
    return subscribeIuhUnitsDirectory((loaded) => {
      setUnits(loaded);
    });
  }, []);

  const activeUnits = useMemo(
    () => units.filter((u) => u.active),
    [units]
  );

  const matchedUnit = useMemo(() => {
    const target = value.trim().toLowerCase();
    if (!target) return undefined;
    return activeUnits.find((u) => u.name.trim().toLowerCase() === target);
  }, [activeUnits, value]);

  const showCustomInput = allowCustom && (manualMode || (Boolean(value.trim()) && !matchedUnit));
  const selectValue = showCustomInput
    ? CUSTOM_SENTINEL
    : matchedUnit
      ? matchedUnit.name
      : '';

  const grouped = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      label: IUH_UNIT_CATEGORY_LABELS[cat],
      items: activeUnits.filter((u) => u.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [activeUnits]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <select
        id={id}
        aria-label={ariaLabel}
        className={selectClassName}
        value={selectValue}
        disabled={disabled}
        required={required && !showCustomInput}
        onChange={(e) => {
          const picked = e.target.value;
          if (picked === CUSTOM_SENTINEL) {
            setManualMode(true);
            if (matchedUnit) {
              onChangeUnit('', undefined);
            }
            return;
          }
          setManualMode(false);
          const found = activeUnits.find((u) => u.name === picked);
          onChangeUnit(picked, found);
        }}
      >
        <option value="">{placeholder}</option>
        {grouped.map((g) => (
          <optgroup key={g.category} label={g.label}>
            {g.items.map((u) => (
              <option key={u.id} value={u.name}>
                {u.name}
              </option>
            ))}
          </optgroup>
        ))}
        {allowCustom && (
          <option value={CUSTOM_SENTINEL}>Khác (Tự nhập tên đơn vị)...</option>
        )}
      </select>

      {showCustomInput && (
        <input
          type="text"
          className={inputClassName}
          value={value}
          disabled={disabled}
          required={required}
          placeholder={customPlaceholder}
          onChange={(e) => onChangeUnit(e.target.value, undefined)}
        />
      )}
    </div>
  );
}
