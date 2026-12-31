// The names of record sets and fields on the Look inside tab: the plain name first, the raw one small and grey after
// it. A real space stands between the two, so a screen reader and a copied line read "Broker id broker_id".
import { Fragment } from 'react';
import { plainName, rawAddsSomething, type NameKind } from '../../../shared/plainName';

/** The most letters of a raw name that the Field column holds on one line at its narrowest (42% of 480 px, on a phone). */
const FITS = 23;

/**
 * The raw name, in its true small letters. `breakable`: a name longer than the narrowest column may break after an
 * underscore. A shorter one stays one piece of text, so a screen reader gets it whole (a break point splits it).
 */
export function RawName({ raw, breakable }: { raw: string; breakable?: boolean }) {
  const parts = breakable && raw.length > FITS ? raw.split(/(?<=_)/) : [raw];
  return (
    <span className="mono-12 muted tabs-raw">
      {parts.map((p, i) => (
        <Fragment key={i}>
          {p}
          {i < parts.length - 1 && <wbr />}
        </Fragment>
      ))}
    </span>
  );
}

/** Both names. The raw one is left out where it would only repeat the plain one ("Name", "Claims"). */
export function BothNames({ raw, kind = 'field', breakable }: { raw: string; kind?: NameKind; breakable?: boolean }) {
  const plain = plainName(raw, kind);
  if (!rawAddsSomething(raw, plain)) return <span className="tabs-name">{plain}</span>;
  return (
    <>
      <span className="tabs-name">{plain}</span> <RawName raw={raw} breakable={breakable} />
    </>
  );
}

/** Both names as one string, for an option of a select: "Brokers (sv_brokers)", or just "Claims". */
export function bothNamesText(raw: string, kind: NameKind = 'field'): string {
  const plain = plainName(raw, kind);
  return rawAddsSomething(raw, plain) ? `${plain} (${raw})` : plain;
}

/** The head of a column: the plain name, the raw one in its title. The head is in capitals, its unit is not. */
export function ColumnName({ raw }: { raw: string }) {
  const plain = plainName(raw);
  const unit = /^(.*) (\([^()]+\))$/.exec(plain);
  return (
    <span title={raw}>
      {unit ? (
        <>
          {unit[1]} <span className="tabs-unit">{unit[2]}</span>
        </>
      ) : (
        plain
      )}
    </span>
  );
}

/** A key inside a nested value: the plain name, the raw one in its title. An id or a year used as a key stays as it is. */
export function KeyName({ raw }: { raw: string }) {
  const plain = plainName(raw);
  if (plain === raw) return <span className="tabs-kv-key">{raw}</span>;
  return (
    <span className="tabs-kv-key tabs-kv-plain" title={raw}>
      {plain}
    </span>
  );
}
