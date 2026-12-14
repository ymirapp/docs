'use client';

import { Children, isValidElement, useState, type ReactNode } from 'react';
import './api-reference.css';

export function OperationPicker({ items }: { items: { title: ReactNode; url: string }[] }) {
  return (
    <select
      className="hidden xl:block ms-auto border border-control-border p-2 min-h-11 cursor-pointer"
      aria-label="Jump to operation"
      value=""
      onChange={event => window.location.assign(event.target.value)}
    >
      <option value="" disabled>Jump to operation</option>
      {items.map(item => <option key={item.url} value={item.url}>{item.title}</option>)}
    </select>
  );
}

type Sample = { 'data-status': string; 'data-lines': string };

// Keep the first hidden line in api-reference.css one past this limit.
const previewLines = 18;

export function ResponseExamples({ title, children }: { title: string; children: ReactNode }) {
  const [selected, setSelected] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const examples = Children.toArray(children).filter(isValidElement<Sample>);
  const long = Number(examples[selected].props['data-lines']) > previewLines;

  return (
    <div className="api-response" data-folded={long && !expanded}>
      {examples.length > 1 && (
        <div role="group" aria-label={`${title} response examples`}>
          <strong>Example response</strong>
          {examples.map(({ props }, index) => (
            <button
              key={props['data-status']}
              aria-pressed={selected === index}
              onClick={() => { setSelected(index); setExpanded(false); }}
            >
              {props['data-status']}
            </button>
          ))}
        </div>
      )}
      {examples[selected]}
      {long && (
        <button className="api-expand" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show less' : 'Show full example'}
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        </button>
      )}
    </div>
  );
}
