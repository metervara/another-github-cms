/** @jsxImportSource preact */
/**
 * The form for one entry, built from its field definitions. Every input reports a new value for
 * its path; nothing here knows what an artwork or an exhibition is.
 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { defaultFor, isEmpty, isRecord, type Issue, type Path } from '../../content.js';
import type { Field, Fields } from '../../fields.js';
import { chooseImage, collections, getState, imageUrlOf, type EntryRef } from './store.js';

type Change = (path: Path, value: unknown) => void;
/** `entry` is the entry the form is for. Paths start there. */
type Props<F extends Field = Field> = { entry: EntryRef; field: F; value: unknown; path: Path; issues: Issue[]; onChange: Change };

const samePath = (a: Path, b: Path) => a.length === b.length && a.every((key, index) => key === b[index]);
const within = (issue: Issue, path: Path) => path.every((key, index) => issue.path[index] === key);
const labelOf = (field: Field, key: string | number) => field.label ?? String(key);

export function FieldsForm(props: { entry: EntryRef; fields: Fields; value: Record<string, unknown>; path: Path; issues: Issue[]; onChange: Change }) {
  return (
    <>
      {Object.entries(props.fields).map(([key, field]) => (
        <FieldRow
          key={key}
          entry={props.entry}
          field={field}
          value={props.value[key]}
          path={[...props.path, key]}
          issues={props.issues}
          onChange={props.onChange}
        />
      ))}
    </>
  );
}

/** A field with its label, hint and whatever is wrong with it. */
function FieldRow(props: Props) {
  const { field, path, issues } = props;
  const problem = issues.find((issue) => samePath(issue.path, path))?.message;
  // Choices and on/off switches label their own inputs, so they are not wrapped in a <label>.
  const grouped = field.type === 'object' || field.type === 'list' || field.type === 'boolean' || field.type === 'reference' || field.type === 'image' || (field.type === 'select' && field.multiple);
  const Wrapper = grouped ? 'div' : 'label';
  return (
    <Wrapper class={`field${problem ? ' invalid' : ''}`}>
      {field.type !== 'boolean' && (
        <span class="label">
          {labelOf(field, path[path.length - 1])}
          {field.optional && <span class="optional"> (optional)</span>}
        </span>
      )}
      <FieldInput {...props} />
      {field.hint && <span class="hint">{field.hint}</span>}
      {problem && <span class="problem">{problem}</span>}
    </Wrapper>
  );
}

function FieldInput(props: Props) {
  const { field, value, path, onChange } = props;
  const set = (next: unknown) => onChange(path, isEmpty(next) ? (field.optional ? undefined : next === null ? undefined : next) : next);

  switch (field.type) {
    case 'text':
      return field.multiline ? (
        <textarea value={typeof value === 'string' ? value : ''} onInput={(event) => set(event.currentTarget.value)} />
      ) : (
        <input type="text" value={typeof value === 'string' ? value : ''} onInput={(event) => set(event.currentTarget.value)} />
      );

    case 'number':
      return (
        <input
          type="number"
          step={field.integer ? 1 : 'any'}
          min={field.min}
          value={typeof value === 'number' ? value : ''}
          onInput={(event) => set(event.currentTarget.value === '' ? undefined : event.currentTarget.valueAsNumber)}
        />
      );

    case 'date':
      return (
        <input
          type="date"
          value={typeof value === 'string' ? value.slice(0, 10) : ''}
          onInput={(event) => set(event.currentTarget.value)}
        />
      );

    case 'boolean':
      return (
        <label class="check">
          <input type="checkbox" checked={value === true} onChange={(event) => onChange(path, event.currentTarget.checked)} />
          <span class="label">{labelOf(field, path[path.length - 1])}</span>
        </label>
      );

    case 'select': {
      if (field.multiple) {
        const chosen = Array.isArray(value) ? (value as string[]) : [];
        return (
          <div class="checks">
            {field.options.map((option) => (
              <label class="check" key={option.value}>
                <input
                  type="checkbox"
                  checked={chosen.includes(option.value)}
                  onChange={(event) =>
                    // Kept in the order of the choices, whatever order they were ticked in.
                    set(
                      field.options
                        .map((o) => o.value)
                        .filter((v) => (v === option.value ? event.currentTarget.checked : chosen.includes(v))),
                    )
                  }
                />
                {option.label}
              </label>
            ))}
          </div>
        );
      }
      const current = typeof value === 'string' ? value : (field.default ?? '');
      return (
        <select value={current} onChange={(event) => set(event.currentTarget.value)}>
          {(field.optional || current === '') && <option value="">{field.optional ? 'None' : 'Choose…'}</option>}
          {field.options.map((option) => (
            <option value={option.value} key={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    }

    case 'reference':
      return <ReferenceInput {...(props as Props<typeof field>)} set={set} />;

    case 'image':
      return <ImageInput {...props} />;

    case 'object': {
      if (!isRecord(value)) {
        return (
          <div>
            <button type="button" onClick={() => onChange(path, defaultFor(field))}>
              Add {labelOf(field, path[path.length - 1]).toLowerCase()}
            </button>
          </div>
        );
      }
      return (
        <div class="group">
          <FieldsForm entry={props.entry} fields={field.fields} value={value} path={path} issues={props.issues} onChange={onChange} />
          {field.optional && (
            <div class="field">
              <button type="button" onClick={() => onChange(path, undefined)}>
                Remove {labelOf(field, path[path.length - 1]).toLowerCase()}
              </button>
            </div>
          )}
        </div>
      );
    }

    case 'list':
      return <ListInput {...(props as Props<typeof field>)} set={set} />;
  }
}

/** The picture a field points at, and a button to choose another from the computer. */
function ImageInput({ entry, field, value, path, onChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  const current = typeof value === 'string' && value ? value : undefined;
  const url = current && imageUrlOf(getState(), entry.collection, current);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setProblem(null);
    try {
      await chooseImage(entry, path, file);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      class="image"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => (event.preventDefault(), void choose(event.dataTransfer?.files[0]))}
    >
      {url && broken !== url ? (
        <img src={url} alt="" onError={() => setBroken(url)} />
      ) : (
        <div class="empty">{current ? 'No preview' : 'No image'}</div>
      )}
      <div class="about">
        {current && <span class="name">{current.split('/').pop()}</span>}
        <span class="buttons">
          <label class={`button${busy ? ' disabled' : ''}`}>
            {busy ? 'Preparing…' : current ? 'Replace' : 'Choose image'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              disabled={busy}
              onChange={(event) => {
                void choose(event.currentTarget.files?.[0]);
                event.currentTarget.value = '';
              }}
            />
          </label>
          {current && field.optional && (
            <button type="button" onClick={() => onChange(path, undefined)}>
              Remove
            </button>
          )}
        </span>
        {problem && <span class="problem">{problem}</span>}
      </div>
    </div>
  );
}

/** Up, down and remove, for anything kept in order. */
function Order(props: { index: number; count: number; onMove: (to: number) => void; onRemove: () => void; what: string }) {
  return (
    <>
      <button type="button" class="quiet" disabled={props.index === 0} onClick={() => props.onMove(props.index - 1)} aria-label={`Move ${props.what} up`}>
        ↑
      </button>
      <button type="button" class="quiet" disabled={props.index === props.count - 1} onClick={() => props.onMove(props.index + 1)} aria-label={`Move ${props.what} down`}>
        ↓
      </button>
      <button type="button" class="quiet" onClick={props.onRemove} aria-label={`Remove ${props.what}`}>
        ✕
      </button>
    </>
  );
}

const moved = <T,>(list: T[], from: number, to: number) => {
  const copy = [...list];
  copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
};

function ReferenceInput(props: Props<Extract<Field, { type: 'reference' }>> & { set: (value: unknown) => void }) {
  const { field, value, set } = props;
  const target = collections[field.collection];
  const records = (getState().data[field.collection] as Record<string, unknown>[] | undefined) ?? [];
  const titleKey = target.kind === 'collection' ? target.title : 'id';
  const titleOf = (id: string) => {
    const record = records.find((r) => r.id === id);
    return record ? String(record[titleKey] ?? id) : `${id} (missing)`;
  };
  const choices = (exclude: string[]): ComponentChildren =>
    records
      .filter((record) => !exclude.includes(record.id as string))
      .map((record) => (
        <option value={record.id as string} key={record.id as string}>
          {String(record[titleKey] ?? record.id)}
        </option>
      ));

  if (!field.multiple) {
    const current = typeof value === 'string' ? value : '';
    return (
      <select value={current} onChange={(event) => set(event.currentTarget.value)}>
        <option value="">{field.optional ? 'None' : 'Choose…'}</option>
        {choices([])}
      </select>
    );
  }

  const chosen = Array.isArray(value) ? (value as string[]) : [];
  return (
    <>
      <ol class="items">
        {chosen.map((id, index) => (
          <li class="item" key={id}>
            <div class="row">
              <span class="plain">{titleOf(id)}</span>
              <Order
                index={index}
                count={chosen.length}
                what={titleOf(id)}
                onMove={(to) => set(moved(chosen, index, to))}
                onRemove={() => set(chosen.filter((other) => other !== id))}
              />
            </div>
          </li>
        ))}
      </ol>
      <select
        value=""
        aria-label={`Add to ${field.label ?? 'the list'}`}
        onChange={(event) => {
          if (event.currentTarget.value) set([...chosen, event.currentTarget.value]);
          event.currentTarget.value = '';
        }}
      >
        <option value="">Add…</option>
        {choices(chosen)}
      </select>
    </>
  );
}

function ListInput(props: Props<Extract<Field, { type: 'list' }>> & { set: (value: unknown) => void }) {
  const { field, value, path, issues, onChange, set } = props;
  const items = Array.isArray(value) ? value : [];
  const [open, setOpen] = useState<number | null>(null);
  const what = field.itemLabel ?? 'item';
  const simple = field.item.type !== 'object';

  const summary = (item: unknown, index: number) => {
    const named = isRecord(item) && field.summary ? item[field.summary] : undefined;
    return typeof named === 'string' && named ? named : `${what.charAt(0).toUpperCase()}${what.slice(1)} ${index + 1}`;
  };

  return (
    <>
      <ol class="items">
        {items.map((item, index) => {
          const itemPath = [...path, index];
          const invalid = issues.some((issue) => within(issue, itemPath));
          const expanded = open === index || invalid;
          return (
            <li class={`item${invalid ? ' invalid' : ''}`} key={index}>
              <div class="row">
                {simple ? (
                  <span class="plain">
                    <FieldInput entry={props.entry} field={field.item} value={item} path={itemPath} issues={issues} onChange={onChange} />
                  </span>
                ) : (
                  <button type="button" class="name" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : index)}>
                    {summary(item, index)}
                  </button>
                )}
                <Order
                  index={index}
                  count={items.length}
                  what={summary(item, index)}
                  onMove={(to) => (set(moved(items, index, to)), setOpen(null))}
                  onRemove={() => (set(items.filter((_, other) => other !== index)), setOpen(null))}
                />
              </div>
              {!simple && expanded && field.item.type === 'object' && isRecord(item) && (
                <div class="content">
                  <FieldsForm entry={props.entry} fields={field.item.fields} value={item} path={itemPath} issues={issues} onChange={onChange} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        onClick={() => {
          set([...items, defaultFor(field.item) ?? (simple ? '' : {})]);
          setOpen(items.length);
        }}
      >
        Add {what}
      </button>
    </>
  );
}
