// The team's specialists as Claude Code subagents, for those who do not use Maestri: one file per agent, built from the
// same role texts the Maestri team uses.

const frontmatter = (fields) => `---\n${Object.entries(fields).filter(([, value]) => value !== undefined)
  .map(([key, value]) => `${key}: ${/^[\w., -]+$/.test(value) ? value : JSON.stringify(value)}`).join('\n')}\n---\n`;

// Pure: [{ name, source, content }] from team/subagents.json, team/team.json and a reader of files under team/.
export function subagentFiles({ subagents, team, read }) {
  const codenames = new Map([[team.maestro, subagents.caller], ...subagents.agents.map((a) => [a.agent, a.name])]);
  // A subagent does not see the canvas: teammates are named as Claude Code knows them, the rest by their role.
  for (const { name, role } of team.agents) if (!codenames.has(name)) codenames.set(name, `the ${role}`);
  const pattern = new RegExp([...codenames.keys()].join('|'), 'g');
  const text = (file) => read(file).replace(/\r\n/g, '\n').trim();
  const protocol = text(subagents.protocol);
  return subagents.agents.map(({ agent, name, description, tools, model, effort, color }) => {
    const { roleFile } = team.agents.find((a) => a.name === agent);
    const body = text(roleFile).replace(pattern, (codename) => codenames.get(codename));
    return { name, source: roleFile,
      content: `${frontmatter({ name, description, tools, model, effort, color })}\n${body}\n\n${protocol}\n` };
  });
}
