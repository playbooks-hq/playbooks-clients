import type { Sade } from 'sade';
import { CliError } from 'src/services/cli-client';
import { reportError } from 'src/utils/cli-output';

// Sade 1.8 stores registered command paths and option labels here, but omits the tree from its types.
type CommandTree = Record<string, { options: [string, ...unknown[]][] } | string>;

function completionCases(cli: Sade, checkpointCommands: ReadonlySet<string>) {
	const { tree } = cli as Sade & { tree: CommandTree };
	const candidates = new Map<string, Set<string>>();
	const add = (prefix: string, word: string) => {
		if (!/^[a-zA-Z0-9_-]+$/.test(word)) return;
		if (!candidates.has(prefix)) candidates.set(prefix, new Set());
		candidates.get(prefix)!.add(word);
	};
	const globals = tree.__all__;
	for (const [path, entry] of Object.entries(tree)) {
		if (path.startsWith('__') || !/^[a-zA-Z0-9_ -]+$/.test(path)) continue;
		let prefix = '';
		for (const word of path.split(' ')) {
			add(prefix, word);
			prefix = prefix ? prefix + ' ' + word : word;
		}
		const command = typeof entry === 'string' ? tree[entry] : entry;
		if (typeof command === 'string') continue;
		for (const [label] of [...command.options, ...(typeof globals === 'string' ? [] : globals.options)]) {
			for (const flag of label.match(/--[a-zA-Z0-9-]+/g) || []) add(path, flag);
		}
		if (checkpointCommands.has(path)) add(path, '--version');
	}
	return Array.from(candidates, ([prefix, words]) => `    "${prefix}") candidates="${[...words].join(' ')}";;`).join(
		'\n',
	);
}

export const printCompletion = (shell: string, cli: Sade, checkpointCommands: ReadonlySet<string>) => {
	const cases = completionCases(cli, checkpointCommands);
	if (shell === 'bash')
		console.log(`_playbooks_complete() {
  local candidates="" prefix
  prefix="${'${COMP_WORDS[*]:1:COMP_CWORD-1}'}"
  case "$prefix" in
${cases}
  esac
  COMPREPLY=($(compgen -W "$candidates" -- "${'${COMP_WORDS[COMP_CWORD]}'}"))
}
complete -F _playbooks_complete playbooks`);
	else if (shell === 'zsh')
		console.log(`#compdef playbooks
_playbooks_complete() {
  local candidates="" prefix
  prefix="${'${(j: :)words[2,CURRENT-1]}'}"
  case "$prefix" in
${cases}
  esac
  compadd -- ${'${=candidates}'}
}
compdef _playbooks_complete playbooks`);
	else reportError(new CliError(422, 'Choose bash or zsh.'));
};
