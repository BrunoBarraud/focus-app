"use client";
import { useState, useRef, type DragEvent } from "react";
import {
  block,
  kinds,
  exercise,
  type Exercise,
  type Routine,
} from "@/lib/workouts";

export type HabitOption = { id: string; name: string };
function Order({
  index,
  size,
  move,
}: {
  index: number;
  size: number;
  move: (delta: number) => void;
}) {
  return (
    <span className="flex gap-1">
      <button aria-label="Subir" disabled={!index} onClick={() => move(-1)}>
        ↑
      </button>
      <button
        aria-label="Bajar"
        disabled={index === size - 1}
        onClick={() => move(1)}
      >
        ↓
      </button>
      <button aria-label="Quitar" onClick={() => move(0)}>
        ×
      </button>
    </span>
  );
}
function reorder<T>(list: T[], i: number, d: number) {
  const [item] = list.splice(i, 1);
  if (d) list.splice(i + d, 0, item);
}
function EditorItem({
  e,
  change,
}: {
  e: Exercise;
  change: (edit: (e: Exercise) => void) => void;
}) {
  const [advanced, setAdvanced] = useState(
    () =>
      new Set(e.sets.map((s) => JSON.stringify(s))).size > 1 ||
      e.sets.some((s) => s.effort || s.tempo || s.type !== "Normal"),
  );
  const first = e.sets[0];
  return (
    <>
      <div className="row">
        <label>
          Series
          <input
            type="number"
            min={1}
            max={50}
            value={e.sets.length}
            onChange={(ev) =>
              change((x) => {
                const n = Math.min(
                  50,
                  Math.max(1, Math.floor(+ev.target.value)),
                );
                x.sets = Array.from(
                  { length: n },
                  (_, i) => x.sets[i] ?? { ...x.sets.at(-1)! },
                );
              })
            }
          />
        </label>
        <label>
          Unidad
          <select
            value={e.unit}
            onChange={(ev) =>
              change((x) => (x.unit = ev.target.value as Exercise["unit"]))
            }
          >
            {["reps", "seg", "min", "m", "km"].map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
        {!advanced && (
          <>
            <label>
              Objetivo
              <input
                placeholder="8-12"
                value={first.value}
                onChange={(ev) =>
                  change((x) =>
                    x.sets.forEach((s) => (s.value = ev.target.value)),
                  )
                }
              />
            </label>
            <label>
              Kg
              <input
                inputMode="decimal"
                placeholder="—"
                value={first.kg}
                onChange={(ev) =>
                  change((x) => x.sets.forEach((s) => (s.kg = ev.target.value)))
                }
              />
            </label>
          </>
        )}
        <label>
          Descanso (s)
          <input
            type="number"
            min={0}
            max={3600}
            value={e.rest || ""}
            placeholder="0"
            onChange={(ev) => change((x) => (x.rest = +ev.target.value))}
          />
        </label>
      </div>
      {advanced &&
        e.sets.map((s, i) => (
          <div key={i} className="row rounded-xl bg-black/20 p-2">
            <b>{i + 1}</b>
            {(["type", "value", "kg", "effort", "tempo"] as const).map(
              (k, j) => (
                <label key={k}>
                  {["Tipo", e.unit, "Kg", "RIR / RPE", "Tempo"][j]}
                  <input
                    value={s[k]}
                    onChange={(ev) =>
                      change((x) => (x.sets[i][k] = ev.target.value))
                    }
                  />
                </label>
              ),
            )}
          </div>
        ))}
      <div className="row">
        <input
          placeholder="Notas, equipo, peso por lado…"
          aria-label="Notas"
          value={e.note}
          onChange={(ev) => change((x) => (x.note = ev.target.value))}
        />
        <button onClick={() => setAdvanced(!advanced)}>
          {advanced ? "Vista simple" : "Por serie"}
        </button>
      </div>
    </>
  );
}
export function Editor({
  r,
  set,
  habits,
}: {
  r: Routine;
  set: (r: Routine) => void;
  habits: HabitOption[];
}) {
  const drag = useRef<{ group: number; index: number } | null>(null);
  function sortable(group: number, index: number) {
    return {
      draggable: true,
      onDragStart: (ev: DragEvent) => {
        ev.stopPropagation();
        drag.current = { group, index };
        ev.dataTransfer.setData("text/plain", String(index));
      },
      onDragOver: (ev: DragEvent) => {
        if (drag.current?.group === group) ev.preventDefault();
      },
      onDragEnd: () => {
        drag.current = null;
      },
      onDrop: (ev: DragEvent) => {
        const source = drag.current;
        if (!source || source.group !== group || source.index === index) return;
        ev.preventDefault();
        ev.stopPropagation();
        edit((x) => {
          if (group < 0) reorder(x.blocks, source.index, index - source.index);
          else
            reorder(x.blocks[group].items, source.index, index - source.index);
        });
        drag.current = null;
      },
    };
  }
  function edit(fn: (x: Routine) => void) {
    const x = structuredClone(r);
    fn(x);
    set(x);
  }
  return (
    <>
      <div className="panel">
        <label>
          Nombre de la rutina
          <input
            value={r.name}
            placeholder="Ej. Martes · Piernas"
            onChange={(e) => edit((x) => (x.name = e.target.value))}
          />
        </label>
        <div className="row">
          <label>
            Orden en rotación (0 para excluir)
            <input
              type="number"
              min={0}
              max={999}
              value={r.rotation || ""}
              placeholder="0"
              onChange={(e) => edit((x) => (x.rotation = +e.target.value))}
            />
          </label>
          <label>
            Hábito al finalizar
            <select
              value={r.habit}
              onChange={(e) => edit((x) => (x.habit = e.target.value))}
            >
              <option value="">Ninguno</option>
              {habits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {r.blocks.map((b, i) => (
        <section key={i} {...sortable(-1, i)} className="panel">
          <div className="row">
            <label>
              {b.kind === "Nota" ? "Nota" : "Bloque · " + b.kind}
              <input
                value={b.name}
                onChange={(ev) =>
                  edit((x) => (x.blocks[i].name = ev.target.value))
                }
              />
            </label>
            {b.kind !== "Nota" && (
              <label className="max-w-22">
                Vueltas
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={b.rounds}
                  onChange={(ev) =>
                    edit((x) => (x.blocks[i].rounds = +ev.target.value))
                  }
                />
              </label>
            )}
            <Order
              index={i}
              size={r.blocks.length}
              move={(d) => edit((x) => reorder(x.blocks, i, d))}
            />
          </div>
          {b.items.map((e, j) => (
            <div
              key={j}
              {...sortable(i, j)}
              className="space-y-3 border-t border-white/10 pt-4"
            >
              <div className="row">
                <input
                  className="font-semibold"
                  aria-label="Ejercicio"
                  placeholder="Nombre del ejercicio"
                  value={e.name}
                  onChange={(ev) =>
                    edit((x) => (x.blocks[i].items[j].name = ev.target.value))
                  }
                />
                <Order
                  index={j}
                  size={b.items.length}
                  move={(d) => edit((x) => reorder(x.blocks[i].items, j, d))}
                />
              </div>
              <EditorItem
                e={e}
                change={(fn) => edit((x) => fn(x.blocks[i].items[j]))}
              />
            </div>
          ))}
          {b.kind !== "Nota" && (
            <button
              onClick={() => edit((x) => x.blocks[i].items.push(exercise()))}
            >
              ＋ Ejercicio
            </button>
          )}
        </section>
      ))}
      <div className="panel">
        <h2>Agregar bloque</h2>
        <div className="row">
          {kinds.map((k) => (
            <button
              key={k}
              onClick={() => edit((x) => x.blocks.push(block(k)))}
            >
              ＋ {k}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
