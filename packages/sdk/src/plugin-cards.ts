export type PluginCardText =
	| string
	| ({ source: 'input' | 'result'; field: string } & (
			| { property?: string; format?: 'timestamp' | 'yesNo'; count?: never }
			| { property?: never; format?: never; count: true }
	  ));
export type PluginCardItem<Text extends PluginCardText = PluginCardText> = { label: string; value?: Text };
export type PluginCardCell<Text extends PluginCardText = PluginCardText> = {
	text: Text;
	tone?: 'neutral' | 'muted' | 'accent' | 'positive' | 'warning' | 'negative';
};
type ResolvedMatrix = { kind: 'matrix'; lines: string[] } & (
	| { panelRows: number; panelColumns: number }
	| { panelRows?: never; panelColumns?: never }
);
type ItemKind = 'fields' | 'metrics' | 'list' | 'steps';

export type PluginCardColumnType = 'text' | 'timestamp' | 'number' | 'boolean';

/** Bind an approved scalar property of a result row, with at most one child lookup. */
export type PluginCardCollectionColumn = {
	label: string;
	property: string;
	type: PluginCardColumnType;
	optional?: boolean;
} & ({ child?: never; fallbackChild?: never } | { child: string; fallbackChild?: string });

/** Convert one declared column before sorting or applying a window. */
export type PluginCardCollectionCellTransform = { column: number } & (
	| { kind: 'scale'; factor: number }
	| { kind: 'unixTime'; unit: 'seconds' | 'milliseconds' }
);

/** Transform up to 2,000 result rows before the card's display limit. */
export type PluginCardCollectionTransform = {
	/** Read an object of equal-length arrays named by the declared columns. */
	rows?: 'parallel';
	/** Sort by a required timestamp column after cell conversions. Indices are zero-based. */
	sort?: { column: number; direction: 'asc' | 'desc' };
	window?: { position: 'head' | 'tail'; count: number };
	cells?: PluginCardCollectionCellTransform[];
};

/** Resolve a bounded result collection into existing card blocks. */
export type PluginCardCollection = {
	kind: 'collection';
	source: 'result';
	/** Maximum rows to display, from 1 to 20. */
	limit: number;
	transform?: PluginCardCollectionTransform;
} & (
	| {
			field: string;
			/** Top-level result field that reports further results as a boolean. */
			hasMoreField?: string;
	  }
	/** Omit field only for a native read that declares the collection at its root. */
	| { field?: never; hasMoreField?: never }
) &
	(
		| { layout: 'table'; columns: PluginCardCollectionColumn[] }
		| {
				layout: 'fields' | 'list' | 'steps';
				columns: [PluginCardCollectionColumn & { type: 'text'; optional?: false }, PluginCardCollectionColumn?];
		  }
	);

type NamedCollection = Extract<PluginCardCollection, { field: string }>;

type PluginCardTable<Text extends PluginCardText> = {
	kind: 'table';
	columns: string[];
	rows: Text[][];
} & ([Text] extends [string] ? { columnTypes?: PluginCardColumnType[] } : { columnTypes?: never });

export type PluginCardBlock<
	Text extends PluginCardText = PluginCardText,
	Collection extends PluginCardCollection = NamedCollection,
> =
	| { kind: 'text'; text: Text }
	| { kind: ItemKind; items: PluginCardItem<Text>[] }
	| PluginCardTable<Text>
	| { kind: 'grid'; columns: number; cells: PluginCardCell<Text>[] }
	| ([Text] extends [string] ? ResolvedMatrix : { kind: 'matrix'; field: 'lines' } | Collection);

export type PluginCardView = 'line' | 'area' | 'bar' | 'sparkline' | 'comparison' | 'donut' | 'progress' | 'table';

/** Bind a unit to a result string, with at most one child lookup. */
export type PluginCardUnitBinding = {
	source: 'result';
	field: string;
	property?: string;
	format?: never;
	count?: never;
};
type PluginCardUnit = string | PluginCardUnitBinding;

/** Render a bounded table or a table-layout result collection. */
export type PluginCardVisualization<Unit extends PluginCardUnit = PluginCardUnit> = {
	/** At least one unique view in display order. The first view opens by default. */
	views: PluginCardView[];
	/** Distinct zero-based column indices in the card's table. */
	labelColumn: number;
	valueColumn: number;
	seriesColumn?: number;
	/** Plain text up to 24 characters, or a result binding in the authored card. */
	unit?: Unit;
	/** Positive target, required for progress. */
	goal?: number;
	/** Unique trailing row counts per series, bounded by the table or collection limit. */
	ranges?: number[];
	/** Omit to detect time labels automatically. */
	xAxis?: 'time' | 'category';
	/** Positive safe integer milliseconds. Use with a time axis or automatic detection. */
	gapAfterMs?: number;
} & (
	| { summary: 'last' | 'sum'; showChange?: never }
	/** Show the latest reported value without a percentage comparison to the first row. */
	| { summary: 'last'; showChange: false }
);

export type PluginCardAction = 'refresh' | 'expand' | 'download' | 'artifact' | 'source';

/** Declare a Source destination on the approved HTTPS host for a read. */
export type PluginCardSourceLink = {
	host: string;
	/** Add 1–12 literal segments or fields from the top-level result. */
	path: (string | { field: string })[];
};

/** Optional read-card presentation. The host resolves action availability and authority. */
export type PluginReadCardOptions<Unit extends PluginCardUnit = PluginCardUnit> = {
	visualization?: PluginCardVisualization<Unit>;
	/** Include only when offering one or more distinct actions. */
	actions?: PluginCardAction[];
	/** Plain-text attribution on one line, up to 200 characters. */
	attribution?: string;
	/** Requires the source action. Server verifies the destination against the plugin's approved host. */
	sourceLink?: PluginCardSourceLink;
};

type Header<Text extends PluginCardText = PluginCardText> = {
	title: Text;
	subtitle?: Text;
	metadata?: Text;
	fallback: string;
} & ([Text] extends [string]
	? Omit<PluginReadCardOptions<string>, 'sourceLink'> & {
			sourceLink?: never;
			/** Trusted plugin name supplied by Server for exports. */
			exportSource?: string;
		}
	: PluginReadCardOptions & { exportSource?: never });
export type PluginCard<
	Text extends PluginCardText = PluginCardText,
	Collection extends PluginCardCollection = NamedCollection,
> = Header<Text> & {
	version: 1;
	template: keyof typeof pluginCards;
	blocks: PluginCardBlock<Text, Collection>[];
};

/** Cards for reviewed native source presentations may also bind a declared root collection. */
export type PluginSourceCard = PluginCard<PluginCardText, PluginCardCollection>;

function card(template: PluginCard['template'], header: Header, blocks: PluginCardBlock[]): PluginCard;
function card(template: PluginCard['template'], header: Header, blocks: PluginSourceCard['blocks']): PluginSourceCard;
function card(template: PluginCard['template'], header: Header, blocks: PluginSourceCard['blocks']): PluginSourceCard {
	return { ...header, version: 1, template, blocks };
}
type ItemsTemplate = 'record' | 'list' | 'metrics' | 'timeline' | 'agenda' | 'workflow';
const itemsCard =
	(template: ItemsTemplate, kind: ItemKind) =>
	(header: Header, items: PluginCardItem[]): PluginCard =>
		card(template, header, [{ kind, items }]);
const tableCard =
	(template: 'table' | 'comparison') =>
	(header: Header, columns: string[], rows: PluginCardText[][]): PluginCard =>
		card(template, header, [{ kind: 'table', columns, rows }]);
const gridCard =
	(template: 'gallery' | 'preview') =>
	(header: Header, columns: number, cells: PluginCardCell[]): PluginCard =>
		card(template, header, [{ kind: 'grid', columns, cells }]);

function customCard(header: Header, blocks: PluginCardBlock[]): PluginCard;
function customCard(header: Header, blocks: PluginSourceCard['blocks']): PluginSourceCard;
function customCard(header: Header, blocks: PluginSourceCard['blocks']): PluginSourceCard {
	return card('custom', header, blocks);
}

/** Use the verified grid dimensions and device label from the encoded-grid route. */
export const pluginMatrixPreview = (header: Omit<Header, 'metadata'>): PluginCard =>
	card('preview', { ...header, metadata: { source: 'result', field: 'label' } }, [{ kind: 'matrix', field: 'lines' }]);

/** Build plain package data. Bindings are resolved by Server when the operation is reviewed or read. */
export const pluginCards = {
	summary: (header: Header, text: PluginCardText): PluginCard => card('summary', header, [{ kind: 'text', text }]),
	record: itemsCard('record', 'fields'),
	list: itemsCard('list', 'list'),
	table: tableCard('table'),
	metrics: itemsCard('metrics', 'metrics'),
	timeline: itemsCard('timeline', 'steps'),
	agenda: itemsCard('agenda', 'fields'),
	gallery: gridCard('gallery'),
	comparison: tableCard('comparison'),
	workflow: itemsCard('workflow', 'steps'),
	preview: gridCard('preview'),
	custom: customCard,
};

export type PluginComposerOption = {
	/** For a Server-issued resource choice, return this opaque ID from the current review. */
	id: string;
	label: string;
	description?: string;
};
/** An all-day calendar date or a timed value with an explicit IANA time zone. */
export type PluginDateTimeValue =
	/** Calendar date in YYYY-MM-DD form. */
	| { date: string; dateTime?: never; timeZone?: never }
	/** Include an offset when the local time is ambiguous. */
	| { date?: never; dateTime: string; timeZone: string };

export type PluginComposerField = { key: string; label: string; required?: boolean } & (
	| { kind: 'text' | 'multiline'; maxLength?: number }
	| { kind: 'date' | 'time' | 'dateTime' }
	| {
			kind: 'single' | 'multiple' | 'resource' | 'visual';
			/** Package declarations supply static choices. Server can populate recent resource choices in a resolved review. */
			options: PluginComposerOption[];
	  }
);
export type PluginComposer = {
	version: 1;
	question?: string;
	/** Request a financial warning in Composer. This cannot reduce the operation's approval requirements. */
	financial?: true;
	action?: 'Send' | 'Publish' | 'Schedule' | 'Create' | 'Update' | 'Approve change';
	fields: PluginComposerField[];
};
type ReviewField = PluginComposerField &
	(
		| { kind: 'multiple'; value?: string[] }
		| { kind: 'dateTime'; value?: PluginDateTimeValue }
		| { kind: Exclude<PluginComposerField['kind'], 'multiple' | 'dateTime'>; value?: string }
	);

export type PluginComposerAnswerValue = string | string[] | PluginDateTimeValue;

/** Serialize structured feedback for an adjustment. Server validates the answers against the current review. */
export function pluginComposerFeedback(values: Record<string, PluginComposerAnswerValue>): string {
	return JSON.stringify({ values });
}

/** A resolved proposal. Collecting or revising values never authorizes a request. */
export type PluginReview = {
	version: 1;
	kind: 'plugin';
	revision: string;
	title: string;
	question: string;
	action: NonNullable<PluginComposer['action']> | 'Approve deletion' | 'Approve destructive change';
	fields: { label: string; value: string }[];
	body: string;
	card: PluginCard<string>;
	interaction: {
		version: 1;
		destructive: boolean;
		/** Server-resolved connection, product and optional card metadata. Render once beneath the preview. */
		footer?: string;
		/** Shown by Composer only when offering the decision. */
		warning?: string;
		incomplete?: true;
		fields: ReviewField[];
	};
};
