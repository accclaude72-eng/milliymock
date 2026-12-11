"use client";

/*
 * Phone/tablet experiment chooser. On narrow screens the long experiment list used to come first
 * and pushed the 3D scene a full screen down; here it is one native <select> (the OS shows a large,
 * thumb-friendly picker) and the desktop sidebar is hidden below the lg breakpoint.
 */

export interface PickerGroup {
  label: string;
  items: { id: string; label: string }[];
}

export interface SavedItem {
  at: number;
  title: string;
}

export function ExperimentPicker({ groups, value, onPick, saved = [], savedAt, onPickSaved }: { groups: PickerGroup[]; value: string; onPick: (id: string) => void; saved?: SavedItem[]; savedAt?: number | null; onPickSaved?: (at: number) => void }) {
  const current = savedAt != null ? `saved:${savedAt}` : value;
  return (
    <div className="border-b border-hair bg-card px-3 py-2 lg:hidden">
      <label className="label" htmlFor="lab-exp-picker">
        Tajriba
      </label>
      <select
        id="lab-exp-picker"
        className="field"
        value={current}
        onChange={(e) => {
          const v = e.target.value;
          if (v.startsWith("saved:")) onPickSaved?.(Number(v.slice(6)));
          else onPick(v);
        }}
      >
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.label}
              </option>
            ))}
          </optgroup>
        ))}
        {saved.length > 0 && (
          <optgroup label="Saqlangan tajribalar">
            {saved.map((s) => (
              <option key={s.at} value={`saved:${s.at}`}>
                {s.title} · {new Date(s.at).toLocaleDateString("uz-UZ")}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </div>
  );
}
