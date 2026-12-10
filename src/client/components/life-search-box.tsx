import styles from './life-search-box.module.css';

/** The search box over a list of lives (All lives, and the pickers of lives): a labelled `type="search"` input. */
export function LifeSearchBox({
  label,
  placeholder,
  value,
  onChange,
  wide = false,
}: {
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** The box fills the room it is given, instead of stopping at 420px (weave v2's landing). */
  readonly wide?: boolean;
}) {
  return (
    <label className={[styles.filter, wide ? styles.wide : ''].join(' ').trim()}>
      <span className="visually-hidden">{label}</span>
      <input
        type="search"
        className={styles.input}
        value={value}
        placeholder={placeholder}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}
