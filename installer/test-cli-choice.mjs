// Test helper: the CLI's main with the kit CLIs chosen explicitly, as a user now must outside the panel. Tests written
// when the installer took every detected CLI by default pass that same list here; panel runs are left alone.
import { main as realMain } from './cli.mjs';

const COMMANDS = ['update', 'uninstall', 'detect', 'team'];

export function withDetectedClis(argv, config = {}) {
  const chosen = argv.some((a) => /^--clis?(=|$)/.test(a));
  const command = COMMANDS.includes(argv[0]) || argv.includes('--help');
  const panel = config.isTTY && !argv.some((a) => ['--yes', '--dry-run', '--json'].includes(a))
    && !argv.some((a) => a.startsWith('--') && !a.startsWith('--clis'));
  if (chosen || command || panel || typeof config.detect !== 'function') return argv;
  let clis;
  try {
    clis = (config.detect({}).clis ?? []).filter((c) => ['ok', 'off-path'].includes(c.state)).map((c) => c.id);
  } catch {
    return argv;
  }
  return [...argv, `--clis=${clis.join(',') || 'none'}`];
}

// Tests stay offline: no external skills and no default Impeccable, unless the test asks for them.
export const main = (argv, config = {}) => {
  const args = withDetectedClis(argv, config);
  const installs = !COMMANDS.includes(args[0]) && args.some((a) => /^--clis?(=|$)/.test(a));
  const impeccable = args.some((a) => a.startsWith('--impeccable')) ? [] : ['--impeccable=none'];
  return realMain([...args, ...(installs ? impeccable : [])],
    { externalSkills: { locateSkills: () => ({ found: [], missing: [] }), fetchSkills: () => {} }, ...config });
};
