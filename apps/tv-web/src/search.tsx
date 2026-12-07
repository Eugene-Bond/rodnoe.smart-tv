import { useQuery } from "@tanstack/react-query";
import {
  Check,
  ChevronRight,
  Search as SearchIcon,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  ChannelCard,
  Chip,
  ChipGroup,
  FocusButton,
  FocusInput,
  Row,
  Skeleton,
  Status,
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
  sort: "sort",
  group: "channelGroups",
  audio: "channelAudio",
  streamQuality: "channelQuality",
} as const;
type Choice = keyof typeof labels;
const videoChoices = [
  "type",
  "genre",
  "country",
  "language",
  "quality",
  "sort",
] as const;
const channelChoices = ["group", "audio", "streamQuality"] as const;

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
  const options = useQuery({
    queryKey:
      field === "genre" ? ["catalogue-genres"] : ["search-options", field],
    staleTime: 30 * 60_000,
    enabled: field !== "sort" && field !== "group",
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
    enabled: field === "group",
  });
  const lookup = field === "group" ? groups : options;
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
  const focusOptions = () =>
    focusElement(firstOption.current, "search-picker-any");
  useEffect(() => {
    focusElement(firstOption.current, "search-picker-any");
  }, []);
  return (
    <div role="group" aria-label={t(labels[field])}>
      <div className={styles.searchFilterHead}>
        <h2>{t(labels[field])}</h2>
        <Action
          focusId="search-picker-done"
          onClick={onClose}
          onDown={focusOptions}
        >
          {t(multiple ? "done" : "back")}
        </Action>
      </div>
      <div className={styles.searchOptions}>
        <Chip
          focusId="search-picker-any"
          selected={selected.length === 0}
          onClick={() => onSelect()}
          onUp={() => focusElement("search-picker-done")}
        >
          <Check size={16} aria-hidden="true" />
          {t(field === "sort" ? "recentFirst" : "anyFilterValue")}
        </Chip>
        {choices.map((option) => (
          <Chip
            key={option.id}
            focusId={`search-option-${option.id}`}
            selected={selected.some(({ id }) => id === option.id)}
            onClick={() => onSelect(option)}
          >
            <Check size={16} aria-hidden="true" />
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
      {multiple && selected.length > 1 && (
        <p className={styles.searchSelectionCount} role="status">
          {t("selectedFilterValues", { count: selected.length })}
        </p>
      )}
    </div>
  );
}

function SearchFilters({
  draft,
  setDraft,
  scope,
  provider,
  onApply,
  onClose,
}: {
  draft: Filters;
  setDraft: (filters: Filters) => void;
  scope: Scope;
  provider: Provider;
  onApply: (filters: Filters) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const optionTitle = useOptionTitle();
  const [picker, setPicker] = useState<Choice>();
  const [restore, setRestore] = useState<Choice>();
  const [yearError, setYearError] = useState<"from" | "to">();
  useEffect(() => {
    focusElement(
      scope === "channels" ? "search-filter-group" : "search-filter-type",
    );
  }, [scope]);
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
    const previous = draft.choices[field] ?? [];
    const selected = !option
      ? []
      : field !== "genre"
        ? [option]
        : previous.some(({ id }) => id === option.id)
          ? previous.filter(({ id }) => id !== option.id)
          : [...previous, option];
    setDraft({ ...draft, choices: { ...draft.choices, [field]: selected } });
    if (field !== "genre") closePicker();
  };
  const choice = (field: Choice) => {
    const selected = draft.choices[field] ?? [];
    const value =
      selected.length > 1
        ? t("selectedFilterValues", { count: selected.length })
        : selected[0]
          ? optionTitle(field, selected[0])
          : t(field === "sort" ? "recentFirst" : "anyFilterValue");
    return (
      <FocusButton
        key={field}
        focusId={`search-filter-${field}`}
        className={styles.searchChoice}
        onClick={() => setPicker(field)}
      >
        <span>
          <strong>{t(labels[field])}</strong>
          <small>{value}</small>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </FocusButton>
    );
  };
  const yearField = (field: "from" | "to") => (
    <label className={styles.searchFilterInput}>
      <span>{t(field === "from" ? "yearFrom" : "yearTo")}</span>
      <FocusInput
        focusId={`search-filter-${field}`}
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        value={draft[field]}
        aria-invalid={yearError === field ? true : undefined}
        aria-describedby={yearError === field ? "search-year-error" : undefined}
        onChange={(event) => {
          setYearError(undefined);
          setDraft({ ...draft, [field]: event.target.value });
        }}
      />
    </label>
  );
  const apply = () => {
    if (scope === "channels") {
      onApply(draft);
      return;
    }
    const from = draft.from.trim();
    const to = draft.to.trim();
    const invalid =
      from && !/^[1-9]\d{3}$/.test(from)
        ? "from"
        : to && !/^[1-9]\d{3}$/.test(to)
          ? "to"
          : from && to && Number(from) > Number(to)
            ? "from"
            : undefined;
    if (invalid) {
      setYearError(invalid);
      focusElement(`search-filter-${invalid}`);
      return;
    }
    onApply({ ...draft, from, to });
  };
  return (
    <section
      id="search-filters"
      className={styles.searchFilters}
      aria-label={t("filters")}
    >
      {picker ? (
        <FilterPicker
          field={picker}
          selected={draft.choices[picker] ?? []}
          provider={provider}
          onSelect={(option) => select(picker, option)}
          onClose={closePicker}
        />
      ) : (
        <>
          <div className={styles.searchFilterActions}>
            <Action
              focusId="search-filters-apply"
              tone="primary"
              onClick={apply}
            >
              {t("applyFilters")}
            </Action>
            <Action
              focusId="search-filters-reset"
              onClick={() => onApply(emptyFilters)}
            >
              {t("resetFilters")}
            </Action>
          </div>
          {scope !== "channels" && (
            <section aria-label={t("videoFilters")}>
              <h2>{t("videoFilters")}</h2>
              <div className={styles.searchFilterGrid}>
                {videoChoices.map(choice)}
              </div>
              <div className={styles.searchFilterGrid}>
                {yearField("from")}
                {yearField("to")}
              </div>
              {yearError && (
                <p
                  id="search-year-error"
                  role="alert"
                  className={styles.searchFilterError}
                >
                  {t("searchYearError")}
                </p>
              )}
            </section>
          )}
          {scope !== "video" && (
            <section aria-label={t("channelFilters")}>
              <h2>{t("channelFilters")}</h2>
              <div className={styles.searchFilterGrid}>
                {channelChoices.map(choice)}
              </div>
            </section>
          )}
        </>
      )}
    </section>
  );
}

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
  const [limit, setLimit] = useState(12);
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
    setLimit(limit + 12);
    setNextFocus(`search-channel-${next.id}`);
  };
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
  const more = items.length > limit && (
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
      <Row title={t("searchChannels")} extra={more}>
        {cards}
      </Row>
    );
  return (
    <section aria-label={t("searchChannels")}>
      <h2 className={styles.sectionTitle}>{t("searchChannels")}</h2>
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
        <div className={styles.grid}>{cards}</div>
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
  const [applied, setApplied] = useState(emptyFilters);
  const [draft, setDraft] = useState(emptyFilters);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value.trim()), 300);
    return () => clearTimeout(timer);
  }, [value]);
  const word = Array.from(debounced).length >= 3 ? debounced : undefined;
  const genreIds = applied.choices.genre?.map(({ id }) => id).sort();
  const sort = sortChoices.find(
    (option) => option === choiceId(applied, "sort"),
  );
  const video: CatalogueQuery = {
    search: word,
    typeId: choiceId(applied, "type"),
    genreIds: genreIds?.length ? genreIds : undefined,
    countryId: choiceId(applied, "country"),
    languageId: choiceId(applied, "language"),
    qualityId: choiceId(applied, "quality"),
    yearFrom: applied.from ? Number(applied.from) : undefined,
    yearTo: applied.to ? Number(applied.to) : undefined,
    sort,
  };
  const channel = {
    group: choiceId(applied, "group"),
    languageId: choiceId(applied, "audio"),
    qualityId: choiceId(applied, "streamQuality"),
  };
  const videoApplied = Object.entries(video).filter(
    ([field, value]) => field !== "search" && value !== undefined,
  ).length;
  const channelsApplied = Object.values(channel).filter(Boolean).length;
  const active =
    (scope === "channels" ? 0 : videoApplied) +
    (scope === "video" ? 0 : channelsApplied);
  const showVideo =
    scope !== "channels" &&
    (word || (!debounced && (scope === "video" || videoApplied > 0)));
  const showChannels =
    scope !== "video" &&
    (scope === "channels" || debounced || channelsApplied > 0);
  const closeFilters = () => {
    setOpen(false);
    focusElement("search-filters-toggle");
  };
  const apply = (filters: Filters) => {
    setApplied(filters);
    closeFilters();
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
          aria-expanded={open}
          aria-controls={open ? "search-filters" : undefined}
          onClick={() => {
            setDraft(applied);
            setOpen(!open);
          }}
        >
          <SlidersHorizontal size={18} aria-hidden="true" />
          {active ? t("filtersCount", { count: active }) : t("filters")}
        </Action>
      </form>
      <ChipGroup
        label={t("searchScope")}
        className={styles.searchScopes}
        scrollStart
      >
        {scopeChoices.map((value) => (
          <Chip
            key={value}
            focusId={`search-scope-${value}`}
            selected={scope === value}
            onClick={() => {
              if (value !== scope) setDraft(applied);
              setScope(value);
            }}
          >
            {t(scopes[value])}
          </Chip>
        ))}
      </ChipGroup>
      {open && (
        <SearchFilters
          key={scope}
          provider={provider}
          scope={scope}
          draft={draft}
          setDraft={setDraft}
          onApply={apply}
          onClose={closeFilters}
        />
      )}
      {scope !== "channels" &&
        !word &&
        (debounced || (!showVideo && !showChannels && !open)) && (
          <p className={styles.hint}>{t("queryHint")}</p>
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
