export type ConnectorCardText =
	| string
	| ({ source: 'input' | 'result'; field: string } & (
			| { property?: string; format?: 'timestamp' | 'yesNo'; count?: never }
			| { property?: never; format?: never; count: true }
	  ));
export type ConnectorCardItem<Text extends ConnectorCardText = ConnectorCardText> = { label: string; value?: Text };
export type ConnectorCardCell<Text extends ConnectorCardText = ConnectorCardText> = {
	text: Text;
	tone?: 'neutral' | 'muted' | 'accent' | 'positive' | 'warning' | 'negative';
};
type ResolvedMatrix = { kind: 'matrix'; lines: string[] } & (
	| { panelRows: number; panelColumns: number }
	| { panelRows?: never; panelColumns?: never }
);
type ItemKind = 'fields' | 'metrics' | 'list' | 'steps';
export type ConnectorCardBlock<Text extends ConnectorCardText = ConnectorCardText> =
	| { kind: 'text'; text: Text }
	| { kind: ItemKind; items: ConnectorCardItem<Text>[] }
	| { kind: 'table'; columns: string[]; rows: Text[][] }
	| { kind: 'grid'; columns: number; cells: ConnectorCardCell<Text>[] }
	| ([Text] extends [string] ? ResolvedMatrix : { kind: 'matrix'; field: 'lines' });

type Header<Text extends ConnectorCardText = ConnectorCardText> = {
	title: Text;
	subtitle?: Text;
	metadata?: Text;
	fallback: string;
};
export type ConnectorCard<Text extends ConnectorCardText = ConnectorCardText> = Header<Text> & {
	version: 1;
	template: keyof typeof connectorCards;
	blocks: ConnectorCardBlock<Text>[];
};

const card = (template: ConnectorCard['template'], header: Header, blocks: ConnectorCardBlock[]): ConnectorCard => ({
	...header,
	version: 1,
	template,
	blocks,
});
type ItemsTemplate = 'record' | 'list' | 'metrics' | 'timeline' | 'agenda' | 'workflow';
const itemsCard =
	(template: ItemsTemplate, kind: ItemKind) =>
	(header: Header, items: ConnectorCardItem[]): ConnectorCard =>
		card(template, header, [{ kind, items }]);
const tableCard =
	(template: 'table' | 'comparison') =>
	(header: Header, columns: string[], rows: ConnectorCardText[][]): ConnectorCard =>
		card(template, header, [{ kind: 'table', columns, rows }]);
const gridCard =
	(template: 'gallery' | 'preview') =>
	(header: Header, columns: number, cells: ConnectorCardCell[]): ConnectorCard =>
		card(template, header, [{ kind: 'grid', columns, cells }]);

/** Use the verified grid dimensions and device label from the encoded-grid route. */
export const connectorMatrixPreview = (header: Omit<Header, 'metadata'>): ConnectorCard =>
	card('preview', { ...header, metadata: { source: 'result', field: 'label' } }, [{ kind: 'matrix', field: 'lines' }]);

/** Build plain package data. Bindings are resolved by Server when the operation is reviewed or read. */
export const connectorCards = {
	summary: (header: Header, text: ConnectorCardText): ConnectorCard =>
		card('summary', header, [{ kind: 'text', text }]),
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
	custom: (header: Header, blocks: ConnectorCardBlock[]): ConnectorCard => card('custom', header, blocks),
};

export type ConnectorComposerOption = { id: string; label: string; description?: string };
export type ConnectorComposerField = { key: string; label: string; required?: boolean } & (
	| { kind: 'text' | 'multiline'; maxLength?: number }
	| { kind: 'date' | 'time' }
	| { kind: 'single' | 'multiple' | 'resource' | 'visual'; options: ConnectorComposerOption[] }
);
export type ConnectorComposer = {
	version: 1;
	question?: string;
	/** Request a financial warning in Composer. This cannot reduce the operation's approval requirements. */
	financial?: true;
	action?: 'Send' | 'Publish' | 'Schedule' | 'Create' | 'Update' | 'Approve change';
	fields: ConnectorComposerField[];
};
type ReviewField = ConnectorComposerField &
	(
		| { kind: 'multiple'; value?: string[] }
		| { kind: Exclude<ConnectorComposerField['kind'], 'multiple'>; value?: string }
	);

/** A resolved proposal. Collecting or revising values never authorizes a request. */
export type ConnectorReview = {
	version: 1;
	kind: 'connector';
	revision: string;
	title: string;
	question: string;
	action: NonNullable<ConnectorComposer['action']> | 'Approve deletion' | 'Approve destructive change';
	fields: { label: string; value: string }[];
	body: string;
	card: ConnectorCard<string>;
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
