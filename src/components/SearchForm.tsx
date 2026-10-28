/** The example requests offered under the search box. */
export const EXAMPLE_REQUESTS = [
  "20 metres",
  "shortwave broadcasts",
  "14.2 MHz",
  "a quiet receiver",
];

/**
 * The search box.
 *
 * It stays on the screen once a choice has been made, so a visitor can change
 * their mind without starting again.
 */
export function SearchForm({
  searchText,
  onSearchTextChange,
  onSearch,
}: {
  searchText: string;
  onSearchTextChange: (text: string) => void;
  onSearch: (text: string) => void;
}) {
  return (
    <form
      className="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(searchText);
      }}
    >
      <label className="search-label" htmlFor="search-input">
        Or describe what you want
      </label>
      <div className="search-row">
        <input
          id="search-input"
          name="search"
          type="search"
          autoComplete="off"
          placeholder="e.g. 20 metres or 14.2 MHz"
          value={searchText}
          onChange={(event) => onSearchTextChange(event.target.value)}
        />
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </div>
      <div className="search-examples" role="group" aria-label="Example searches">
        <span className="search-examples-label">Try one:</span>
        {EXAMPLE_REQUESTS.map((example) => (
          <button
            key={example}
            type="button"
            className="chip chip-button"
            onClick={() => {
              onSearchTextChange(example);
              onSearch(example);
            }}
          >
            {example}
          </button>
        ))}
      </div>
    </form>
  );
}
