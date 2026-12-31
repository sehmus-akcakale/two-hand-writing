import styles from './references.module.css';

interface ReferencesProps {
  references: readonly { label: string; url: string }[];
  license: string;
  attribution: string;
}

export function References({ references, license, attribution }: ReferencesProps) {
  return (
    <div className={styles.references}>
      {references.map(({ label, url }) => (
        <p key={url}>
          A similar problem: <a href={url}>{label}</a>
        </p>
      ))}
      <p>
        By {attribution}, licence {license}
      </p>
    </div>
  );
}
