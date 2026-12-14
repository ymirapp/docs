'use client';

import { Children, isValidElement, useState, type ReactNode } from 'react';
import './api-reference.css';

export function OperationPicker({ items }: { items: { title: ReactNode; url: string }[] }) {
  return (
    <select
      className="hidden xl:block ms-auto appearance-none border border-control-border bg-[url('data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2212%22%20height=%2212%22%20fill=%22none%22%20stroke=%22%23587064%22%20stroke-width=%221.6%22%3E%3Cpath%20d=%22M3%204.5l3%203%203-3%22/%3E%3C/svg%3E')] bg-position-[right_10px_center] bg-no-repeat py-2 pr-7.5 pl-2.5 min-h-11 cursor-pointer"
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
