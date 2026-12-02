// A small, made-up vault for the demo clip: a project tracker Base and eight project notes.
// The projects, dates and text are invented for this fixture; none comes from a real vault.

const project = ({ status, priority, tags, due }, summary) =>
	`---\nstatus: [${status}]\npriority: [${priority}]\ntags: [${tags.join(', ')}]\ndue: ${due}\n---\n${summary}\n`;

const PROJECTS = {
	'Website redesign': [{ status: 'In progress', priority: 'High', tags: ['design', 'web'], due: '2027-01-15' }, 'New homepage, pricing page and docs layout.'],
	'Onboarding emails': [{ status: 'Not started', priority: 'Medium', tags: ['marketing', 'email'], due: '2027-01-29' }, 'A five-email sequence for new sign-ups.'],
	'Customer interviews': [{ status: 'Done', priority: 'High', tags: ['research'], due: '2026-12-10' }, 'Twelve calls about how teams plan their week.'],
	'Pricing page': [{ status: 'In progress', priority: 'Medium', tags: ['web', 'marketing'], due: '2027-01-08' }, 'Two plans and an FAQ.'],
	'Mobile app beta': [{ status: 'Blocked', priority: 'High', tags: ['mobile', 'engineering'], due: '2027-02-12' }, 'Waiting for the sync API.'],
	'Help center': [{ status: 'Not started', priority: 'Low', tags: ['docs'], due: '2027-03-01' }, 'Twenty short articles for the most common questions.'],
	'Brand refresh': [{ status: 'Done', priority: 'Low', tags: ['design'], due: '2026-11-20' }, 'New logo, colours and type.'],
	'Analytics dashboard': [{ status: 'In progress', priority: 'Medium', tags: ['engineering', 'data'], due: '2027-02-02' }, 'Weekly active teams and retention.'],
};

// Only Obsidian's own keys, plus an empty `basesStudio` block (the shape of
// @gabrielbacha/bases-contract): no colour or rule is stored, so every pill colour in the
// first shot is the plugin's automatic one.
const BASE = `basesStudio:
  version: 1
filters:
  and:
    - file.inFolder("Projects")
views:
  - type: table
    name: All projects
    order:
      - file.name
      - status
      - priority
      - tags
      - due
    sort:
      - property: due
        direction: ASC
    columnSize:
      file.name: 260
      note.status: 170
      note.priority: 140
      note.tags: 260
      note.due: 150
`;

export const DEMO_VAULT = {
	'Project tracker.base': BASE,
	'.obsidian/types.json': JSON.stringify({ types: { status: 'multitext', priority: 'multitext', tags: 'tags', due: 'date' } }),
	...Object.fromEntries(Object.entries(PROJECTS).map(([name, [fields, summary]]) => [`Projects/${name}.md`, project(fields, summary)])),
};
