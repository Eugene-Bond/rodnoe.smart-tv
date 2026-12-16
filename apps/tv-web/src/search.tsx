import { useQuery } from "@tanstack/react-query";
import {
  Check,
  ChevronRight,
  Search as SearchIcon,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useTranslation } from "react-i18next";
import type {
  CatalogueQuery,
  CatalogueSort,
  ChannelFilters,
  FilterOption,
  Provider,
} from "../../../packages/provider-core";
import {
  Action,
  CardGrid,
  ChannelCard,
  Chip,
  ChipGroup,
  FocusButton,
  FocusInput,
  Row,
  Skeleton,
  Status,
  cx,
  focusElement,
} from "./components";
import { Catalogue, channelsKey, openChannel } from "./screens";
import styles from "./tv.module.css";

const scopes = {
  all: "searchAll",
  video: "searchVideo",
  channels: "searchChannels",
} as const;
type Scope = keyof typeof scopes;
const scopeChoices = ["all", "video", "channels"] as const;

const labels = {
  type: "contentType",
  genre: "genre",
  country: "country",
  language: "language",
  quality: "videoQuality",
  year: "releaseYear",
  sort: "sort",
  group: "channelGroups",
  audio: "channelAudio",
  streamQuality: "channelQuality",
} as const;
type Field = keyof typeof labels;
type Choice = Exclude<Field, "year">;
const videoFields = [
  "type",
  "genre",
  "country",
  "language",
  "quality",
  "year",
  "sort",
] as const;
const channelFields = ["group", "audio", "streamQuality"] as const;

const typeLabels = {
  movie: "searchTypeMovie",
  series: "searchTypeSeries",
  season: "searchTypeSeason",
  episode: "searchTypeEpisode",
  collection: "searchTypeCollection",
  image: "searchTypeImage",
  other: "searchTypeOther",
} as const;
const orders = {
  recent: "recentFirst",
  oldest: "oldestFirst",
  title: "titleOrder",
  titleDescending: "titleOrderDescending",
} as const satisfies Record<CatalogueSort, string>;
const sortChoices = ["oldest", "title", "titleDescending"] as const;

type Filters = {
  choices: Partial<Record<Choice, FilterOption[]>>;
  from: string;
  to: string;
};
const emptyFilters: Filters = {
  choices: {},
  from: "",
  to: "",
};
const choiceId = (filters: Filters, field: Choice) =>
  filters.choices[field]?.[0]?.id;
const fieldsFor = (scope: Scope): readonly Field[] =>
  scope === "video"
    ? videoFields
    : scope === "channels"
      ? channelFields
      : [...videoFields, ...channelFields];
const isSet = (filters: Filters, field: Field) =>
  field === "year"
    ? Boolean(filters.from || filters.to)
    : Boolean(filters.choices[field]?.length);
const clearField = (filters: Filters, field: Field): Filters =>
  field === "year"
    ? { ...filters, from: "", to: "" }
    : { ...filters, choices: { ...filters.choices, [field]: [] } };

const validYear = (value: string) => !value || /^[1-9]\d{3}$/.test(value);
function yearProblem(from: string, to: string) {
  if (!validYear(from)) return "from";
  if (!validYear(to)) return "to";
  if (from && to && Number(from) > Number(to)) return "from";
  return undefined;
}

function useOptionTitle() {
  const { t, i18n } = useTranslation();
  return (field: Choice, option: FilterOption) => {
    if (option.contentKind) return t(typeLabels[option.contentKind]);
    if (field === "sort") {
      const sort = sortChoices.find((value) => value === option.id) ?? "recent";
      return t(orders[sort]);
    }
    if (field === "audio" || field === "language") {
      if (/^no[ _]lang$/i.test(option.title)) return t("unspecifiedLanguage");
      if (
        /^[a-z]{2,3}$/i.test(option.title) &&
        typeof Intl.DisplayNames === "function"
      ) {
        return (
          new Intl.DisplayNames(i18n.language, { type: "language" }).of(
            option.title,
          ) ?? option.title
        );
      }
    }
    return option.title;
  };
}

function useYearLabel() {
  const { t } = useTranslation();
  return (from: string, to: string) => {
    if (!from && !to) return undefined;
    if (from && from === to) return from;
    if (from && to && /0$/.test(from) && Number(to) === Number(from) + 9)
      return t("decade", { decade: from });
    if (from && to) return `${from}–${to}`;
    return from ? t("yearSince", { year: from }) : t("yearUntil", { year: to });
  };
}

/** Describes a field's current value, or undefined while it is unset. */
function useFieldValue() {
  const { t } = useTranslation();
  const optionTitle = useOptionTitle();
  const yearLabel = useYearLabel();
  return (filters: Filters, field: Field) => {
    if (field === "year") return yearLabel(filters.from, filters.to);
    const selected = filters.choices[field] ?? [];
    if (selected.length > 2)
      return t("selectedFilterValues", { count: selected.length });
    if (!selected.length) return undefined;
    return selected.map((option) => optionTitle(field, option)).join(", ");
  };
}

function useFieldOptions(
  field: Choice,
  provider: Provider,
  enabled = true,
): {
  data?: FilterOption[];
  isPending: boolean;
  error: unknown;
  refetch: () => unknown;
} {
  const options = useQuery({
    queryKey:
      field === "genre" ? ["catalogue-genres"] : ["search-options", field],
    staleTime: 30 * 60_000,
    enabled: enabled && field !== "sort" && field !== "group",
    queryFn: ({ signal }) => {
      if (field === "sort" || field === "group") return [];
      if (field === "audio" || field === "streamQuality")
        return provider.channelOptions(
          field === "audio" ? "language" : "quality",
          signal,
        );
      return provider.catalogueOptions(field, signal);
    },
  });
  const groups = useQuery({
    queryKey: channelsKey,
    queryFn: ({ signal }) => provider.channels(signal),
    select: (data) => data.groups,
    staleTime: 45_000,
    enabled: enabled && field === "group",
  });
  return field === "group" ? groups : options;
}

/** A radio dot or checkbox that keeps every option the same width. */
function OptionMark({ multiple }: { multiple: boolean }) {
  return (
    <span
      className={cx(styles.optionMark, multiple && styles.optionMarkMultiple)}
      aria-hidden="true"
    >
      <Check size={13} strokeWidth={3.2} />
    </span>
  );
}

function PickerShell({
  field,
  note,
  onClose,
  children,
}: {
  field: Field;
  note?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t(labels[field])}>
      <div className={styles.searchFilterHead}>
        <h2>
          {t(labels[field])}
          {note && (
            <small className={styles.searchFilterNote} role="status">
              {note}
            </small>
          )}
        </h2>
        <Action
          focusId="search-picker-done"
          tone="primary"
          onClick={onClose}
          onDown={() => focusElement("search-picker-any")}
        >
          <Check size={17} aria-hidden="true" />
          {t("done")}
        </Action>
      </div>
      {children}
    </div>
  );
}

function FilterPicker({
  field,
  selected,
  provider,
  onSelect,
  onClose,
}: {
  field: Choice;
  selected: FilterOption[];
  provider: Provider;
  onSelect: (option?: FilterOption) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const optionTitle = useOptionTitle();
  const lookup = useFieldOptions(field, provider);
  const choices =
    field === "sort"
      ? sortChoices.map((id) => ({ id, title: t(orders[id]) }))
      : (lookup.data ?? [])
          .slice()
          .sort((a, b) =>
            optionTitle(field, a).localeCompare(optionTitle(field, b)),
          );
  const multiple = field === "genre";
  const firstOption = useRef(
    selected[0] ? `search-option-${selected[0].id}` : "search-picker-any",
  );
  useEffect(() => {
    focusElement(firstOption.current, "search-picker-any");
  }, []);
  return (
    <PickerShell
      field={field}
      note={
        multiple && selected.length
          ? t("selectedFilterValues", { count: selected.length })
          : undefined
      }
      onClose={onClose}
    >
      <div className={styles.searchOptions}>
        <Chip
          focusId="search-picker-any"
          selected={selected.length === 0}
          onClick={() => onSelect()}
          onUp={() => focusElement("search-picker-done")}
        >
          <OptionMark multiple={false} />
          {t(field === "sort" ? "recentFirst" : "anyFilterValue")}
        </Chip>
        {choices.map((option) => (
          <Chip
            key={option.id}
            focusId={`search-option-${option.id}`}
            selected={selected.some(({ id }) => id === option.id)}
            onClick={() => onSelect(option)}
          >
            <OptionMark multiple={multiple} />
            {optionTitle(field, option)}
          </Chip>
        ))}
      </div>
      {field !== "sort" &&
        (lookup.isPending || lookup.error || !choices.length) && (
          <Status
            focusId="search-option-retry"
            loading={lookup.isPending}
            error={lookup.error}
            text={
              !lookup.isPending && !lookup.error
                ? t("noFilterOptions")
                : undefined
            }
            retry={lookup.error ? () => void lookup.refetch() : undefined}
          />
        )}
    </PickerShell>
  );
}

function YearPicker({
  from,
  to,
  onSelect,
  onClose,
}: {
  from: string;
  to: string;
  onSelect: (from: string, to: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const yearLabel = useYearLabel();
  const [custom, setCustom] = useState({ from, to });
  const [problem, setProblem] = useState<"from" | "to">();
  const year = new Date().getFullYear();
  const decade = Math.floor(year / 10) * 10;
  const presets = [
    { from: String(year), to: String(year) },
    { from: String(year - 1), to: String(year - 1) },
    ...Array.from({ length: (decade - 1960) / 10 + 1 }, (_, index) => {
      const start = decade - index * 10;
      return { from: String(start), to: String(start + 9) };
    }),
    { from: "", to: "1959" },
  ];
  const presetId = (range: { from: string; to: string }) =>
    `search-year-${range.from || "min"}-${range.to || "max"}`;
  const current = presets.find(
    (range) => range.from === from && range.to === to,
  );
  const initial = useRef(
    current
      ? presetId(current)
      : from || to
        ? "search-filter-from"
        : "search-picker-any",
  );
  useEffect(() => {
    focusElement(initial.current, "search-picker-any");
  }, []);
  const apply = () => {
    const next = { from: custom.from.trim(), to: custom.to.trim() };
    const invalid = yearProblem(next.from, next.to);
    if (invalid) {
      setProblem(invalid);
      focusElement(`search-filter-${invalid}`);
      return;
    }
    onSelect(next.from, next.to);
  };
  const input = (field: "from" | "to") => (
    <label className={styles.searchFilterInput}>
      <span>{t(field === "from" ? "yearFrom" : "yearTo")}</span>
      <FocusInput
        focusId={`search-filter-${field}`}
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="done"
        placeholder={field === "from" ? "1990" : String(year)}
        maxLength={4}
        value={custom[field]}
        aria-invalid={problem === field ? true : undefined}
        aria-describedby={problem === field ? "search-year-error" : undefined}
        onChange={(event) => {
          setProblem(undefined);
          setCustom({
            ...custom,
            [field]: event.target.value.replace(/\D/g, ""),
          });
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            apply();
          }
        }}
      />
    </label>
  );
  return (
    <PickerShell field="year" onClose={onClose}>
      <div className={styles.searchOptions}>
        <Chip
          focusId="search-picker-any"
          selected={!from && !to}
          onClick={() => onSelect("", "")}
          onUp={() => focusElement("search-picker-done")}
        >
          <OptionMark multiple={false} />
          {t("anyFilterValue")}
        </Chip>
        {presets.map((range) => (
          <Chip
            key={presetId(range)}
            focusId={presetId(range)}
            selected={range === current}
            onClick={() => onSelect(range.from, range.to)}
          >
            <OptionMark multiple={false} />
            {yearLabel(range.from, range.to)}
          </Chip>
        ))}
      </div>
      <div className={styles.searchYearCustom}>
        <h3>{t("customYears")}</h3>
        <div className={styles.searchYearFields}>
          {input("from")}
          {input("to")}
          <Action focusId="search-year-apply" onClick={apply}>
            {t("setYears")}
          </Action>
        </div>
        {problem && (
          <p
            id="search-year-error"
            role="alert"
            className={styles.searchFilterError}
          >
            {t("searchYearError")}
          </p>
        )}
      </div>
    </PickerShell>
  );
}

function SearchFilters({
  filters,
  onChange,
  scope,
  provider,
  onClose,
}: {
  filters: Filters;
  onChange: Dispatch<SetStateAction<Filters>>;
  scope: Scope;
  provider: Provider;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const fieldValue = useFieldValue();
  const [picker, setPicker] = useState<Field>();
  const [restore, setRestore] = useState<Field>();
  const firstField =
    scope === "channels" ? "search-filter-group" : "search-filter-type";
  const opening = useRef(firstField);
  useEffect(() => {
    focusElement(opening.current);
  }, []);
  useEffect(() => {
    if (!picker && restore) focusElement(`search-filter-${restore}`);
  }, [picker, restore]);
  const closePicker = () => {
    setRestore(picker);
    setPicker(undefined);
  };
  useEffect(() => {
    const back = (event: Event) => {
      event.preventDefault();
      if (!picker) onClose();
      else {
        setRestore(picker);
        setPicker(undefined);
      }
    };
    window.addEventListener("rodnoe-section-back", back);
    return () => window.removeEventListener("rodnoe-section-back", back);
  }, [onClose, picker]);
  const select = (field: Choice, option?: FilterOption) => {
    onChange((current) => {
      const previous = current.choices[field] ?? [];
      const selected = !option
        ? []
        : field !== "genre"
          ? [option]
          : previous.some(({ id }) => id === option.id)
            ? previous.filter(({ id }) => id !== option.id)
            : [...previous, option];
      return {
        ...current,
        choices: { ...current.choices, [field]: selected },
      };
    });
    if (field !== "genre" || !option) closePicker();
  };
  const fields = fieldsFor(scope);
  const activeCount = fields.filter((field) => isSet(filters, field)).length;
  const tile = (field: Field) => {
    const value = fieldValue(filters, field);
    return (
      <FocusButton
        key={field}
        focusId={`search-filter-${field}`}
        className={styles.searchChoice}
        data-active={value ? "true" : undefined}
        onClick={() => setPicker(field)}
      >
        <span>
          <strong>{t(labels[field])}</strong>
          <small>
            {value ?? t(field === "sort" ? "recentFirst" : "anyFilterValue")}
          </small>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </FocusButton>
    );
  };
  return (
    <section
      id="search-filters"
      className={styles.searchFilters}
      aria-label={t("filters")}
    >
      {picker === "year" ? (
        <YearPicker
          from={filters.from}
          to={filters.to}
          onSelect={(from, to) => {
            onChange((current) => ({ ...current, from, to }));
            closePicker();
          }}
          onClose={closePicker}
        />
      ) : picker ? (
        <FilterPicker
          field={picker}
          selected={filters.choices[picker] ?? []}
          provider={provider}
          onSelect={(option) => select(picker, option)}
          onClose={closePicker}
        />
      ) : (
        <>
          <div className={styles.searchFilterHead}>
            <h2>
              {t("filters")}
              <small className={styles.searchFilterNote}>
                {t("filtersApplyInstantly")}
              </small>
            </h2>
            <div className={styles.searchFilterActions}>
              {activeCount > 0 && (
                <Action
                  focusId="search-filters-reset"
                  tone="plain"
                  onClick={() => {
                    onChange(emptyFilters);
                    focusElement(firstField);
                  }}
                >
                  {t("resetFilters")}
                </Action>
              )}
              <Action
                focusId="search-filters-done"
                tone="primary"
                onClick={onClose}
              >
                <Check size={17} aria-hidden="true" />
                {t("showResults")}
              </Action>
            </div>
          </div>
          {scope !== "channels" && (
            <section aria-label={t("videoFilters")}>
              <h3>{t("videoFilters")}</h3>
              <div className={styles.searchFilterGrid}>
                {videoFields.map(tile)}
              </div>
            </section>
          )}
          {scope !== "video" && (
            <section aria-label={t("channelFilters")}>
              <h3>{t("channelFilters")}</h3>
              <div className={styles.searchFilterGrid}>
                {channelFields.map(tile)}
              </div>
            </section>
          )}
        </>
      )}
    </section>
  );
}

/** Applied filters as removable chips, so they stay visible without the panel. */
function ActiveFilters({
  filters,
  scope,
  onChange,
}: {
  filters: Filters;
  scope: Scope;
  onChange: (filters: Filters, focus: string) => void;
}) {
  const { t } = useTranslation();
  const fieldValue = useFieldValue();
  const active = fieldsFor(scope).filter((field) => isSet(filters, field));
  if (!active.length) return null;
  return (
    <>
      <span className={styles.toolbarSplit} />
      <ChipGroup label={t("activeFilters")}>
        {active.map((field, index) => {
          const name = `${t(labels[field])}: ${fieldValue(filters, field)}`;
          const next = active[index + 1] ?? active[index - 1];
          return (
            <FocusButton
              key={field}
              focusId={`search-active-${field}`}
              className={cx(styles.chip, styles.activeFilter)}
              aria-label={t("removeFilter", { filter: name })}
              title={t("removeFilter", { filter: name })}
              onClick={() =>
                onChange(
                  clearField(filters, field),
                  next ? `search-active-${next}` : "search-filters-toggle",
                )
              }
            >
              <span className={styles.activeFilterName}>
                {t(labels[field])}
              </span>
              <span className={styles.activeFilterValue}>
                {fieldValue(filters, field)}
              </span>
              <X size={15} className={styles.iconAfter} aria-hidden="true" />
            </FocusButton>
          );
        })}
        {active.length > 1 && (
          <Action
            focusId="search-active-clear"
            tone="plain"
            onClick={() => onChange(emptyFilters, "search-filters-toggle")}
          >
            {t("clearAllFilters")}
          </Action>
        )}
      </ChipGroup>
    </>
  );
}

/** One-press starting points, so browsing never requires the on-screen keyboard. */
function SearchShortcuts({
  provider,
  scope,
  onPick,
}: {
  provider: Provider;
  scope: Scope;
  onPick: (field: Choice, option: FilterOption) => void;
}) {
  const { t } = useTranslation();
  const optionTitle = useOptionTitle();
  const video = scope !== "channels";
  const types = useFieldOptions("type", provider, video);
  const genres = useFieldOptions("genre", provider, video);
  const groups = useFieldOptions("group", provider, scope === "all");
  const rows: { field: Choice; title: string; options: FilterOption[] }[] = [
    {
      field: "type",
      title: t("browseByType"),
      options: (types.data ?? []).filter(
        (option) => option.contentKind !== "image",
      ),
    },
    {
      field: "genre",
      title: t("browseByGenre"),
      options: (genres.data ?? [])
        .slice()
        .sort((a, b) => a.title.localeCompare(b.title)),
    },
    {
      field: "group",
      title: t("browseChannelGroups"),
      options: scope === "all" ? (groups.data ?? []) : [],
    },
  ];
  return (
    <div className={styles.searchShortcuts}>
      {rows
        .filter((row) => video && row.options.length > 0)
        .map((row) => (
          <section key={row.field} aria-label={row.title}>
            <h2>{row.title}</h2>
            <ChipGroup label={row.title}>
              {row.options.map((option) => (
                <Chip
                  key={option.id}
                  focusId={`search-quick-${row.field}-${option.id}`}
                  onClick={() => onPick(row.field, option)}
                >
                  {optionTitle(row.field, option)}
                </Chip>
              ))}
            </ChipGroup>
          </section>
        ))}
    </div>
  );
}

const channelResultPageSize = 12;

function ChannelResults({
  provider,
  term,
  group,
  languageId,
  qualityId,
  compact,
}: ChannelFilters & {
  provider: Provider;
  term: string;
  group?: string;
  compact: boolean;
}) {
  const { t } = useTranslation();
  const [limit, setLimit] = useState(channelResultPageSize);
  const [nextFocus, setNextFocus] = useState<string>();
  const query = useQuery({
    queryKey:
      languageId || qualityId
        ? [...channelsKey, { languageId, qualityId }]
        : channelsKey,
    queryFn: ({ signal }) =>
      provider.channels(signal, { languageId, qualityId }),
    staleTime: 45_000,
  });
  const items = (query.data?.channels ?? []).filter(
    (channel) =>
      (!group || channel.groupId?.split(",").includes(group)) &&
      (channel.title.toLocaleLowerCase().includes(term) ||
        String(channel.number) === term),
  );
  useEffect(() => {
    if (nextFocus) focusElement(nextFocus, "search-channels-more");
  }, [nextFocus]);
  const loadMore = () => {
    const next = items[limit];
    if (!next) return;
    setLimit(limit + channelResultPageSize);
    setNextFocus(`search-channel-${next.id}`);
  };
  const append =
    items.length > limit
      ? () => setLimit(limit + channelResultPageSize)
      : undefined;
  if (compact && !query.error && items.length === 0) return null;
  const cards = items
    .slice(0, limit)
    .map((channel) => (
      <ChannelCard
        key={channel.id}
        channel={channel}
        id={`search-channel-${channel.id}`}
        onClick={() => openChannel(channel, `search-channel-${channel.id}`)}
      />
    ));
  const more = append && (
    <Action
      focusId="search-channels-more"
      className={compact ? undefined : styles.loadMore}
      tone={compact ? "plain" : "secondary"}
      onClick={loadMore}
      onDown={loadMore}
    >
      {t("moreResults")}
    </Action>
  );
  if (compact && !query.error)
    return (
      <Row title={t("searchChannels")} extra={more} onEndFocus={append}>
        {cards}
      </Row>
    );
  return (
    <section aria-label={t("searchChannels")}>
      <h2 className={styles.sectionTitle}>
        {t("searchChannels")}
        {!query.isPending && items.length > 0 && (
          <span className={styles.pageCount}>
            {t("channelsCount", { count: items.length })}
          </span>
        )}
      </h2>
      {query.isPending ? (
        <Skeleton grid count={3} />
      ) : query.error || !items.length ? (
        <Status
          focusId="search-channels-retry"
          text={query.error ? undefined : t("noSearchResults")}
          error={query.error}
          retry={query.error ? () => void query.refetch() : undefined}
        />
      ) : (
        <CardGrid onEndFocus={append}>{cards}</CardGrid>
      )}
      {more}
    </section>
  );
}

export function Search({ provider }: { provider: Provider }) {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const [debounced, setDebounced] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState(emptyFilters);
  const [nextFocus, setNextFocus] = useState<{ id: string }>();
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value.trim()), 300);
    return () => clearTimeout(timer);
  }, [value]);
  useEffect(() => {
    if (nextFocus) focusElement(nextFocus.id, "search-filters-toggle");
  }, [nextFocus]);
  const word = Array.from(debounced).length >= 3 ? debounced : undefined;
  const genreIds = filters.choices.genre?.map(({ id }) => id).sort();
  const sort = sortChoices.find(
    (option) => option === choiceId(filters, "sort"),
  );
  const video: CatalogueQuery = {
    search: word,
    typeId: choiceId(filters, "type"),
    genreIds: genreIds?.length ? genreIds : undefined,
    countryId: choiceId(filters, "country"),
    languageId: choiceId(filters, "language"),
    qualityId: choiceId(filters, "quality"),
    yearFrom: filters.from ? Number(filters.from) : undefined,
    yearTo: filters.to ? Number(filters.to) : undefined,
    sort,
  };
  const channel = {
    group: choiceId(filters, "group"),
    languageId: choiceId(filters, "audio"),
    qualityId: choiceId(filters, "streamQuality"),
  };
  const videoApplied = videoFields.filter((field) =>
    isSet(filters, field),
  ).length;
  const channelsApplied = Object.values(channel).filter(Boolean).length;
  const active = fieldsFor(scope).filter((field) =>
    isSet(filters, field),
  ).length;
  const showVideo =
    scope !== "channels" &&
    (word || (!debounced && (scope === "video" || videoApplied > 0)));
  const showChannels =
    scope !== "video" &&
    (scope === "channels" || debounced || channelsApplied > 0);
  const idle = !open && !debounced && !value && active === 0;
  const closeFilters = () => {
    setOpen(false);
    setNextFocus({ id: "search-filters-toggle" });
  };
  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1>{t("search")}</h1>
      </div>
      <form
        className={styles.searchBar}
        data-scroll-start
        onSubmit={(event) => {
          event.preventDefault();
          setDebounced(value.trim());
        }}
      >
        <label className={styles.searchField}>
          <span className={styles.srOnly}>{t("query")}</span>
          <SearchIcon size={22} aria-hidden="true" />
          <FocusInput
            focusId="search-entry"
            type="search"
            enterKeyHint="search"
            placeholder={t("query")}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            maxLength={50}
          />
        </label>
        {value && (
          <Action
            focusId="search-clear"
            round
            aria-label={t("clearSearch")}
            title={t("clearSearch")}
            onClick={() => {
              setValue("");
              setDebounced("");
              focusElement("search-entry");
            }}
          >
            <X size={20} aria-hidden="true" />
          </Action>
        )}
        <Action
          focusId="search-filters-toggle"
          className={styles.searchFiltersToggle}
          data-active={active ? "true" : undefined}
          aria-expanded={open}
          aria-controls={open ? "search-filters" : undefined}
          aria-label={active ? t("filtersCount", { count: active }) : undefined}
          onClick={() => {
            if (open) closeFilters();
            else setOpen(true);
          }}
        >
          <SlidersHorizontal size={18} aria-hidden="true" />
          {t("filters")}
          {active > 0 && (
            <span className={styles.countBadge} aria-hidden="true">
              {active}
            </span>
          )}
        </Action>
      </form>
      <div className={cx(styles.toolbar, styles.searchToolbar)}>
        <ChipGroup label={t("searchScope")} scrollStart>
          {scopeChoices.map((value) => (
            <Chip
              key={value}
              focusId={`search-scope-${value}`}
              selected={scope === value}
              onClick={() => setScope(value)}
            >
              {t(scopes[value])}
            </Chip>
          ))}
        </ChipGroup>
        {!open && (
          <ActiveFilters
            filters={filters}
            scope={scope}
            onChange={(next, focus) => {
              setFilters(next);
              setNextFocus({ id: focus });
            }}
          />
        )}
      </div>
      {open && (
        <SearchFilters
          provider={provider}
          scope={scope}
          filters={filters}
          onChange={setFilters}
          onClose={closeFilters}
        />
      )}
      {scope !== "channels" &&
        !word &&
        (debounced || (!showVideo && !showChannels && !open)) && (
          <p className={styles.hint}>
            {t("queryHint")}
            {scope === "all" && ` ${t("queryHintChannels")}`}
          </p>
        )}
      {idle && (
        <SearchShortcuts
          provider={provider}
          scope={scope}
          onPick={(field, option) => {
            setFilters({
              ...emptyFilters,
              choices: { [field]: [option] },
            });
            setNextFocus({ id: `search-active-${field}` });
          }}
        />
      )}
      {showChannels && (
        <ChannelResults
          key={JSON.stringify([debounced, channel])}
          provider={provider}
          term={debounced.toLocaleLowerCase()}
          compact={Boolean(showVideo)}
          {...channel}
        />
      )}
      {showVideo && (
        <section aria-label={t("videoResults")}>
          <h2 className={styles.sectionTitle}>{t("videoResults")}</h2>
          <Catalogue
            key={JSON.stringify(video)}
            provider={provider}
            filters={video}
          />
        </section>
      )}
    </div>
  );
}
