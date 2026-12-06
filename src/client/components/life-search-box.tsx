import styles from './life-search-box.module.css';

/** The search box over a list of lives (All lives, and the picker of lives): a labelled `type="search"` input. */
export function LifeSearchBox({
  label,
  placeholder,
  value,
  onChange,
}: {
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}) {
  return (
    <label className={styles.filter}>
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
