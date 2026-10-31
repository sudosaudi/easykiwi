import { presetsByCategory, type Preset } from "../core/presets";
import { SearchForm } from "./SearchForm";
/** One listening choice. */
export function PresetCard({
  preset,
  onChoose,
}: {
  preset: Preset;
  onChoose: (preset: Preset) => void;
}) {
  const megahertz = (preset.frequencyKHz / 1000).toFixed(3);

  return (
    <li className="card">
      <h3 className="card-title">{preset.title}</h3>
      <p className="card-summary">{preset.summary}</p>
      <p className="card-meta">
        <span className="chip">{megahertz} MHz</span>
        <span className="chip chip-quiet">{preset.mode.toUpperCase()}</span>
        <span className="chip chip-quiet">{preset.bandLabel}</span>
      </p>
      <details className="explain">
        <summary>What you will hear</summary>
        <div className="explain-body">
          <p>{preset.whatYouHear}</p>
          <p>
            <strong>Why {preset.mode.toUpperCase()}:</strong> {preset.whyThisMode}
          </p>
          <p>
            <strong>Good to know:</strong> {preset.goodToKnow}
          </p>
          {preset.learnMore ? (
            <p>
              <a href={preset.learnMore.href} target="_blank" rel="noreferrer noopener">
                {preset.learnMore.label}
              </a>
            </p>
          ) : null}
        </div>
      </details>
      <button type="button" className="btn btn-primary" onClick={() => onChoose(preset)}>
        Find a receiver
      </button>
    </li>
  );
}

/**
 * The starting screen: one question, then a short list of answers.
 *
 * The categories and the explanations are the whole product - there is no
 * configuration, no account and nothing to set up.
 */
export function ChoiceList({
  onChoose,
  onSearch,
  searchText,
  onSearchTextChange,
  starterPreset,
  onOpenNumbers,
}: {
  onChoose: (preset: Preset) => void;
  onSearch: (text: string) => void;
  searchText: string;
  onSearchTextChange: (text: string) => void;
  /** The choice offered as a guided first step, when there is one. */
  starterPreset?: Preset;
  /** Open the Numbers & Mystery collection. */
  onOpenNumbers: () => void;
}) {
  return (
    <div className="choices">
      <section className="hero" aria-labelledby="hero-heading">
        <h1 id="hero-heading">What would you like to listen to?</h1>
        <p className="hero-lead">
          EasyKiwi finds public KiwiSDR receivers whose advertised bands cover the frequency you
          pick, and opens one already tuned. You listen on the receiver&rsquo;s own website - we
          do not stream audio ourselves.
        </p>
        {starterPreset ? (
          <div className="starter-panel">
            <strong>First time? Check that radio works.</strong>
            <p>We suggest starting with WWV, the US government time signal on 10 MHz AM. It transmits
            a steady tone every minute and reads the time every full minute. If you can hear the tone
            clearly, the receiver you are listening through is working.</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onChoose(starterPreset)}
            >
              Open WWV
            </button>
          </div>
        ) : null}

        <SearchForm
          searchText={searchText}
          onSearchTextChange={onSearchTextChange}
          onSearch={onSearch}
        />

      </section>

      <section className="collection-panel" aria-labelledby="collection-heading">
        <h2 id="collection-heading">Numbers &amp; Mystery</h2>
        <p className="collection-lead">
          A collection of five broadcasts that sound like nothing else on shortwave: a hum that has
          not stopped since 1976, three number stations that read out digits to somebody, and one
          that counts in Morse code.
        </p>
        <ul className="collection-list">
          <li>The Buzzer (UVB-76) &mdash; 4625 kHz USB</li>
          <li>V32 &mdash; Persian numbers, 7910 kHz USB</li>
          <li>E11 &mdash; English numbers, scheduled</li>
          <li>V13 &mdash; Mandarin numbers, scheduled</li>
          <li>M12 &mdash; numbers in Morse code, scheduled</li>
        </ul>
        <button type="button" className="btn btn-primary btn-large" onClick={onOpenNumbers}>
          Open Numbers &amp; Mystery
        </button>
      </section>

      {presetsByCategory().map((group) => (
        <section key={group.category} className="group" aria-labelledby={`group-${group.category}`}>
          <h2 id={`group-${group.category}`}>{group.title}</h2>
          <p className="group-blurb">{group.blurb}</p>
          <ul className="card-grid">
            {group.presets.map((preset) => (
              <PresetCard key={preset.id} preset={preset} onChoose={onChoose} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
