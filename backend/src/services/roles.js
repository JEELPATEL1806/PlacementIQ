const rolesFile = require('../../../shared/roles.json');

const roles = {};
for (const [name, role] of Object.entries(rolesFile)) {
  if (name.startsWith('_')) continue;
  roles[name] = {
    coreSkills: role.core_skills,
    projects: role.projects,
    // topics are stored as arrays in the JSON file; turn them into objects
    topics: role.topics.map(([topic, stage, skills, weeks, subtopics]) => ({ name: topic, stage, skills, weeks, subtopics })),
  };
}

module.exports = { roles, roleNames: Object.keys(roles), getRole: (name) => roles[name] || null };

// "Junior Data Scientist" -> "Data Scientist" (finds which supported role a job title belongs to)
module.exports.baseRole = (title = '') => module.exports.roleNames.find((r) => title.includes(r)) || null;
