import type { ReactNode } from "react";

export function SectionHeading({
  index,
  eyebrow,
  title,
  aside,
  id,
}: {
  index: string;
  eyebrow: string;
  title: ReactNode;
  aside?: ReactNode;
  id?: string;
}) {
  return (
    <div className="section-heading" id={id}>
      <div className="section-heading-index mono">
        <span>{index}</span>
        <span className="section-heading-rule" aria-hidden="true" />
      </div>
      <div className="section-heading-copy">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="section-title">{title}</h2>
      </div>
      {aside ? <div className="section-heading-aside">{aside}</div> : null}
    </div>
  );
}
